"""Run a scrape for one company or many, in either mode."""
from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from . import adapters  # noqa: F401  (registers adapters)
from .adapters.base import ADAPTERS
from .companies import BY_ID, COMPANIES
from .core import Company, ScrapeError, SearchParams, make_session

MODES = ("direct", "agent")


def scrape_company(company_id: str, params: SearchParams, mode: str = "direct") -> dict[str, Any]:
    c = BY_ID.get(company_id)
    if not c:
        return {"company_id": company_id, "status": "error", "error": f"Unknown company '{company_id}'",
                "jobs": [], "total_jobs": 0}
    started = time.time()
    out: dict[str, Any] = {"company": c.name, "company_id": c.id, "category": c.category, "mode": mode,
                           "ats": c.ats, "careers_url": c.careers_url.format(query="", location=""),
                           "note": c.note}
    try:
        if mode == "agent":
            from .agent import run_agent   # imported lazily: never touched in direct mode
            res = run_agent(c, params)
        elif mode == "direct":
            res = ADAPTERS[c.ats](make_session(), c, params)
        else:
            raise ScrapeError(f"Unknown mode '{mode}' (use one of {MODES})")
        jobs = res.jobs[: params.limit]
        for j in jobs:
            j.company = j.company or c.name
        out.update(jobs=[j.to_dict() for j in jobs],
                   total_jobs=res.total if res.total is not None else len(jobs),
                   search_url=res.search_url,
                   status="link" if c.ats == "link" and mode == "direct" else ("success" if jobs else "no-jobs"))
    except ScrapeError as e:
        out.update(status="error", error=str(e), jobs=[], total_jobs=0,
                   search_url=c.careers_url.format(query="", location=""))
    except Exception as e:  # a site changed shape, network failure, ...
        out.update(status="error", error=f"{type(e).__name__}: {e}"[:300], jobs=[], total_jobs=0,
                   search_url=c.careers_url.format(query="", location=""))
    out["elapsed_ms"] = int((time.time() - started) * 1000)
    return out


def scrape_many(company_ids: list[str] | None, params: SearchParams, mode: str = "direct",
                workers: int = 8) -> list[dict[str, Any]]:
    ids = company_ids or [c.id for c in COMPANIES]
    if mode == "agent":
        workers = 1   # local models are usually single-request
    with ThreadPoolExecutor(max_workers=workers) as ex:
        return list(ex.map(lambda i: scrape_company(i, params, mode), ids))


def list_companies(category: str | None = None) -> list[dict[str, Any]]:
    return [c.public_dict() for c in COMPANIES if not category or c.category == category]


def get_company(company_id: str) -> Company | None:
    return BY_ID.get(company_id)
