"use client"
import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useAppMode } from "@/lib/hooks"
import { useSession } from "@/lib/session"
import { useRuntime } from "@/lib/runtime"

/**
 * Gate for app pages.
 * - No mode chosen yet → the landing page, to pick Web app or Docker.
 * - Web app → no login; data lives in this browser.
 * - Docker → needs a signed-in account (data syncs to the server).
 */
export function AuthGuard({ children }: { children: React.ReactNode }) {
  const mode = useAppMode()
  const session = useSession()
  const runtime = useRuntime()
  const router = useRouter()
  // Docker mode needs an account, and a server: a plain web copy of the site has none.
  const blocked = mode === null || (mode === "docker" && (session === null || runtime?.deployment === "web"))

  useEffect(() => {
    if (blocked) router.replace("/#start")
  }, [blocked, router])

  if (mode === undefined || session === undefined || (mode === "docker" && !runtime) || blocked) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground" />
      </div>
    )
  }
  return <>{children}</>
}
