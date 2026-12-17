# Changelog

All notable changes to Applyd. Dates are YYYY-MM-DD.

## [Unreleased]

### Added
- **New name: Applyd.** The web app is live at https://apply-d.vercel.app. New wordmark and favicon, page titles and share previews. Your data, settings and backups carry over: storage keys are unchanged, and backups exported as JobTracker still import.
- **Email sync** (`/inbox`): connect Gmail read-only and update your applications from up to a year of email. Gmail filters by a job search first; each match is read in the browser and sorted into Applied, Interviewing, Offered or Rejected, grouped by company and role, and matched to applications you already track. Nothing is saved until you review it. Later syncs only read newer mail.
  - Runs entirely in the browser with Google Identity Services: the token stays in memory and no Applyd server sees your email. Only links to emails (ID, subject, date) are kept with applications; other emails keep only their Gmail ID.
  - Works in the web app and in Docker mode. Set `GOOGLE_CLIENT_ID` (the setup wizard asks) or paste a client ID on the page.
- Applications show their linked emails and a history dated from those emails.
- **Deploy on Vercel**: the scraper deploys as its own Vercel project (`backend/api/scrape/run.py`, a Python function), and the web app reaches it through `JOBSCRAPER_URL`. An optional `JOBSCRAPER_TOKEN` keeps strangers off it, on Vercel and in Docker.

### Changed
- Removed the outdated `frontend/pnpm-lock.yaml`; the project uses npm (`package-lock.json`).
- The IndexedDB database is now version 5 (adds a store of already-handled Gmail message IDs). Existing data is kept.

## [1.1.0] - Unreleased

The big one: Applyd becomes two products in one. A no-account **web app** that keeps everything in your browser, and a **self-hosted Docker** stack with accounts and sync.

### Added
- **Job Discovery** across 87 company careers pages, read directly from each company's hiring platform (Workday, Oracle HCM, Greenhouse, Lever, Ashby, SmartRecruiters, Eightfold, Phenom, Avature, SuccessFactors, Jibe, and custom adapters for Amazon, Google, Apple and Atlassian). Sites that block bots open as a link instead.
- **Per-company fine-tuning**: position, location, experience level, team and job type for each company, saved per company.
- **Company logos** for every company (SVG brand marks where available, the site's own icon otherwise).
- **Web app mode**: no sign-up. Applications, watchlist, saved searches and fine-tune settings live in IndexedDB, stay in sync across open tabs, and can be exported and imported as a JSON backup.
- **Docker mode**: `./jobtracker.sh` (or `jobtracker.ps1`) asks whether you want to customise the configuration, writes `.env`, then starts PostgreSQL, the API and the web app. Email/password accounts, sync between devices, `psql`, `backup` and `reset` commands.
- **Application tracking upgrades**: a Saved status, status history per application, job links and notes, search and sorting, status counts that act as filters, undo after delete.
- **Search agent (optional, off by default)**: an LLM can read careers pages itself, using Ollama, any OpenAI-compatible server, or Anthropic. Nothing runs unless you turn it on and provide a model.
- New landing page with the Web app / Docker choice, a redesigned interface in light and dark, and a new footer.

### Changed
- The Express backend uses PostgreSQL when `PGHOST` or `DATABASE_URL` is set, and MongoDB otherwise (the original v1.0 setup).
- Job scraping moved from per-site Node scrapers to the Python `jobscraper` package.

### Fixed
- Toast notifications never appeared.
- Editing an application didn't save.
- The backend crashed at start-up when `ENCRYPTION_KEY` wasn't set, even if Gmail sync was never used.

## [1.0.3] - 2025-11-05
- Gmail sync: fetch job emails from Gmail through Google OAuth (test users only).

## [1.0.2] - 2025-10-27
- Web scraping for a first set of companies.

## [1.0.1] - 2025-10-27
- Authentication working end to end.

## [1.0.0] - 2025-10-19
- Basic create, read, update and delete for applications, frontend and backend.
