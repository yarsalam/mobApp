import unittest
from unittest.mock import patch

from services.ai_support.core.ticket_analyzer import AISupportEngine


class TicketSentimentTests(unittest.TestCase):
    def setUp(self):
        self.engine = AISupportEngine()

    def test_sentiment_is_null_without_evidence(self):
        with patch(
            "services.ai_support.core.ticket_analyzer._get_sentiment_model",
            return_value=None,
        ):
            result = self.engine._sentiment("لطفاً راهنمایی کنید")

        self.assertIsNone(result["label"])
        self.assertIsNone(result["score"])
        self.assertIsNone(result["method"])

    def test_negative_sentiment_uses_keyword_evidence(self):
        with patch(
            "services.ai_support.core.ticket_analyzer._get_sentiment_model",
            return_value=None,
        ):
            result = self.engine._sentiment("برنامه خراب است و مشکل دارد")

        self.assertEqual(result["label"], "negative")
        self.assertEqual(result["score"], 0.6)
        self.assertEqual(result["method"], "keyword_rules")

    def test_analysis_preserves_missing_sentiment(self):
        with patch(
            "services.ai_support.core.ticket_analyzer._get_sentiment_model",
            return_value=None,
        ):
            result = self.engine.analyze_ticket({
                "content": "لطفاً راهنمایی کنید",
            })

        self.assertIsNone(result["sentiment"]["label"])
        self.assertIsNone(result["sentiment"]["score"])
        self.assertIsNone(result["sentiment"]["method"])


if __name__ == "__main__":
    unittest.main()
