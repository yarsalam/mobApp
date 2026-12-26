import logging
import os
import secrets
from contextlib import asynccontextmanager
from typing import List

import numpy as np
import redis.asyncio as aioredis
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel
from sentence_transformers import SentenceTransformer

logger = logging.getLogger(__name__)
logging.basicConfig(
    level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s"
)

# MODEL_NAME = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
MODEL_NAME = os.getenv(
    "MODEL_NAME", "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
)
MODEL_VERSION = os.getenv("MODEL_VERSION", "minilm-local-v1").strip()
EXPECTED_EMBEDDING_DIMENSION = int(os.getenv("EMBEDDING_DIMENSION", "384"))
REDIS_URL = os.getenv("REDIS_URL", "redis://redis:6379/0")

model: SentenceTransformer = None
redis_client: aioredis.Redis = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global model, redis_client
    model = SentenceTransformer(MODEL_NAME)
    actual_dimension = model.get_sentence_embedding_dimension()
    if actual_dimension != EXPECTED_EMBEDDING_DIMENSION:
        raise RuntimeError(
            f"Embedding model dimension mismatch: expected "
            f"{EXPECTED_EMBEDDING_DIMENSION}, got {actual_dimension}"
        )
    if not MODEL_VERSION:
        raise RuntimeError("MODEL_VERSION must not be empty")

    redis_client = aioredis.from_url(REDIS_URL, decode_responses=True)
    logger.info(
        "Embedding hub started: model=%s version=%s dimension=%s",
        MODEL_NAME,
        MODEL_VERSION,
        actual_dimension,
    )
    yield
    await redis_client.aclose()
    logger.info("Embedding hub stopped")


app = FastAPI(title="Embedding Hub Service", version="3.0.0", lifespan=lifespan)


async def require_internal_api_key(
    supplied_key: str | None = Header(default=None, alias="X-Internal-API-Key"),
):
    expected_key = os.getenv("EMBEDDING_INTERNAL_API_KEY", "").strip()

    if not expected_key:
        raise HTTPException(
            status_code=503,
            detail="Embedding internal authentication is not configured",
        )

    if (
        not isinstance(supplied_key, str)
        or not secrets.compare_digest(expected_key, supplied_key)
    ):
        raise HTTPException(status_code=401, detail="Invalid internal API key")




class TextInput(BaseModel):
    text: str


class BatchTextInput(BaseModel):
    texts: List[str]


class CompareVectorsInput(BaseModel):
    vector_a: List[float]
    vector_b: List[float]


@app.post("/embed", dependencies=[Depends(require_internal_api_key)])
async def get_embedding(data: TextInput):
    text = (data.text or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="متن ورودی نمی‌تواند خالی باشد")
    embedding: List[float] = model.encode(text).tolist()
    vector = np.asarray(embedding, dtype=np.float32)
    if (
        vector.ndim != 1
        or vector.size != EXPECTED_EMBEDDING_DIMENSION
        or not np.isfinite(vector).all()
    ):
        logger.error("Embedding model returned an invalid vector contract")
        raise HTTPException(
            status_code=503,
            detail="Embedding model returned an incompatible vector",
        )

    return {
        "embedding": embedding,
        "model_name": MODEL_NAME,
        "model_version": MODEL_VERSION,
        "dimension": int(vector.size),
    }


@app.post("/embed/batch", dependencies=[Depends(require_internal_api_key)])
async def get_batch_embeddings(data: BatchTextInput):
    if not data.texts:
        raise HTTPException(status_code=400, detail="لیست متون نمی‌تواند خالی باشد")
    cleaned = [t.strip() for t in data.texts if t.strip()]
    if not cleaned:
        raise HTTPException(status_code=400, detail="همه متون خالی هستند")
    embeddings: List[List[float]] = model.encode(cleaned).tolist()
    vectors = np.asarray(embeddings, dtype=np.float32)
    if (
        vectors.ndim != 2
        or vectors.shape[1] != EXPECTED_EMBEDDING_DIMENSION
        or not np.isfinite(vectors).all()
    ):
        logger.error("Embedding model returned an invalid batch vector contract")
        raise HTTPException(
            status_code=503,
            detail="Embedding model returned an incompatible vector batch",
        )

    return {
        "embeddings": embeddings,
        "model_name": MODEL_NAME,
        "model_version": MODEL_VERSION,
        "dimension": int(vectors.shape[1]),
    }


@app.post("/similarity", dependencies=[Depends(require_internal_api_key)])
async def compute_similarity(data: CompareVectorsInput):
    a = np.array(data.vector_a, dtype=np.float32)
    b = np.array(data.vector_b, dtype=np.float32)
    norm_a = np.linalg.norm(a)
    norm_b = np.linalg.norm(b)
    if norm_a == 0 or norm_b == 0:
        return {"similarity": 0.0}
    return {"similarity": float(np.dot(a, b) / (norm_a * norm_b))}


@app.get("/health")
async def health():
    redis_ok = False
    try:
        await redis_client.ping()
        redis_ok = True
    except Exception:
        pass
    return {
        "status": "healthy",
        "service": "embedding_hub",
        "model_loaded": model is not None,
        "redis": redis_ok,
    }
