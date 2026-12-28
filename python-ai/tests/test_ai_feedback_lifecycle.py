import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

SERVICES = Path(__file__).resolve().parents[1] / "services"
sys.path.insert(0, str(SERVICES / "ai_feedback"))

import conversion_trainer


class FeedbackTrainingLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        base = Path(self.temp.name) / "feedback-model.pkl"
        self.paths = {
            "MODEL_PATH": str(base),
            "REGISTRY_PATH": str(base).replace(".pkl", "_registry.json"),
            "VERSIONS_DIR": str(base).replace(".pkl", "_versions"),
            "EVENTS_PATH": str(base).replace(".pkl", "_feedback_events.json"),
        }
        self.patchers = [
            patch.object(conversion_trainer, name, value)
            for name, value in self.paths.items()
        ]
        for item in self.patchers:
            item.start()
        self.trainer = conversion_trainer.ConversionTrainer()

    def tearDown(self):
        for item in reversed(self.patchers):
            item.stop()
        self.temp.cleanup()

    def test_feedback_is_durably_ingested_once_without_consent_gate(self):
        feedback = {
            "feedbackId": "feedback-42",
            "userId": 7,
            "feature": "assistant",
            "feedbackType": "user_rating",
            "value": {"score": 1},
            "outputId": "advice-output-1",
            "modelVersion": "assistant-advice-v1",
        }
        first = self.trainer.ingest_feedback(feedback)
        retry = self.trainer.ingest_feedback(feedback)

        self.assertEqual(first["status"], "ingested")
        self.assertEqual(retry["status"], "already_ingested")
        self.assertEqual(len(self.trainer.feedback_events), 1)
        self.assertEqual(self.trainer.feedback_events[0]["outputId"], "advice-output-1")

    def test_batch_training_uses_only_submitted_database_rows(self):
        self.trainer.ingest_feedback({
            "feedbackId": "synthetic-test-event",
            "userId": 99999999,
            "feature": "package8_live_test",
            "feedbackType": "user_rating",
            "source": "package8_live_test",
            "value": {"score": 0.8},
        })
        rows = self.trainer.merge_training_records([
            {
                "feedbackId": "db-10",
                "userId": 10,
                "feature": "assistant",
                "feedbackType": "user_rating",
                "value": {"score": 1},
            },
            {
                "feedbackId": "db-10",
                "userId": 10,
                "feature": "assistant",
                "feedbackType": "user_rating",
                "value": {"score": 0},
            },
        ])
        self.assertEqual([row["feedbackId"] for row in rows], ["db-10"])
        self.assertEqual(rows[0]["value"]["score"], 0)
        self.assertEqual(len(self.trainer.feedback_events), 1)

    def test_batch_requires_feedback_ids_and_reports_insufficient_rows_per_record(self):
        with self.assertRaisesRegex(ValueError, "feedbackId"):
            self.trainer.merge_training_records([{"userId": 1, "feature": "assistant"}])

        rows = [
            {"feedbackId": f"small-{index}", "userId": index + 1,
             "feature": "assistant", "value": {"score": index % 2},
             "outputId": f"output-{index}", "modelVersion": "assistant-v1"}
            for index in range(3)
        ]
        result = self.trainer.train(rows)
        self.assertEqual(result["status"], "skipped")
        self.assertEqual(result["trainingFeedbackIds"], ["small-0", "small-1", "small-2"])
        self.assertEqual(
            [item["status"] for item in result["recordResults"]],
            ["pending_minimum_provenance_samples"] * 3,
        )


    def test_feedback_score_drift_is_reported(self):
        for index in range(10):
            self.trainer.ingest_feedback({
                "feedbackId": f"positive-{index}",
                "feature": "assistant",
                "feedbackType": "user_rating",
                "value": {"score": 1},
            })
        for index in range(10):
            self.trainer.ingest_feedback({
                "feedbackId": f"negative-{index}",
                "feature": "assistant",
                "feedbackType": "user_rating",
                "value": {"score": 0},
            })

        self.assertTrue(self.trainer.drift["available"])
        self.assertTrue(self.trainer.drift["detected"])


    def test_incomplete_provenance_is_excluded_and_reported_per_record(self):
        rows = []
        for index in range(12):
            row = {
                "feedbackId": f"provenance-{index}",
                "userId": index + 1,
                "feature": "assistant",
                "feedbackType": "user_rating",
                "value": {"score": index % 2},
                "convertedToPurchase": index % 2 == 1,
            }
            if index < 4:
                row.update({"outputId": f"output-{index}", "modelVersion": "assistant-v1"})
            rows.append(row)

        result = self.trainer.train(rows)
        self.assertEqual(result["status"], "skipped")
        self.assertEqual(result["provenanceSamples"], 4)
        self.assertEqual(result["trainingFeedbackIds"], [f"provenance-{i}" for i in range(4)])
        self.assertEqual(
            [row["status"] for row in result["recordResults"]],
            ["pending_minimum_provenance_samples"] * 4
            + ["excluded_missing_provenance"] * 8,
        )

    def test_candidate_with_unreliable_holdout_cannot_be_promoted(self):
        rows = []
        for index in range(20):
            rows.append({
                "feedbackId": f"small-eval-{index}",
                "userId": index + 1,
                "feature": "assistant",
                "feedbackType": "user_rating",
                "value": {"score": index % 2},
                "outputId": f"output-small-{index}",
                "modelVersion": "assistant-v1",
                "convertedToPurchase": index % 2 == 1,
                "createdAt": "2026-12-28T10:00:00+00:00",
            })
        candidate = self.trainer.train(rows)
        self.assertEqual(candidate["status"], "candidate_created")
        self.assertFalse(candidate["promotionEligible"])
        self.assertIsNone(candidate["conversionEvaluation"])
        self.assertEqual(candidate["conversionEvaluationStatus"], "insufficient_evaluation_samples")
        with self.assertRaisesRegex(ValueError, "promotion blocked"):
            self.trainer.promote(candidate["version"])

    def test_feedback_batch_creates_candidate_then_promote_and_rollback(self):
        rows = []
        for index in range(60):
            rows.append({
                "feedbackId": f"fb-{index}",
                "userId": index + 1,
                "feature": "assistant",
                "feedbackType": "user_rating",
                "phase": index % 3 + 1,
                "impactScore": float(index % 4),
                "source": "in_app",
                "value": {"score": index % 2, "reason": "useful" if index % 2 else "not useful"},
                "context": {"source": "guidance"},
                "outputId": f"output-{index}",
                "modelVersion": "assistant-advice-v1",
                "convertedToPurchase": index % 2 == 1,
                "createdAt": "2026-12-28T10:00:00+00:00",
            })

        first = self.trainer.train(rows)
        self.assertEqual(first["status"], "candidate_created")
        self.assertEqual(first["provenanceSamples"], 60)
        self.assertTrue(first["promotionEligible"])
        self.assertEqual(first["conversionEvaluationStatus"], "passed")
        self.assertEqual(first["feedbackEvaluationStatus"], "passed")
        self.assertGreaterEqual(first["conversionEvaluationSamples"], 10)
        self.assertGreaterEqual(first["feedbackEvaluationSamples"], 10)
        self.assertEqual(first["trainingFeedbackIds"], [f"fb-{index}" for index in range(30)])
        self.assertEqual(len(first["recordResults"]), 60)
        self.assertTrue(all(item["status"] == "included_in_candidate" for item in first["recordResults"]))
        self.assertTrue(all(item["modelVersion"] == first["version"] for item in first["recordResults"]))
        self.assertTrue(first["promotionRequired"])
        first_version = first["version"]
        self.assertIsNone(self.trainer.model_version)

        self.trainer.promote(first_version)
        self.assertEqual(self.trainer.model_version, first_version)

        second = self.trainer.train(rows)
        second_version = second["version"]
        self.trainer.promote(second_version)
        self.assertEqual(self.trainer.model_version, second_version)

        rolled_back = self.trainer.rollback()
        self.assertEqual(rolled_back["activeVersion"], first_version)
        self.assertEqual(self.trainer.model_version, first_version)
        self.assertEqual(len(self.trainer.registry["rollback_events"]), 1)


if __name__ == "__main__":
    unittest.main()
