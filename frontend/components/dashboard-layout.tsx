"use client"
import type React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ThemeToggle } from "@/components/theme-toggle"
import { AuthGuard } from "@/components/auth-guard"
import { ProfileMenu } from "@/components/profile-menu"
import { Footer } from "@/components/footer"
import { Wordmark } from "@/components/brand"
import { useAppMode } from "@/lib/hooks"
import { useSession } from "@/lib/session"
import { useSyncEngine, useSyncState } from "@/lib/sync"
import { timeAgo } from "@/lib/status"

const NAV = [
  { href: "/dashboard", label: "Applications" },
  { href: "/scraping", label: "Job Discovery" },
  { href: "/inbox", label: "Email sync" },
]

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const mode = useAppMode()
  const session = useSession()
  const docker = mode === "docker" && !!session
  useSyncEngine(docker)

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-50 border-b bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-6">
          <div className="flex h-full items-center gap-8">
            <Wordmark href="/" />
            <nav className="flex h-full items-center gap-6">
              {NAV.map(({ href, label }) => {
                const active = pathname === href
                return (
                  <Link key={href} href={href}
                        className={`relative flex h-full items-center text-sm transition-colors ${
                          active ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                    {label}
                    {active && <span className="absolute inset-x-0 -bottom-px h-0.5 bg-brand" />}
                  </Link>
                )
              })}
            </nav>
          </div>
          <div className="flex items-center gap-1">
            {docker && <SyncBadge />}
            <ThemeToggle />
            <ProfileMenu />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
        <AuthGuard>{children}</AuthGuard>
      </main>
      <Footer className="mt-16" />
    </div>
  )
}

function SyncBadge() {
  const { status, pending, lastSynced, error } = useSyncState()
  const dot = { idle: "bg-muted-foreground/40", syncing: "bg-amber-500 animate-pulse", synced: "bg-emerald-500", offline: "bg-muted-foreground", error: "bg-rose-500" }[status]
  const label = status === "syncing" ? "Syncing" : status === "synced" ? (pending ? `${pending} to send` : "Synced")
    : status === "offline" ? "Offline" : status === "error" ? "Sync problem" : "Connecting"
  return (
    <span title={error ?? (lastSynced ? `Last synced ${timeAgo(lastSynced)}` : "")}
          className="mr-1 hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] text-muted-foreground sm:flex">
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} /> {label}
    </span>
  )
}
