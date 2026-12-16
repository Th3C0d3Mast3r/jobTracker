// Server-only bridge to the Python scraper in backend/jobscraper.
// Sends a JSON request on stdin to `python -m jobscraper stdin` and reads JSON back.
// When BACKEND_URL is set (the Docker setup, where this container has no Python), the request goes
// to the backend's POST /api/scrape/run instead, which runs the same command there.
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
  if (process.env.BACKEND_URL) return runRemote<T>(req)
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

async function runRemote<T>(req: ScrapeRequest): Promise<T> {
  const res = await fetch(`${process.env.BACKEND_URL!.replace(/\/$/, "")}/api/scrape/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.error ?? `Scraper service answered ${res.status}`)
  return body as T
}
