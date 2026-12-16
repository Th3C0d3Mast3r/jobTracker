<br />

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark.svg" />
    <img src="docs/brand/logo.svg" alt="JobTracker logo: a ledger card with one row marked" width="112" />
  </picture>
</p>

<h1 align="center">JobTracker</h1>

<p align="center">
  <b>Every application, accounted for.</b><br />
  One search across the careers pages of 87 companies, and one ledger for everything you apply to.<br />
  Runs in your browser with no account, or on your own machine with Docker.
</p>

<p align="center">
  <a href="CHANGELOG.md"><img alt="Version 1.1.0" src="https://img.shields.io/badge/version-1.1.0-E04E24?style=flat-square&labelColor=1A1511" /></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-6B6158?style=flat-square&labelColor=1A1511" /></a>
  <img alt="Next.js 15" src="https://img.shields.io/badge/Next.js-15-6B6158?style=flat-square&labelColor=1A1511&logo=nextdotjs&logoColor=F9F6F2" />
  <img alt="Node.js 22" src="https://img.shields.io/badge/Node.js-22-6B6158?style=flat-square&labelColor=1A1511&logo=nodedotjs&logoColor=F9F6F2" />
  <img alt="Python 3.10+" src="https://img.shields.io/badge/python-3.10%2B-6B6158?style=flat-square&labelColor=1A1511&logo=python&logoColor=F9F6F2" />
  <img alt="PostgreSQL 16" src="https://img.shields.io/badge/PostgreSQL-16-6B6158?style=flat-square&labelColor=1A1511&logo=postgresql&logoColor=F9F6F2" />
  <a href="#docker"><img alt="Docker ready" src="https://img.shields.io/badge/docker-ready-6B6158?style=flat-square&labelColor=1A1511&logo=docker&logoColor=F9F6F2" /></a>
  <br />
  <a href="#the-companies"><img alt="87 companies" src="https://img.shields.io/badge/companies-87-E04E24?style=flat-square&labelColor=1A1511" /></a>
  <a href="#the-web-app"><img alt="Web app: launching soon" src="https://img.shields.io/badge/web%20app-launching%20soon-E04E24?style=flat-square&labelColor=1A1511" /></a>
  <img alt="Sign-ups needed: none" src="https://img.shields.io/badge/sign--ups%20needed-none-6B6158?style=flat-square&labelColor=1A1511" />
  <a href="https://github.com/Th3C0d3Mast3r/jobTracker/commits"><img alt="Last commit" src="https://img.shields.io/github/last-commit/Th3C0d3Mast3r/jobTracker?style=flat-square&labelColor=1A1511&color=6B6158" /></a>
  <a href="https://github.com/Th3C0d3Mast3r/jobTracker/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/Th3C0d3Mast3r/jobTracker?style=flat-square&labelColor=1A1511&color=6B6158" /></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#a-tour">Tour</a> ·
  <a href="#the-companies">Companies</a> ·
  <a href="#docker">Docker</a> ·
  <a href="#local-development">Local development</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#security">Security</a> ·
  <a href="#troubleshooting">Troubleshooting</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<br />

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/01-landing-light.png" />
    <img src="docs/screenshots/01-landing-dark.png" alt="JobTracker landing page: 'Every application, accounted for.' with a sample ledger of applications" width="900" />
  </picture>
</p>

> [!NOTE]
> **The hosted web app is launching soon.** You'll be able to open it and start tracking straight away: no account, no install, with everything stored in your own browser. Until then, run it [locally](#local-development) or [with Docker](#docker). It's the same app either way.

<br />

## Why JobTracker?

Job hunting means twenty browser tabs, a spreadsheet you stopped updating in week two, and no idea which company you heard back from. JobTracker puts the search and the follow-up in one place.

| | |
|---|---|
| **One search, 87 careers pages** | Type a role and a place once. JobTracker reads each company's own hiring platform and brings back real openings with links. |
| **Fine-tune per company** | Different keywords, city, experience level, team or job type for each company, remembered between visits. |
| **A ledger, not a spreadsheet** | Saved → Applied → Interviewing → Offered or Rejected, with a status history for every application, notes, links, search and sorting. |
| **Save straight from a search** | One click turns an opening into a tracked application. Jobs you already track are marked. |
| **No account needed** | The web app keeps everything in your browser's IndexedDB. Nothing to sign up for, nothing stored on a server. |
| **Or host it yourself** | One command starts the Docker stack: PostgreSQL, accounts, and sync between your laptop and phone. |
| **You own your data** | Export a JSON backup in the web app, or `pg_dump` your own database in Docker. |
| **Honest scraping** | Sites that block bots are never worked around. You get a link to their careers page instead. |
| **Light and dark** | A calm, paper-and-ink interface that follows your system theme. |

<br />

## Two ways to run it

The landing page always offers both, and you can switch from the profile menu.

| | Web app | Docker (self-hosted) |
|---|---|---|
| **Your data** | This browser's IndexedDB | PostgreSQL on your machine |
| **Account** | None, just a name | Email and password |
| **Sync** | Between open tabs | Between devices and browsers |
| **Job search** | Through the site's server | Inside the backend container |
| **Backups** | Export / import a JSON file | `./jobtracker.sh backup` (SQL dump) |
| **Best for** | Trying it, one computer | Several devices, keeping data on hardware you control |

<br />

## Quick start

### Docker (recommended for self-hosting)

You need **Docker Desktop** (macOS, Windows) or **Docker Engine with Compose v2** (Linux).

```sh
git clone https://github.com/Th3C0d3Mast3r/jobTracker.git
cd jobTracker
```

<table>
<tr><th>Linux / macOS</th><th>Windows (PowerShell)</th></tr>
<tr>
<td>

```sh
./jobtracker.sh
```

</td>
<td>

```powershell
powershell -ExecutionPolicy Bypass -File .\jobtracker.ps1
```

</td>
</tr>
</table>

It asks whether you want to customise the configuration (press <kbd>Enter</kbd> for sensible defaults), builds the images, and opens on **http://localhost:3000**. Create your account there: the first one is always allowed. More in [Docker](#docker).

### Web app, locally

You need **Node.js 20+** and **Python 3.10+**.

```sh
pip install -r backend/requirements.txt
cd frontend
npm install
npm run dev
```

Open **http://localhost:3000** and choose **Web app**. Details in [Local development](#local-development).

<br />

## A tour

### 1 · Choose how to run it

First visit? Pick the web app (no account, data in this browser) or sign in to your own Docker server. The choice is always on the landing page.

<p align="center"><img src="docs/screenshots/02-choose.png" alt="Two panels: Web app (data in this browser, no account) and Docker (PostgreSQL, email and password, sync across devices)" width="860" /></p>

### 2 · Your ledger

Every application in one list with its company's logo, location and how long ago it changed. The status strip counts each stage and doubles as a filter. Change a status from the dropdown; JobTracker keeps the history. Search across company, role, location and notes, and sort however you like. Deleted something by mistake? **Undo**.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/03-dashboard-light.png" alt="Applications ledger, light theme" /></td>
<td width="50%"><img src="docs/screenshots/03-dashboard-dark.png" alt="Applications ledger, dark theme" /></td>
</tr>
</table>

### 3 · Find openings

Enter a role and a place, pick a category (or **★ Watchlist**), and scan. Six companies are read at a time, with a progress bar and a **Stop** button. Each card then shows how many jobs matched and when it was last scanned. Save searches you run often.

<p align="center"><img src="docs/screenshots/06-discovery.png" alt="Job Discovery: search bar, category chips and company cards showing job counts after a scan" width="860" /></p>

### 4 · Read the results

All results in one side panel, grouped by company, with the experience level worked out from each title. Narrow them by location, experience, team or job type, then **Save** an opening (to apply later) or mark it **Applied**. It lands in your ledger straight away.

<p align="center"><img src="docs/screenshots/07-results.png" alt="Results panel with filters and Save / Applied buttons for each job" width="860" /></p>

### 5 · Fine-tune one company

Every company card has a sliders button. Set its own keywords (or click a role chip), location (from the places that company is actually hiring in), experience levels, teams and job types. The card shows your settings as tags, and the next scan uses them.

<p align="center"><img src="docs/screenshots/08-fine-tune.png" alt="Fine-tune dialog for Oracle: role chips, location, and experience levels with counts" width="860" /></p>

### 6 · Self-hosted: sign in, and it syncs

On your own Docker server, the second panel becomes a sign-in form. The header shows the sync state; the profile menu has **Sync now**, backups and **Sign out**.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/09-docker-signin.png" alt="Docker server landing panel with a sign-in form" /></td>
<td width="50%"><img src="docs/screenshots/10-docker-dashboard.png" alt="Ledger on a Docker server with the 'Synced' badge and the account menu open" /></td>
</tr>
</table>

<br />

## The web app

> **Launching soon** as a hosted site. Everything below already works when you run it locally.

The web app is the whole of JobTracker with no server-side storage at all:

- **Nothing to sign up for.** You give it a name (optional) and start.
- **Your data stays in this browser**, in IndexedDB: applications and their history, watchlist, saved searches, per-company fine-tune settings, and the last scan of each company.
- **Live across tabs.** Change something in one tab and every other open tab updates instantly.
- **Backups are files.** Profile menu → **Export backup** saves a JSON file; **Import backup** restores it, on this or any other browser.
- **Job search goes through the site's server**, because browsers can't read other sites' careers pages directly. Only your search (keywords, place, company) is sent, and nothing is stored there.

> [!WARNING]
> Clearing this site's data in your browser (or using a private window) deletes your tracker. Export a backup now and then, or use [Docker](#docker) if you want a server copy.

<br />

## The companies

87 companies across ten categories. Most use a hosted hiring platform with a public job API, so one adapter covers many of them.

<details>
<summary><b>Full list</b></summary>

| Category | Companies |
|---|---|
| **Big Tech** | Google, Apple, Amazon, Amazon Prime Video, Microsoft, Netflix, Uber, Meta†, LinkedIn†, Spotify†, IBM†, Huawei† |
| **Semiconductors & Hardware** | NVIDIA, Intel, Qualcomm, AMD, Samsung, Logitech, Dell Technologies, HP, ASUS† |
| **Enterprise Software & Cloud** | Oracle, Cisco, Salesforce, VMware (Broadcom), Adobe, Atlassian, Canonical, HERE Technologies, Notion, Stripe |
| **Security & Developer Tools** | Palo Alto Networks, CrowdStrike, Docker, JetBrains, Postman, BrowserStack, Kubernetes (CNCF)† |
| **Banking & Finance** | JPMorgan Chase, Citi, Barclays, Bank of America, Mastercard, Visa, PayPal, BlackRock, Deutsche Bank†, UBS†, Goldman Sachs†, HSBC†, BNP Paribas†, BNY† |
| **Consulting & Services** | KPMG (India), EY, Deloitte (US), Accenture, BCG, Capgemini†, McKinsey & Company†, Larsen & Toubro† |
| **Automotive, Aerospace & Industrial** | Bosch, Siemens, Honeywell, Schneider Electric, Rolls-Royce, Airbus, Continental‡, Mercedes-Benz†, Tesla† |
| **Consumer & Retail** | Unilever, Swiggy, Nestlé†, Walmart†, Kroger Technology†, Flipkart†, The Souled Store†, Nykaa†, Zomato (Eternal)†, Delhivery† |
| **Indian Startups** | Razorpay, Paytm, CRED, Groww, PhonePe†, Zerodha† |
| **Media & Telecom** | JioHotstar (JioStar), Jio† |

† **Link only**: the site blocks automated access or only builds its job list in the browser, so JobTracker opens its careers page for you.
‡ Needs the optional headless browser (`INSTALL_BROWSER=true` in Docker).

</details>

| Platform | Used by (examples) |
|---|---|
| Workday | NVIDIA, Intel, Cisco, Salesforce, Adobe, Citi, Visa, Mastercard, PayPal, Airbus |
| Oracle HCM | Oracle, JPMorgan Chase, Dell, Uber, Honeywell, KPMG |
| Greenhouse · Lever · Ashby · SmartRecruiters | Stripe, Canonical, Razorpay, Groww, Paytm, CRED, Notion, Docker, Bosch, Swiggy |
| Eightfold · Jibe · Phenom · Avature · SuccessFactors | Microsoft, Qualcomm, Netflix · AMD, HERE · BCG · Deloitte, Siemens · EY |
| Their own sites | Amazon, Google, Apple, Atlassian |

Adding a company is usually one line. See [`backend/jobscraper/README.md`](backend/jobscraper/README.md).

<br />

## Docker

### What the launcher does

`./jobtracker.sh` (or `jobtracker.ps1`) checks that Docker is installed and running, then **asks first**:

```text
■ JobTracker setup
  Web app, API and PostgreSQL, all on this machine.

  No settings yet. Defaults: web app on port 3000, sign-ups open, search agent off,
  and a random database password and login secret.
  Do you want to make custom changes to the configuration? [y/N]: y

Web
  Port for the web app (http://localhost:<port>) [3000]:
  Let other devices on your network open it? (needed to sync your phone or laptop) [Y/n]:
  Let new people create accounts? (the first account is always allowed) [Y/n]: n

Database (PostgreSQL)
  Database user [jobtracker]:
  Database name [jobtracker]:
  Generate a new random database password? [Y/n]:
  Generate a new login secret? (signs everyone out) [y/N]:

Job search
  Install a headless browser for JavaScript-only career sites? (+~400 MB) [y/N]:
  Turn on the search agent? (needs a model you run, or an API key) [y/N]:

Other
  Time zone (e.g. Asia/Kolkata) [UTC]: Asia/Kolkata

Saved to .env
  Web app        http://localhost:3000  (also reachable from your network)
  Sign-ups       closed (first account only)
  Database       jobtracker@jobtracker, password Xq7…(24 chars)
  Login secret   pL2…(48 chars)
  Browser        false
  Search agent   off
```

Your answers go into **`.env`** (git-ignored, `chmod 600`). Next time it offers to keep them. Then it runs `docker compose up -d --build` and waits until the site answers.

> On Windows the wizard runs inside a tiny Alpine container (`docker compose run --rm setup`), so it behaves the same everywhere.

### What runs

| Service | Image | What it does | Reachable from |
|---|---|---|---|
| `frontend` | `node:22-alpine`, Next.js standalone | The web app. Forwards `/api/server/*` to the backend, so the browser only ever talks to this one port | Port `WEB_PORT` (3000) on `WEB_BIND` |
| `backend` | `node:22-bookworm-slim` + Python venv | Accounts, sync API and the Python job scraper | Only the Docker network |
| `db` | `postgres:16-alpine` | Your data, in the `jobtracker_pgdata` volume | Only the Docker network |
| `setup` | `alpine:3.20` | The configuration wizard. Never started by `up` | – |
| `adminer` | `adminer:4` | Optional database browser: `docker compose --profile tools up -d adminer` | `127.0.0.1:8081` only |

The containers start in order: the backend waits for a healthy database, the frontend for a healthy backend. All restart automatically unless you stop them.

### Commands

| Command | What it does |
|---|---|
| `./jobtracker.sh` | Ask about settings, build, start, wait until it's up |
| `./jobtracker.sh config` | Change settings only (then `./jobtracker.sh` to apply) |
| `./jobtracker.sh down` | Stop everything. Your data stays in the volume |
| `./jobtracker.sh logs [service]` | Follow logs, e.g. `logs backend` |
| `./jobtracker.sh status` | Show the containers and their health |
| `./jobtracker.sh psql` | Open a SQL shell on your database |
| `./jobtracker.sh backup` | Save the whole database to `jobtracker-backup-<date>.sql` |
| `./jobtracker.sh reset` | **Delete** the database and every account (asks you to type `DELETE`) |

The same commands work as `.\jobtracker.ps1 <command>` on Windows. Plain `docker compose up -d` also works: it uses `.env` if there is one, otherwise the defaults, and the backend log tells you how to customise.

### Settings (`.env`)

| Variable | Default | Meaning |
|---|---|---|
| `WEB_PORT` | `3000` | Port for the web app |
| `WEB_BIND` | `0.0.0.0` | `0.0.0.0` lets other devices on your network open it; `127.0.0.1` keeps it on this machine |
| `POSTGRES_USER` / `POSTGRES_DB` | `jobtracker` | Database user and name |
| `POSTGRES_PASSWORD` | random (wizard) / `jobtracker` (plain compose) | Only applied when the database is first created |
| `JWT_SECRET` | random (wizard) / generated and stored in the database | Signs login tokens. Changing it signs everyone out |
| `ALLOW_SIGNUP` | `true` | Whether new people can create accounts. The first account is always allowed |
| `INSTALL_BROWSER` | `false` | Adds Playwright + Chromium for JavaScript-only sites (bigger image) |
| `JOBSCRAPER_AGENT_ENABLED` | `false` | Turns on the optional search agent |
| `JOBSCRAPER_LLM_PROVIDER` | – | `ollama`, `openai_compatible` or `anthropic` |
| `JOBSCRAPER_LLM_MODEL` / `_BASE_URL` / `_API_KEY` | – | The model to use. `host.docker.internal` reaches a model running on the host (e.g. Ollama) |
| `TZ` | `UTC` | Container time zone |

See [`.env.example`](.env.example) for a commented template.

### How sync works

1. The browser keeps working from its own IndexedDB copy, so the app stays instant and works offline.
2. Every change is queued and sent to the server shortly afterwards.
3. Other devices pull changes every 20 seconds and whenever their window regains focus.
4. If the same item was changed in two places, the most recent change wins.
5. Signing out sends anything still queued, then deletes this browser's copy.

Scan results stay on each device (they're refreshed often anyway); applications, watchlist, saved searches, fine-tune settings and your name sync.

In PostgreSQL everything lives in one `records` table (JSON per item, versioned for sync), with read-only views for querying it yourself:

```sql
SELECT email, company, position, status, added_at FROM applications ORDER BY added_at DESC;
-- also: watchlist, saved_searches, company_filters (and the users table)
```

<br />

## Local development

### Web app

```sh
pip install -r backend/requirements.txt   # Python 3.10+, for Job Discovery
cd frontend
npm install
npm run dev                                # http://localhost:3000
```

The frontend runs the scraper as `python -m jobscraper` from the `backend` folder. If your Python isn't called `python` (Windows) or `python3` (elsewhere), set `PYTHON_BIN`.

### The Docker mode, without Docker

Useful when working on accounts and sync. You need a PostgreSQL server.

```sh
# 1. backend, in PostgreSQL mode
cd backend && npm install
PGHOST=localhost PGUSER=postgres PGPASSWORD=postgres PGDATABASE=jobtracker node server.js   # :6500

# 2. frontend, pointed at it
cd frontend
JOBTRACKER_DEPLOYMENT=docker BACKEND_URL=http://localhost:6500 npm run dev
```

The backend creates its tables on start-up.

### Useful environment variables

| Where | Variable | Meaning |
|---|---|---|
| frontend | `JOBTRACKER_DEPLOYMENT` | `docker` shows the sign-in form and enables sync |
| frontend | `BACKEND_URL` | Backend address. When set, job search also runs there |
| frontend | `PYTHON_BIN`, `JOBSCRAPER_DIR`, `JOBSCRAPER_TIMEOUT_MS` | Local scraper: interpreter, `backend` folder, time limit (180 s) |
| backend | `PGHOST` … `PGDATABASE` or `DATABASE_URL` | PostgreSQL connection. When neither is set the backend uses MongoDB (`MONGO_URI`), the original v1.0 setup |
| backend | `JWT_SECRET`, `ALLOW_SIGNUP`, `PORT` | See [Settings](#settings-env) |
| scraper | `JOBSCRAPER_AGENT_*`, `JOBSCRAPER_LLM_*` | Search agent (off by default) |

### Try the scraper on its own

```sh
cd backend
python -m jobscraper list                                   # every company and how it's read
python -m jobscraper scrape nvidia --query "software engineer" --location India --summary
python -m jobscraper scan --query engineer --location India --summary          # every company
python -m jobscraper scan --ids stripe,razorpay,groww --query backend --summary
```

<br />

## How it works

```mermaid
flowchart LR
  subgraph Browser
    UI["Next.js UI"] <--> IDB[("IndexedDB<br/>your data")]
  end
  UI -- "search" --> NEXT["Next.js server<br/>/api/scrape"]
  NEXT -- "web app" --> PY["Python jobscraper"]
  NEXT -- "Docker" --> API["Express backend"]
  API --> PY
  PY -- "public job APIs" --> ATS["Workday · Oracle HCM · Greenhouse · …"]
  UI -- "sync (Docker)" --> PROXY["/api/server proxy"] --> API
  API <--> PG[("PostgreSQL")]
```

- **The UI always reads and writes IndexedDB.** In the web app that's the only copy. In Docker mode each account gets its own local database, and a sync engine keeps it in step with PostgreSQL.
- **Job search** sends `{company, keywords, place}` to the server, which runs the Python scraper. In Docker the frontend container has no Python, so the request goes to the backend.
- **The scraper** calls each company's hiring platform the way its own careers page does, normalises the results, and filters by place. Per-company experience, team and job-type filters run in the browser.

### Project structure

```
jobTracker/
├── frontend/                    # Next.js 15 app (App Router, Tailwind v4, shadcn/ui)
│   ├── app/                     #   landing, /dashboard, /scraping, API routes
│   │   └── api/                 #   scrape, logo, runtime, server/[...path] (proxy to the backend)
│   ├── components/              #   ledger, discovery cards, fine-tune dialog, results panel, …
│   └── lib/                     #   db.ts (IndexedDB), sync.ts, session.ts, facets.ts, …
├── backend/
│   ├── server.js                # Express: /api/v2 (accounts + sync), /api/scrape, legacy v1 routes
│   ├── src/sql/                 #   PostgreSQL schema, migrations, accounts and sync routes
│   ├── jobscraper/              # Python: adapters per hiring platform, company list, optional agent
│   ├── requirements.txt
│   └── Dockerfile
├── setup/wizard.sh              # configuration wizard (POSIX sh)
├── jobtracker.sh / .ps1         # launchers
├── docker-compose.yml
├── .env.example
└── docs/                        # logo and screenshots used here
```

<br />

## Security

JobTracker holds a list of where you've applied: not secret, but personal. Here's what protects it, and what doesn't.

**Web app**
- Your tracker never leaves your browser. The server only sees what you search for, and doesn't store it.
- Anyone who can use your browser profile can see your tracker, as with any site data. There is no password on the web app.

**Docker: who can reach it**
- Only the web port is published. **PostgreSQL and the backend are not reachable from outside Docker**; the browser talks to the backend through the frontend's `/api/server` proxy.
- By default the web port listens on all interfaces, so devices on your network can sync. Set `WEB_BIND=127.0.0.1` to keep it on the machine itself.
- The optional Adminer database browser listens on `127.0.0.1` only.

**Docker: accounts**
- Passwords are hashed with **bcrypt** (cost 12) and must be at least 8 characters. Wrong email and wrong password give the same message.
- Logins return a signed token (HS256, valid 30 days), kept in the browser's `localStorage`. The signing secret is random: 48 characters from the wizard, or generated on first start and stored in the database.
- Turn off `ALLOW_SIGNUP` once your accounts exist. The first account can always be created, so **create yours before anyone else can reach the server**.

**Docker: data**
- Every sync request is scoped to the signed-in account; one account can't read or write another's records.
- Only known kinds of data are accepted, with limits on size (64 KB per item, 500 changes per request, 4 MB per request).
- `.env` holds your database password, login secret and any API key. It's git-ignored and written with `chmod 600`. `backend/.env` from the original setup is excluded from the Docker image.
- Both app containers run as the unprivileged `node` user.

**Job search**
- The scraper only calls public job APIs and careers pages, at most six companies at a time from the UI. It never tries to get past bot checks, logins or CAPTCHAs: blocked sites become a link.
- The logo route only accepts plain domain names and fetches icons through Google's favicon service, so it can't be pointed at addresses on your network.
- The search agent is **off** unless you turn it on, and its API key stays on the server.

### Real risks that remain

1. **No HTTPS out of the box.** On your LAN, passwords and tokens travel unencrypted. If anyone else shares that network, or you want access from outside, put a reverse proxy with HTTPS in front (Caddy, Traefik, Nginx Proxy Manager) or use a VPN such as Tailscale or WireGuard. **Don't port-forward it to the internet.**
2. **No login rate limiting yet.** Someone who can reach the server can guess passwords as fast as it answers. Use a long password, keep sign-ups closed, and keep it off the internet.
3. **Tokens live in `localStorage`.** A cross-site scripting bug would let a script read them. React escapes everything it displays and JobTracker never renders data as raw HTML, but there's no Content-Security-Policy yet.
4. **No password reset or email verification.** Lost a password? Reset it in the database (`./jobtracker.sh psql`) or create a new account.
5. **Containers aren't locked down further** (no read-only filesystem or dropped capabilities yet).
6. **Images aren't pinned by digest.** Builds use the latest `node`, `postgres` and Python packages, which brings fixes but also trusts those publishers.
7. **The legacy v1 API** (MongoDB, Gmail sync) is still in the backend for the original setup. The Docker stack doesn't use or configure it.
8. **No independent audit.** These protections were designed and tested by the author.

### Before you open it to other devices

- [ ] Your account exists, and `ALLOW_SIGNUP=false` (`./jobtracker.sh config`).
- [ ] Your password is long and not reused anywhere.
- [ ] No port-forward on your router. Check from mobile data.
- [ ] HTTPS (reverse proxy) or a VPN if anyone else shares the network.
- [ ] `.env` isn't committed and isn't readable by other users.
- [ ] A recent `./jobtracker.sh backup` is somewhere safe.

Found a security problem? Please open a private security advisory on GitHub rather than a public issue.

<br />

## Troubleshooting

<details>
<summary><b>A company shows "Open the careers page" instead of jobs</b></summary>

That site blocks automated access or only builds its job list in the browser. JobTracker doesn't work around that; it gives you the link. Companies marked ‡ in [the list](#the-companies) work with `INSTALL_BROWSER=true`.
</details>

<details>
<summary><b>"Rate limited, try again in a few minutes"</b></summary>

The company's hiring platform asked JobTracker to slow down (HTTP 429), most often Microsoft. Wait a few minutes and rescan that company.
</details>

<details>
<summary><b>Some results don't contain my keywords in the title</b></summary>

A few sites (Swiggy, KPMG, Unilever) match keywords against the whole job description. Narrow the results with the filters in the results panel, or fine-tune that company.
</details>

<details>
<summary><b>The backend log says "PostgreSQL rejected the password"</b></summary>

PostgreSQL keeps the password the database was created with. Put that one in `.env` as `POSTGRES_PASSWORD` (the plain-compose default is `jobtracker`), or start over with `./jobtracker.sh reset`, which deletes the data.
</details>

<details>
<summary><b>Port 3000 is already in use</b></summary>

Run `./jobtracker.sh config` and pick another port, then `./jobtracker.sh`.
</details>

<details>
<summary><b>Can't open it from my phone or another computer</b></summary>

Check that `WEB_BIND` is `0.0.0.0`, then open `http://<server's LAN IP>:3000`. On Linux, allow the port through the firewall (for example `sudo ufw allow 3000/tcp`).
</details>

<details>
<summary><b>Windows says running scripts is disabled</b></summary>

Use `powershell -ExecutionPolicy Bypass -File .\jobtracker.ps1`. It only applies to that one run.
</details>

<details>
<summary><b>Job Discovery says Python isn't found (local development)</b></summary>

Install Python 3.10+, run `pip install -r backend/requirements.txt`, and set `PYTHON_BIN` if your interpreter has a different name.
</details>

<br />

## Responsible use

JobTracker reads public job listings for your own job search. Please keep it that way: don't use it to harvest listings at scale or republish them, and respect each site's terms. It already scans gently and steps back from any site that refuses automated access. Company names and logos belong to their owners and are shown only to identify them. JobTracker isn't affiliated with any of the companies listed.

<br />

## Roadmap

| Version | What | Status |
|---|---|---|
| v1.0.x | CRUD tracker, auth, first scrapers, Gmail sync | Released 2025 |
| v1.1.0 | 87 companies, fine-tuning, logos, IndexedDB web app, Docker with PostgreSQL and sync | Testing |
| next | Hosted web app | Launching soon |
| later | Login rate limiting, HTTPS guide, stricter containers, more companies | Planned |

Full details in the [changelog](CHANGELOG.md).

<br />

## License

[MIT](LICENSE).

<br />

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark.svg" />
    <img src="docs/brand/logo.svg" alt="" width="40" />
  </picture><br />
  Designed and built by <a href="https://deveshacharya.is-a.dev"><b>Devesh Acharya</b></a>
</p>
