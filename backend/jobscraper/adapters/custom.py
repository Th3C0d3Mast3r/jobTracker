"""Adapters for companies that run their own (non-ATS) careers sites."""
from __future__ import annotations

import json
import re
from urllib.parse import quote, urlencode, urljoin

from bs4 import BeautifulSoup

from ..core import Company, Job, ScrapeError, SearchParams, clean, filter_jobs
from .base import Result, register
from .html import fetch_html


# ------------------------------------------------------------------- Amazon
AMAZON_COUNTRIES = {"india": "IND", "us": "USA", "usa": "USA", "united states": "USA", "uk": "GBR",
                    "united kingdom": "GBR", "canada": "CAN", "germany": "DEU", "ireland": "IRL",
                    "japan": "JPN", "singapore": "SGP", "australia": "AUS", "france": "FRA", "spain": "ESP",
                    "netherlands": "NLD", "poland": "POL", "china": "CHN", "brazil": "BRA", "mexico": "MEX"}
AMAZON_CITIES = {"bangalore": "Bengaluru", "gurgaon": "Gurugram", "bombay": "Mumbai", "madras": "Chennai"}


def _amazon_location(loc: str) -> tuple[dict, bool]:
    """Amazon's loc_query only re-ranks results; country/city parameters actually filter.
    Returns (extra params, whether to also filter locally)."""
    key = loc.strip().lower()
    if not key:
        return {}, False
    if key in AMAZON_COUNTRIES:
        return {"normalized_country_code[]": AMAZON_COUNTRIES[key]}, False
    if key in ("remote", "virtual"):
        return {"loc_query": loc}, True
    return {"normalized_city_name[]": AMAZON_CITIES.get(key, loc.strip().title())}, False


@register("amazon")
def amazon(s, c: Company, p: SearchParams) -> Result:
    """config: fixed_query (e.g. "Prime Video" to narrow to a business)."""
    query = " ".join(x for x in [c.config.get("fixed_query", ""), p.query] if x)
    loc_params, local_loc = _amazon_location(p.location)
    jobs: list[Job] = []
    total, offset = 0, 0
    while len(jobs) < p.limit:
        q = {"base_query": query, "result_limit": min(100, p.limit), "offset": offset, "sort": "recent", **loc_params}
        r = s.get(f"https://www.amazon.jobs/en/search.json?{urlencode(q)}", timeout=25)
        if r.status_code != 200:
            raise ScrapeError(f"Amazon HTTP {r.status_code}")
        d = r.json()
        total = d.get("hits", 0)
        batch = d.get("jobs") or []
        for j in batch:
            jobs.append(Job(title=clean(j.get("title")), url="https://www.amazon.jobs" + j.get("job_path", ""),
                            location=clean(j.get("normalized_location") or j.get("location")),
                            department=clean(j.get("job_category")), posted=clean(j.get("posted_date")),
                            job_id=clean(j.get("id_icims")), type=clean(j.get("job_schedule_type"))))
        offset += len(batch)
        if not batch or offset >= total:
            break
    if local_loc:
        jobs = filter_jobs(jobs, p, apply_query=False)
    return Result(jobs, None if local_loc else total,
                  f"https://www.amazon.jobs/en/search?{urlencode({'base_query': query, **loc_params})}")


# ------------------------------------------------------------------- Google
@register("google")
def google(s, c: Company, p: SearchParams) -> Result:
    base = "https://www.google.com/about/careers/applications/"
    jobs: list[Job] = []
    first_url = ""
    for page in range(1, 6):
        q = {"q": p.query, "location": p.location, "page": page}
        url = f"{base}jobs/results?{urlencode({k: v for k, v in q.items() if v})}"
        first_url = first_url or url
        soup = BeautifulSoup(fetch_html(s, url), "lxml")
        found = 0
        for a in soup.select('a[href*="jobs/results/"]'):
            m = re.search(r"jobs/results/(\d+)-([a-z0-9-]+)", a["href"])
            if not m:
                continue
            card = a.find_parent("li") or a.parent
            h3 = card.find("h3") if card else None
            title = clean(h3.get_text()) if h3 else m.group(2).replace("-", " ").title()
            loc_el = card.select_one("span.r0wTof, [class*=location]") if card else None
            jobs.append(Job(title=title, url=urljoin(base, a["href"].split("?")[0]),
                            location=clean(loc_el.get_text(" ")) if loc_el else "", job_id=m.group(1),
                            company="Google"))
            found += 1
        if not found or len(jobs) >= p.limit:
            break
    jobs = filter_jobs(jobs, p, apply_query=False, apply_location=False)
    if not jobs:
        raise ScrapeError("No jobs found in Google's results page (layout may have changed)")
    return Result(jobs, None, first_url)


# -------------------------------------------------------------------- Apple
APPLE_LOCATIONS = {"india": "india-INDC", "us": "united-states-USA", "usa": "united-states-USA",
                   "united states": "united-states-USA", "uk": "united-kingdom-GBR",
                   "united kingdom": "united-kingdom-GBR", "ireland": "ireland-IRL", "germany": "germany-DEU",
                   "canada": "canada-CANC", "singapore": "singapore-SGP", "japan": "japan-JPN",
                   "china": "china-CHNC", "australia": "australia-AUSC"}


@register("apple")
def apple(s, c: Company, p: SearchParams) -> Result:
    loc_code = APPLE_LOCATIONS.get(p.location.lower().strip(), "")
    jobs: list[Job] = []
    total = None
    first_url = ""
    for page in range(1, 6):
        q = {"search": p.query, "sort": "relevance", "location": loc_code, "page": page}
        url = f"https://jobs.apple.com/en-us/search?{urlencode({k: v for k, v in q.items() if v})}"
        first_url = first_url or url
        html = fetch_html(s, url)
        batch, total = _apple_hydration(html, total)
        if not batch:   # fall back to the links in the page
            soup = BeautifulSoup(html, "lxml")
            for a in soup.select('a[href*="/details/"]'):
                t = clean(a.get_text())
                if t:
                    batch.append(Job(title=t, url=urljoin("https://jobs.apple.com", a["href"])))
        jobs.extend(batch)
        if not batch or len(jobs) >= p.limit:
            break
    jobs = filter_jobs(jobs, p, apply_query=False, apply_location=bool(p.location and not loc_code))
    if not jobs and total is None:
        raise ScrapeError("No jobs found in Apple's results page (layout may have changed)")
    return Result(jobs, total if not (p.location and not loc_code) else None, first_url)


def _apple_hydration(html: str, total):
    m = re.search(r'__staticRouterHydrationData\s*=\s*JSON\.parse\(("(?:[^"\\]|\\.)*")\)', html)
    if not m:
        return [], total
    try:
        data = json.loads(json.loads(m.group(1)))
    except ValueError:
        return [], total
    results, stack = None, [data]
    while stack and results is None:
        d = stack.pop()
        if isinstance(d, dict):
            if isinstance(d.get("searchResults"), list):
                results = d["searchResults"]
                total = d.get("totalRecords", total)
            else:
                stack.extend(d.values())
        elif isinstance(d, list):
            stack.extend(d)
    out = []
    for j in results or []:
        pid = j.get("positionId") or j.get("id")
        slug = j.get("transformedPostingTitle") or ""
        locs = [l.get("name") or l.get("countryName") for l in j.get("locations") or [] if isinstance(l, dict)]
        out.append(Job(title=clean(j.get("postingTitle")), url=f"https://jobs.apple.com/en-us/details/{pid}/{slug}",
                       location=clean(locs), department=clean((j.get("team") or {}).get("teamName")),
                       posted=clean(j.get("postDateInGMT") or j.get("postingDate"))[:10], job_id=clean(pid)))
    return out, total


# ---------------------------------------------------------------- Atlassian
@register("atlassian")
def atlassian(s, c: Company, p: SearchParams) -> Result:
    r = s.get("https://www.atlassian.com/endpoint/careers/listings", timeout=25)
    if r.status_code != 200:
        raise ScrapeError(f"Atlassian HTTP {r.status_code}")
    jobs = []
    for j in r.json():
        portal = j.get("portalJobPost") or {}
        jobs.append(Job(title=clean(j.get("title")),
                        url=f"https://www.atlassian.com/company/careers/details/{j.get('id')}",
                        location=clean(j.get("locations")), department=clean(j.get("category")),
                        posted=clean(portal.get("updatedDate"))[:10], job_id=clean(j.get("id")),
                        type=clean(j.get("type"))))
    return Result(filter_jobs(jobs, p), None,
                  f"https://www.atlassian.com/company/careers/all-jobs?{urlencode({'search': p.query, 'location': p.location})}")


# --------------------------------------------------------------------- Link
@register("link")
def link_only(s, c: Company, p: SearchParams) -> Result:
    """Sites that block automated access or only work in a browser: return the search page link."""
    url = c.config.get("url") or c.careers_url
    return Result([], None, url.format(query=quote(p.query), location=quote(p.location)))
