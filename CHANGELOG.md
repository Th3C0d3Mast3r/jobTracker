# Changelog

All notable changes to JobTracker. Dates are YYYY-MM-DD.

## [1.1.0] - Unreleased

The big one: JobTracker becomes two products in one. A no-account **web app** that keeps everything in your browser, and a **self-hosted Docker** stack with accounts and sync.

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
