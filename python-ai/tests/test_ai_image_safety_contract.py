import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

IMAGE_SERVICE_PATH = Path(__file__).resolve().parents[1] / "services" / "ai_image"
sys.path.insert(0, str(IMAGE_SERVICE_PATH))

import importlib.util  # noqa: E402

_image_spec = importlib.util.spec_from_file_location(
    "ai_image_app_package7",
    IMAGE_SERVICE_PATH / "app.py",
)
image_app = importlib.util.module_from_spec(_image_spec)
sys.modules[_image_spec.name] = image_app
_image_spec.loader.exec_module(image_app)


class AiImageSafetyContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(image_app.app)

    def setUp(self):
        self.previous_key = os.environ.get("AI_IMAGE_INTERNAL_API_KEY")
        os.environ["AI_IMAGE_INTERNAL_API_KEY"] = "test-ai-image-key"

    def tearDown(self):
        if self.previous_key is None:
            os.environ.pop("AI_IMAGE_INTERNAL_API_KEY", None)
        else:
            os.environ["AI_IMAGE_INTERNAL_API_KEY"] = self.previous_key

    def post_analyze(self, *args, **kwargs):
        headers = kwargs.pop("headers", {})
        headers["X-Internal-API-Key"] = "test-ai-image-key"
        return self.client.post("/image/analyze", *args, headers=headers, **kwargs)

    def test_analyze_rejects_missing_request_key(self):
        response = self.client.post(
            "/image/analyze",
            files={"file": ("profile.jpg", b"image-bytes", "image/jpeg")},
        )
        self.assertEqual(response.status_code, 401)

    def test_analyze_rejects_invalid_request_key(self):
        response = self.client.post(
            "/image/analyze",
            files={"file": ("profile.jpg", b"image-bytes", "image/jpeg")},
            headers={"X-Internal-API-Key": "wrong-key"},
        )
        self.assertEqual(response.status_code, 401)

    def test_analyze_fails_closed_when_server_key_is_missing(self):
        os.environ.pop("AI_IMAGE_INTERNAL_API_KEY", None)
        response = self.client.post(
            "/image/analyze",
            files={"file": ("profile.jpg", b"image-bytes", "image/jpeg")},
            headers={"X-Internal-API-Key": "test-ai-image-key"},
        )
        self.assertEqual(response.status_code, 503)

    def test_analyze_returns_persistable_clean_result(self):
        with patch.object(image_app.exif_cleaner, "clean", return_value=b"clean"):
            with patch.object(
                image_app,
                "nsfw_detector",
                type("FakeDetector", (), {"predict": lambda self, data: {
                    "is_nsfw": False,
                    "confidence": 0.0,
                    "threshold": 0.6,
                    "matched_classes": [],
                }})(),
            ):
                with patch.object(
                    image_app.analyzer_worker,
                    "analyze",
                    return_value={
                        "quality": {"score": 88.0, "details": {}},
                        "quality_score": 88.0,
                        "face_count": 1,
                        "single_face": True,
                        "analysis_time": 0.02,
                        "identity_verified": False,
                        "liveness_verified": False,
                    },
                ):
                    response = self.post_analyze(
                        "/image/analyze",
                        files={"file": ("profile.jpg", b"image-bytes", "image/jpeg")},
                    )

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["status"], "completed")
        self.assertFalse(payload["safety"]["is_nsfw"])
        self.assertEqual(payload["quality_score"], 88.0)
        self.assertEqual(payload["face_count"], 1)
        self.assertFalse(payload["identity_verified"])
        self.assertFalse(payload["liveness_verified"])

    def test_analyze_flags_nsfw_without_running_face_analysis(self):
        with patch.object(image_app.exif_cleaner, "clean", return_value=b"clean"):
            with patch.object(
                image_app,
                "nsfw_detector",
                type("FakeDetector", (), {"predict": lambda self, data: {
                    "is_nsfw": True,
                    "confidence": 0.98,
                    "threshold": 0.6,
                    "matched_classes": ["FEMALE_BREAST_EXPOSED"],
                }})(),
            ):
                with patch.object(image_app.analyzer_worker, "analyze") as analyze:
                    response = self.post_analyze(
                        "/image/analyze",
                        files={"file": ("profile.jpg", b"image-bytes", "image/jpeg")},
                    )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "flagged")
        self.assertIsNone(response.json()["quality_score"])
        analyze.assert_not_called()

    def test_analyze_fails_closed_when_nsfw_service_is_unavailable(self):
        with patch.object(image_app.exif_cleaner, "clean", return_value=b"clean"):
            with patch.object(
                image_app,
                "nsfw_detector",
                type("FailingDetector", (), {"predict": lambda self, data: (_ for _ in ()).throw(RuntimeError("model unavailable"))})(),
            ):
                response = self.post_analyze(
                    "/image/analyze",
                    files={"file": ("profile.jpg", b"image-bytes", "image/jpeg")},
                )

        self.assertEqual(response.status_code, 503)

    def test_analyze_rejects_non_image_content_type(self):
        response = self.post_analyze(
            "/image/analyze",
            files={"file": ("payload.txt", b"not-image", "text/plain")},
        )
        self.assertEqual(response.status_code, 400)

    def test_analyze_rejects_oversized_upload(self):
        response = self.post_analyze(
            "/image/analyze",
            files={
                "file": (
                    "large.jpg",
                    b"x" * (5 * 1024 * 1024 + 1),
                    "image/jpeg",
                )
            },
        )
        self.assertEqual(response.status_code, 413)


if __name__ == "__main__":
    unittest.main()
