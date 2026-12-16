"""Command line / Node bridge.

  python -m jobscraper list
  python -m jobscraper scrape amazon --query "software engineer" --location India
  python -m jobscraper scan --ids google,amazon,nvidia --query sde --location India
  python -m jobscraper detect https://careers.example.com
  python -m jobscraper agent-status
  python -m jobscraper stdin        <- JSON request on stdin, JSON reply on stdout (used by Node)

stdin request: {"action": "scrape"|"scan"|"list"|"agent-status",
                "company": "amazon", "companies": ["a","b"], "mode": "direct"|"agent",
                "query": "...", "location": "...", "limit": 50}
"""
from __future__ import annotations

import argparse
import io
import json
import sys

from .core import SearchParams


def _out(obj) -> None:
    sys.stdout.write(json.dumps(obj, ensure_ascii=False))
    sys.stdout.write("\n")


def handle(req: dict) -> object:
    from .runner import list_companies, scrape_company, scrape_many
    action = req.get("action") or ("scrape" if req.get("company") else "list")
    mode = req.get("mode") or "direct"
    params = SearchParams.from_dict(req)
    if action == "list":
        from .agent.config import agent_status
        return {"companies": list_companies(req.get("category")), "agent": agent_status()}
    if action == "scrape":
        return scrape_company(str(req.get("company", "")).lower(), params, mode)
    if action == "scan":
        results = scrape_many(req.get("companies"), params, mode)
        return {"results": results, "total_jobs": sum(len(r.get("jobs", [])) for r in results)}
    if action == "agent-status":
        from .agent.config import agent_status
        return agent_status()
    return {"status": "error", "error": f"Unknown action '{action}'"}


def main(argv: list[str] | None = None) -> int:
    # Windows consoles default to cp1252; job titles are often not ASCII.
    if hasattr(sys.stdout, "buffer"):
        sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")

    ap = argparse.ArgumentParser(prog="jobscraper")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("list")
    sub.add_parser("stdin")
    sub.add_parser("agent-status")
    for name in ("scrape", "scan"):
        p = sub.add_parser(name)
        if name == "scrape":
            p.add_argument("company")
        else:
            p.add_argument("--ids", default="", help="comma separated ids (default: all)")
        p.add_argument("--query", default="")
        p.add_argument("--location", default="")
        p.add_argument("--limit", type=int, default=50)
        p.add_argument("--mode", default="direct", choices=["direct", "agent"])
        p.add_argument("--summary", action="store_true", help="print a table instead of JSON")
    d = sub.add_parser("detect")
    d.add_argument("url")
    a = ap.parse_args(argv)

    if a.cmd == "stdin":
        raw = sys.stdin.read() or "{}"
        try:
            req = json.loads(raw)
        except ValueError:
            _out({"status": "error", "error": "stdin is not valid JSON"})
            return 2
        _out(handle(req))
        return 0
    if a.cmd == "list":
        _out(handle({"action": "list"}))
        return 0
    if a.cmd == "agent-status":
        _out(handle({"action": "agent-status"}))
        return 0
    if a.cmd == "detect":
        from .detect import detect
        _out(detect(a.url))
        return 0

    req = {"query": a.query, "location": a.location, "limit": a.limit, "mode": a.mode}
    if a.cmd == "scrape":
        res = handle({**req, "action": "scrape", "company": a.company})
        results = [res]
    else:
        ids = [x.strip() for x in a.ids.split(",") if x.strip()] or None
        res = handle({**req, "action": "scan", "companies": ids})
        results = res["results"]
    if a.summary:
        for r in results:
            first = (r.get("jobs") or [{}])[0]
            print(f"{r.get('company_id', ''):16} {r.get('status', ''):8} {len(r.get('jobs', [])):4} / "
                  f"{str(r.get('total_jobs', '')):6} {r.get('elapsed_ms', 0):6}ms  "
                  f"{(r.get('error') or first.get('title', ''))[:70]}")
    else:
        _out(res)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
