"""Vercel Python function: POST /api/scrape/run runs the job scraper and returns JSON.

Used when the JobTracker web app is deployed on Vercel. Vercel's Node functions have no Python,
so the frontend (JOBSCRAPER_URL) sends its search here instead, in the same format as
`python -m jobscraper stdin` and the Docker backend's POST /api/scrape/run.
Set JOBSCRAPER_TOKEN on both projects so only your frontend can use it.
"""
from __future__ import annotations

import hmac
import json
import os
import sys
from http.server import BaseHTTPRequestHandler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from jobscraper.__main__ import handle  # noqa: E402

ACTIONS = {"list", "scrape", "scan", "agent-status"}


def _token() -> str:
    # Pasted secrets often carry a stray space or line break: ignore those.
    return os.environ.get("JOBSCRAPER_TOKEN", "").strip()
MAX_BODY = 64 * 1024


class handler(BaseHTTPRequestHandler):
    def _send(self, code: int, obj: object) -> None:
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _authorised(self) -> bool:
        token = _token()
        if not token:
            return True
        sent = self.headers.get("Authorization", "").strip()
        if sent[:7].lower() == "bearer ":
            sent = sent[7:].strip()
        return hmac.compare_digest(sent.encode(), token.encode())

    def do_GET(self) -> None:
        # The length (never the value) helps spot a secret pasted with extra characters.
        self._send(200, {"ok": True, "service": "jobscraper", "protected": bool(_token()), "token_length": len(_token())})

    def do_POST(self) -> None:
        if not self._authorised():
            return self._send(401, {"error": "Missing or wrong JOBSCRAPER_TOKEN"})
        length = int(self.headers.get("Content-Length") or 0)
        if length > MAX_BODY:
            return self._send(413, {"error": "Request too large"})
        try:
            req = json.loads(self.rfile.read(length) or b"{}")
        except ValueError:
            return self._send(400, {"error": "Invalid JSON body"})
        if not isinstance(req, dict) or req.get("action") not in ACTIONS:
            return self._send(400, {"error": "Unknown action"})
        try:
            self._send(200, handle(req))
        except Exception as e:  # report, don't crash the function
            self._send(500, {"error": str(e)})
