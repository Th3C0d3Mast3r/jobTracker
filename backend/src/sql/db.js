// PostgreSQL storage for the self-hosted (Docker) version.
// Connection comes from DATABASE_URL, or the standard PGHOST / PGUSER / PGPASSWORD / PGDATABASE variables.
import pg from "pg";
import crypto from "crypto";

export const sqlEnabled = () => Boolean(process.env.DATABASE_URL || process.env.PGHOST);

export const pool = new pg.Pool({
  ...(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {}),
  max: Number(process.env.PG_POOL_MAX || 10),
});

// Data the browser keeps in IndexedDB is mirrored here, one row per record.
// Views below give each kind of record its own readable table.
const MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS users (
     id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     email         text NOT NULL UNIQUE,
     name          text NOT NULL DEFAULT '',
     password_hash text NOT NULL,
     created_at    timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE SEQUENCE IF NOT EXISTS record_version`,
  `CREATE TABLE IF NOT EXISTS records (
     user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     store      text NOT NULL,
     key        text NOT NULL,
     data       jsonb,
     updated_at timestamptz NOT NULL,
     deleted    boolean NOT NULL DEFAULT false,
     version    bigint NOT NULL DEFAULT nextval('record_version'),
     PRIMARY KEY (user_id, store, key)
   )`,
  `CREATE INDEX IF NOT EXISTS records_user_version ON records (user_id, version)`,
  `CREATE TABLE IF NOT EXISTS settings (key text PRIMARY KEY, value text NOT NULL)`,
  `CREATE OR REPLACE VIEW applications AS
     SELECT r.user_id, u.email, r.key AS id,
            r.data->>'company' AS company, r.data->>'position' AS position, r.data->>'location' AS location,
            r.data->>'status' AS status, r.data->>'salary' AS salary, r.data->>'url' AS url,
            r.data->>'source' AS source, r.data->>'notes' AS notes,
            (r.data->>'appliedDate')::timestamptz AS added_at, r.updated_at
       FROM records r JOIN users u ON u.id = r.user_id
      WHERE r.store = 'jobs' AND NOT r.deleted`,
  `CREATE OR REPLACE VIEW watchlist AS
     SELECT user_id, key AS company_id, updated_at FROM records WHERE store = 'watchlist' AND NOT deleted`,
  `CREATE OR REPLACE VIEW saved_searches AS
     SELECT user_id, key AS id, data->>'query' AS query, data->>'location' AS location, updated_at
       FROM records WHERE store = 'searches' AND NOT deleted`,
  `CREATE OR REPLACE VIEW company_filters AS
     SELECT user_id, key AS company_id, data->>'query' AS position, data->>'location' AS location,
            data->'experience' AS experience, data->'departments' AS teams, data->'types' AS job_types, updated_at
       FROM records WHERE store = 'prefs' AND NOT deleted`,
];

export async function migrate() {
  for (const sql of MIGRATIONS) await pool.query(sql);
}

/** JWT signing secret: JWT_SECRET if set, otherwise one generated once and kept in the database. */
export async function jwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const fresh = crypto.randomBytes(48).toString("hex");
  await pool.query(`INSERT INTO settings (key, value) VALUES ('jwt_secret', $1) ON CONFLICT (key) DO NOTHING`, [fresh]);
  const { rows } = await pool.query(`SELECT value FROM settings WHERE key = 'jwt_secret'`);
  return rows[0].value;
}

/** Waits for the database to accept connections (it may still be starting). */
export async function waitForDb(tries = 30) {
  for (let i = 1; ; i++) {
    try {
      await pool.query("SELECT 1");
      return;
    } catch (e) {
      if (e.code === "28P01") {   // wrong password: retrying won't help
        throw new Error(
          "PostgreSQL rejected the password. The database keeps the password it was created with, " +
          "so put that one in .env (POSTGRES_PASSWORD), or delete the database with ./jobtracker.sh reset."
        );
      }
      if (i >= tries) throw e;
      console.log(`[WAIT] PostgreSQL not ready (${e.code || e.message}), retrying…`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}
