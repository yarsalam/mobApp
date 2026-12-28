import logging
from datetime import datetime
from typing import Dict, List, Optional

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from conversion_trainer import ConversionTrainer

logging.basicConfig(
    level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s"
)
logger = logging.getLogger(__name__)

app = FastAPI(title="AI Feedback Engine", version="2.1.0")
trainer = ConversionTrainer()


class FeedbackRequest(BaseModel):
    feedbackId: Optional[str] = None
    userId: int
    feature: str
    phase: Optional[int] = None
    feedbackType: Optional[str] = None
    sentiment: Optional[str] = None
    sentimentScore: Optional[float] = None
    impactScore: Optional[float] = None
    revenueImpact: Optional[float] = None
    seoImpact: Optional[float] = None
    source: Optional[str] = None
    outputId: Optional[str] = None
    modelVersion: Optional[str] = None
    convertedToPurchase: Optional[bool] = None
    revenue: Optional[float] = None
    value: Dict = Field(default_factory=dict)
    context: Dict = Field(default_factory=dict)
    metadata: Dict = Field(default_factory=dict)
    createdAt: Optional[str] = None


class ModelVersionRequest(BaseModel):
    version: str


@app.post("/feedback/train_incremental")
async def train_incremental(feedback: FeedbackRequest):
    try:
        # Persist every feedback event exactly once. Batch training consumes the
        # durable records from NestJS; this endpoint never silently drops it.
        return trainer.ingest_feedback(feedback.model_dump() if hasattr(feedback, "model_dump") else feedback.dict())
    except Exception as exc:
        logger.exception("Feedback ingestion failed")
        raise HTTPException(500, "Feedback ingestion failed") from exc


@app.post("/feedback/train_batch")
async def train_batch(feedbacks: List[FeedbackRequest]):
    if not feedbacks:
        raise HTTPException(400, "feedbacks cannot be empty")
    try:
        submitted_rows = [
            item.model_dump() if hasattr(item, "model_dump") else item.dict()
            for item in feedbacks
        ]
        # Merge direct feedback events (including image-quality feedback) with
        # the authoritative NestJS batch. The database row wins on duplicate IDs.
        merged = {
            str(item.get("feedbackId")): item
            for item in trainer.feedback_events
            if item.get("feedbackId")
        }
        for item in submitted_rows:
            if item.get("feedbackId"):
                merged[str(item["feedbackId"])] = item
        rows = list(merged.values())
        conversions = [1 if item.get("convertedToPurchase") else 0 for item in rows]
        result = trainer.train(rows, conversions)
        return result
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except Exception as exc:
        logger.exception("Batch training failed")
        raise HTTPException(500, "Batch training failed") from exc


@app.get("/feedback/model/registry")
async def get_model_registry():
    return trainer.get_registry()


@app.post("/feedback/model/promote")
async def promote_model(request: ModelVersionRequest):
    try:
        return trainer.promote(request.version)
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc


@app.post("/feedback/model/rollback")
async def rollback_model():
    try:
        return trainer.rollback()
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc


@app.post("/feedback/predict")
async def predict_conversion(feedback: FeedbackRequest):
    try:
        payload = feedback.model_dump() if hasattr(feedback, "model_dump") else feedback.dict()
        return trainer.predict_conversion_probability(payload)
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc
    except Exception as exc:
        logger.exception("Prediction failed")
        raise HTTPException(500, "Prediction failed") from exc


@app.get("/feedback/metrics")
async def get_metrics():
    return {
        "feature_importance": trainer.get_feature_importance(),
        "model_phase": trainer.phase,
        "training_samples": trainer.training_count,
        "model_version": trainer.model_version,
        "registry": trainer.get_registry(),
        "timestamp": datetime.now().isoformat(),
    }


@app.get("/health")
async def health():
    return {
        "status": "healthy",
        "service": "ai_feedback",
        "version": "2.1.0",
        "model_version": trainer.model_version,
        "timestamp": datetime.now().isoformat(),
    }
