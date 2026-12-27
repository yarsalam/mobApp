import logging
import time
from typing import Dict

import cv2
import numpy as np

logger = logging.getLogger(__name__)


class ImageAnalyzerWorker:
    """Image quality and face-count analysis only; no identity/liveness inference."""

    def analyze(self, image_data: bytes) -> Dict:
        start = time.time()
        if not image_data:
            raise ValueError("Empty image")

        nparr = np.frombuffer(image_data, np.uint8)
        image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if image is None:
            raise ValueError("Image decoder rejected the uploaded content")

        quality = self._analyze_quality(image)
        face_count = self._count_faces(image)
        duration = round(time.time() - start, 4)
        return {
            "quality": quality,
            "quality_score": quality["score"],
            "face_count": face_count,
            "single_face": face_count == 1,
            "analysis_time": duration,
            "identity_verified": False,
            "liveness_verified": False,
        }

    def _analyze_quality(self, image: np.ndarray) -> Dict:
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        sharpness = min(
            100.0,
            float(cv2.Laplacian(gray, cv2.CV_64F).var()) / 10,
        )
        brightness = float(np.mean(gray))
        brightness_score = min(100.0, brightness / 2.55)
        contrast_score = min(100.0, float(gray.std()) / 1.5)
        score = round(
            (sharpness + brightness_score + contrast_score) / 3,
            2,
        )
        return {
            "score": score,
            "details": {
                "sharpness": round(sharpness, 2),
                "brightness": round(brightness, 2),
                "contrast": round(contrast_score, 2),
            },
        }

    def _count_faces(self, image: np.ndarray) -> int:
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        cascade_path = (
            cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
        )
        detector = cv2.CascadeClassifier(cascade_path)
        if detector.empty():
            raise RuntimeError("Face detector model is unavailable")
        faces = detector.detectMultiScale(
            gray,
            scaleFactor=1.1,
            minNeighbors=5,
            minSize=(40, 40),
        )
        return int(len(faces))
