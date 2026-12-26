import json
import os
import sys
import types
import importlib.util
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI

SERVICE_ROOT = Path("/app")
sys.path.insert(0, str(SERVICE_ROOT))


def load_matching_module():
    previous = {
        name: module for name, module in list(sys.modules.items())
        if name == "core" or name.startswith("core.")
        or name == "services" or name.startswith("services.")
    }

    for name in previous:
        sys.modules.pop(name, None)

    core_package = types.ModuleType("core")
    core_package.__path__ = [str(SERVICE_ROOT / "core")]
    services_package = types.ModuleType("services")
    services_package.__path__ = [str(SERVICE_ROOT / "services")]

    sys.modules["core"] = core_package
    sys.modules["services"] = services_package

    try:
        path = SERVICE_ROOT / "routes" / "matching.py"
        spec = importlib.util.spec_from_file_location(
            "matching_auth_routes_under_test", path
        )
        assert spec is not None and spec.loader is not None
        module = importlib.util.module_from_spec(spec)
        sys.modules[spec.name] = module
        spec.loader.exec_module(module)
        return module
    finally:
        for name in list(sys.modules):
            if (
                name == "core" or name.startswith("core.")
                or name == "services" or name.startswith("services.")
            ):
                sys.modules.pop(name, None)
        sys.modules.update(previous)


matching = load_matching_module()
app = FastAPI()
app.include_router(matching.router, prefix="/api")


class FakeEmbeddingClient:
    async def get_embedding_with_metadata(self, text):
        return {
            "embedding": [0.01] * 384,
            "model_name": "test-model",
            "model_version": "test-v1",
            "dimension": 384,
        }


class FakeRecommendationService:
    async def get_recommendations(self, user_id, candidate_ids, limit):
        return {"status": "ok", "recommendations": []}

    async def predict_match_score(self, user_a, user_b):
        return 0.75

    async def track_events(self, payload):
        return None


class MLServiceEmbeddingAuthHTTPTests(unittest.IsolatedAsyncioTestCase):
    async def request(self, method, path, payload=None, headers=None):
        body = json.dumps(payload).encode() if payload is not None else b""
        raw_headers = [
            (b"host", b"ml-service.test"),
            (b"content-type", b"application/json"),
        ]
        for key, value in (headers or {}).items():
            raw_headers.append((key.lower().encode(), value.encode()))

        messages = []
        sent = False

        async def receive():
            nonlocal sent
            if not sent:
                sent = True
                return {
                    "type": "http.request",
                    "body": body,
                    "more_body": False,
                }
            return {"type": "http.disconnect"}

        async def send(message):
            messages.append(message)

        scope = {
            "type": "http",
            "asgi": {"version": "3.0", "spec_version": "2.3"},
            "http_version": "1.1",
            "method": method,
            "scheme": "http",
            "path": path,
            "raw_path": path.encode(),
            "query_string": b"",
            "root_path": "",
            "headers": raw_headers,
            "client": ("127.0.0.1", 12345),
            "server": ("ml-service.test", 80),
        }

        await app(scope, receive, send)

        start = next(
            item for item in messages
            if item["type"] == "http.response.start"
        )
        response_body = b"".join(
            item.get("body", b"")
            for item in messages
            if item["type"] == "http.response.body"
        )
        return (
            start["status"],
            json.loads(response_body) if response_body else {},
        )

    async def asyncSetUp(self):
        matching.embedding_client = FakeEmbeddingClient()
        matching.rec_service = FakeRecommendationService()

    async def test_embed_accepts_valid_internal_key(self):
        with patch.dict(os.environ, {"ML_SERVICE_API_KEY": "test-ml-key"}):
            status, payload = await self.request(
                "POST",
                "/api/embed",
                {"text": "hello"},
                {"X-ML-Service-API-Key": "test-ml-key"},
            )

        self.assertEqual(status, 200)
        self.assertEqual(payload["dimension"], 384)
        self.assertEqual(payload["model_version"], "test-v1")
        self.assertEqual(len(payload["embedding"]), 384)

    async def test_embed_rejects_missing_key(self):
        with patch.dict(os.environ, {"ML_SERVICE_API_KEY": "test-ml-key"}):
            status, _ = await self.request(
                "POST", "/api/embed", {"text": "hello"}
            )

        self.assertEqual(status, 401)

    async def test_embed_rejects_incorrect_key(self):
        with patch.dict(os.environ, {"ML_SERVICE_API_KEY": "test-ml-key"}):
            status, _ = await self.request(
                "POST",
                "/api/embed",
                {"text": "hello"},
                {"X-ML-Service-API-Key": "wrong-key"},
            )

        self.assertEqual(status, 401)

    async def test_embed_fails_closed_when_server_key_is_unconfigured(self):
        with patch.dict(os.environ, {}, clear=True):
            status, _ = await self.request(
                "POST",
                "/api/embed",
                {"text": "hello"},
                {"X-ML-Service-API-Key": "any-key"},
            )

        self.assertEqual(status, 503)

    async def test_recommend_fails_closed_when_server_key_is_unconfigured(self):
        with patch.dict(os.environ, {}, clear=True):
            status, _ = await self.request(
                "POST", "/api/recommend",
                {"user_id": 1, "candidates": [2]},
            )
        self.assertEqual(status, 503)

    async def test_recommend_accepts_valid_key(self):
        with patch.dict(os.environ, {"ML_SERVICE_API_KEY": "test-ml-key"}):
            status, payload = await self.request(
                "POST", "/api/recommend",
                {"user_id": 1, "candidates": [2]},
                {"X-ML-Service-API-Key": "test-ml-key"},
            )
        self.assertEqual(status, 200)
        self.assertEqual(payload["status"], "ok")

    async def test_predict_accepts_valid_key(self):
        with patch.dict(os.environ, {"ML_SERVICE_API_KEY": "test-ml-key"}):
            status, payload = await self.request(
                "POST", "/api/predict",
                {"user_a": 1, "user_b": 2},
                {"X-ML-Service-API-Key": "test-ml-key"},
            )
        self.assertEqual(status, 200)
        self.assertEqual(payload["score"], 0.75)

    async def test_predict_rejects_missing_key(self):
        with patch.dict(os.environ, {"ML_SERVICE_API_KEY": "test-ml-key"}):
            status, _ = await self.request(
                "POST", "/api/predict", {"user_a": 1, "user_b": 2}
            )
        self.assertEqual(status, 401)

    async def test_predict_rejects_invalid_key(self):
        with patch.dict(os.environ, {"ML_SERVICE_API_KEY": "test-ml-key"}):
            status, _ = await self.request(
                "POST", "/api/predict",
                {"user_a": 1, "user_b": 2},
                {"X-ML-Service-API-Key": "wrong-key"},
            )
        self.assertEqual(status, 401)

    async def test_predict_fails_closed_without_server_key(self):
        with patch.dict(os.environ, {}, clear=True):
            status, _ = await self.request(
                "POST", "/api/predict",
                {"user_a": 1, "user_b": 2},
                {"X-ML-Service-API-Key": "any-key"},
            )
        self.assertEqual(status, 503)

    async def test_track_events_accepts_valid_key(self):
        with patch.dict(os.environ, {"ML_SERVICE_API_KEY": "test-ml-key"}):
            status, payload = await self.request(
                "POST", "/api/internal/track-events",
                {"event": "test"},
                {"X-ML-Service-API-Key": "test-ml-key"},
            )
        self.assertEqual(status, 200)
        self.assertEqual(payload["status"], "accepted")

    async def test_track_events_rejects_missing_key(self):
        with patch.dict(os.environ, {"ML_SERVICE_API_KEY": "test-ml-key"}):
            status, _ = await self.request(
                "POST", "/api/internal/track-events", {"event": "test"}
            )
        self.assertEqual(status, 401)

    async def test_track_events_rejects_invalid_key(self):
        with patch.dict(os.environ, {"ML_SERVICE_API_KEY": "test-ml-key"}):
            status, _ = await self.request(
                "POST", "/api/internal/track-events",
                {"event": "test"},
                {"X-ML-Service-API-Key": "wrong-key"},
            )
        self.assertEqual(status, 401)

    async def test_track_events_fails_closed_without_server_key(self):
        with patch.dict(os.environ, {}, clear=True):
            status, _ = await self.request(
                "POST", "/api/internal/track-events",
                {"event": "test"},
                {"X-ML-Service-API-Key": "any-key"},
            )
        self.assertEqual(status, 503)


if __name__ == "__main__":
    unittest.main()
