"""Adapters for the hosted hiring platforms (ATS) that most companies use.

Each adapter has the signature  fn(session, company, params) -> Result
and talks to the JSON API that the platform's own careers page calls.
"""
from __future__ import annotations

import time
from datetime import datetime, timezone
from urllib.parse import quote, urlencode, urljoin

from ..core import Company, Job, ScrapeError, SearchParams, clean, filter_jobs, location_matches
from .base import Result, register

# How many postings we are willing to page through when a filter has to be
# applied locally (e.g. a location the API can't filter on).
MAX_SCAN = 400


def _ts(ms) -> str:
    try:
        return datetime.fromtimestamp(int(ms) / 1000, tz=timezone.utc).strftime("%Y-%m-%d")
    except Exception:
        return clean(ms)


# ------------------------------------------------------------------ Workday
@register("workday")
def workday(s, c: Company, p: SearchParams) -> Result:
    """config: tenant, wd ("wd5"), site."""
    cfg = c.config
    host = f"https://{cfg['tenant']}.{cfg['wd']}.myworkdayjobs.com"
    api = f"{host}/wday/cxs/{cfg['tenant']}/{cfg['site']}/jobs"
    public = f"{host}/en-US/{cfg['site']}"
    headers = {"Content-Type": "application/json", "Accept": "application/json"}

    def call(offset: int, facets: dict) -> dict:
        body = {"appliedFacets": facets, "limit": 20, "offset": offset, "searchText": p.query}
        r = s.post(api, json=body, headers=headers, timeout=25)
        if r.status_code != 200:
            raise ScrapeError(f"Workday HTTP {r.status_code}")
        return r.json()

    first = call(0, {})
    facets = _workday_location_facets(first.get("facets") or [], p.location) if p.location else {}
    local_loc = bool(p.location) and not facets
    data = call(0, facets) if facets else first
    total = data.get("total") or 0
    posts = list(data.get("jobPostings") or [])
    want = MAX_SCAN if local_loc else p.limit
    offset = 20
    while len(posts) < min(want, total) and offset < min(want, 2000):
        page = call(offset, facets).get("jobPostings") or []
        if not page:
            break
        posts.extend(page)
        offset += 20
        time.sleep(0.15)

    jobs = [Job(title=clean(j.get("title")),
                url=public + j.get("externalPath", ""),
                location=clean(j.get("locationsText")),
                posted=clean(j.get("postedOn")),
                job_id=clean((j.get("bulletFields") or [""])[0]))
            for j in posts]
    jobs = filter_jobs(jobs, p, apply_query=False, apply_location=local_loc)
    search_url = public + (f"?q={quote(p.query)}" if p.query else "")
    return Result(jobs, None if local_loc else total, search_url)


def _workday_location_facets(facets: list, wanted: str) -> dict:
    """Map a free-text location to Workday facet ids (country first, then city)."""
    flat: list[tuple[str, dict]] = []

    def walk(fs, param=None):
        for f in fs:
            fp = f.get("facetParameter") or param
            for v in f.get("values") or []:
                if "values" in v and v.get("facetParameter"):
                    walk([v], fp)
                elif v.get("id"):
                    flat.append((v.get("facetParameter") or fp, v))

    walk(facets)
    picked: dict[str, list[str]] = {}
    for preferred in ("locationCountry", "locationRegionStateProvince", "locations", "locationHierarchy1",
                      "locationHierarchy2", "primaryLocation"):
        for param, v in flat:
            if param == preferred and location_matches(v.get("descriptor", ""), wanted):
                picked.setdefault(param, []).append(v["id"])
        if picked:
            return picked
    for param, v in flat:   # any other location-ish facet
        if param and "location" in param.lower() and location_matches(v.get("descriptor", ""), wanted):
            picked.setdefault(param, []).append(v["id"])
    return picked


# --------------------------------------------------------------- Greenhouse
@register("greenhouse")
def greenhouse(s, c: Company, p: SearchParams) -> Result:
    """config: board."""
    board = c.config["board"]
    r = s.get(f"https://boards-api.greenhouse.io/v1/boards/{board}/jobs", timeout=25)
    if r.status_code != 200:
        raise ScrapeError(f"Greenhouse HTTP {r.status_code}")
    jobs = [Job(title=clean(j.get("title")), url=j.get("absolute_url", ""),
                location=clean((j.get("location") or {}).get("name")),
                posted=clean(j.get("updated_at"))[:10], job_id=str(j.get("id", "")))
            for j in r.json().get("jobs", [])]
    return Result(filter_jobs(jobs, p), None, f"https://job-boards.greenhouse.io/{board}")


# -------------------------------------------------------------------- Lever
@register("lever")
def lever(s, c: Company, p: SearchParams) -> Result:
    """config: slug, eu (bool)."""
    slug = c.config["slug"]
    base = "https://api.eu.lever.co" if c.config.get("eu") else "https://api.lever.co"
    r = s.get(f"{base}/v0/postings/{slug}?mode=json", timeout=25)
    if r.status_code != 200:
        raise ScrapeError(f"Lever HTTP {r.status_code}")
    jobs = []
    for j in r.json():
        cat = j.get("categories") or {}
        loc = cat.get("allLocations") or cat.get("location") or ""
        jobs.append(Job(title=clean(j.get("text")), url=j.get("hostedUrl", ""), location=clean(loc),
                        department=clean(cat.get("team") or cat.get("department")),
                        type=clean(cat.get("commitment")), posted=_ts(j.get("createdAt")),
                        job_id=clean(j.get("id"))))
    return Result(filter_jobs(jobs, p), None, f"https://jobs.lever.co/{slug}")


# -------------------------------------------------------------------- Ashby
@register("ashby")
def ashby(s, c: Company, p: SearchParams) -> Result:
    """config: board."""
    board = c.config["board"]
    r = s.get(f"https://api.ashbyhq.com/posting-api/job-board/{board}", timeout=25)
    if r.status_code != 200:
        raise ScrapeError(f"Ashby HTTP {r.status_code}")
    jobs = []
    for j in r.json().get("jobs", []):
        locs = [j.get("location")] + [x.get("location") for x in j.get("secondaryLocations") or []]
        jobs.append(Job(title=clean(j.get("title")), url=j.get("jobUrl", ""), location=clean([l for l in locs if l]),
                        department=clean(j.get("department") or j.get("team")), type=clean(j.get("employmentType")),
                        posted=clean(j.get("publishedAt"))[:10], job_id=clean(j.get("id"))))
    return Result(filter_jobs(jobs, p), None, f"https://jobs.ashbyhq.com/{board}")


# ----------------------------------------------------------- SmartRecruiters
@register("smartrecruiters")
def smartrecruiters(s, c: Company, p: SearchParams) -> Result:
    """config: company_id."""
    cid = c.config["company_id"]
    want = MAX_SCAN if p.location else p.limit
    jobs: list[Job] = []
    total, offset = 0, 0
    while offset < want:
        q = {"limit": 100, "offset": offset}
        if p.query:
            q["q"] = p.query
        r = s.get(f"https://api.smartrecruiters.com/v1/companies/{cid}/postings?{urlencode(q)}", timeout=25)
        if r.status_code != 200:
            raise ScrapeError(f"SmartRecruiters HTTP {r.status_code}")
        d = r.json()
        total = d.get("totalFound", 0)
        content = d.get("content") or []
        for j in content:
            loc = j.get("location") or {}
            loc_s = loc.get("fullLocation") or ", ".join(x for x in [loc.get("city"), loc.get("region"), loc.get("country")] if x)
            if loc.get("remote"):
                loc_s += " (Remote)"
            jobs.append(Job(title=clean(j.get("name")), url=f"https://jobs.smartrecruiters.com/{cid}/{j.get('id')}",
                            location=clean(loc_s), department=clean((j.get("department") or {}).get("label")),
                            type=clean((j.get("typeOfEmployment") or {}).get("label")),
                            posted=clean(j.get("releasedDate"))[:10], job_id=clean(j.get("refNumber") or j.get("id"))))
        offset += 100
        if not content or offset >= total:
            break
    return Result(filter_jobs(jobs, p, apply_query=False), None if p.location else total,
                  f"https://careers.smartrecruiters.com/{cid}")


# ---------------------------------------------------------- Oracle Cloud HCM
@register("oracle_hcm")
def oracle_hcm(s, c: Company, p: SearchParams) -> Result:
    """config: host (xxx.fa.yyy.oraclecloud.com), site (CX_1001), public_url (optional)."""
    host, site = c.config["host"], c.config["site"]
    public = c.config.get("public_url") or f"https://{host}/hcmUI/CandidateExperience/en/sites/{site}"
    api = f"https://{host}/hcmRestApi/resources/latest/recruitingCEJobRequisitions"

    def call(offset: int, loc_id: str | None, limit: int = 25) -> dict:
        finder = (f"findReqs;siteNumber={site},facetsList=LOCATIONS;WORK_LOCATIONS;WORKPLACE_TYPES;TITLES;"
                  f"CATEGORIES;ORGANIZATIONS;POSTING_DATES;FLEX_FIELDS,limit={limit},offset={offset},"
                  f"sortBy=POSTING_DATES_DESC")
        if p.query:
            finder += f',keyword="{p.query}"'
        if loc_id:
            finder += f",selectedLocationsFacet={loc_id}"
        url = f"{api}?onlyData=true&expand=requisitionList.secondaryLocations,flexFieldsFacet.values&finder={quote(finder, safe='=;,')}"
        r = s.get(url, timeout=30, headers={"Accept": "application/json"})
        if r.status_code != 200:
            raise ScrapeError(f"Oracle HCM HTTP {r.status_code}")
        items = r.json().get("items") or []
        if not items:
            raise ScrapeError("Oracle HCM returned no data")
        return items[0]

    first = call(0, None, limit=min(25, p.limit))
    loc_id = None
    if p.location:
        cands = [f for f in first.get("locationsFacet") or [] if location_matches(f.get("Name", ""), p.location)]
        if cands:   # the broadest match (most jobs) is usually the country
            loc_id = str(max(cands, key=lambda f: f.get("TotalCount", 0))["Id"])
    data = call(0, loc_id, limit=min(25, p.limit)) if loc_id else first
    reqs = list(data.get("requisitionList") or [])
    total = data.get("TotalJobsCount") or len(reqs)
    local_loc = bool(p.location) and not loc_id
    want = MAX_SCAN if local_loc else p.limit
    while len(reqs) < min(want, total):
        page = call(len(reqs), loc_id).get("requisitionList") or []
        if not page:
            break
        reqs.extend(page)

    jobs = []
    for j in reqs:
        locs = [j.get("PrimaryLocation")] + [x.get("Name") for x in j.get("secondaryLocations") or []]
        jobs.append(Job(title=clean(j.get("Title")), url=f"{public}/job/{j.get('Id')}",
                        location=clean([l for l in locs if l][:4]), posted=clean(j.get("PostedDate")),
                        department=clean(j.get("JobFamily") or j.get("Organization")),
                        type=clean(j.get("WorkplaceType") or j.get("JobSchedule")), job_id=clean(j.get("Id"))))
    jobs = filter_jobs(jobs, p, apply_query=False, apply_location=local_loc)
    return Result(jobs, None if local_loc else total, public + (f"/requisitions?keyword={quote(p.query)}" if p.query else ""))


# ---------------------------------------------------------------- Eightfold
@register("eightfold")
def eightfold(s, c: Company, p: SearchParams) -> Result:
    """config: host (explore.jobs.netflix.net), domain (netflix.com)."""
    host, domain = c.config["host"], c.config["domain"]
    # Newer sites use the "pcsx" search API; older ones only have v2. Try pcsx, fall back to v2.
    endpoints = [("pcsx", f"https://{host}/api/pcsx/search"), ("v2", f"https://{host}/api/apply/v2/jobs")]
    jobs: list[Job] = []
    total, start = 0, 0
    while start < p.limit:
        q = {"domain": domain, "start": start, "num": 10, "query": p.query, "location": p.location,
             "sort_by": "relevance"}
        r = s.get(f"{endpoints[0][1]}?{urlencode(q)}", timeout=25)
        if r.status_code in (403, 404) and start == 0 and len(endpoints) > 1:
            endpoints.pop(0)
            continue
        if r.status_code == 429:
            raise ScrapeError("Eightfold is rate limiting requests (HTTP 429); try again in a few minutes")
        if r.status_code != 200:
            raise ScrapeError(f"Eightfold HTTP {r.status_code}")
        d = r.json()
        d = d.get("data", d) if endpoints[0][0] == "pcsx" else d
        total = d.get("count", 0)
        pos = d.get("positions") or []
        for j in pos:
            url = j.get("canonicalPositionUrl") or j.get("positionUrl") or f"/careers/job/{j.get('id')}"
            ts = j.get("t_create") or j.get("postedTs")
            jobs.append(Job(title=clean(j.get("name")), url=urljoin(f"https://{host}", url),
                            location=clean(j.get("locations") or j.get("location")),
                            department=clean(j.get("department") or j.get("business_unit")),
                            posted=_ts(int(ts) * 1000) if ts else "",
                            job_id=clean(j.get("ats_job_id") or j.get("atsJobId") or j.get("displayJobId") or j.get("id"))))
        start += 10
        if not pos or start >= total:
            break
    return Result(filter_jobs(jobs, p, apply_query=False, apply_location=False), total,
                  f"https://{host}/careers?{urlencode({'query': p.query, 'location': p.location, 'domain': domain})}")


# ----------------------------------------------------------------- iCIMS Jibe
@register("jibe")
def jibe(s, c: Company, p: SearchParams) -> Result:
    """config: host (careers.amd.com), path (careers-home)."""
    host = c.config["host"]
    path = c.config.get("path", "careers-home")
    path = f"/{path}" if path else ""
    jobs: list[Job] = []
    total, page = 0, 1
    while len(jobs) < p.limit:
        q = {"page": page, "limit": 100, "sortBy": "relevance", "descending": "false", "internal": "false"}
        if p.query:
            q["keywords"] = p.query
        if p.location:
            q["location"] = p.location
        r = s.get(f"https://{host}/api/jobs?{urlencode(q)}", timeout=25)
        if r.status_code != 200:
            raise ScrapeError(f"Jibe HTTP {r.status_code}")
        d = r.json()
        total = d.get("totalCount", 0)
        batch = d.get("jobs") or []
        for item in batch:
            j = item.get("data") or item
            jid = j.get("req_id") or j.get("slug")
            url = ((j.get("meta_data") or {}).get("canonical_url")
                   or f"https://{host}{path}/jobs/{jid}?lang=en-us")
            jobs.append(Job(title=clean(j.get("title")), url=url,
                            location=clean(j.get("full_location") or j.get("location_name")),
                            department=clean(j.get("category") or j.get("categories")),
                            posted=clean(j.get("posted_date"))[:10], job_id=clean(jid),
                            type=clean(j.get("employment_type"))))
        page += 1
        if not batch or len(jobs) >= total:
            break
    return Result(filter_jobs(jobs, p, apply_query=False, apply_location=False), total,
                  f"https://{host}{path}/jobs?{urlencode({'keywords': p.query, 'location': p.location})}")
