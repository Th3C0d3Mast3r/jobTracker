// Server-only bridge to the Python scraper in backend/jobscraper.
// Sends a JSON request on stdin to `python -m jobscraper stdin` and reads JSON back.
// When JOBSCRAPER_URL (Vercel: the scraper project) or BACKEND_URL (Docker) is set, this server has no
// Python, so the request goes to that service's POST /api/scrape/run, which runs the same command there.
// JOBSCRAPER_TOKEN, if set, is sent as a bearer token so only this frontend can use that service.
import { spawn } from "child_process"
import path from "path"

const BACKEND_DIR = process.env.JOBSCRAPER_DIR ?? path.resolve(process.cwd(), "..", "backend")
const PYTHON = process.env.PYTHON_BIN ?? (process.platform === "win32" ? "python" : "python3")
const TIMEOUT_MS = Number(process.env.JOBSCRAPER_TIMEOUT_MS ?? 180_000)

export type ScrapeRequest = {
  action: "list" | "scrape" | "scan" | "agent-status"
  company?: string
  companies?: string[]
  mode?: "direct" | "agent"
  query?: string
  location?: string
  limit?: number
}

export function runJobScraper<T = any>(req: ScrapeRequest): Promise<T> {
  const remote = process.env.JOBSCRAPER_URL || process.env.BACKEND_URL
  if (remote) return runRemote<T>(remote, req)
  return new Promise((resolve, reject) => {
    const py = spawn(PYTHON, ["-m", "jobscraper", "stdin"], {
      cwd: BACKEND_DIR,
      env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    })
    let out = ""
    let err = ""
    const timer = setTimeout(() => {
      py.kill()
      reject(new Error(`Scraper timed out after ${TIMEOUT_MS / 1000}s`))
    }, TIMEOUT_MS)

    py.stdout.on("data", d => (out += d.toString("utf8")))
    py.stderr.on("data", d => (err += d.toString("utf8")))
    py.on("error", e => {
      clearTimeout(timer)
      reject(new Error(`Could not start Python (${PYTHON}): ${e.message}`))
    })
    py.on("close", code => {
      clearTimeout(timer)
      if (code !== 0) return reject(new Error(err.trim() || `Scraper exited with code ${code}`))
      try {
        resolve(JSON.parse(out))
      } catch {
        reject(new Error(`Scraper returned invalid JSON: ${out.slice(0, 300)}`))
      }
    })
    py.stdin.write(JSON.stringify(req))
    py.stdin.end()
  })
}

async function runRemote<T>(base: string, req: ScrapeRequest): Promise<T> {
  const token = process.env.JOBSCRAPER_TOKEN?.trim()
  const res = await fetch(`${base.replace(/\/$/, "")}/api/scrape/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(req),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.error ?? `Scraper service answered ${res.status}`)
  return body as T
}
