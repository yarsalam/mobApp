import logging
import os
import tempfile
from datetime import datetime, timezone

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import JSONResponse

from face_verifier import FaceVerifier

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(name)s %(levelname)s %(message)s",
)
logger = logging.getLogger(__name__)

app = FastAPI(title="AI Verification Service", version="1.1.0")
verifier = FaceVerifier()

MAX_FILE_SIZE = 5 * 1024 * 1024
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp"}


async def _read_image(file: UploadFile) -> bytes:
    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(400, "Unsupported image content type")
    data = await file.read(MAX_FILE_SIZE + 1)
    if not data:
        raise HTTPException(400, "Empty image")
    if len(data) > MAX_FILE_SIZE:
        raise HTTPException(413, "Image exceeds the 5 MB limit")
    return data


@app.post("/verify")
async def verify_faces(
    selfie: UploadFile = File(...),
    profile_photo: UploadFile = File(...),
):
    selfie_data = await _read_image(selfie)
    profile_data = await _read_image(profile_photo)

    selfie_path = profile_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=".img") as sf:
            os.chmod(sf.name, 0o600)
            sf.write(selfie_data)
            selfie_path = sf.name

        with tempfile.NamedTemporaryFile(delete=False, suffix=".img") as pf:
            os.chmod(pf.name, 0o600)
            pf.write(profile_data)
            profile_path = pf.name

        result = verifier.verify(selfie_path, profile_path)
        if (
            not isinstance(result, dict)
            or not isinstance(result.get("verified"), bool)
            or not isinstance(result.get("confidence"), (int, float))
            or not 0 <= float(result["confidence"]) <= 1
        ):
            raise RuntimeError("Invalid face comparison result")

        return JSONResponse(
            {
                "status": "success",
                **result,
                "identity_verified": False,
                "liveness_verified": False,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
        )
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Face comparison failed")
        raise HTTPException(
            status_code=503,
            detail="Face comparison service unavailable",
        ) from exc
    finally:
        for path in (selfie_path, profile_path):
            if path and os.path.exists(path):
                try:
                    os.unlink(path)
                except OSError:
                    logger.warning("Could not remove temporary verification image")


@app.get("/health")
async def health():
    return {
        "status": "healthy",
        "service": "ai_verification",
        "version": "1.1.0",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
