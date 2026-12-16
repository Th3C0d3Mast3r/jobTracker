"""jobscraper: pulls open roles from company careers sites.

Two modes:
  direct  - Python talks to the careers site / hiring platform directly (requests + BeautifulSoup).
  agent   - an LLM (local or via API key) browses the careers site itself. Off unless configured;
            see agent/config.py.
"""
from .runner import list_companies, scrape_company, scrape_many  # noqa: F401
