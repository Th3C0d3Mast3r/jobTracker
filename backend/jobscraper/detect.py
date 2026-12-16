"""Guess which hiring platform a careers page uses, to help add new companies."""
from __future__ import annotations

import re

from .core import make_session

SIGNATURES = {
    "workday": r"https://([a-z0-9]+)\.(wd\d+)\.myworkdayjobs\.com/(?:[a-z]{2}-[A-Z]{2}/)?([A-Za-z0-9_\-]+)",
    "greenhouse": r"greenhouse\.io/(?:embed/job_board\?for=)?([a-z0-9_\-]+)",
    "lever": r"jobs\.(?:eu\.)?lever\.co/([a-z0-9_\-]+)",
    "ashby": r"jobs\.ashbyhq\.com/([a-z0-9_\-]+)",
    "smartrecruiters": r"smartrecruiters\.com/([A-Za-z0-9_\-]+)",
    "oracle_hcm": r"([a-z0-9]+\.fa\.[a-z0-9.]*oraclecloud\.com)/hcmUI/CandidateExperience/[a-z]+/sites/([A-Za-z0-9_]+)",
    "eightfold": r"eightfold\.ai",
    "phenom": r"phApp\.ddo",
    "successfactors": r"rmkcdn|jobTitle-link",
    "avature": r"avature",
    "jibe": r"jibe|icims",
}

HINTS = {
    "workday": 'WD("id", "Name", CATEGORY, tenant="{0}", wd="{1}", site="{2}")',
    "greenhouse": 'C(..., "greenhouse", board="{0}")',
    "lever": 'C(..., "lever", slug="{0}")',
    "ashby": 'C(..., "ashby", board="{0}")',
    "smartrecruiters": 'C(..., "smartrecruiters", company_id="{0}")',
    "oracle_hcm": 'C(..., "oracle_hcm", host="{0}", site="{1}")',
}


def detect(url: str) -> dict:
    s = make_session()
    try:
        r = s.get(url, timeout=25, headers={"Accept": "text/html,*/*"})
    except Exception as e:
        return {"url": url, "error": f"{type(e).__name__}: {e}"}
    found = []
    for name, pat in SIGNATURES.items():
        m = re.search(pat, r.text + " " + r.url, re.I)
        if m:
            entry = {"ats": name, "match": m.group(0)[:150]}
            if name in HINTS and m.groups():
                entry["registry_line"] = HINTS[name].format(*m.groups())
            found.append(entry)
    jsonld = len(re.findall(r'"@type"\s*:\s*"JobPosting"', r.text))
    return {"url": r.url, "status": r.status_code, "platforms": found, "jsonld_jobs": jsonld,
            "suggestion": found[0]["ats"] if found else ("generic" if jsonld else "link (or agent mode)")}
