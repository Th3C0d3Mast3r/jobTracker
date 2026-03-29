"use client"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { ThemeToggle } from "@/components/theme-toggle"
import { BriefcaseIcon } from "@heroicons/react/24/outline"

export default function AuthPage() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b border-border/40">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <BriefcaseIcon className="h-8 w-8 text-primary" />
            <span className="text-xl font-semibold text-foreground">JobTracker</span>
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-md text-center">
          <h1 className="text-4xl font-bold mb-4">Ready to track jobs?</h1>
          <p className="text-muted-foreground mb-6">
            Authentication is disabled in offline mode. Your job application data is stored locally in IndexedDB.
          </p>
          <Button asChild size="lg" className="w-full">
            <Link href="/dashboard">Go to Dashboard</Link>
          </Button>
        </div>
      </main>
    </div>
  )
}
