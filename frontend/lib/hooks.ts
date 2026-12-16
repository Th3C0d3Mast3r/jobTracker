"use client"
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import {
  jobsDB, prefsDB, profileDB, scrapesDB, searchesDB, subscribe, watchlistDB,
  type CompanyPrefs, type JobApplication, type Profile, type SavedSearch, type ScrapeRecord,
} from "./db"

/** Runs `load` now and again whenever any of `stores` changes, in this tab or another. */
export function useLiveQuery<T>(load: () => Promise<T>, stores: Parameters<typeof subscribe>[0], initial: T) {
  const [data, setData] = useState<T>(initial)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)
  const loadRef = useRef(load)
  loadRef.current = load

  const refresh = useCallback(() => {
    loadRef.current()
      .then(d => { setData(d); setError(null) })
      .catch(e => setError(e instanceof Error ? e : new Error(String(e))))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    refresh()
    return subscribe(stores, refresh)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh, stores.join(",")])

  return { data, loading, error, refresh }
}

export const useJobs = () => useLiveQuery<JobApplication[]>(jobsDB.getAll, ["jobs"], [])
export const useWatchlist = () => useLiveQuery<string[]>(watchlistDB.getAll, ["watchlist"], [])
export const useScrapes = () => useLiveQuery<ScrapeRecord[]>(scrapesDB.getAll, ["scrapes"], [])
export const useSavedSearches = () => useLiveQuery<SavedSearch[]>(searchesDB.getAll, ["searches"], [])
export const usePrefs = () => useLiveQuery<CompanyPrefs[]>(prefsDB.getAll, ["prefs"], [])
export const useProfile = () => useLiveQuery<Profile | undefined>(profileDB.get, ["meta"], undefined)

// ------------------------------------------------------------------ app mode
export type AppMode = "web" | "docker"
const MODE_KEY = "jobtracker.mode"
const modeListeners = new Set<() => void>()

export function getMode(): AppMode | null {
  if (typeof window === "undefined") return null
  const v = window.localStorage.getItem(MODE_KEY)
  return v === "web" || v === "docker" ? v : null
}

export function setMode(mode: AppMode | null) {
  if (mode) window.localStorage.setItem(MODE_KEY, mode)
  else window.localStorage.removeItem(MODE_KEY)
  modeListeners.forEach(l => l())
}

function subscribeMode(cb: () => void) {
  modeListeners.add(cb)
  const onStorage = (e: StorageEvent) => e.key === MODE_KEY && cb()
  window.addEventListener("storage", onStorage)
  return () => {
    modeListeners.delete(cb)
    window.removeEventListener("storage", onStorage)
  }
}

/** undefined while rendering on the server, then the stored mode (or null if never chosen). */
export function useAppMode(): AppMode | null | undefined {
  return useSyncExternalStore(subscribeMode, getMode, () => undefined)
}
