from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import httpx
from typing import List

from core.link_graph import TrustFlowCalculator
from core.topic_relevance import TopicRelevance, EMBEDDING_SERVICE_URL, EMBEDDING_INTERNAL_HEADERS

app = FastAPI(title="Backlink Quality Analyzer")
tf_calc = TrustFlowCalculator()
topic_rel = TopicRelevance()


class TrustFlowRequest(BaseModel):
    edges: List[List[str]]
    trusted_seeds: List[str] = []


class TopicalRequest(BaseModel):
    source_text: str
    target_text: str


@app.post("/trust-flow")
async def trust_flow(req: TrustFlowRequest):
    try:
        scores = tf_calc.compute_trust_flow(req.edges, req.trusted_seeds)
        return scores
    except Exception as exc:
        raise HTTPException(500, str(exc))


@app.post("/topic-similarity")
async def topic_similarity(req: TopicalRequest):
    if not req.source_text.strip() or not req.target_text.strip():
        raise HTTPException(status_code=422, detail='source_text and target_text are required')
    try:
        sim = await topic_rel.compute_similarity(req.source_text, req.target_text)
        return {"similarity": sim, "status": "ok"}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=503, detail="topic_similarity_unavailable") from exc


@app.get("/health")
async def health():
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            response = await client.get(f"{EMBEDDING_SERVICE_URL}/health", headers=EMBEDDING_INTERNAL_HEADERS)
            response.raise_for_status()
        return {"status": "healthy", "embedding_dependency": "healthy"}
    except Exception:
        raise HTTPException(status_code=503, detail="embedding_dependency_unavailable")
