"use client"
// Sync engine for the self-hosted (Docker) version: the browser keeps working from IndexedDB,
// and this pushes local changes to PostgreSQL (via the backend) and pulls changes made elsewhere.
import { useEffect, useSyncExternalStore } from "react"
import { applyRemote, dropLocalAccountCopy, outboxDB, subscribe, type OutboxEntry, type RemoteChange } from "./db"
import { api, setSession, storageScope } from "./session"
import { setMode } from "./hooks"

export type SyncStatus = "idle" | "syncing" | "synced" | "offline" | "error"
interface SyncState { status: SyncStatus; pending: number; lastSynced?: string; error?: string }

let state: SyncState = { status: "idle", pending: 0 }
const listeners = new Set<() => void>()
const set = (patch: Partial<SyncState>) => {
  state = { ...state, ...patch }
  listeners.forEach(l => l())
}

const cursorKey = () => `jobtracker.sync.${storageScope().dbName}`
const PULL_EVERY_MS = 20_000
const PUSH_DELAY_MS = 700
const CHUNK = 100   // changes per request; keeps each body well under the server's 4 MB limit

let busy = false
let again = false

async function push() {
  const entries = await outboxDB.all()
  for (let i = 0; i < entries.length; i += CHUNK) {
    const chunk: OutboxEntry[] = entries.slice(i, i + CHUNK)
    await api("sync/push", {
      method: "POST",
      body: JSON.stringify({ changes: chunk.map(({ store, key, data, deleted, updatedAt }) => ({ store, key, data, deleted, updatedAt })) }),
    })
    await outboxDB.ack(chunk)
  }
}

async function pull() {
  let cursor = window.localStorage.getItem(cursorKey()) ?? "0"
  for (;;) {
    const r = await api<{ changes: RemoteChange[]; cursor: string; more: boolean }>(`sync/pull?since=${cursor}`)
    if (r.changes.length) await applyRemote(r.changes)
    cursor = r.cursor
    window.localStorage.setItem(cursorKey(), cursor)
    if (!r.more) break
  }
}

/** Push pending changes, then pull new ones. Safe to call often. */
export async function syncNow() {
  if (!storageScope().synced) return
  if (busy) { again = true; return }
  busy = true
  set({ status: "syncing" })
  try {
    await push()
    await pull()
    set({ status: "synced", lastSynced: new Date().toISOString(), error: undefined, pending: (await outboxDB.all()).length })
  } catch (e: any) {
    const pending = await outboxDB.all().then(x => x.length).catch(() => state.pending)
    if (e?.status === 401) {
      set({ status: "error", error: "Your session expired. Sign in again.", pending })
      setSession(null)
    } else if (!navigator.onLine || e instanceof TypeError || e?.status === 502 || e?.status === 503) {
      set({ status: "offline", error: "Can't reach the server. Changes are kept and will sync later.", pending })
    } else {
      set({ status: "error", error: e?.message ?? String(e), pending })
    }
  } finally {
    busy = false
    if (again) { again = false; void syncNow() }
  }
}

/** Runs the engine while `enabled` (signed in, Docker mode). Mount once, in the app layout. */
export function useSyncEngine(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    let pushTimer: ReturnType<typeof setTimeout> | undefined
    void syncNow()
    const unsub = subscribe(["outbox"], () => {
      clearTimeout(pushTimer)
      pushTimer = setTimeout(syncNow, PUSH_DELAY_MS)
    })
    const every = setInterval(syncNow, PULL_EVERY_MS)
    const onWake = () => void syncNow()
    window.addEventListener("focus", onWake)
    window.addEventListener("online", onWake)
    return () => {
      unsub()
      clearTimeout(pushTimer)
      clearInterval(every)
      window.removeEventListener("focus", onWake)
      window.removeEventListener("online", onWake)
    }
  }, [enabled])
}

export function useSyncState(): SyncState {
  return useSyncExternalStore(
    cb => { listeners.add(cb); return () => { listeners.delete(cb) } },
    () => state,
    () => state,
  )
}

/** Send what is left, forget this browser's copy of the account, and sign out. */
export async function signOut() {
  const { dbName, synced } = storageScope()
  if (synced) {
    await push().catch(() => {})
    await dropLocalAccountCopy(dbName)
    window.localStorage.removeItem(cursorKey())
  }
  setSession(null)
  setMode(null)
  set({ status: "idle", pending: 0, lastSynced: undefined, error: undefined })
}
