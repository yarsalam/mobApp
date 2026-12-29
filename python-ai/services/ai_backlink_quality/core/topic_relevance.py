import logging
import os

import httpx

logger = logging.getLogger(__name__)
EMBEDDING_SERVICE_URL = os.getenv('EMBEDDING_SERVICE_URL', 'http://embedded_ai:8100')
_internal_embedding_key = os.getenv('EMBEDDING_INTERNAL_API_KEY', '').strip()
EMBEDDING_INTERNAL_HEADERS = {'X-Internal-API-Key': _internal_embedding_key} if _internal_embedding_key else {}


class TopicRelevance:
    """Topic similarity via the shared embedding service; provider failure is never a zero score."""

    async def compute_similarity(self, source_text: str, target_text: str) -> float:
        if not source_text.strip() or not target_text.strip():
            raise ValueError('source_text and target_text are required')
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                r_a = await client.post(f'{EMBEDDING_SERVICE_URL}/embed', json={'text': source_text}, headers=EMBEDDING_INTERNAL_HEADERS)
                r_b = await client.post(f'{EMBEDDING_SERVICE_URL}/embed', json={'text': target_text}, headers=EMBEDDING_INTERNAL_HEADERS)
                r_a.raise_for_status()
                r_b.raise_for_status()
                vector_a = r_a.json().get('embedding')
                vector_b = r_b.json().get('embedding')
                if not vector_a or not vector_b:
                    raise ValueError('embedding response is missing vectors')
                sim_resp = await client.post(
                    f'{EMBEDDING_SERVICE_URL}/similarity',
                    json={'vector_a': vector_a, 'vector_b': vector_b},
                    headers=EMBEDDING_INTERNAL_HEADERS,
                )
                sim_resp.raise_for_status()
                similarity = sim_resp.json().get('similarity')
                if not isinstance(similarity, (int, float)) or not 0 <= float(similarity) <= 1:
                    raise ValueError('embedding similarity response is invalid')
                return float(similarity)
        except Exception as exc:
            logger.error('Topic similarity unavailable: %s', exc)
            raise RuntimeError('topic_similarity_unavailable') from exc