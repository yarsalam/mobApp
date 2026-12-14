#!/usr/bin/env python3
import json
import subprocess
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "docs/qa/PROFILE_ACCEPTANCE_MANIFEST_2026-11-30.md"
EVIDENCE = ROOT / "docs/qa/evidence/profile"

# فقط تست‌های صریحاً مجاز؛ ورودی مرورگر هرگز به‌عنوان دستور shell اجرا نمی‌شود.
TESTS = {
    "PROFILE-F-027": {
        "name": "CompleteProfileDto validation",
        "command": [
            "npx", "jest", "--runInBand",
            "--runTestsByPath",
            "src/auth/dto/complete-profile.dto.acceptance.spec.ts"
        ],
        "timeout": 300
    }
}

class Handler(BaseHTTPRequestHandler):
    def send_json(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "http://127.0.0.1:8765")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_json(200, {"ok": True})

    def do_GET(self):
        if self.path == "/qa/profile/manifest":
            if not MANIFEST.exists():
                return self.send_json(404, {"error": "Manifest not found"})
            return self.send_json(200, {
                "manifest": MANIFEST.read_text(encoding="utf-8"),
                "tests": [
                    {"id": key, "name": value["name"]}
                    for key, value in TESTS.items()
                ]
            })

        self.send_json(404, {"error": "Not found"})

    def do_POST(self):
        if self.path != "/qa/profile/run":
            return self.send_json(404, {"error": "Not found"})

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length > 4096:
                return self.send_json(413, {"error": "Request too large"})
            payload = json.loads(self.rfile.read(length) or b"{}")
        except Exception:
            return self.send_json(400, {"error": "Invalid JSON"})

        test_id = payload.get("test_id")
        test = TESTS.get(test_id)
        if not test:
            return self.send_json(400, {"error": "Test is not allowlisted"})

        started = datetime.now(timezone.utc)
        try:
            result = subprocess.run(
                test["command"],
                cwd=ROOT,
                capture_output=True,
                text=True,
                timeout=test["timeout"],
                shell=False
            )
            exit_code = result.returncode
            stdout = result.stdout
            stderr = result.stderr
            status = "PASS" if exit_code == 0 else "FAIL"
        except subprocess.TimeoutExpired as exc:
            exit_code = -1
            stdout = exc.stdout or ""
            stderr = (exc.stderr or "") + "\nTIMEOUT"
            status = "TIMEOUT"

        finished = datetime.now(timezone.utc)
        duration = (finished - started).total_seconds()

        EVIDENCE.mkdir(parents=True, exist_ok=True)
        stamp = finished.strftime("%Y%m%dT%H%M%SZ")
        log_path = EVIDENCE / f"{test_id}_{stamp}.log"
        log_path.write_text(
            f"TEST_ID={test_id}\n"
            f"STATUS={status}\n"
            f"EXIT_CODE={exit_code}\n"
            f"STARTED={started.isoformat()}\n"
            f"FINISHED={finished.isoformat()}\n"
            f"DURATION_SECONDS={duration:.2f}\n\n"
            f"===== STDOUT =====\n{stdout}\n"
            f"===== STDERR =====\n{stderr}\n",
            encoding="utf-8"
        )

        self.send_json(200, {
            "test_id": test_id,
            "status": status,
            "exit_code": exit_code,
            "duration_seconds": round(duration, 2),
            "evidence_file": str(log_path.relative_to(ROOT)),
            "stdout": stdout[-20000:],
            "stderr": stderr[-10000:]
        })

    def log_message(self, fmt, *args):
        print("[PROFILE-QA]", fmt % args)

if __name__ == "__main__":
    print("Profile QA bridge: http://127.0.0.1:8765")
    print("Only allowlisted tests can be executed.")
    HTTPServer(("127.0.0.1", 8765), Handler).serve_forever()
