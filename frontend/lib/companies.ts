"use client"
import { useEffect, useState } from "react"

export interface Company {
  id: string
  name: string
  category: string
  careers_url: string
  ats: string
  note: string
  website?: string | null
  logo?: string | null
}

export interface AgentStatus {
  available: boolean
  reason: string | null
  provider: string | null
  model: string | null
}

interface Directory { companies: Company[]; agent: AgentStatus | null }

const CACHE_KEY = "jobtracker.companies"
let inflight: Promise<Directory> | null = null

function cached(): Directory | null {
  if (typeof window === "undefined") return null
  try { return JSON.parse(window.localStorage.getItem(CACHE_KEY) ?? "null") } catch { return null }
}

function load(): Promise<Directory> {
  inflight ??= fetch("/api/scrape/companies")
    .then(r => r.json())
    .then(d => {
      if (d.error) throw new Error(d.error)
      const dir = { companies: d.companies as Company[], agent: d.agent as AgentStatus }
      window.localStorage.setItem(CACHE_KEY, JSON.stringify({ ...dir, agent: null }))
      return dir
    })
    .catch(e => { inflight = null; throw e })
  return inflight
}

/** The company directory. Shows the last cached copy at once, then the fresh one. */
export function useCompanies() {
  const [dir, setDir] = useState<Directory>(() => ({ companies: [], agent: null }))
  const [error, setError] = useState("")
  useEffect(() => {
    const c = cached()
    if (c) setDir(c)
    load().then(setDir).catch(e => setError(String(e.message ?? e)))
  }, [])
  return { ...dir, error }
}

/** Find the directory entry for a tracked job, by id or by name. */
export function brandOf(companies: Company[], job: { companyId?: string; company: string }): Company | undefined {
  const name = job.company.trim().toLowerCase()
  return companies.find(c => c.id === job.companyId)
    ?? companies.find(c => c.name.toLowerCase() === name || c.name.toLowerCase().split(" (")[0] === name)
}
