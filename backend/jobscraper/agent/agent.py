"""Agent mode: an LLM browses a company's careers site and reports the open roles it finds.

The loop is provider-neutral: every turn the model answers with ONE JSON object,
either {"action": "fetch", "url": "..."} or {"action": "finish", "jobs": [...]}.
We fetch the page ourselves (plain HTTP, same rules as direct mode) and give the
model a trimmed text version plus the page's links. Fetches are limited to the
company's own site and known hiring platforms.
"""
from __future__ import annotations

import json
import re
from urllib.parse import urljoin, urlparse

from bs4 import BeautifulSoup

from ..adapters.base import Result
from ..core import Company, Job, ScrapeError, SearchParams, clean, filter_jobs, make_session
from .config import AgentConfig
from .providers import make_provider

ALLOWED_PLATFORM_HOSTS = ("myworkdayjobs.com", "greenhouse.io", "lever.co", "ashbyhq.com", "smartrecruiters.com",
                          "oraclecloud.com", "eightfold.ai", "icims.com", "successfactors.com", "avature.net",
                          "phenompeople.com", "taleo.net", "workable.com", "darwinbox.in", "keka.com")
PAGE_CHARS = 12000
MAX_LINKS = 150

SYSTEM = """You find open job postings on a company's careers website.
You can read web pages one at a time. Reply with exactly ONE JSON object and nothing else:
  {"action": "fetch", "url": "<absolute url>", "why": "<short reason>"}
  {"action": "finish", "jobs": [{"title": "...", "url": "...", "location": "..."}]}
Rules:
- Only report jobs you actually saw in a page, with their real URL. Never invent jobs.
- Prefer search/listing pages; use the search filters in URLs when you see them.
- Stay on the company's careers site or the hiring platform it links to.
- If the page needs JavaScript and shows no jobs, look for a link to a job list or hiring platform.
- Finish when you have enough matching jobs or after a few pages with nothing useful."""


def run_agent(c: Company, p: SearchParams) -> Result:
    cfg = AgentConfig.from_env()
    problem = cfg.problem()
    if problem:
        raise ScrapeError(problem)
    llm = make_provider(cfg)
    session = make_session()
    start_url = c.careers_url.format(query=p.query, location=p.location)
    allowed = {_base_domain(urlparse(start_url).netloc)}

    task = (f"Company: {c.name}\nCareers site: {start_url}\n"
            f"Wanted: up to {p.limit} jobs"
            + (f" matching '{p.query}'" if p.query else "")
            + (f" located in '{p.location}'" if p.location else "") + ".")
    messages = [{"role": "user", "content": task + "\n\n" + _page_message(session, start_url, allowed)}]

    for _ in range(cfg.max_steps):
        reply = llm.chat(SYSTEM, messages)
        messages.append({"role": "assistant", "content": reply})
        action = _parse(reply)
        if action is None:
            messages.append({"role": "user", "content": "That was not a single JSON object. Reply with JSON only."})
            continue
        if action.get("action") == "finish":
            return _finish(action, c, p, start_url)
        if action.get("action") == "fetch" and action.get("url"):
            messages.append({"role": "user", "content": _page_message(session, str(action["url"]), allowed)})
        else:
            messages.append({"role": "user", "content": 'Unknown action. Use "fetch" or "finish".'})

    messages.append({"role": "user", "content": 'Step limit reached. Reply now with {"action": "finish", "jobs": [...]}.'})
    action = _parse(llm.chat(SYSTEM, messages)) or {"jobs": []}
    return _finish(action, c, p, start_url)


def _finish(action: dict, c: Company, p: SearchParams, start_url: str) -> Result:
    jobs = []
    for j in action.get("jobs") or []:
        if isinstance(j, dict) and j.get("title") and j.get("url"):
            jobs.append(Job(title=clean(j["title"]), url=urljoin(start_url, str(j["url"])),
                            location=clean(j.get("location")), company=c.name))
    return Result(filter_jobs(jobs, p, apply_query=False, apply_location=False), None, start_url)


def _page_message(session, url: str, allowed: set[str]) -> str:
    host = urlparse(url).netloc
    if not (_base_domain(host) in allowed or host.endswith(ALLOWED_PLATFORM_HOSTS)):
        return f"Not fetched: {url} is outside the company's careers site and known hiring platforms."
    try:
        r = session.get(url, timeout=30, headers={"Accept": "text/html,*/*"})
    except Exception as e:
        return f"Fetching {url} failed: {type(e).__name__}"
    if r.status_code >= 400:
        return f"Fetching {url} returned HTTP {r.status_code}."
    allowed.add(_base_domain(urlparse(r.url).netloc))
    soup = BeautifulSoup(r.text, "lxml")
    for tag in soup(["script", "style", "noscript", "svg"]):
        tag.decompose()
    text = re.sub(r"\n\s*\n+", "\n", soup.get_text("\n", strip=True))[:PAGE_CHARS]
    links = []
    for a in soup.find_all("a", href=True)[: MAX_LINKS * 3]:
        t = clean(a.get_text(" "))
        if t and not a["href"].startswith(("#", "mailto:", "javascript:")):
            links.append(f"- {t[:80]} -> {urljoin(r.url, a['href'])}")
        if len(links) >= MAX_LINKS:
            break
    return f"PAGE {r.url}\n--- text ---\n{text}\n--- links ---\n" + "\n".join(links)


def _parse(reply: str) -> dict | None:
    m = re.search(r"\{.*\}", reply or "", re.S)
    if not m:
        return None
    try:
        obj = json.loads(m.group(0))
    except ValueError:
        return None
    return obj if isinstance(obj, dict) else None


def _base_domain(host: str) -> str:
    parts = host.lower().split(":")[0].split(".")
    return ".".join(parts[-3:]) if len(parts) > 2 and parts[-2] in ("co", "com") and len(parts[-1]) == 2 else ".".join(parts[-2:])
