import pytest
import httpx

from core.topic_relevance import TopicRelevance
from core.link_graph import TrustFlowCalculator


class FailingEmbeddingClient:
    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        return False

    async def post(self, *args, **kwargs):
        raise httpx.ConnectError("embedding service unavailable")


@pytest.mark.asyncio
async def test_topic_similarity_provider_failure_is_not_zero(monkeypatch):
    monkeypatch.setattr("core.topic_relevance.httpx.AsyncClient", lambda **kwargs: FailingEmbeddingClient())
    with pytest.raises(RuntimeError, match="topic_similarity_unavailable"):
        await TopicRelevance().compute_similarity("source", "target")


@pytest.mark.asyncio
async def test_topic_similarity_rejects_empty_text():
    with pytest.raises(ValueError, match="required"):
        await TopicRelevance().compute_similarity("", "target")


def test_pagerank_non_convergence_is_not_replaced_with_uniform_scores(monkeypatch):
    import networkx as nx

    def fail(*args, **kwargs):
        raise nx.PowerIterationFailedConvergence(100)

    monkeypatch.setattr("core.link_graph.nx.pagerank", fail)
    with pytest.raises(RuntimeError, match="trust_flow_not_converged"):
        TrustFlowCalculator().compute_trust_flow([["a.example", "b.example"]])
