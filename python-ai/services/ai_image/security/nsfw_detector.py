import os
import tempfile
from nudenet import NudeDetector


NSFW_CLASSES = {
    "BELLY_EXPOSED",
    "FEMALE_GENITALIA_EXPOSED",
    "MALE_GENITALIA_EXPOSED",
    "BUTTOCKS_EXPOSED",
    "ANUS_EXPOSED",
    "FEMALE_BREAST_EXPOSED",
}
NSFW_THRESHOLD = float(os.getenv("NSFW_CONFIDENCE_THRESHOLD", "0.60"))


class NSFWDetector:
    def __init__(self):
        self.detector = NudeDetector()

    def predict(self, image_data: bytes) -> dict:
        if not image_data:
            raise ValueError("Empty image")

        tmp_path = None
        try:
            with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tmp:
                tmp.write(image_data)
                tmp_path = tmp.name

            detections = self.detector.detect(tmp_path)
            if not isinstance(detections, list):
                raise RuntimeError("Invalid NSFW detector response")

            matched = [
                item for item in detections
                if isinstance(item, dict)
                and item.get("class") in NSFW_CLASSES
                and isinstance(item.get("score"), (int, float))
                and float(item["score"]) >= NSFW_THRESHOLD
            ]
            confidence = max(
                (float(item["score"]) for item in matched),
                default=0.0,
            )
            return {
                "is_nsfw": bool(matched),
                "confidence": round(confidence, 4),
                "threshold": NSFW_THRESHOLD,
                "matched_classes": sorted({item["class"] for item in matched}),
            }
        finally:
            if tmp_path and os.path.exists(tmp_path):
                os.unlink(tmp_path)
