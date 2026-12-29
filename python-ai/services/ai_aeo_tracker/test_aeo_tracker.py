import unittest

from core.aeo_tracker import AEOVisibilityTracker


class FailingProvider:
    name = "test-provider"

    async def ask(self, _prompt):
        raise RuntimeError("provider unavailable")


class AEOFailureClassificationTests(unittest.IsolatedAsyncioTestCase):
    async def test_provider_failure_is_not_recorded_as_no_mention(self):
        tracker = AEOVisibilityTracker(provider=FailingProvider(), redis_client=None)

        result = await tracker._call_with_retry(
            "Yarsalam", "prompt", "prompt", attempts=1
        )

        self.assertEqual(result["status"], "error")
        self.assertIsNone(result["mentioned"])

    def test_failed_checks_are_excluded_from_mention_rate(self):
        summary = AEOVisibilityTracker.summarize_results(
            [
                {"status": "ok", "mentioned": False},
                {"status": "error", "mentioned": None},
                {"mentioned": False, "error": "legacy cached provider failure"},
            ]
        )

        self.assertTrue(summary["data_available"])
        self.assertEqual(summary["checked_count"], 1)
        self.assertEqual(summary["failed_count"], 2)
        self.assertEqual(summary["mention_rate"], 0.0)

    def test_all_failed_checks_return_unavailable_not_zero(self):
        summary = AEOVisibilityTracker.summarize_results(
            [{"status": "error", "mentioned": None}]
        )

        self.assertFalse(summary["data_available"])
        self.assertEqual(summary["checked_count"], 0)
        self.assertEqual(summary["failed_count"], 1)
        self.assertIsNone(summary["mention_rate"])


if __name__ == "__main__":
    unittest.main()
