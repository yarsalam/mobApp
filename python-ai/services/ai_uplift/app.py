import logging
from datetime import datetime
from typing import Dict, List

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from core.uplift_model import UpliftModel

logging.basicConfig(
    level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s"
)
logger = logging.getLogger(__name__)

app = FastAPI(title="Uplift Modeling Service", version="1.0.0")
model = UpliftModel()


class TrainRequest(BaseModel):
    data: List[Dict]
    treatment_col: str = "treatment"
    outcome_col: str = "revenue"
    features: List[str] = []


class PredictRequest(BaseModel):
    features: List[List[float]]


class ModelVersionRequest(BaseModel):
    version: str


@app.get("/model/registry")
async def get_model_registry():
    return model.get_registry()


@app.post("/model/promote")
async def promote_model(req: ModelVersionRequest):
    try:
        return model.promote(req.version)
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc


@app.post("/model/rollback")
async def rollback_model():
    try:
        return model.rollback()
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc


@app.post("/train")
async def train(req: TrainRequest):
    if not req.data:
        raise HTTPException(400, "data cannot be empty")
    if not req.features:
        raise HTTPException(400, "features list cannot be empty")
    try:
        df = pd.DataFrame(req.data)
        result = model.train(df, req.treatment_col, req.outcome_col, req.features)
        return result
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    except Exception as exc:
        logger.error("Training failed: %s", exc)
        raise HTTPException(500, str(exc))


@app.post("/predict-uplift")
async def predict_uplift(req: PredictRequest):
    if not req.features:
        raise HTTPException(400, "features cannot be empty")
    try:
        X = np.array(req.features, dtype=np.float32)
        uplift = model.predict_uplift(X)
        return {"uplift": uplift, "count": len(uplift)}
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    except Exception as exc:
        logger.error("Prediction failed: %s", exc)
        raise HTTPException(500, str(exc))


@app.get("/health")
async def health():
    return {
        "status": "healthy",
        "service": "ai_uplift",
        "model_trained": model.trained,
        "model_version": model.model_version,
        "timestamp": datetime.now().isoformat(),
    }
