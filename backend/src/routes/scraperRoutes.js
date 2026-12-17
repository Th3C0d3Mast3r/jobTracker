import express from "express";
import { spawn } from "child_process";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_DIR = path.resolve(__dirname, "../..");
const PYTHON = process.env.PYTHON_BIN || (process.platform === "win32" ? "python" : "python3");
const TIMEOUT_MS = Number(process.env.JOBSCRAPER_TIMEOUT_MS || 180000);

const router = express.Router();

// Runs `python -m jobscraper stdin` (backend/jobscraper) with a JSON request.
const runJobScraper = (request) =>
  new Promise((resolve, reject) => {
    const py = spawn(PYTHON, ["-m", "jobscraper", "stdin"], {
      cwd: BACKEND_DIR,
      env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    });
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      py.kill();
      reject(new Error(`Scraper timed out after ${TIMEOUT_MS / 1000}s`));
    }, TIMEOUT_MS);
    py.stdout.on("data", (d) => (out += d.toString("utf8")));
    py.stderr.on("data", (d) => (err += d.toString("utf8")));
    py.on("error", (e) => {
      clearTimeout(timer);
      reject(new Error(`Could not start Python (${PYTHON}): ${e.message}`));
    });
    py.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(new Error(err.trim() || `Scraper exited with code ${code}`));
      try {
        resolve(JSON.parse(out));
      } catch {
        reject(new Error(`Scraper returned invalid JSON: ${out.slice(0, 300)}`));
      }
    });
    py.stdin.write(JSON.stringify(request));
    py.stdin.end();
  });

const searchFields = (b) => ({
  mode: b.mode === "agent" ? "agent" : "direct",
  query: b.query ?? b.keyword ?? b.skills ?? b.title ?? "",
  location: b.location ?? b.region ?? "",
  limit: Number(b.limit) || 50,
});

// GET /api/scrape/companies -> the company directory + whether agent mode is available
router.get("/scrape/companies", async (req, res) => {
  try {
    res.json(await runJobScraper({ action: "list" }));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/scrape  { company, mode?, query?, location?, limit? }
router.post("/scrape", async (req, res) => {
  if (!req.body?.company) return res.status(400).json({ error: "Missing company" });
  try {
    res.json(await runJobScraper({ action: "scrape", company: req.body.company, ...searchFields(req.body) }));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/scrape/scan  { companies?: [...] (default all), mode?, query?, location?, limit? }
router.post("/scrape/scan", async (req, res) => {
  try {
    res.json(await runJobScraper({ action: "scan", companies: req.body?.companies, ...searchFields(req.body || {}) }));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/scrape/run  <the scraper's own JSON request>
// Used by the web frontend inside Docker, which has no Python of its own.
router.post("/scrape/run", async (req, res) => {
  const token = process.env.JOBSCRAPER_TOKEN?.trim();
  if (token && (req.get("authorization") ?? "").trim().replace(/^bearer\s+/i, "") !== token) return res.status(401).json({ error: "Missing or wrong JOBSCRAPER_TOKEN" });
  const action = req.body?.action;
  if (!["list", "scrape", "scan", "agent-status"].includes(action)) return res.status(400).json({ error: "Unknown action" });
  try {
    res.json(await runJobScraper(req.body));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
