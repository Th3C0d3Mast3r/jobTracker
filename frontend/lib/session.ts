"use client"
// Signed-in account for the self-hosted (Docker) version. Kept in localStorage; the web app never uses it.
import { useSyncExternalStore } from "react"

export interface SessionUser { id: string; email: string; name: string }
export interface Session { token: string; user: SessionUser }

const KEY = "jobtracker.session"
export const MODE_KEY = "jobtracker.mode"
const listeners = new Set<() => void>()
let cache: { raw: string | null; value: Session | null } = { raw: null, value: null }

export function getSession(): Session | null {
  if (typeof window === "undefined") return null
  const raw = window.localStorage.getItem(KEY)
  if (raw !== cache.raw) {
    let value: Session | null = null
    try { value = raw ? JSON.parse(raw) : null } catch { value = null }
    cache = { raw, value }
  }
  return cache.value
}

export function setSession(s: Session | null) {
  if (s) window.localStorage.setItem(KEY, JSON.stringify(s))
  else window.localStorage.removeItem(KEY)
  listeners.forEach(l => l())
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  const onStorage = (e: StorageEvent) => e.key === KEY && cb()
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(cb)
    window.removeEventListener("storage", onStorage)
  }
}

/** undefined while rendering on the server, null when signed out. */
export function useSession(): Session | null | undefined {
  return useSyncExternalStore(subscribe, getSession, () => undefined)
}

/** Which local database to use: each Docker account gets its own, the web app has one. */
export function storageScope(): { dbName: string; synced: boolean } {
  if (typeof window === "undefined") return { dbName: "jobtracker-indexeddb", synced: false }
  const s = getSession()
  if (window.localStorage.getItem(MODE_KEY) === "docker" && s) return { dbName: `jobtracker-account-${s.user.id}`, synced: true }
  return { dbName: "jobtracker-indexeddb", synced: false }
}

/** Calls the backend through this site (/api/server -> backend /api/v2), with the session token. */
export async function api<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const s = getSession()
  const res = await fetch(`/api/server/${path.replace(/^\//, "")}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(s ? { Authorization: `Bearer ${s.token}` } : {}),
      ...init.headers,
    },
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(body?.error ?? `Server answered ${res.status}`) as Error & { status?: number }
    err.status = res.status
    throw err
  }
  return body as T
}
