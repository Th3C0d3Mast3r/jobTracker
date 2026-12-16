# jobscraper

Pulls open roles from company careers sites. Used by the `/scraping` page through
`frontend/app/api/scrape` (and the Express routes in `src/routes/scraperRoutes.js`).

```
pip install requests beautifulsoup4 lxml          # required
pip install playwright && playwright install chromium   # only for companies marked render=True
```

## Two modes

**direct** (default): Python calls the careers site's own JSON API or parses its HTML.
Most companies run on a hosted hiring platform, so one adapter covers many of them:

| adapter | companies (examples) |
|---|---|
| workday | NVIDIA, Intel, Cisco, Salesforce, Adobe, Citi, Barclays, Visa, Mastercard, PayPal, Airbus, … |
| oracle_hcm | Oracle, JPMorgan Chase, Dell, Uber, Honeywell, KPMG |
| greenhouse / lever / ashby / smartrecruiters | Stripe, Canonical, Razorpay, Groww, Paytm, CRED, Notion, Docker, Bosch, Swiggy |
| jibe, eightfold, phenom, avature, successfactors | AMD, HERE, Schneider · Netflix · BCG · Deloitte, Siemens · EY |
| amazon, google, apple, atlassian | their own sites |
| link | sites that block bots or only build the job list in the browser: we return the careers link |

Sites that refuse automated access (HTTP 403, bot checks) are never worked around: they return an
error or link instead.

**agent**: an LLM reads the careers pages itself (`agent/`). It is **off** until you set:

```
JOBSCRAPER_AGENT_ENABLED=1
JOBSCRAPER_LLM_PROVIDER=ollama            # or openai_compatible (LM Studio, vLLM…) or anthropic
JOBSCRAPER_LLM_MODEL=llama3.1:8b          # anthropic default: claude-opus-5-5
JOBSCRAPER_LLM_BASE_URL=http://localhost:11434
# anthropic: pip install anthropic, then `ant auth login` or set ANTHROPIC_API_KEY
```

## Command line

```
python -m jobscraper list
python -m jobscraper scrape nvidia --query "software engineer" --location India --summary
python -m jobscraper scan --ids google,amazon,nvidia --query sde --location Bangalore --summary
python -m jobscraper scan --query engineer --location India --summary     # every company
python -m jobscraper detect https://careers.example.com   # which platform does a site use?
python -m jobscraper agent-status
```

## Adding a company

Run `detect` on its careers page, then add one line to `companies.py`, e.g.

```python
WD("nvidia", "NVIDIA", CHIP, "nvidia", "wd5", "NVIDIAExternalCareerSite"),
C("stripe", "Stripe", ENT, "https://stripe.com/jobs/search", "greenhouse", board="stripe"),
```
