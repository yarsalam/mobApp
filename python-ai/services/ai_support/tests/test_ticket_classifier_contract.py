import unittest
from unittest.mock import patch

from services.ai_support.core.ticket_analyzer import AISupportEngine


class TicketClassifierContractTests(unittest.TestCase):
    def setUp(self):
        self.engine = AISupportEngine()

    def test_python_analyzer_does_not_fabricate_category_priority_or_reply(self):
        result = self.engine.analyze_ticket({
            "content": "برنامه باز نمی‌شود و کاربر راهنمایی می‌خواهد",
        })

        self.assertIsNone(result["suggested_category"])
        self.assertIsNone(result["suggested_priority"])
        self.assertIsNone(result["confidence_score"])
        self.assertEqual(result["confidence_method"], "llm_semantic_pending")
        self.assertIsNone(result["auto_response"])
        self.assertEqual(result["reply_mode"], "pending")

    def test_missing_sentiment_evidence_stays_null(self):
        with patch(
            "services.ai_support.core.ticket_analyzer._get_sentiment_model",
            return_value=None,
        ):
            result = self.engine._sentiment("لطفاً راهنمایی کنید")

        self.assertIsNone(result["label"])
        self.assertIsNone(result["score"])
        self.assertIsNone(result["method"])

    def test_urgency_handles_missing_sentiment_score(self):
        result = self.engine._urgency(
            {"label": "negative", "score": None},
            "medium",
            {},
        )

        self.assertEqual(result, 15.0)


if __name__ == "__main__":
    unittest.main()
