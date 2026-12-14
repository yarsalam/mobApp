import logging
from typing import List, Dict

import os
import secrets

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

from core.embedding_client import EmbeddingClient
from core.redis_client import redis_client
from core.config import settings
from services.recommendation import RecommendationService

logger = logging.getLogger(__name__)
router = APIRouter()

embedding_client = EmbeddingClient()
rec_service = RecommendationService(embedding_client, redis_client)


class EmbedIn(BaseModel):
    text: str = Field(..., min_length=1)

    class Config:
        extra = "forbid"


class RecommendIn(BaseModel):
    user_id: int
    candidates: List[int]
    limit: int = Field(settings.DEFAULT_LIMIT, ge=1, le=settings.MAX_LIMIT)


class PredictIn(BaseModel):
    user_a: int
    user_b: int


async def require_ml_service_api_key(
    supplied_key: str | None = Header(default=None, alias="X-ML-Service-API-Key"),
):
    expected_key = os.getenv("ML_SERVICE_API_KEY", "").strip()

    if not expected_key:
        raise HTTPException(
            status_code=503,
            detail="ML service authentication is not configured",
        )

    if not isinstance(supplied_key, str) or not secrets.compare_digest(
        expected_key, supplied_key
    ):
        raise HTTPException(status_code=401, detail="Invalid ML service API key")


@router.post("/embed", dependencies=[Depends(require_ml_service_api_key)])
async def embed(payload: EmbedIn):
    text = payload.text.strip()
    if not text:
        raise HTTPException(400, "text required")

    result = await embedding_client.get_embedding_with_metadata(text)
    if result is None:
        raise HTTPException(503, "Embedding service unavailable or contract invalid")

    return {
        "embedding": result["embedding"],
        "model": result["model_name"],
        "version": result["model_version"],
        "model_name": result["model_name"],
        "model_version": result["model_version"],
        "dimension": result["dimension"],
    }


@router.post("/recommend", dependencies=[Depends(require_ml_service_api_key)])
async def recommend(payload: RecommendIn):
    result = await rec_service.get_recommendations(
        user_id=payload.user_id, candidate_ids=payload.candidates, limit=payload.limit
    )
    return result


@router.post("/predict", dependencies=[Depends(require_ml_service_api_key)])
async def predict_match(payload: PredictIn):
    score = await rec_service.predict_match_score(payload.user_a, payload.user_b)
    if score is None:
        raise HTTPException(
            503,
            "Match score unavailable: valid embeddings are required for both entities",
        )
    return {
        "status": "ok",
        "score": round(score, 4),
        "user_a": payload.user_a,
        "user_b": payload.user_b,
    }


@router.post(
    "/internal/track-events",
    dependencies=[Depends(require_ml_service_api_key)],
)
async def track_events(payload: dict):
    try:
        await rec_service.track_events(payload)
    except Exception as exc:
        logger.error("Recommendation event persistence unavailable: %s", exc)
        raise HTTPException(
            503,
            "Recommendation event persistence unavailable; retry the event later",
        ) from exc
    return {"status": "accepted"}
