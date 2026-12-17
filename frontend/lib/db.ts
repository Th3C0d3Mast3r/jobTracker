"use client"
import { storageScope } from "./session"
// Local-first storage for Web App mode: everything lives in this browser's IndexedDB.
// Every write notifies listeners in this tab and in other open tabs (BroadcastChannel),
// so pages stay in sync without reloading.

export type JobStatus = "SAVED" | "APPLIED" | "INTERVIEWING" | "OFFERED" | "REJECTED"
export const JOB_STATUSES: JobStatus[] = ["SAVED", "APPLIED", "INTERVIEWING", "OFFERED", "REJECTED"]

export interface StatusChange {
  status: JobStatus
  date: string
}

export interface JobApplication {
  id: string
  jobID: string
  company: string
  companyId?: string        // id from the scraper's company directory, when known
  position: string
  location: string
  salary?: string
  status: JobStatus
  url?: string
  source?: "manual" | "discovery" | "email"
  appliedDate: string       // when it was added
  lastUpdate: string
  description?: string
  notes?: string
  timeline?: StatusChange[]
  emails?: EmailLink[]      // emails this application was built from (Gmail sync)
}

/** A pointer to an email about an application. The email itself stays in Gmail. */
export interface EmailLink {
  id: string
  threadId: string
  subject: string
  date: string
  status: JobStatus
}

/** Gmail messages already looked at, so a later sync skips them. Kept on this device only. */
export interface MailSeen {
  id: string
  date: string
  decision: "imported" | "unchanged" | "dismissed" | "not-job"
}

export type NewJob = Omit<JobApplication, "id" | "appliedDate" | "lastUpdate" | "timeline">

export interface ScrapedJob {
  title: string
  url: string
  location?: string
  department?: string
  posted?: string
  type?: string
  job_id?: string
}

export interface ScrapeRecord {
  company_id: string
  company: string
  status: "success" | "error" | "no-jobs" | "link"
  jobs: ScrapedJob[]
  total_jobs: number
  search_url: string
  error?: string
  note?: string
  mode?: string
  query?: string
  location?: string
  fetchedAt: string
}

export interface SavedSearch {
  id: string
  query: string
  location: string
  createdAt: string
}

/** Per-company fine-tuning. Empty fields fall back to the global search. */
export interface CompanyPrefs {
  company_id: string
  query?: string
  location?: string
  experience?: string[]   // ExperienceLevel ids, see lib/experience.ts
  departments?: string[]
  types?: string[]
  updatedAt?: string
}

export function prefsActive(p?: CompanyPrefs) {
  return !!p && !!(p.query || p.location || p.experience?.length || p.departments?.length || p.types?.length)
}

export interface Profile {
  name: string
  createdAt: string
}

type StoreName = "jobs" | "watchlist" | "scrapes" | "searches" | "meta" | "prefs" | "outbox" | "mail"

const DB_VERSION = 5

let opened: { name: string; promise: Promise<IDBDatabase> } | null = null

function openDB(): Promise<IDBDatabase> {
  if (typeof window === "undefined" || !window.indexedDB) {
    return Promise.reject(new Error("IndexedDB is not available in this browser"))
  }
  // The web app has one database; each Docker account has its own (see storageScope).
  const name = storageScope().dbName
  if (opened?.name === name) return opened.promise
  opened?.promise.then(db => db.close()).catch(() => {})
  const promise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = window.indexedDB.open(name, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      // v1 already had "jobs"; v2 adds the rest. Existing applications are kept.
      if (!db.objectStoreNames.contains("jobs")) {
        db.createObjectStore("jobs", { keyPath: "id" }).createIndex("status", "status")
      }
      if (!db.objectStoreNames.contains("watchlist")) db.createObjectStore("watchlist", { keyPath: "companyId" })
      if (!db.objectStoreNames.contains("scrapes")) db.createObjectStore("scrapes", { keyPath: "company_id" })
      if (!db.objectStoreNames.contains("searches")) db.createObjectStore("searches", { keyPath: "id" })
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath: "key" })
      // v3: per-company fine-tune settings
      if (!db.objectStoreNames.contains("prefs")) db.createObjectStore("prefs", { keyPath: "company_id" })
      // v4: changes waiting to be sent to the server (Docker version only)
      if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox", { keyPath: "k" })
      // v5: Gmail messages already handled by email sync
      if (!db.objectStoreNames.contains("mail")) db.createObjectStore("mail", { keyPath: "id" })
    }
    req.onsuccess = () => {
      const db = req.result
      db.onversionchange = () => {   // another tab is upgrading or deleting it: let it
        db.close()
        if (opened?.name === name) opened = null
      }
      resolve(db)
    }
    req.onerror = () => {
      if (opened?.name === name) opened = null
      reject(req.error)
    }
  })
  opened = { name, promise }
  return promise
}

/** Closes and deletes the current account's local copy (used on sign-out). */
export async function dropLocalAccountCopy(dbName: string) {
  if (opened?.name === dbName) {
    ;(await opened.promise.catch(() => null))?.close()
    opened = null
  }
  await new Promise<void>(resolve => {
    const req = window.indexedDB.deleteDatabase(dbName)
    req.onsuccess = req.onerror = req.onblocked = () => resolve()
  })
}

function run<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  return openDB().then(
    db =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode)
        const req = fn(tx.objectStore(store))
        let result: T
        if (req) req.onsuccess = () => (result = req.result as T)
        tx.oncomplete = () => {
          if (mode === "readwrite") notify(store)
          resolve(result)
        }
        tx.onerror = () => reject(tx.error)
        tx.onabort = () => reject(tx.error)
      }),
  )
}

// ------------------------------------------------------------------ change events
const local = typeof window !== "undefined" ? new EventTarget() : null
const channel = typeof window !== "undefined" && "BroadcastChannel" in window ? new BroadcastChannel("jobtracker-db") : null

// ------------------------------------------------------------------ sync outbox (Docker version)
// Synced stores and the field that is their key. Scan results stay per device.
const SYNCED: Partial<Record<StoreName, string>> = { jobs: "id", watchlist: "companyId", searches: "id", prefs: "company_id", meta: "key" }
const SYNCED_META = new Set(["profile"])

export interface OutboxEntry { k: string; store: StoreName; key: string; data: unknown; deleted: boolean; updatedAt: string }
export interface RemoteChange { store: StoreName; key: string; data: any; deleted: boolean; updatedAt: string }

const syncs = (store: StoreName, key: string) =>
  storageScope().synced && !!SYNCED[store] && (store !== "meta" || SYNCED_META.has(key))

/** Record a local change for the sync engine. Does nothing in the web app. */
async function track(store: StoreName, key: string, data: unknown | null) {
  if (!syncs(store, key)) return
  const entry: OutboxEntry = { k: `${store}:${key}`, store, key, data: data ?? null, deleted: data === null, updatedAt: new Date().toISOString() }
  await run("outbox", "readwrite", s => s.put(entry))
}

export const outboxDB = {
  all: () => run<OutboxEntry[]>("outbox", "readonly", s => s.getAll()).then(r => r ?? []),
  /** Remove entries the server accepted, unless they were changed again meanwhile. */
  async ack(sent: OutboxEntry[]) {
    await run("outbox", "readwrite", s => {
      for (const e of sent) {
        const req = s.get(e.k)
        req.onsuccess = () => { if (req.result?.updatedAt === e.updatedAt) s.delete(e.k) }
      }
    })
  },
}

/** Apply changes pulled from the server. Local edits not yet sent win if they are newer. */
export async function applyRemote(changes: RemoteChange[]) {
  const stores = [...new Set(changes.map(c => c.store).filter(st => SYNCED[st]))]
  if (!stores.length) return
  const db = await openDB()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([...stores, "outbox"], "readwrite")
    const outbox = tx.objectStore("outbox")
    for (const c of changes) {
      if (!SYNCED[c.store]) continue
      const pending = outbox.get(`${c.store}:${c.key}`)
      pending.onsuccess = () => {
        if (pending.result && pending.result.updatedAt > c.updatedAt) return
        const st = tx.objectStore(c.store)
        if (c.deleted || c.data == null) st.delete(c.key)
        else st.put(c.store === "jobs" ? normalize(c.data) : c.data)
      }
    }
    tx.oncomplete = () => resolve()
    tx.onerror = tx.onabort = () => reject(tx.error)
  })
  stores.forEach(notify)
}

function notify(store: StoreName) {
  local?.dispatchEvent(new CustomEvent("change", { detail: store }))
  channel?.postMessage(store)
}

/** Call cb whenever one of the stores changes (in this tab or another). Returns an unsubscribe fn. */
export function subscribe(stores: StoreName[], cb: () => void): () => void {
  const onLocal = (e: Event) => stores.includes((e as CustomEvent).detail) && cb()
  const onRemote = (e: MessageEvent) => stores.includes(e.data) && cb()
  local?.addEventListener("change", onLocal)
  channel?.addEventListener("message", onRemote)
  return () => {
    local?.removeEventListener("change", onLocal)
    channel?.removeEventListener("message", onRemote)
  }
}

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`

function normalize(j: any): JobApplication {
  const status: JobStatus = JOB_STATUSES.includes(j.status) ? j.status : "APPLIED"
  return {
    ...j,
    status,
    source: j.source ?? "manual",
    timeline: j.timeline?.length ? j.timeline : [{ status, date: j.appliedDate ?? j.lastUpdate }],
  }
}

// ------------------------------------------------------------------ jobs
export const jobsDB = {
  async getAll(): Promise<JobApplication[]> {
    const all = await run<any[]>("jobs", "readonly", s => s.getAll())
    return (all ?? []).map(normalize).sort((a, b) => b.lastUpdate.localeCompare(a.lastUpdate))
  },

  async add(job: NewJob): Promise<JobApplication> {
    const now = new Date().toISOString()
    const ready: JobApplication = { ...job, id: newId(), appliedDate: now, lastUpdate: now,
                                    timeline: [{ status: job.status, date: now }] }
    await run("jobs", "readwrite", s => s.add(ready))
    await track("jobs", ready.id, ready)
    return ready
  },

  async update(job: JobApplication): Promise<JobApplication> {
    const now = new Date().toISOString()
    const prev = await run<any>("jobs", "readonly", s => s.get(job.id))
    const timeline = normalize(prev ?? job).timeline ?? []
    const updated: JobApplication = {
      ...job,
      lastUpdate: now,
      timeline: prev && prev.status !== job.status ? [...timeline, { status: job.status, date: now }] : timeline,
    }
    await run("jobs", "readwrite", s => s.put(updated))
    await track("jobs", updated.id, updated)
    return updated
  },

  async setStatus(job: JobApplication, status: JobStatus) {
    return jobsDB.update({ ...job, status })
  },

  async remove(id: string) {
    await run("jobs", "readwrite", s => s.delete(id))
    await track("jobs", id, null)
  },

  /** Put a job back exactly as it was (used for undo). */
  async restore(job: JobApplication) {
    await run("jobs", "readwrite", s => s.put(job))
    await track("jobs", job.id, job)
  },

  /** Add an application found in your email, with the dates the emails were sent. */
  async addFromEmail(job: Omit<JobApplication, "id" | "lastUpdate">): Promise<JobApplication> {
    const newest = job.emails?.[job.emails.length - 1]?.date ?? new Date().toISOString()
    const ready = normalize({ ...job, id: newId(), lastUpdate: newest, source: "email" })
    await run("jobs", "readwrite", s => s.add(ready))
    await track("jobs", ready.id, ready)
    return ready
  },

  /** Apply what new emails say to an application you already track. */
  async updateFromEmail(id: string, status: JobStatus, emails: EmailLink[], timeline: StatusChange[]) {
    const prev = await run<any>("jobs", "readonly", s => s.get(id))
    if (!prev) return
    const job = normalize(prev)
    const known = new Set((job.emails ?? []).map(e => e.id))
    const lastDate = job.timeline?.[job.timeline.length - 1]?.date ?? ""
    const updated: JobApplication = {
      ...job,
      status,
      lastUpdate: [job.lastUpdate, ...emails.map(e => e.date)].sort().pop()!,
      emails: [...(job.emails ?? []), ...emails.filter(e => !known.has(e.id))].sort((a, b) => a.date.localeCompare(b.date)),
      timeline: [...(job.timeline ?? []), ...timeline.filter(t => t.date > lastDate)]
        .filter((t, i, all) => i === 0 || all[i - 1].status !== t.status),
    }
    if (updated.timeline![updated.timeline!.length - 1]?.status !== status) {
      updated.timeline!.push({ status, date: emails[emails.length - 1]?.date ?? updated.lastUpdate })
    }
    await run("jobs", "readwrite", s => s.put(updated))
    await track("jobs", id, updated)
  },

  /** Link emails to an application without changing its status. */
  async linkEmails(id: string, emails: EmailLink[]) {
    const prev = await run<any>("jobs", "readonly", s => s.get(id))
    if (!prev) return
    const known = new Set((prev.emails ?? []).map((e: EmailLink) => e.id))
    const fresh = emails.filter(e => !known.has(e.id))
    if (!fresh.length) return
    const updated = { ...prev, emails: [...(prev.emails ?? []), ...fresh].sort((a: EmailLink, b: EmailLink) => a.date.localeCompare(b.date)) }
    await run("jobs", "readwrite", s => s.put(updated))
    await track("jobs", id, updated)
  },
}

// ------------------------------------------------------------------ email sync bookkeeping
export const mailDB = {
  async seenIds(): Promise<Set<string>> {
    const keys = (await run<IDBValidKey[]>("mail", "readonly", s => s.getAllKeys())) ?? []
    return new Set(keys.map(String))
  },
  async getAll(): Promise<MailSeen[]> {
    return (await run<MailSeen[]>("mail", "readonly", s => s.getAll())) ?? []
  },
  async mark(rows: MailSeen[]) {
    if (!rows.length) return
    await run("mail", "readwrite", s => { for (const r of rows) s.put(r) })
  },
  /** Let dismissed emails be suggested again. */
  async undismiss() {
    const all = await mailDB.getAll()
    await run("mail", "readwrite", s => { for (const r of all) if (r.decision === "dismissed") s.delete(r.id) })
  },
  async clear() {
    await run("mail", "readwrite", s => s.clear())
  },
}

// ------------------------------------------------------------------ watchlist
export const watchlistDB = {
  async getAll(): Promise<string[]> {
    const rows = await run<{ companyId: string }[]>("watchlist", "readonly", s => s.getAll())
    return (rows ?? []).map(r => r.companyId)
  },
  async toggle(companyId: string, on: boolean) {
    const row = { companyId, addedAt: new Date().toISOString() }
    await run("watchlist", "readwrite", s => (on ? s.put(row) : s.delete(companyId)))
    await track("watchlist", companyId, on ? row : null)
  },
}

// ------------------------------------------------------------------ scrape results
export const scrapesDB = {
  async getAll(): Promise<ScrapeRecord[]> {
    return (await run<ScrapeRecord[]>("scrapes", "readonly", s => s.getAll())) ?? []
  },
  async putMany(records: Omit<ScrapeRecord, "fetchedAt">[], search: { query: string; location: string }) {
    const fetchedAt = new Date().toISOString()
    await run("scrapes", "readwrite", s => {
      for (const r of records) s.put({ ...r, ...search, fetchedAt })
    })
  },
  async clear() {
    await run("scrapes", "readwrite", s => s.clear())
  },
}

// ------------------------------------------------------------------ saved searches
export const searchesDB = {
  async getAll(): Promise<SavedSearch[]> {
    const rows = (await run<SavedSearch[]>("searches", "readonly", s => s.getAll())) ?? []
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },
  async add(query: string, location: string) {
    const all = await searchesDB.getAll()
    if (all.some(x => x.query === query && x.location === location)) return
    const row = { id: newId(), query, location, createdAt: new Date().toISOString() }
    await run("searches", "readwrite", s => s.put(row))
    await track("searches", row.id, row)
  },
  async remove(id: string) {
    await run("searches", "readwrite", s => s.delete(id))
    await track("searches", id, null)
  },
}

// ------------------------------------------------------------------ per-company prefs
export const prefsDB = {
  async getAll(): Promise<CompanyPrefs[]> {
    return (await run<CompanyPrefs[]>("prefs", "readonly", s => s.getAll())) ?? []
  },
  async set(p: CompanyPrefs) {
    if (!prefsActive(p)) return prefsDB.remove(p.company_id)
    const row = { ...p, updatedAt: new Date().toISOString() }
    await run("prefs", "readwrite", s => s.put(row))
    await track("prefs", p.company_id, row)
  },
  async remove(companyId: string) {
    await run("prefs", "readwrite", s => s.delete(companyId))
    await track("prefs", companyId, null)
  },
}

// ------------------------------------------------------------------ profile / meta
export const metaDB = {
  async get<T>(key: string): Promise<T | undefined> {
    const row = await run<{ key: string; value: T } | undefined>("meta", "readonly", s => s.get(key))
    return row?.value
  },
  async set<T>(key: string, value: T) {
    await run("meta", "readwrite", s => s.put({ key, value }))
    await track("meta", key, { key, value })
  },
}

export const profileDB = {
  get: () => metaDB.get<Profile>("profile"),
  set: (name: string) => metaDB.set<Profile>("profile", { name: name.trim() || "You", createdAt: new Date().toISOString() }),
}

// ------------------------------------------------------------------ backup
const ALL_STORES: StoreName[] = ["jobs", "watchlist", "scrapes", "searches", "meta", "prefs"]

export async function exportData(): Promise<Blob> {
  const data: Record<string, unknown> = { app: "applyd", version: DB_VERSION, exportedAt: new Date().toISOString() }
  for (const st of ALL_STORES) data[st] = await run<unknown[]>(st, "readonly", s => s.getAll())
  return new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })
}

/** Restore a backup made by exportData. Replaces what is stored now. */
export async function importData(file: File): Promise<{ jobs: number }> {
  const data = JSON.parse(await file.text())
  if (data?.app !== "applyd" && data?.app !== "jobtracker") throw new Error("This file is not an Applyd backup")
  for (const st of ALL_STORES) {
    const rows = Array.isArray(data[st]) ? data[st] : []
    const keyField = SYNCED[st]
    const before = keyField ? ((await run<IDBValidKey[]>(st, "readonly", s => s.getAllKeys())) ?? []).map(String) : []
    await run(st, "readwrite", s => {
      s.clear()
      for (const r of rows) s.put(st === "jobs" ? normalize(r) : r)
    })
    if (keyField) {   // so the server (Docker version) matches the restored backup
      const keep = new Set(rows.map((r: any) => String(r[keyField])))
      for (const k of before) if (!keep.has(k)) await track(st, k, null)
      for (const r of rows) await track(st, String(r[keyField]), st === "jobs" ? normalize(r) : r)
    }
  }
  return { jobs: Array.isArray(data.jobs) ? data.jobs.length : 0 }
}

export async function wipeAll() {
  for (const st of [...ALL_STORES, "mail" as StoreName]) await run(st, "readwrite", s => s.clear())
}
