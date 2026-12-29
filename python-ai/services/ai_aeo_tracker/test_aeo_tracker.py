import asyncio
import unittest
from unittest.mock import patch

from fastapi import HTTPException
import app as aeo_app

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



class FakeRedis:
    def __init__(self, value=None, error=None):
        self.value = value
        self.error = error

    def get(self, _key):
        if self.error:
            raise self.error
        return self.value


class AEOHistoryAvailabilityTests(unittest.TestCase):
    def test_missing_snapshot_is_successful_empty_history(self):
        tracker = AEOVisibilityTracker(
            provider=FailingProvider(), redis_client=FakeRedis()
        )
        self.assertEqual(tracker.get_history("Yarsalam"), [])

    def test_redis_unavailable_is_not_misreported_as_empty_history(self):
        tracker = AEOVisibilityTracker(
            provider=FailingProvider(), redis_client=FakeRedis()
        )
        tracker._redis = None
        self.assertIsNone(tracker.get_history("Yarsalam"))

    def test_redis_read_failure_is_not_misreported_as_empty_history(self):
        tracker = AEOVisibilityTracker(
            provider=FailingProvider(),
            redis_client=FakeRedis(error=RuntimeError("redis down")),
        )
        self.assertIsNone(tracker.get_history("Yarsalam"))

    def test_malformed_history_payload_is_unavailable(self):
        tracker = AEOVisibilityTracker(
            provider=FailingProvider(), redis_client=FakeRedis("not-json")
        )
        self.assertIsNone(tracker.get_history("Yarsalam"))


class FakeHistoryTracker:
    def __init__(self, history):
        self.history = history

    def get_history(self, _brand):
        return self.history


class AEOHistoryRouteTests(unittest.TestCase):
    def test_empty_history_is_http_success_with_empty_array(self):
        with patch.object(aeo_app, "tracker", FakeHistoryTracker([])):
            result = asyncio.run(aeo_app.get_history("Yarsalam"))
        self.assertEqual(result["history"], [])

    def test_history_storage_failure_is_http_503(self):
        with patch.object(aeo_app, "tracker", FakeHistoryTracker(None)):
            with self.assertRaises(HTTPException) as raised:
                asyncio.run(aeo_app.get_history("Yarsalam"))
        self.assertEqual(raised.exception.status_code, 503)


if __name__ == "__main__":
    unittest.main()
