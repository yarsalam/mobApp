import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

SERVICES = Path(__file__).resolve().parents[1] / "services"
sys.path.insert(0, str(SERVICES / "ai_feedback"))

import conversion_trainer
import app as feedback_app
from fastapi.testclient import TestClient


class FeedbackApiLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        base = Path(self.temp.name) / "feedback-model.pkl"
        self.patchers = [
            patch.object(conversion_trainer, "MODEL_PATH", str(base)),
            patch.object(conversion_trainer, "REGISTRY_PATH", str(base).replace(".pkl", "_registry.json")),
            patch.object(conversion_trainer, "VERSIONS_DIR", str(base).replace(".pkl", "_versions")),
            patch.object(conversion_trainer, "EVENTS_PATH", str(base).replace(".pkl", "_feedback_events.json")),
        ]
        for item in self.patchers:
            item.start()
        self.original_trainer = feedback_app.trainer
        feedback_app.trainer = conversion_trainer.ConversionTrainer()
        self.client = TestClient(feedback_app.app)

    def tearDown(self):
        self.client.close()
        feedback_app.trainer = self.original_trainer
        for item in reversed(self.patchers):
            item.stop()
        self.temp.cleanup()

    @staticmethod
    def feedback_rows(start, count):
        rows = []
        for index in range(start, start + count):
            score = index % 2
            rows.append({
                "feedbackId": f"feedback-{index}",
                "userId": index + 1,
                "feature": "assistant",
                "feedbackType": "user_rating",
                "phase": index % 3 + 1,
                "impactScore": float(index % 5),
                "source": "mobile",
                "value": {"score": score, "reason": "useful" if score else "not useful"},
                "context": {"source": "guidance"},
                "outputId": f"advice-output-{index}",
                "modelVersion": "assistant-advice-v1",
                "convertedToPurchase": bool(score),
                "createdAt": "2026-12-28T10:00:00+00:00",
            })
        return rows

    def test_mobile_feedback_to_training_candidate_promotion_and_rollback(self):
        first_rows = self.feedback_rows(0, 60)

        # The same contract used by the NestJS queue worker; no consent field
        # is required to ingest or train this feedback.
        for row in first_rows:
            response = self.client.post("/feedback/train_incremental", json=row)
            self.assertEqual(response.status_code, 200, response.text)

        batch = self.client.post("/feedback/train_batch", json=first_rows)
        self.assertEqual(batch.status_code, 200, batch.text)
        first_candidate = batch.json()
        self.assertEqual(first_candidate["status"], "candidate_created")
        self.assertEqual(first_candidate["provenanceSamples"], 60)
        self.assertTrue(first_candidate["promotionEligible"])
        self.assertEqual(first_candidate["conversionEvaluationStatus"], "passed")
        self.assertEqual(first_candidate["feedbackEvaluationStatus"], "passed")
        self.assertGreaterEqual(first_candidate["conversionEvaluationSamples"], 10)
        self.assertGreaterEqual(first_candidate["feedbackEvaluationSamples"], 10)
        self.assertEqual(first_candidate["trainingFeedbackIds"], [row["feedbackId"] for row in first_rows])
        self.assertEqual(len(first_candidate["recordResults"]), 60)
        self.assertTrue(all(
            item["status"] == "included_in_candidate"
            and item["modelVersion"] == first_candidate["version"]
            for item in first_candidate["recordResults"]
        ))

        promoted_first = self.client.post(
            "/feedback/model/promote",
            json={"version": first_candidate["version"]},
        )
        self.assertEqual(promoted_first.status_code, 200, promoted_first.text)

        second_rows = self.feedback_rows(60, 60)
        second_batch = self.client.post("/feedback/train_batch", json=second_rows)
        self.assertEqual(second_batch.status_code, 200, second_batch.text)
        second_candidate = second_batch.json()
        promoted_second = self.client.post(
            "/feedback/model/promote",
            json={"version": second_candidate["version"]},
        )
        self.assertEqual(promoted_second.status_code, 200, promoted_second.text)

        rollback = self.client.post("/feedback/model/rollback")
        self.assertEqual(rollback.status_code, 200, rollback.text)
        self.assertEqual(
            rollback.json()["activeVersion"],
            first_candidate["version"],
        )


if __name__ == "__main__":
    unittest.main()
