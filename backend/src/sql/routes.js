// Accounts and sync for the self-hosted version. Mounted at /api/v2 when PostgreSQL is configured.
import express from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { pool, jwtSecret } from "./db.js";

const router = express.Router();
const SYNCED_STORES = new Set(["jobs", "watchlist", "searches", "prefs", "meta"]);
const SYNCED_META_KEYS = new Set(["profile"]);
const MAX_CHANGES = 500;
const MAX_RECORD_BYTES = 64 * 1024;

const signupsOpen = () => (process.env.ALLOW_SIGNUP ?? "true").toLowerCase() !== "false";
const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name });
const normEmail = (e) => String(e ?? "").trim().toLowerCase();

async function issueToken(user) {
  return jwt.sign({ sub: user.id, email: user.email }, await jwtSecret(), { expiresIn: "30d" });
}

async function requireUser(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "Sign in first" });
  try {
    const claims = jwt.verify(token, await jwtSecret());
    const { rows } = await pool.query(`SELECT id, email, name FROM users WHERE id = $1`, [claims.sub]);
    if (!rows[0]) return res.status(401).json({ error: "This account no longer exists" });
    req.user = rows[0];
    next();
  } catch {
    res.status(401).json({ error: "Your session has expired. Sign in again." });
  }
}

// GET /api/v2/config -> what the sign-in screen needs to know
router.get("/config", async (req, res) => {
  const { rows } = await pool.query(`SELECT count(*)::int AS n FROM users`);
  res.json({ signup: signupsOpen() || rows[0].n === 0, users: rows[0].n });
});

// POST /api/v2/auth/register { email, password, name }
router.post("/auth/register", async (req, res) => {
  const email = normEmail(req.body?.email);
  const password = String(req.body?.password ?? "");
  const name = String(req.body?.name ?? "").trim().slice(0, 60);
  const { rows: count } = await pool.query(`SELECT count(*)::int AS n FROM users`);
  if (!signupsOpen() && count[0].n > 0) return res.status(403).json({ error: "Sign-ups are turned off on this server." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Enter a valid email address." });
  if (password.length < 8) return res.status(400).json({ error: "Use a password of at least 8 characters." });
  try {
    const hash = await bcrypt.hash(password, 12);
    const { rows } = await pool.query(
      `INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id, email, name`,
      [email, name || email.split("@")[0], hash]
    );
    res.status(201).json({ token: await issueToken(rows[0]), user: publicUser(rows[0]) });
  } catch (e) {
    if (e.code === "23505") return res.status(409).json({ error: "An account with this email already exists. Sign in instead." });
    throw e;
  }
});

// POST /api/v2/auth/login { email, password }
router.post("/auth/login", async (req, res) => {
  const { rows } = await pool.query(`SELECT * FROM users WHERE email = $1`, [normEmail(req.body?.email)]);
  const ok = rows[0] && (await bcrypt.compare(String(req.body?.password ?? ""), rows[0].password_hash));
  if (!ok) return res.status(401).json({ error: "Wrong email or password." });
  res.json({ token: await issueToken(rows[0]), user: publicUser(rows[0]) });
});

// GET /api/v2/auth/me
router.get("/auth/me", requireUser, (req, res) => res.json({ user: publicUser(req.user) }));

// POST /api/v2/sync/push { changes: [{ store, key, data, updatedAt, deleted }] }
// Last write wins, judged by updatedAt; older changes are ignored.
router.post("/sync/push", requireUser, async (req, res) => {
  const changes = Array.isArray(req.body?.changes) ? req.body.changes : [];
  if (changes.length > MAX_CHANGES) return res.status(413).json({ error: `Send at most ${MAX_CHANGES} changes at a time.` });
  const client = await pool.connect();
  let applied = 0;
  try {
    await client.query("BEGIN");
    for (const c of changes) {
      const key = String(c?.key ?? "");
      const at = new Date(c?.updatedAt);
      if (!SYNCED_STORES.has(c?.store) || !key || key.length > 200 || isNaN(at)) continue;
      if (c.store === "meta" && !SYNCED_META_KEYS.has(key)) continue;
      const data = c.deleted ? null : c.data ?? null;
      if (data && JSON.stringify(data).length > MAX_RECORD_BYTES) continue;
      const r = await client.query(
        `INSERT INTO records (user_id, store, key, data, updated_at, deleted)
              VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (user_id, store, key) DO UPDATE
               SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at, deleted = EXCLUDED.deleted,
                   version = nextval('record_version')
             WHERE records.updated_at <= EXCLUDED.updated_at`,
        [req.user.id, c.store, key, data, at, Boolean(c.deleted)]
      );
      applied += r.rowCount;
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
  res.json({ applied, received: changes.length });
});

// GET /api/v2/sync/pull?since=<version> -> changes after that version, oldest first
router.get("/sync/pull", requireUser, async (req, res) => {
  const since = /^\d+$/.test(String(req.query.since ?? "")) ? String(req.query.since) : "0";
  const { rows } = await pool.query(
    `SELECT store, key, data, updated_at, deleted, version FROM records
      WHERE user_id = $1 AND version > $2 ORDER BY version LIMIT 1000`,
    [req.user.id, since]
  );
  res.json({
    changes: rows.map((r) => ({ store: r.store, key: r.key, data: r.data, updatedAt: r.updated_at, deleted: r.deleted })),
    cursor: rows.length ? String(rows[rows.length - 1].version) : since,
    more: rows.length === 1000,
  });
});

// Async errors from the handlers above end up here.
router.use((err, req, res, next) => {
  console.error("[v2]", err);
  res.status(500).json({ error: "Server error. Check the backend logs." });
});

export default router;
