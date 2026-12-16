"""Shared pieces: HTTP session, the Job model, search params and filtering."""
from __future__ import annotations

import re
from dataclasses import dataclass, field, asdict
from typing import Any, Iterable

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
DEFAULT_TIMEOUT = 25


def make_session() -> requests.Session:
    s = requests.Session()
    retry = Retry(total=2, backoff_factor=0.6, status_forcelist=(429, 500, 502, 503, 504),
                  allowed_methods=frozenset(["GET", "POST"]), raise_on_status=False)
    s.mount("https://", HTTPAdapter(max_retries=retry, pool_maxsize=20))
    s.mount("http://", HTTPAdapter(max_retries=retry, pool_maxsize=20))
    s.headers.update({
        "User-Agent": USER_AGENT,
        "Accept": "application/json, text/html;q=0.9, */*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
    })
    return s


class ScrapeError(Exception):
    """Raised by adapters when a site cannot be scraped (blocked, changed, etc.)."""


@dataclass
class Job:
    title: str
    url: str
    location: str = ""
    department: str = ""
    posted: str = ""
    job_id: str = ""
    type: str = ""
    company: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {k: v for k, v in asdict(self).items()}


@dataclass
class SearchParams:
    query: str = ""        # keywords, e.g. "software engineer"
    location: str = ""     # free text, e.g. "India", "Bangalore", "Remote"
    limit: int = 50        # max jobs returned

    @classmethod
    def from_dict(cls, d: dict[str, Any]) -> "SearchParams":
        # Accept the older per-company field names the frontend used to send.
        query = (d.get("query") or d.get("keyword") or d.get("title") or d.get("skills") or "").strip()
        location = (d.get("location") or d.get("region") or d.get("work_location") or "").strip()
        try:
            limit = int(d.get("limit") or 50)
        except (TypeError, ValueError):
            limit = 50
        return cls(query=query, location=location, limit=max(1, min(limit, 500)))


@dataclass
class Company:
    id: str
    name: str
    category: str
    careers_url: str
    ats: str                      # adapter name, see adapters/__init__.py
    config: dict[str, Any] = field(default_factory=dict)
    note: str = ""

    def public_dict(self) -> dict[str, Any]:
        from .brands import brand_of
        return {"id": self.id, "name": self.name, "category": self.category,
                "careers_url": self.careers_url, "ats": self.ats, "note": self.note, **brand_of(self.id)}


# ---------------------------------------------------------------- filtering

LOCATION_ALIASES: dict[str, list[str]] = {
    "india": ["india", "bengaluru", "bangalore", "hyderabad", "pune", "mumbai", "chennai",
              "gurgaon", "gurugram", "noida", "delhi", "kolkata", "ahmedabad", "ind", ", in"],
    "bangalore": ["bangalore", "bengaluru"],
    "bengaluru": ["bangalore", "bengaluru"],
    "gurgaon": ["gurgaon", "gurugram"],
    "gurugram": ["gurgaon", "gurugram"],
    "usa": ["united states", "usa", ", us", "u.s"],
    "us": ["united states", "usa", ", us", "u.s"],
    "united states": ["united states", "usa", ", us", "u.s"],
    "uk": ["united kingdom", "uk", "london", "england", "gbr"],
    "remote": ["remote", "anywhere", "work from home", "virtual"],
}

_WORD = re.compile(r"[a-z0-9+#.]+")


def _norm(s: str) -> str:
    return " " + re.sub(r"\s+", " ", (s or "").lower()) + " "


def location_matches(job_location: str, wanted: str) -> bool:
    if not wanted:
        return True
    loc = _norm(job_location)
    w = wanted.lower().strip()
    for n in LOCATION_ALIASES.get(w, [w]):
        if re.search(r"(?<![a-z])" + re.escape(n.strip()) + r"(?![a-z])", loc):
            return True
    return False


def query_matches(text: str, query: str) -> bool:
    if not query:
        return True
    hay = _norm(text)
    return all(tok in hay for tok in _WORD.findall(query.lower()))


def filter_jobs(jobs: Iterable[Job], params: SearchParams, *, apply_query: bool = True,
                apply_location: bool = True) -> list[Job]:
    out: list[Job] = []
    seen: set[str] = set()
    for j in jobs:
        if not j.title or not j.url:
            continue
        key = j.url
        if key in seen:
            continue
        if apply_query and not query_matches(f"{j.title} {j.department}", params.query):
            continue
        if apply_location and not location_matches(j.location, params.location):
            continue
        seen.add(key)
        out.append(j)
    return out


def clean(s: Any) -> str:
    if s is None:
        return ""
    if isinstance(s, (list, tuple)):
        return ", ".join(clean(x) for x in s if x)
    return re.sub(r"\s+", " ", str(s)).strip()
