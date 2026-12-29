import json
import unittest
from unittest.mock import MagicMock, patch

from core.ticket_analyzer import AISupportEngine


class TicketAnalyzerConfidenceTests(unittest.TestCase):
    def setUp(self):
        self.engine = AISupportEngine()
        self.model_patch = patch("core.ticket_analyzer._SENTIMENT_MODEL", False)
        self.model_patch.start()

    def tearDown(self):
        self.model_patch.stop()

    def test_confidence_is_derived_from_rule_evidence(self):
        detailed = self.engine.analyze_ticket(
            {"content": "پرداخت انجام نمیشه و خطا میده", "userTier": "vip"}
        )
        empty = self.engine.analyze_ticket({"content": ""})

        self.assertGreater(detailed["confidence_score"], empty["confidence_score"])
        self.assertNotEqual(detailed["confidence_score"], 0.85)
        self.assertEqual(detailed["confidence_method"], "weighted_rule_evidence_v1")
        self.assertEqual(detailed["sentiment"]["method"], "keyword_heuristic")

    def test_confidence_is_bounded_for_empty_and_unknown_content(self):
        result = self.engine.analyze_ticket({"content": "سلام"})
        self.assertGreaterEqual(result["confidence_score"], 0.0)
        self.assertLessEqual(result["confidence_score"], 1.0)

    def test_sensitive_payment_ticket_is_always_escalated(self):
        result = self.engine.analyze_ticket(
            {"content": "پرداخت ناموفق بوده و پول از حسابم کسر شده"}
        )
        self.assertEqual(result["reply_mode"], "human")
        self.assertIsNone(result["auto_response"])
        self.assertEqual(result["reply_reason"], "sensitive_or_human_review")

    def test_subscription_charge_and_refund_request_is_classified_as_billing(self):
        result = self.engine.analyze_ticket(
            {
                "content": (
                    "هزینه اشتراک از حساب بانکی من کسر شده اما اشتراک فعال نشده است. "
                    "لطفاً پول من را برگردانید."
                )
            }
        )
        self.assertEqual(result["suggested_category"], "billing")
        self.assertEqual(result["reply_mode"], "human")
        self.assertIsNone(result["auto_response"])
        self.assertEqual(result["reply_reason"], "sensitive_or_human_review")

    def test_missing_llm_provider_does_not_send_a_template_as_an_ai_reply(self):
        with patch.dict("os.environ", {}, clear=True):
            result = self.engine.analyze_ticket(
                {"content": "برنامه هنگام باز شدن کرش می‌کند و خطا می‌دهد"}
            )
        self.assertEqual(result["reply_mode"], "human")
        self.assertIsNone(result["auto_response"])
        self.assertEqual(result["reply_reason"], "no_llm_provider_available")

    def test_unknown_topic_can_be_classified_and_answered_by_llm(self):
        llm_result = {
            "category": "other",
            "priority": "medium",
            "can_auto_reply": True,
            "reply": "برای دریافت راهنمایی، لطفاً از بخش مربوطه وارد تنظیمات شوید.",
        }
        response = MagicMock()
        response.__enter__.return_value.read.return_value = json.dumps(
            {
                "result": {
                    "response": llm_result,
                    "choices": [{"message": {"content": json.dumps(llm_result, ensure_ascii=False)}}],
                }
            }
        ).encode("utf-8")

        with patch.dict(
            "os.environ",
            {"CLOUDFLARE_ACCOUNT_ID": "test-account", "CLOUDFLARE_API_TOKEN": "test-token"},
            clear=True,
        ), patch("core.ticket_analyzer.urllib.request.urlopen", return_value=response):
            result = self.engine.analyze_ticket(
                {"content": "چطور می‌توانم چیدمان بخش علاقه‌مندی‌ها را تغییر بدهم؟"}
            )

        self.assertEqual(result["suggested_category"], "other")
        self.assertEqual(result["confidence_method"], "llm_category_rule_evidence_v1")
        self.assertEqual(result["reply_mode"], "auto")
        self.assertEqual(result["auto_response"], llm_result["reply"])

    def test_llm_can_escalate_sensitive_topic_not_recognized_by_keywords(self):
        llm_result = {
            "category": "billing",
            "priority": "urgent",
            "can_auto_reply": False,
            "reply": "",
        }
        response = MagicMock()
        response.__enter__.return_value.read.return_value = json.dumps(
            {"result": {"response": json.dumps(llm_result, ensure_ascii=False)}}
        ).encode("utf-8")

        with patch.dict(
            "os.environ",
            {"CLOUDFLARE_ACCOUNT_ID": "test-account", "CLOUDFLARE_API_TOKEN": "test-token"},
            clear=True,
        ), patch("core.ticket_analyzer.urllib.request.urlopen", return_value=response):
            result = self.engine.analyze_ticket(
                {"content": "صورتحساب من با چیزی که سفارش داده‌ام مطابقت ندارد"}
            )

        self.assertEqual(result["suggested_category"], "billing")
        self.assertEqual(result["suggested_priority"], "urgent")
        self.assertEqual(result["reply_mode"], "human")
        self.assertIsNone(result["auto_response"])
        self.assertEqual(result["reply_reason"], "model_escalation_required")

    def test_transformer_confidence_uses_model_score(self):
        with patch("core.ticket_analyzer._get_sentiment_model") as get_model:
            get_model.return_value = lambda _text: [{"label": "positive", "score": 0.91}]
            result = self.engine.analyze_ticket({"content": "این سرویس عالی است"})
        self.assertEqual(result["sentiment"]["method"], "transformer")
        self.assertEqual(result["sentiment"]["confidence"], 0.91)


if __name__ == "__main__":
    unittest.main()
