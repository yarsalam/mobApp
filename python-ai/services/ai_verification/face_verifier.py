import logging
import os

logger = logging.getLogger(__name__)

CONFIDENCE_THRESHOLD = float(os.getenv("VERIFICATION_THRESHOLD", "0.4"))


class FaceVerifier:
    """Compare face similarity only; this does not establish identity or liveness."""

    def verify(self, selfie_path: str, profile_path: str) -> dict:
        try:
            from deepface import DeepFace

            result = DeepFace.verify(
                img1_path=selfie_path,
                img2_path=profile_path,
                model_name="Facenet",
                enforce_detection=True,
                detector_backend="opencv",
            )

            distance = float(result.get("distance", 1.0))
            if not 0 <= distance:
                raise ValueError("Invalid face distance")

            confidence = max(0.0, min(1.0, 1.0 - distance))
            verified = bool(result.get("verified", False)) and (
                confidence >= CONFIDENCE_THRESHOLD
            )

            return {
                "verified": verified,
                "confidence": round(confidence, 3),
                "distance": round(distance, 4),
                "threshold": CONFIDENCE_THRESHOLD,
                "purpose": "face_similarity_only",
                "identity_verified": False,
                "liveness_verified": False,
                "message": "چهره با تصویر پروفایل مطابقت دارد"
                if verified
                else "تطابق کافی میان چهره‌ها پیدا نشد",
            }

        except ValueError as exc:
            logger.info("Face comparison could not detect a face: %s", exc)
            return {
                "verified": False,
                "confidence": 0.0,
                "distance": 1.0,
                "threshold": CONFIDENCE_THRESHOLD,
                "purpose": "face_similarity_only",
                "identity_verified": False,
                "liveness_verified": False,
                "message": "چهره‌ای برای مقایسه شناسایی نشد",
            }
        except Exception as exc:
            logger.exception("Face comparison provider failed")
            raise RuntimeError("Face comparison service unavailable") from exc
