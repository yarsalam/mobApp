import sys
import unittest
from pathlib import Path
from unittest.mock import patch

SERVICE_ROOT = Path(__file__).resolve().parents[1] / "services" / "ml_service"
sys.path.insert(0, str(SERVICE_ROOT))

from core.embedding_client import EmbeddingClient


class FakeResponse:
    def __init__(self, payload):
        self.payload = payload

    def raise_for_status(self):
        return None

    def json(self):
        return self.payload


class FakeAsyncClient:
    def __init__(self, payload):
        self.payload = payload
        self.request = None

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        return False

    async def post(self, url, **kwargs):
        self.request = (url, kwargs)
        return FakeResponse(self.payload)


class EmbeddingClientContractTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.env_patch = patch.dict(
            "os.environ",
            {"EMBEDDING_INTERNAL_API_KEY": "test-embedding-key"},
        )
        self.env_patch.start()
        self.addCleanup(self.env_patch.stop)
        self.client = EmbeddingClient()
        self.vector = [0.1] * 384
        self.valid_payload = {
            "embeddings": [self.vector],
            "model_name": "minilm-local",
            "model_version": "minilm-local-v1",
            "dimension": 384,
        }

    async def _run_batch(self, payload):
        fake = FakeAsyncClient(payload)
        with patch("core.embedding_client.httpx.AsyncClient", return_value=fake):
            result = await self.client.get_batch_embeddings(["  sample text  "])
        return result, fake

    async def test_valid_batch_preserves_legacy_vector_list_contract(self):
        result, fake = await self._run_batch(self.valid_payload)

        self.assertEqual(result, [self.vector])
        self.assertEqual(fake.request[1]["json"], {"texts": ["sample text"]})
        self.assertEqual(
            fake.request[1]["headers"],
            {"X-Internal-API-Key": "test-embedding-key"},
        )

    async def test_single_embedding_sends_internal_auth_header(self):
        payload = {
            "embedding": self.vector,
            "model_name": "minilm-local",
            "model_version": "minilm-local-v1",
            "dimension": 384,
        }
        fake = FakeAsyncClient(payload)

        with patch("core.embedding_client.httpx.AsyncClient", return_value=fake):
            result = await self.client.get_embedding_with_metadata("  sample text  ")

        self.assertEqual(result["embedding"], self.vector)
        self.assertEqual(result["model_version"], "minilm-local-v1")
        self.assertEqual(fake.request[1]["json"], {"text": "sample text"})
        self.assertEqual(
            fake.request[1]["headers"],
            {"X-Internal-API-Key": "test-embedding-key"},
        )

    async def test_similarity_sends_internal_auth_header(self):
        fake = FakeAsyncClient({"similarity": 0.75})

        with patch("core.embedding_client.httpx.AsyncClient", return_value=fake):
            result = await self.client.compute_similarity(self.vector, self.vector)

        self.assertEqual(result, 0.75)
        self.assertEqual(
            fake.request[1]["headers"],
            {"X-Internal-API-Key": "test-embedding-key"},
        )

    async def test_batch_rejects_missing_model_name(self):
        payload = dict(self.valid_payload)
        payload.pop("model_name")

        result, _ = await self._run_batch(payload)

        self.assertEqual(result, [])

    async def test_batch_rejects_missing_model_version(self):
        payload = dict(self.valid_payload)
        payload.pop("model_version")

        result, _ = await self._run_batch(payload)

        self.assertEqual(result, [])

    async def test_batch_rejects_blank_model_metadata(self):
        payload = dict(self.valid_payload, model_name=" ", model_version="")

        result, _ = await self._run_batch(payload)

        self.assertEqual(result, [])

    async def test_batch_rejects_wrong_dimension_metadata(self):
        payload = dict(self.valid_payload, dimension=768)

        result, _ = await self._run_batch(payload)

        self.assertEqual(result, [])

    async def test_batch_rejects_boolean_dimension(self):
        payload = dict(self.valid_payload, dimension=True)

        result, _ = await self._run_batch(payload)

        self.assertEqual(result, [])

    async def test_batch_rejects_wrong_vector_count(self):
        payload = dict(self.valid_payload, embeddings=[])

        result, _ = await self._run_batch(payload)

        self.assertEqual(result, [])

    async def test_batch_rejects_non_finite_vector_values(self):
        payload = dict(self.valid_payload, embeddings=[[float("nan")] * 384])

        result, _ = await self._run_batch(payload)

        self.assertEqual(result, [])


if __name__ == "__main__":
    unittest.main()
