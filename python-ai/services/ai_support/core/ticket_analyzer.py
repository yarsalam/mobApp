import logging
import re
from typing import Dict, List

logger = logging.getLogger(__name__)

_SENTIMENT_MODEL = None

# مدل HooshvareLab/bert-fa-base-uncased-sentiment-snappfood لیبل‌های خاص خودش رو
# برمی‌گردونه (نه لزوماً LABEL_0/1/2 عمومی). به‌جای فرض کورکورانه، چند حالت
# محتمل رو پوشش می‌دیم و اگه هیچ‌کدوم مچ نشد، صریح warning می‌زنیم به‌جای
# این‌که بی‌صدا روی 'neutral' بیفته.
_LABEL_MAP = {
    # حالت generic (بعضی مدل‌های HF)
    "label_0": "negative",
    "label_1": "neutral",
    "label_2": "positive",
    # حالت‌های محتمل مدل snappfood (بر اساس دیتاست نظرات، دو کلاسه یا سه‌کلاسه)
    "sad": "negative",
    "happy": "positive",
    "negative": "negative",
    "positive": "positive",
    "neutral": "neutral",
}


def _get_sentiment_model():
    global _SENTIMENT_MODEL
    if _SENTIMENT_MODEL is None:
        try:
            from transformers import pipeline

            _SENTIMENT_MODEL = pipeline(
                "sentiment-analysis",
                model="/app/models",
            )
            logger.info("Farsi sentiment model loaded")
        except Exception as exc:
            logger.warning("Could not load Farsi sentiment model: %s", exc)
            _SENTIMENT_MODEL = False
    return _SENTIMENT_MODEL if _SENTIMENT_MODEL else None


class AISupportEngine:
    def __init__(self):
        self.learning_rate: float = 0.01
        self._unknown_labels_seen: set = set()

    # ── public API ─────────────────────────────────────────────────────────────

    def analyze_ticket(self, ticket_data: Dict) -> Dict:
        """Return model-independent signals; semantic classification is owned by Nest LLM."""
        content: str = ticket_data.get("content", "")
        sentiment = self._sentiment(content)
        keywords = self._keywords(content)

        return {
            "suggested_category": None,
            "suggested_priority": None,
            "confidence_score": None,
            "confidence_method": "llm_semantic_pending",
            "sentiment": sentiment,
            "keywords": keywords,
            "similar_tickets": [],
            "estimated_resolution_hours": None,
            "auto_response": None,
            "reply_mode": "pending",
            "reply_provider": None,
            "reply_model_version": None,
            "reply_reason": "awaiting_backend_llm",
            "urgency_score": None,
            "revenue_impact": None,
            "seo_signals": self._seo_signals(content, keywords),
        }

    def learn_from_feedback(self, ticket_id: int, feedback_data: Dict) -> Dict:
        logger.info("Learning from ticket %d", ticket_id)
        self.learning_rate *= 0.99
        return {"status": "learned"}

    # ── private helpers ────────────────────────────────────────────────────────

    def _sentiment    def _sentiment(self, content: str) -> Dict:
        model = _get_sentiment_model()
        if model:
            try:
                res = model(content[:512])[0]
                raw_label = str(res["label"]).strip().lower()
                mapped = _LABEL_MAP.get(raw_label)

                if mapped is None:
                    # قبلاً اینجا بی‌صدا 'neutral' برمی‌گشت. حالا صریح لاگ می‌زنیم
                    # تا اگه مدل لیبل ناشناخته‌ای داد، متوجه بشیم که _LABEL_MAP
                    # باید آپدیت بشه، نه اینکه فکر کنیم sentiment درست کار می‌کنه.
                    if raw_label not in self._unknown_labels_seen:
                        self._unknown_labels_seen.add(raw_label)
                        logger.warning(
                            "Unknown sentiment label from model: '%s' — "
                            "falling back to keyword-based sentiment. "
                            "بررسی کن و به _LABEL_MAP اضافه کن.",
                            raw_label,
                        )
                    return self._keyword_sentiment(content)

                return {
                    "label": mapped,
                    "score": round(res["score"], 3),
                    "confidence": round(float(res["score"]), 3),
                    "method": "transformer_model",
                    "emotions": self._detect_emotions(content),
                }
            except Exception as exc:
                logger.warning("Sentiment model failed: %s", exc)

        return self._keyword_sentiment(content)

    @staticmethod
    def _keyword_sentiment(content: str) -> Dict:
        neg = ["بد", "خراب", "مشکل", "ناراضی", "کرش"]
        pos = ["عالی", "ممنون", "خوب", "راضی"]
        text = content.lower()
        neg_count = sum(1 for word in neg if word in text)
        pos_count = sum(1 for word in pos if word in text)

        if neg_count > pos_count:
            label, score = "negative", min(1.0, neg_count * 0.3)
        elif pos_count > neg_count:
            label, score = "positive", min(1.0, pos_count * 0.3)
        elif neg_count or pos_count:
            label, score = "neutral", 0.5
        else:
            return {
                "label": None,
                "score": None,
                "confidence": None,
                "method": None,
                "emotions": [],
            }

        return {
            "label": label,
            "score": score,
            "confidence": 0.35,
            "method": "keyword_rules",
            "emotions": AISupportEngine._detect_emotions(content),
        }

    @staticmethod
    def _detect_emotions(content: str) -> List[str]:
        emotion_map = {
            "angry": ["عصبی", "خشم", "اعصاب"],
            "frustrated": ["کلافه", "خسته", "دیگه"],
            "happy": ["خوشحال", "عالی", "ممنون"],
            "confused": ["متوجه", "نمیدونم", "گیج"],
        }
        text = content.lower()
        return [e for e, kws in emotion_map.items() if any(kw in text for kw in kws)]

    @staticmethod
    def _keywords(content: str) -> List[str]:
        tokens = re.findall(r"\b\w{3,}\b", content)
        stop = {"که", "این", "آن", "با", "از", "در", "به", "و", "یا", "را", "هم"}
        seen, result = set(), []
        for t in tokens:
            if t not in stop and t not in seen and not t.isdigit():
                seen.add(t)
                result.append(t)
        return result[:10]

    @staticmethod
    def _urgency(sentiment: Dict, priority: str, ticket_data: Dict) -> float:
        score = {"urgent": 40, "high": 30, "medium": 15, "low": 5}.get(
            priority, 0
        )
        sentiment_score = sentiment.get("score")
        if (
            sentiment.get("label") == "negative"
            and isinstance(sentiment_score, (int, float))
        ):
            score += 20 * max(0.0, min(1.0, sentiment_score))
        if ticket_data.get("userTier") == "vip":
            score += 15
        if (ticket_data.get("totalPurchases") or 0) > 5:
            score += 10
        return round(min(100.0, score), 1)

    @staticmethod
    def _seo_signals(content: str, keywords: List[str]) -> Dict:
        ideas = []
        if any(k in content.lower() for k in ["چطور", "آموزش", "نحوه"]):
            ideas.append(
                {
                    "title": f"آموزش حل مشکل {keywords[0] if keywords else 'رایج'}",
                    "type": "tutorial",
                }
            )
        if any(k in content.lower() for k in ["کاش", "اضافه"]):
            ideas.append({"title": "ویژگی‌های جدید در راهند!", "type": "announcement"})
        return {"content_opportunities": ideas[:3], "keywords": keywords[:5]}
