"""Adapters that read server-rendered careers pages with BeautifulSoup."""
from __future__ import annotations

import json
import os
import re
from urllib.parse import quote, urlencode, urljoin, urlparse

from bs4 import BeautifulSoup

from ..core import Company, Job, ScrapeError, SearchParams, clean, filter_jobs, location_matches
from .base import Result, register

BLOCK_MARKERS = ("cf-chl", "captcha", "Access Denied", "Request unsuccessful", "Pardon Our Interruption",
                 "are you a robot", "px-captcha")


def fetch_html(s, url: str, *, render: bool = False) -> str:
    """GET a page. Sites that refuse automated access raise ScrapeError: we don't try to get around them."""
    if render and os.environ.get("JOBSCRAPER_NO_BROWSER") != "1":
        return _render(url)
    r = s.get(url, timeout=30, headers={"Accept": "text/html,application/xhtml+xml,*/*;q=0.8"})
    if r.status_code in (401, 403, 429):
        raise ScrapeError(f"Site refused automated access (HTTP {r.status_code}); open the careers page instead")
    if r.status_code >= 400:
        raise ScrapeError(f"HTTP {r.status_code}")
    if len(r.text) < 3000 and any(m.lower() in r.text.lower() for m in BLOCK_MARKERS):
        raise ScrapeError("Site shows a bot check; open the careers page instead")
    return r.text


def _render(url: str) -> str:
    """Optional: render a JavaScript-only page with Playwright (pip install playwright; playwright install chromium)."""
    try:
        from playwright.sync_api import sync_playwright
    except ImportError as e:
        raise ScrapeError("Playwright is not installed (pip install playwright && playwright install chromium)") from e
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        try:
            page = browser.new_page()
            page.goto(url, wait_until="networkidle", timeout=45000)
            return page.content()
        finally:
            browser.close()


def _fmt(template: str, p: SearchParams) -> str:
    return template.format(query=quote(p.query), location=quote(p.location))


# --------------------------------------------------- SAP SuccessFactors (RMK)
@register("successfactors")
def successfactors(s, c: Company, p: SearchParams) -> Result:
    """config: base (https://careers.ey.com), path (/ey/search/)."""
    base, path = c.config["base"].rstrip("/"), c.config.get("path", "/search/")
    jobs: list[Job] = []
    start = 0
    url = ""
    while len(jobs) < p.limit and start < 500:
        url = f"{base}{path}?{urlencode({'q': p.query, 'locationsearch': p.location, 'startrow': start})}"
        soup = BeautifulSoup(fetch_html(s, url), "lxml")
        rows = soup.select("tr.data-row")
        for row in rows:
            a = row.select_one("a.jobTitle-link")
            if not a:
                continue
            loc = row.select_one("span.jobLocation")
            date = row.select_one("span.jobDate")
            dept = row.select_one("span.jobDepartment, span.jobFacility")
            jobs.append(Job(title=clean(a.get_text()), url=urljoin(base, a.get("href", "")),
                            location=clean(loc.get_text() if loc else ""), posted=clean(date.get_text() if date else ""),
                            department=clean(dept.get_text() if dept else "")))
        if len(rows) < 25:
            break
        start += 25
    first = f"{base}{path}?{urlencode({'q': p.query, 'locationsearch': p.location})}"
    return Result(filter_jobs(jobs, p, apply_query=False, apply_location=False), None, first)


# -------------------------------------------------------------------- Avature
@register("avature")
def avature(s, c: Company, p: SearchParams) -> Result:
    """config: base (https://apply.deloitte.com/en_US/careers)."""
    base = c.config["base"].rstrip("/")
    kw = quote(p.query) if p.query else ""
    jobs: list[Job] = []
    total = None
    offset, url = 0, ""
    while len(jobs) < p.limit and offset < 300:
        url = f"{base}/SearchJobs/{kw}?{urlencode({'listFilterMode': 1, 'jobRecordsPerPage': 25, 'jobOffset': offset})}"
        soup = BeautifulSoup(fetch_html(s, url), "lxml")
        arts = soup.select("article.article--result")
        for a in arts:
            link = a.select_one("h3 a") or a.select_one("a[href*='JobDetail']")
            if not link:
                continue
            sub = a.select_one(".article__header__text__subtitle")
            parts = [clean(x.get_text()) for x in (sub.find_all("span") if sub else [])]
            parts = [x for x in parts if x and x not in (",", "•", "|") and not x.startswith("Job ID")]
            jobs.append(Job(title=clean(link.get_text()), url=urljoin(base, link.get("href", "")),
                            location=", ".join(parts[:3]),
                            job_id=(re.search(r"/(\d+)/?$", link.get("href", "")) or [None, ""])[1]))
        legend = soup.select_one(".list-controls__text__legend")
        if legend and total is None:
            m = re.search(r"of\s+([\d,]+)", legend.get_text())
            total = int(m.group(1).replace(",", "")) if m else None
        if len(arts) < 25:
            break
        offset += 25
    jobs = filter_jobs(jobs, p, apply_query=False)
    return Result(jobs, None if p.location else total, f"{base}/SearchJobs/{kw}")


# --------------------------------------------------------------------- Phenom
@register("phenom")
def phenom(s, c: Company, p: SearchParams) -> Result:
    """config: base (https://careers.bcg.com/global/en)."""
    base = c.config["base"].rstrip("/")
    jobs: list[Job] = []
    total = None
    url = ""
    for frm in range(0, max(p.limit, 10), 10):
        q = {"keywords": p.query, "from": frm, "s": 1}
        if p.location:
            q["location"] = p.location
        url = f"{base}/search-results?{urlencode(q)}"
        html = fetch_html(s, url)
        m = re.search(r"phApp\.ddo\s*=\s*(\{.*?\});\s*phApp", html, re.S)
        if not m:
            raise ScrapeError("Phenom page data not found")
        es = json.loads(m.group(1)).get("eagerLoadRefineSearch") or {}
        total = es.get("totalHits", total)
        batch = (es.get("data") or {}).get("jobs") or []
        for j in batch:
            jobs.append(Job(title=clean(j.get("title")),
                            url=f"{base}/job/{j.get('jobId')}/{re.sub(r'[^A-Za-z0-9]+', '-', j.get('title', '')).strip('-')}",
                            location=clean(j.get("location") or j.get("cityStateCountry")),
                            department=clean(j.get("category")), posted=clean(j.get("postedDate"))[:10],
                            type=clean(j.get("type")), job_id=clean(j.get("jobId"))))
        if len(batch) < 10 or len(jobs) >= (total or 0):
            break
    return Result(filter_jobs(jobs, p, apply_query=False, apply_location=False), total,
                  f"{base}/search-results?{urlencode({'keywords': p.query})}")


# ------------------------------------------------------------------- Generic
JOB_HREF = re.compile(r"(job|jobs|career|careers|position|opening|vacanc|requisition|opportunit)", re.I)
NAV_WORDS = {"jobs", "careers", "search jobs", "apply", "apply now", "view all jobs", "see all jobs", "learn more",
             "read more", "join us", "students", "graduates", "life at", "benefits", "home", "login", "sign in",
             "saved jobs", "job alerts", "explore", "search", "view jobs", "all jobs", "see jobs", "careers home",
             "privacy", "cookie", "faq", "faqs", "contact", "about us", "blog", "events"}


@register("generic")
def generic(s, c: Company, p: SearchParams) -> Result:
    """Best effort for sites without a known API.

    config: url (page listing jobs; may contain {query}/{location}), render (bool, use Playwright).
    Tries, in order: schema.org JobPosting JSON-LD, Next.js page data, then job-looking links.
    """
    template = c.config.get("url") or c.careers_url
    url = _fmt(template, p)
    html = fetch_html(s, url, render=bool(c.config.get("render")))
    jobs = _from_jsonld(html, url) or _from_next_data(html, url) or _from_links(html, url)
    if not jobs:
        raise ScrapeError("No job listings found in the page (it is probably built in the browser); "
                          "open the careers page, or try agent mode")
    for j in jobs:
        j.company = c.name
    # If the URL already carries the query, the site did the searching. Link text often holds the
    # location when there is no separate field, so match location against it too.
    jobs = filter_jobs(jobs, p, apply_query="{query}" not in template, apply_location=False)
    if p.location:
        jobs = [j for j in jobs if location_matches(f"{j.location} {j.title}", p.location)]
    return Result(jobs, None, url)


def _from_jsonld(html: str, base: str) -> list[Job]:
    out: list[Job] = []
    for block in re.findall(r'<script[^>]+application/ld\+json[^>]*>(.*?)</script>', html, re.S | re.I):
        try:
            data = json.loads(block.strip())
        except ValueError:
            continue
        stack = [data]
        while stack:
            d = stack.pop()
            if isinstance(d, list):
                stack.extend(d)
            elif isinstance(d, dict):
                if d.get("@type") == "JobPosting":
                    loc = d.get("jobLocation") or {}
                    if isinstance(loc, list):
                        loc = loc[0] if loc else {}
                    addr = (loc.get("address") or {}) if isinstance(loc, dict) else {}
                    out.append(Job(title=clean(d.get("title")), url=urljoin(base, d.get("url") or base),
                                   location=clean([addr.get("addressLocality"), addr.get("addressCountry")]),
                                   posted=clean(d.get("datePosted"))[:10], type=clean(d.get("employmentType"))))
                stack.extend(v for v in d.values() if isinstance(v, (list, dict)))
    return out


def _from_next_data(html: str, base: str) -> list[Job]:
    m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', html, re.S)
    if not m:
        return []
    try:
        data = json.loads(m.group(1))
    except ValueError:
        return []
    best: list[dict] = []
    stack = [data]
    while stack:
        d = stack.pop()
        if isinstance(d, list):
            if len(d) > len(best) and d and all(isinstance(x, dict) for x in d[:5]) \
                    and any(k in d[0] for k in ("title", "text", "jobTitle", "name")) \
                    and any(k in d[0] for k in ("id", "url", "slug", "jobId", "absolute_url", "hostedUrl")):
                best = d
            stack.extend(d)
        elif isinstance(d, dict):
            stack.extend(d.values())
    out = []
    for j in best:
        title = j.get("title") or j.get("text") or j.get("jobTitle") or j.get("name")
        link = j.get("url") or j.get("absolute_url") or j.get("hostedUrl") or j.get("slug") or j.get("id") or j.get("jobId")
        loc = j.get("location") or j.get("locations") or j.get("city") or ""
        if isinstance(loc, dict):
            loc = loc.get("name") or loc.get("location") or ""
        if isinstance(loc, list):
            loc = [x.get("name", x.get("location", "")) if isinstance(x, dict) else x for x in loc]
        out.append(Job(title=clean(title), url=urljoin(base.rstrip("/") + "/", str(link)), location=clean(loc)))
    return out


def _from_links(html: str, base: str) -> list[Job]:
    soup = BeautifulSoup(html, "lxml")
    host = urlparse(base).netloc
    out = []
    for a in soup.find_all("a", href=True):
        href = urljoin(base, a["href"])
        text = clean(a.get_text(" "))
        if not (6 <= len(text) <= 120) or text.lower() in NAV_WORDS:
            continue
        path = urlparse(href).path
        if not JOB_HREF.search(path) or path.rstrip("/").count("/") < 2:
            continue
        if not re.search(r"\d{3,}|/job/|/jobs/[^/]+|/position|/opening|/vacanc", path, re.I):
            continue
        if urlparse(href).netloc not in (host, "") and not JOB_HREF.search(urlparse(href).netloc):
            continue
        out.append(Job(title=text, url=href))
    return out
