import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

SERVICES = Path(__file__).resolve().parents[1] / "services"
sys.path.insert(0, str(SERVICES / "ai_uplift"))

import core.uplift_model as uplift_module


class UpliftModelLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        base = Path(self.temp.name) / "uplift-model.pkl"
        self.patchers = [
            patch.object(uplift_module, "MODEL_PATH", str(base)),
            patch.object(uplift_module, "META_PATH", str(base).replace(".pkl", "_meta.json")),
            patch.object(uplift_module, "REGISTRY_PATH", str(base).replace(".pkl", "_registry.json")),
            patch.object(uplift_module, "VERSIONS_DIR", str(base).replace(".pkl", "_versions")),
        ]
        for item in self.patchers:
            item.start()
        self.model = uplift_module.UpliftModel()

    def tearDown(self):
        for item in reversed(self.patchers):
            item.stop()
        self.temp.cleanup()

    def test_candidate_requires_promotion_and_rollback_restores_previous_version(self):
        import pandas as pd

        data = pd.DataFrame({
            "treatment": [0, 1, 0, 1, 0, 1, 0, 1],
            "revenue": [10, 15, 11, 16, 9, 14, 12, 17],
            "feature_a": [1, 2, 1, 2, 2, 3, 1, 3],
        })
        with patch.dict(sys.modules, {"econml": None, "econml.dml": None}):
            first = self.model.train(data, "treatment", "revenue", ["feature_a"])
            self.assertEqual(first["status"], "candidate_created")
            self.assertEqual(self.model.registry["last_evaluation"]["status"], "evaluated")
            self.assertEqual(self.model.registry["last_evaluation"]["evaluationSamples"], 2)
            self.assertIsNone(self.model.model_version)
            first_version = first["version"]
            self.model.promote(first_version)

            second = self.model.train(data, "treatment", "revenue", ["feature_a"])
            second_version = second["version"]
            self.model.promote(second_version)

            result = self.model.rollback()

        self.assertEqual(result["activeVersion"], first_version)
        self.assertEqual(self.model.model_version, first_version)
        self.assertEqual(len(self.model.registry["rollback_events"]), 1)


if __name__ == "__main__":
    unittest.main()
