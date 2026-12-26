import asyncio
import os
import unittest
from unittest.mock import patch

from fastapi import HTTPException
import numpy as np
import app as app_module

from app import require_internal_api_key


class EmbeddedAIInternalAuthTests(unittest.TestCase):
    def test_accepts_exact_configured_key(self):
        with patch.dict(os.environ, {"EMBEDDING_INTERNAL_API_KEY": "test-secret"}):
            asyncio.run(require_internal_api_key("test-secret"))

    def test_rejects_missing_request_key(self):
        with patch.dict(os.environ, {"EMBEDDING_INTERNAL_API_KEY": "test-secret"}):
            with self.assertRaises(HTTPException) as raised:
                asyncio.run(require_internal_api_key(None))
        self.assertEqual(raised.exception.status_code, 401)

    def test_rejects_incorrect_request_key(self):
        with patch.dict(os.environ, {"EMBEDDING_INTERNAL_API_KEY": "test-secret"}):
            with self.assertRaises(HTTPException) as raised:
                asyncio.run(require_internal_api_key("wrong-secret"))
        self.assertEqual(raised.exception.status_code, 401)

    def test_fails_closed_when_server_key_is_missing(self):
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(HTTPException) as raised:
                asyncio.run(require_internal_api_key("any-key"))
        self.assertEqual(raised.exception.status_code, 503)

    def test_fails_closed_when_server_key_is_blank(self):
        with patch.dict(os.environ, {"EMBEDDING_INTERNAL_API_KEY": "   "}):
            with self.assertRaises(HTTPException) as raised:
                asyncio.run(require_internal_api_key("any-key"))
        self.assertEqual(raised.exception.status_code, 503)


if __name__ == "__main__":
    unittest.main()



class EmbeddedAIInternalHTTPTests(unittest.IsolatedAsyncioTestCase):
    async def request(self, method, path, payload=None, headers=None):
        import json

        body = json.dumps(payload).encode() if payload is not None else b""
        raw_headers = [
            (b"host", b"embedded-ai.test"),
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
            "server": ("embedded-ai.test", 80),
        }

        await app_module.app(scope, receive, send)

        start = next(item for item in messages if item["type"] == "http.response.start")
        response_body = b"".join(
            item.get("body", b"")
            for item in messages
            if item["type"] == "http.response.body"
        )
        return start["status"], json.loads(response_body) if response_body else {}

    async def test_http_rejects_unauthenticated_embedding_routes(self):
        cases = [
            ("/embed", {"text": "hello"}),
            ("/embed/batch", {"texts": ["hello"]}),
            ("/similarity", {"vector_a": [1.0], "vector_b": [1.0]}),
        ]
        with patch.dict(os.environ, {"EMBEDDING_INTERNAL_API_KEY": "test-secret"}):
            for route, payload in cases:
                status, _ = await self.request("POST", route, payload)
                self.assertEqual(status, 401, route)

    async def test_http_accepts_valid_key_for_embed(self):
        class FakeModel:
            def encode(self, text):
                return np.zeros(384, dtype=np.float32)

        with (
            patch.dict(os.environ, {"EMBEDDING_INTERNAL_API_KEY": "test-secret"}),
            patch.object(app_module, "model", FakeModel()),
            patch.object(app_module, "MODEL_NAME", "test-model"),
            patch.object(app_module, "MODEL_VERSION", "test-v1"),
        ):
            status, payload = await self.request(
                "POST",
                "/embed",
                {"text": "hello"},
                {"X-Internal-API-Key": "test-secret"},
            )

        self.assertEqual(status, 200)
        self.assertEqual(payload["dimension"], 384)
        self.assertEqual(payload["model_version"], "test-v1")
        self.assertEqual(len(payload["embedding"]), 384)

    async def test_http_health_remains_public(self):
        class FakeRedis:
            async def ping(self):
                return True

        with (
            patch.object(app_module, "model", object()),
            patch.object(app_module, "redis_client", FakeRedis()),
            patch.dict(os.environ, {}, clear=True),
        ):
            status, payload = await self.request("GET", "/health")

        self.assertEqual(status, 200)
        self.assertTrue(payload["model_loaded"])
        self.assertTrue(payload["redis"])
