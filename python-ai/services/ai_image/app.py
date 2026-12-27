import logging
from datetime import datetime, timezone

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import JSONResponse

from security.exif_cleaner import EXIFCleaner
from security.nsfw_detector import NSFWDetector
from workers.image_analyzer import ImageAnalyzerWorker

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(name)s %(levelname)s %(message)s",
)
logger = logging.getLogger(__name__)

MAX_IMAGE_BYTES = 5 * 1024 * 1024
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp"}

app = FastAPI(title="AI Image Engine", version="3.1.0")
exif_cleaner = EXIFCleaner()
nsfw_detector = None
analyzer_worker = ImageAnalyzerWorker()


def _get_nsfw_detector() -> NSFWDetector:
    global nsfw_detector
    if nsfw_detector is None:
        nsfw_detector = NSFWDetector()
    return nsfw_detector


async def _read_valid_image(file: UploadFile) -> bytes:
    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(400, "Unsupported image content type")

    data = await file.read(MAX_IMAGE_BYTES + 1)
    if not data:
        raise HTTPException(400, "Empty image")
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "Image exceeds the 5 MB limit")
    return data


@app.post("/image/analyze")
async def analyze_image(file: UploadFile = File(...)):
    original = await _read_valid_image(file)

    try:
        cleaned = exif_cleaner.clean(original)
    except ValueError as exc:
        raise HTTPException(400, "Image could not be safely decoded") from exc

    try:
        safety = _get_nsfw_detector().predict(cleaned)
    except Exception as exc:
        logger.exception("NSFW analysis unavailable")
        raise HTTPException(503, "Image safety analysis unavailable") from exc

    timestamp = datetime.now(timezone.utc).isoformat()
    if safety.get("is_nsfw") is True:
        return JSONResponse(
            status_code=200,
            content={
                "status": "flagged",
                "safety": safety,
                "quality_score": None,
                "face_count": None,
                "analysis": None,
                "analyzed_at": timestamp,
                "identity_verified": False,
                "liveness_verified": False,
            },
        )

    try:
        analysis = analyzer_worker.analyze(cleaned)
    except Exception as exc:
        logger.exception("Image quality analysis failed")
        raise HTTPException(503, "Image analysis unavailable") from exc

    return {
        "status": "completed",
        "safety": safety,
        "quality_score": analysis["quality_score"],
        "face_count": analysis["face_count"],
        "analysis": analysis,
        "analyzed_at": timestamp,
        "identity_verified": False,
        "liveness_verified": False,
    }


@app.get("/health")
async def health():
    try:
        _get_nsfw_detector()
    except Exception as exc:
        logger.exception("AI image safety model is not ready")
        raise HTTPException(
            status_code=503,
            detail="Image safety model unavailable",
        ) from exc

    return {
        "status": "healthy",
        "service": "ai_image",
        "version": "3.1.0",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
