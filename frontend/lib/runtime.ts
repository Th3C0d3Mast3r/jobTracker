"use client"
import { useEffect, useState } from "react"

export interface Runtime { deployment: "web" | "docker"; signup?: boolean; firstUser?: boolean; serverUp?: boolean; googleClientId?: string | null }

let cached: Promise<Runtime> | null = null

/** Whether this copy of JobTracker is self-hosted (Docker) and accepts sign-ups. null while loading. */
export function useRuntime(): Runtime | null {
  const [rt, setRt] = useState<Runtime | null>(null)
  useEffect(() => {
    cached ??= fetch("/api/runtime").then(r => r.json()).catch(() => ({ deployment: "web" as const }))
    cached.then(setRt)
  }, [])
  return rt
}
