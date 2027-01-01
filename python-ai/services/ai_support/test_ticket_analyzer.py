import unittest
from unittest.mock import patch

from core.ticket_analyzer import AISupportEngine


class TicketAnalyzerContractTests(unittest.TestCase):
    def setUp(self):
        self.engine = AISupportEngine()
        self.model_patch = patch("core.ticket_analyzer._SENTIMENT_MODEL", False)
        self.model_patch.start()

    def tearDown(self):
        self.model_patch.stop()

    def test_semantic_fields_remain_pending(self):
        result = self.engine.analyze_ticket({
            "content": "پرداخت انجام نمیشه و خطا میده",
            "userTier": "vip",
        })

        self.assertIsNone(result["suggested_category"])
        self.assertIsNone(result["suggested_priority"])
        self.assertIsNone(result["confidence_score"])
        self.assertEqual(result["confidence_method"], "llm_semantic_pending")
        self.assertIsNone(result["auto_response"])
        self.assertEqual(result["reply_mode"], "pending")
        self.assertIsNone(result["urgency_score"])
        self.assertIsNone(result["revenue_impact"])

    def test_transformer_sentiment_uses_model_score(self):
        with patch("core.ticket_analyzer._get_sentiment_model") as get_model:
            get_model.return_value = lambda _text: [
                {"label": "positive", "score": 0.91}
            ]
            result = self.engine.analyze_ticket({
                "content": "این سرویس عالی است"
            })

        self.assertEqual(result["sentiment"]["method"], "transformer")
        self.assertEqual(result["sentiment"]["confidence"], 0.91)

    def test_keyword_sentiment_uses_evidence_and_preserves_unknown(self):
        negative = self.engine._sentiment("برنامه خراب است و مشکل دارد")
        unknown = self.engine._sentiment("سلام")

        self.assertEqual(negative["label"], "negative")
        self.assertEqual(negative["score"], 0.6)
        self.assertEqual(negative["method"], "keyword_rules")
        self.assertIsNone(unknown["label"])
        self.assertIsNone(unknown["score"])
        self.assertIsNone(unknown["method"])


if __name__ == "__main__":
    unittest.main()
