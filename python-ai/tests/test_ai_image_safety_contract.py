from fastapi.testclient import TestClient

from services.ai_image import app as image_app


client = TestClient(image_app.app)


def test_analyze_returns_persistable_clean_result(monkeypatch):
    monkeypatch.setattr(image_app.exif_cleaner, "clean", lambda data: b"clean")
    monkeypatch.setattr(
        image_app.nsfw_detector,
        "predict",
        lambda data: {
            "is_nsfw": False,
            "confidence": 0.0,
            "threshold": 0.6,
            "matched_classes": [],
        },
    )
    monkeypatch.setattr(
        image_app.analyzer_worker,
        "analyze",
        lambda data: {
            "quality": {"score": 88.0, "details": {}},
            "quality_score": 88.0,
            "face_count": 1,
            "single_face": True,
            "analysis_time": 0.02,
            "identity_verified": False,
            "liveness_verified": False,
        },
    )

    response = client.post(
        "/image/analyze",
        files={"file": ("profile.jpg", b"image-bytes", "image/jpeg")},
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "completed"
    assert payload["safety"]["is_nsfw"] is False
    assert payload["quality_score"] == 88.0
    assert payload["face_count"] == 1
    assert payload["identity_verified"] is False
    assert payload["liveness_verified"] is False


def test_analyze_flags_nsfw_without_running_face_analysis(monkeypatch):
    monkeypatch.setattr(image_app.exif_cleaner, "clean", lambda data: b"clean")
    monkeypatch.setattr(
        image_app.nsfw_detector,
        "predict",
        lambda data: {
            "is_nsfw": True,
            "confidence": 0.98,
            "threshold": 0.6,
            "matched_classes": ["FEMALE_BREAST_EXPOSED"],
        },
    )
    analyzer = image_app.analyzer_worker.analyze
    monkeypatch.setattr(
        image_app.analyzer_worker,
        "analyze",
        lambda data: (_ for _ in ()).throw(AssertionError("must not analyze flagged image")),
    )

    response = client.post(
        "/image/analyze",
        files={"file": ("profile.jpg", b"image-bytes", "image/jpeg")},
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "flagged"
    assert payload["safety"]["is_nsfw"] is True
    assert payload["quality_score"] is None
    monkeypatch.setattr(image_app.analyzer_worker, "analyze", analyzer)


def test_analyze_fails_closed_when_nsfw_service_is_unavailable(monkeypatch):
    monkeypatch.setattr(image_app.exif_cleaner, "clean", lambda data: b"clean")

    def unavailable(_data):
        raise RuntimeError("model unavailable")

    monkeypatch.setattr(image_app.nsfw_detector, "predict", unavailable)
    response = client.post(
        "/image/analyze",
        files={"file": ("profile.jpg", b"image-bytes", "image/jpeg")},
    )

    assert response.status_code == 503


def test_analyze_rejects_non_image_content_type():
    response = client.post(
        "/image/analyze",
        files={"file": ("payload.txt", b"not-image", "text/plain")},
    )

    assert response.status_code == 400


def test_analyze_rejects_oversized_upload():
    response = client.post(
        "/image/analyze",
        files={"file": ("large.jpg", b"x" * (5 * 1024 * 1024 + 1), "image/jpeg")},
    )

    assert response.status_code == 413
