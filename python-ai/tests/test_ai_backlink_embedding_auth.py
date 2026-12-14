import unittest
from unittest.mock import patch

from core.topic_relevance import TopicRelevance


class FakeResponse:
    def __init__(self, payload):
        self.payload = payload

    def raise_for_status(self):
        return None

    def json(self):
        return self.payload


class RecordingClient:
    def __init__(self):
        self.requests = []

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        return False

    async def post(self, url, *args, **kwargs):
        self.requests.append((url, kwargs))
        if url.endswith("/embed"):
            return FakeResponse({"embedding": [0.1, 0.2]})
        if url.endswith("/similarity"):
            return FakeResponse({"similarity": 0.75})
        raise AssertionError(f"Unexpected endpoint: {url}")


class BacklinkEmbeddingAuthTests(unittest.IsolatedAsyncioTestCase):
    async def test_all_embedding_requests_send_internal_auth_header(self):
        fake = RecordingClient()
        expected = {"X-Internal-API-Key": "test-embedding-key"}

        with patch("core.topic_relevance.EMBEDDING_INTERNAL_HEADERS", expected):
            with patch("core.topic_relevance.httpx.AsyncClient", return_value=fake):
                result = await TopicRelevance().compute_similarity("source", "target")

        self.assertEqual(result, 0.75)
        self.assertEqual(len(fake.requests), 3)
        for url, kwargs in fake.requests:
            with self.subTest(endpoint=url.rsplit("/", 1)[-1]):
                self.assertEqual(kwargs.get("headers"), expected)


if __name__ == "__main__":
    unittest.main()
