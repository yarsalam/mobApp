import importlib.util
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

SERVICE_PATH = Path(__file__).resolve().parents[1] / "services" / "ai_verification"
sys.path.insert(0, str(SERVICE_PATH))

from face_verifier import FaceVerifier  # noqa: E402

spec = importlib.util.spec_from_file_location(
    "ai_verification_app_package7",
    SERVICE_PATH / "app.py",
)
verification_app = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = verification_app
spec.loader.exec_module(verification_app)
client = TestClient(verification_app.app)


class FakeDeepFace:
    response = {"verified": True, "distance": 0.1}

    @classmethod
    def verify(cls, **_kwargs):
        return cls.response


class AiVerificationContractTests(unittest.TestCase):
    def test_confidence_threshold_is_enforced(self):
        fake = types.ModuleType("deepface")
        fake.DeepFace = FakeDeepFace
        FakeDeepFace.response = {"verified": True, "distance": 0.8}

        with patch.dict(sys.modules, {"deepface": fake}):
            result = FaceVerifier().verify("/tmp/selfie", "/tmp/profile")

        self.assertFalse(result["verified"])
        self.assertAlmostEqual(result["confidence"], 0.2)
        self.assertFalse(result["identity_verified"])
        self.assertFalse(result["liveness_verified"])

    def test_valid_similarity_result_is_not_identity_or_liveness_proof(self):
        fake = types.ModuleType("deepface")
        fake.DeepFace = FakeDeepFace
        FakeDeepFace.response = {"verified": True, "distance": 0.1}

        with patch.dict(sys.modules, {"deepface": fake}):
            result = FaceVerifier().verify("/tmp/selfie", "/tmp/profile")

        self.assertTrue(result["verified"])
        self.assertAlmostEqual(result["confidence"], 0.9)
        self.assertFalse(result["identity_verified"])
        self.assertFalse(result["liveness_verified"])

    def test_provider_failure_is_not_returned_as_a_negative_match(self):
        fake = types.ModuleType("deepface")

        class FailingDeepFace:
            @staticmethod
            def verify(**_kwargs):
                raise RuntimeError("model unavailable")

        fake.DeepFace = FailingDeepFace
        with patch.dict(sys.modules, {"deepface": fake}):
            with self.assertRaises(RuntimeError):
                FaceVerifier().verify("/tmp/selfie", "/tmp/profile")

    def test_api_rejects_non_image_uploads(self):
        response = client.post(
            "/verify",
            files={
                "selfie": ("selfie.txt", b"no", "text/plain"),
                "profile_photo": ("profile.jpg", b"image", "image/jpeg"),
            },
        )
        self.assertEqual(response.status_code, 400)

    def test_api_rejects_oversized_uploads(self):
        oversized = b"x" * (5 * 1024 * 1024 + 1)
        response = client.post(
            "/verify",
            files={
                "selfie": ("selfie.jpg", oversized, "image/jpeg"),
                "profile_photo": ("profile.jpg", b"image", "image/jpeg"),
            },
        )
        self.assertEqual(response.status_code, 413)


if __name__ == "__main__":
    unittest.main()
