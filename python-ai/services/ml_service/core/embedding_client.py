import os
import math
import httpx
import logging
from typing import List, Optional, Dict, Any

logger = logging.getLogger(__name__)


class EmbeddingClient:
    """کلاینت سرویس مرکزی Embedding با حفظ قراردادهای قبلی."""

    def __init__(self):
        self.embedding_service_url = os.getenv(
            "EMBEDDING_SERVICE_URL",
            "http://embedded_ai:8100"
        ).rstrip("/")
        self.timeout = 30.0
        self.expected_dimension = int(os.getenv("EMBEDDING_DIMENSION", "384"))
        internal_key = os.getenv("EMBEDDING_INTERNAL_API_KEY", "").strip()
        self.internal_headers = (
            {"X-Internal-API-Key": internal_key} if internal_key else {}
        )

    def _valid_vector(self, vector: Any) -> bool:
        return (
            isinstance(vector, list)
            and len(vector) == self.expected_dimension
            and all(
                isinstance(value, (int, float))
                and not isinstance(value, bool)
                and math.isfinite(float(value))
                for value in vector
            )
        )

    async def get_embedding_with_metadata(
        self, text: str
    ) -> Optional[Dict[str, Any]]:
        if not text or not text.strip():
            return None

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(
                    f"{self.embedding_service_url}/embed",
                    json={"text": text.strip()},
                    headers=self.internal_headers,
                )
                response.raise_for_status()
                data = response.json()

            if not isinstance(data, dict):
                raise ValueError("Embedding response must be an object")

            vector = data.get("embedding")
            model_name = data.get("model_name")
            model_version = data.get("model_version")
            dimension = data.get("dimension")

            if not self._valid_vector(vector):
                raise ValueError("Embedding vector dimension or values are invalid")
            if not isinstance(model_name, str) or not model_name.strip():
                raise ValueError("Embedding model_name is missing")
            if not isinstance(model_version, str) or not model_version.strip():
                raise ValueError("Embedding model_version is missing")
            if (
                not isinstance(dimension, int)
                or isinstance(dimension, bool)
                or dimension != len(vector)
            ):
                raise ValueError("Embedding dimension metadata is invalid")

            return {
                "embedding": vector,
                "model_name": model_name,
                "model_version": model_version,
                "dimension": dimension,
            }
        except Exception as exc:
            logger.error("Embedding request or contract validation failed: %s", type(exc).__name__)
            return None

    async def get_embedding(self, text: str) -> Optional[List[float]]:
        """قرارداد سازگار قبلی: فقط بردار."""
        result = await self.get_embedding_with_metadata(text)
        return result["embedding"] if result else None

    async def get_batch_embeddings(self, texts: List[str]) -> List[List[float]]:
        if not texts:
            return []

        cleaned_texts = [item.strip() for item in texts if item and item.strip()]
        if not cleaned_texts:
            return []

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(
                    f"{self.embedding_service_url}/embed/batch",
                    json={"texts": cleaned_texts},
                    headers=self.internal_headers,
                )
                response.raise_for_status()
                data = response.json()

            if not isinstance(data, dict):
                raise ValueError("Batch embedding response must be an object")

            vectors = data.get("embeddings")
            if (
                not isinstance(vectors, list)
                or len(vectors) != len(cleaned_texts)
                or not all(self._valid_vector(vector) for vector in vectors)
            ):
                raise ValueError("Batch embedding vectors are invalid")

            model_name = data.get("model_name")
            model_version = data.get("model_version")
            dimension = data.get("dimension")

            if not isinstance(model_name, str) or not model_name.strip():
                raise ValueError("Batch embedding model_name is missing")
            if not isinstance(model_version, str) or not model_version.strip():
                raise ValueError("Batch embedding model_version is missing")
            if (
                not isinstance(dimension, int)
                or isinstance(dimension, bool)
                or dimension != self.expected_dimension
            ):
                raise ValueError("Batch embedding dimension metadata is invalid")

            return vectors
        except Exception as exc:
            logger.error(
                "Batch embedding request or contract validation failed: %s",
                type(exc).__name__,
            )
            return []

    async def compute_similarity(self, vec_a: List[float], vec_b: List[float]) -> float:
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(
                    f"{self.embedding_service_url}/similarity",
                    json={"vector_a": vec_a, "vector_b": vec_b},
                    headers=self.internal_headers,
                )
                response.raise_for_status()
                result = response.json()["similarity"]
                if (
                    isinstance(result, bool)
                    or not isinstance(result, (int, float))
                    or not math.isfinite(float(result))
                ):
                    raise ValueError("Similarity response is invalid")
                return float(result)
        except Exception as exc:
            logger.error("Similarity request failed: %s", type(exc).__name__)
            return 0.0
