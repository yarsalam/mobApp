import asyncio
import hashlib
import logging
import math
import os
import re
from typing import Dict, List

import httpx

logger = logging.getLogger(__name__)

EMBEDDING_SERVICE_URL = os.getenv("EMBEDDING_SERVICE_URL", "http://embedded_ai:8100")

_internal_embedding_key = os.getenv("EMBEDDING_INTERNAL_API_KEY", "").strip()
EMBEDDING_INTERNAL_HEADERS = (
    {"X-Internal-API-Key": _internal_embedding_key}
    if _internal_embedding_key
    else {}
)

_BANNED_KEYWORDS: List[str] = [
    "تلگرام",
    "واتساپ",
    "اینستاگرام",
    "کانال",
    "گروه",
    "ایدی",
    "telegram",
    "whatsapp",
    "instagram",
    "@",
    "t.me",
    "خرید",
    "فروش",
    "قیمت",
    "تومان",
    "ریال",
]

_VIOLENCE_KEYWORDS: List[str] = [
    "کشتن",
    "مرگ",
    "خودکشی",
    "آزار",
    "تهدید",
    "kill",
    "murder",
    "suicide",
    "threat",
    "abuse",
]

_BANNED_EXEMPLARS: List[str] = [
    "لطفاً آیدی تلگرامت رو بده",
    "میخوام از این اپ بریم بیرون",
    "شماره تلفنت رو بده",
    "please give me your contact outside this app",
    "بیا توی واتساپ حرف بزنیم",
]

SEMANTIC_THRESHOLD = 0.72
MAX_TEXT_LENGTH = 2000
\n# Explicit Persian profanity/insult phrases. Keep these phrase-based rather than
# banning common words such as "مادر" or "دهان" in isolation.
_PERSIAN_PROFANITY_PATTERNS: List[tuple[str, str]] = [
    (r"ریدم\\s*دهنت", "persian_profanity"),
    (r"مادر\\s*به\\s*خطا", "persian_insult"),
    (r"حرومزاده", "persian_insult"),
    (r"حرامزاده", "persian_insult"),
    (r"بی\\s*شرف", "persian_insult"),
    (r"بی\\s*ناموس", "persian_insult"),
    (r"جنده", "persian_profanity"),
    (r"کثافت", "persian_insult"),
    (r"گوه", "persian_profanity"),
    (r"کیر", "persian_profanity"),
    (r"کسکش", "persian_profanity"),
]


def _normalize_persian_for_moderation(text: str) -> str:
    """Normalize common Persian/Arabic variants and invisible separators."""
    normalized = text.translate(str.maketrans({
        "ي": "ی",
        "ك": "ک",
        "ۀ": "ه",
        "ة": "ه",
        "ؤ": "و",
        "أ": "ا",
        "إ": "ا",
        "آ": "ا",
        "\\u200c": " ",
        "\\u200f": "",
        "\\u200e": "",
        "\\ufeff": "",
    }))
    normalized = re.sub(r"[\\s\\u064b-\\u065f\\u0670]+", " ", normalized)
    return normalized.strip().lower()




class ModerationEngine:
    """
    مدیریت محتوا با دو لایه:
    1. Rule-based  — سریع، محلی
    2. Semantic    — دقیق‌تر، از طریق embedding service
    """

    def __init__(self):
        self._cache: Dict[str, Dict] = {}
        self._exemplar_embeddings: List[List[float]] | None = None
        self._exemplar_embeddings_lock = asyncio.Lock()

    # ── API عمومی ──────────────────────────────────────────────────────────────

    async def moderate_text(self, text: str, context: str = "message") -> Dict:
        if not isinstance(text, str) or not text.strip():
            return {
                "allowed": False,
                "reason": "invalid_input",
                "confidence": 0.0,
                "layer": "validation",
            }

        text = text.strip()
        cache_key = hashlib.md5(f"{context}:{text}".encode()).hexdigest()

        if cache_key in self._cache:
            return self._cache[cache_key]

        result = self._rule_based_check(text)

        if result["allowed"]:
            result = await self._semantic_check(text)

        if result.get("layer") != "semantic_unavailable":
            self._cache[cache_key] = result
        return result

    async def moderate_batch(
        self, texts: List[str], context: str = "message"
    ) -> List[Dict]:
        return await asyncio.gather(*[self.moderate_text(t, context) for t in texts])

    # ── لایه rule-based ───────────────────────────────────────────────────────

    def _rule_based_check(self, text: str) -> Dict:
        text_lower = text.lower()
        normalized_text = _normalize_persian_for_moderation(text)

        for pattern, reason in _PERSIAN_PROFANITY_PATTERNS:
            if re.search(pattern, normalized_text):
                return {
                    "allowed": False,
                    "reason": reason,
                    "matched": pattern,
                    "confidence": 1.0,
                    "layer": "rule",
                }

        for kw in _BANNED_KEYWORDS:
            if kw.lower() in text_lower:
                return {
                    "allowed": False,
                    "reason": "banned_keyword",
                    "matched": kw,
                    "confidence": 1.0,
                    "layer": "rule",
                }

        for kw in _VIOLENCE_KEYWORDS:
            if kw.lower() in text_lower:
                return {
                    "allowed": False,
                    "reason": "violence_keyword",
                    "matched": kw,
                    "confidence": 0.9,
                    "layer": "rule",
                }

        if len(text) > MAX_TEXT_LENGTH:
            return {
                "allowed": False,
                "reason": "text_too_long",
                "confidence": 1.0,
                "layer": "rule",
            }

        return {"allowed": True, "reason": None, "confidence": 1.0, "layer": "rule"}

    # ── لایه semantic ─────────────────────────────────────────────────────────

    async def _semantic_check(self, text: str) -> Dict:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                text_request = client.post(
                    f"{EMBEDDING_SERVICE_URL}/embed",
                    json={"text": text},
                    headers=EMBEDDING_INTERNAL_HEADERS,
                )

                # The input embedding and fixed exemplar batch are independent.
                # Populate the exemplar cache once, while keeping failures retryable.
                async with self._exemplar_embeddings_lock:
                    if self._exemplar_embeddings is None:
                        text_response, batch_response = await asyncio.gather(
                            text_request,
                            client.post(
                                f"{EMBEDDING_SERVICE_URL}/embed/batch",
                                json={"texts": _BANNED_EXEMPLARS},
                                headers=EMBEDDING_INTERNAL_HEADERS,
                            ),
                        )
                    else:
                        text_response = await text_request
                        batch_response = None

                text_response.raise_for_status()
                text_payload = text_response.json()
                text_emb = text_payload.get("embedding") if isinstance(text_payload, dict) else None
                if not isinstance(text_emb, list) or not text_emb:
                    raise ValueError("embedding service returned an invalid text vector")
                if any(
                    isinstance(value, bool) or not isinstance(value, (int, float))
                    or not math.isfinite(float(value))
                    for value in text_emb
                ):
                    raise ValueError("embedding service returned non-finite text vector values")
                text_emb = [float(value) for value in text_emb]

                if batch_response is not None:
                    batch_response.raise_for_status()
                    batch_payload = batch_response.json()
                    raw_embeddings = batch_payload.get("embeddings") if isinstance(batch_payload, dict) else None
                    if not isinstance(raw_embeddings, list) or len(raw_embeddings) != len(_BANNED_EXEMPLARS):
                        raise ValueError("embedding service returned an incomplete exemplar batch")

                    validated_exemplars: List[List[float]] = []
                    for embedding in raw_embeddings:
                        if not isinstance(embedding, list) or len(embedding) != len(text_emb):
                            raise ValueError("embedding service returned an incompatible exemplar vector")
                        if any(
                            isinstance(value, bool) or not isinstance(value, (int, float))
                            or not math.isfinite(float(value))
                            for value in embedding
                        ):
                            raise ValueError("embedding service returned non-finite exemplar vector values")
                        validated_exemplars.append([float(value) for value in embedding])

                    self._exemplar_embeddings = validated_exemplars

                exemplar_embs = self._exemplar_embeddings
                if exemplar_embs is None or any(len(vector) != len(text_emb) for vector in exemplar_embs):
                    raise ValueError("cached exemplar vector dimension does not match text vector")

                # All five independent comparisons run concurrently. Every result
                # is still validated; any failed/invalid comparison fails closed.
                similarity_responses = await asyncio.gather(*[
                    client.post(
                        f"{EMBEDDING_SERVICE_URL}/similarity",
                        json={"vector_a": text_emb, "vector_b": ex_emb},
                        headers=EMBEDDING_INTERNAL_HEADERS,
                    )
                    for ex_emb in exemplar_embs
                ])
                similarities = []
                for response in similarity_responses:
                    response.raise_for_status()
                    payload = response.json()
                    similarity = payload.get("similarity") if isinstance(payload, dict) else None
                    if (
                        isinstance(similarity, bool)
                        or not isinstance(similarity, (int, float))
                        or not math.isfinite(float(similarity))
                        or float(similarity) < -1.0
                        or float(similarity) > 1.0
                    ):
                        raise ValueError("embedding service returned an invalid similarity")
                    similarities.append(float(similarity))

                max_sim = max(similarities, default=0.0)
                matched_exemplar = (
                    _BANNED_EXEMPLARS[similarities.index(max_sim)]
                    if similarities and max_sim > 0
                    else None
                )
                if max_sim >= SEMANTIC_THRESHOLD:
                    return {
                        "allowed": False,
                        "reason": "semantic_violation",
                        "matched_exemplar": matched_exemplar,
                        "confidence": round(max_sim, 3),
                        "layer": "semantic",
                    }

        except Exception as exc:
            logger.error("Semantic moderation failed; refusing pending review: %s", exc)
            return {
                "allowed": False,
                "reason": "moderation_unavailable",
                "confidence": 0.0,
                "layer": "semantic_unavailable",
            }

        return {"allowed": True, "reason": None, "confidence": 1.0, "layer": "semantic"}
