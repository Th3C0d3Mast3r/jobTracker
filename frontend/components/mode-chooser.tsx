"use client"
import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ArrowRightIcon, ClipboardDocumentIcon, CheckIcon } from "@heroicons/react/20/solid"
import { DockerIcon } from "@/components/brand-icons"
import { profileDB } from "@/lib/db"
import { setMode, useAppMode, useProfile } from "@/lib/hooks"
import { useRuntime } from "@/lib/runtime"
import { useSession } from "@/lib/session"
import { AccountForm } from "@/components/account-form"

const REPO = "https://github.com/Th3C0d3Mast3r/jobTracker"

export function ModeChooser() {
  const mode = useAppMode()
  return (
    <div className="grid overflow-hidden rounded-xl border bg-card md:grid-cols-2 md:divide-x">
      <WebPanel current={mode === "web"} />
      <DockerPanel current={mode === "docker"} />
    </div>
  )
}

function Panel({ tag, title, current, facts, children }: {
  tag: string; title: React.ReactNode; current: boolean; facts: [string, string][]; children: React.ReactNode
}) {
  return (
    <div className="flex flex-col p-8 sm:p-10">
      <div className="flex items-center justify-between">
        <p className="eyebrow">{tag}</p>
        {current && (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-brand" /> In use on this browser
          </span>
        )}
      </div>
      <h3 className="mt-4 font-display text-4xl leading-tight">{title}</h3>
      <dl className="mt-7 divide-y border-y text-sm">
        {facts.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[110px_1fr] gap-4 py-2.5">
            <dt className="text-muted-foreground">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-8 flex-1 content-end">{children}</div>
    </div>
  )
}

function WebPanel({ current }: { current: boolean }) {
  const router = useRouter()
  const { data: profile } = useProfile()
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(false)

  const start = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await profileDB.set(name)
      setMode("web")
      router.push("/dashboard")
    } catch (err: any) {
      toast.error(err?.message ?? "This browser blocked local storage")
      setBusy(false)
    }
  }

  return (
    <Panel tag="Option A · Web app" title={<>Open it and <em>start.</em></>} current={current}
           facts={[["Data", "In this browser (IndexedDB)"], ["Account", "None, just a name"], ["Job search", "Through this site"], ["Backups", "Export / import a file"]]}>
      {current ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild size="lg" className="h-11">
            <Link href="/dashboard">Continue as {profile?.name ?? "you"} <ArrowRightIcon className="ml-1.5 h-4 w-4" /></Link>
          </Button>
          <span className="text-xs text-muted-foreground">Your applications are waiting.</span>
        </div>
      ) : (
        <form onSubmit={start} className="flex gap-2">
          <Input className="h-11" placeholder="What should we call you?" value={name} maxLength={40}
                 onChange={e => setName(e.target.value)} aria-label="Your name" />
          <Button type="submit" size="lg" className="h-11 shrink-0" disabled={busy}>
            {busy ? "Opening…" : "Start"} <ArrowRightIcon className="ml-1.5 h-4 w-4" />
          </Button>
        </form>
      )}
      <p className="mt-3 text-xs text-muted-foreground">Clearing this site's data clears your tracker, so export now and then.</p>
    </Panel>
  )
}

function DockerPanel({ current }: { current: boolean }) {
  const runtime = useRuntime()
  const session = useSession()
  const facts: [string, string][] = [["Data", "PostgreSQL on your machine"], ["Account", "Email and password"], ["Job search", "Inside the container"], ["Sync", "Across your devices"]]

  // This copy *is* the self-hosted server: sign in here.
  if (runtime?.deployment === "docker") {
    return (
      <Panel tag="Option B · This server" title={<>Sign in to <em>sync.</em></>} current={current && !!session} facts={facts}>
        {current && session ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="h-11">
              <Link href="/dashboard">Continue as {session.user.name} <ArrowRightIcon className="ml-1.5 h-4 w-4" /></Link>
            </Button>
            <span className="text-xs text-muted-foreground">{session.user.email}</span>
          </div>
        ) : runtime.serverUp === false ? (
          <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
            The backend isn't answering yet. If you just ran <code className="font-mono">docker compose up</code>, give it a few seconds and reload.
          </p>
        ) : (
          <AccountForm signup={!!runtime.signup} firstUser={!!runtime.firstUser} />
        )}
      </Panel>
    )
  }

  return (
    <Panel tag="Option B · Self-hosted" title={<>Run your own <em>copy.</em></>} current={false} facts={facts}>
      <SetupCommand />
      <a href={`${REPO}#readme`} target="_blank" rel="noopener noreferrer"
         className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
        <DockerIcon className="h-3.5 w-3.5" /> Needs Docker Desktop. Read the setup guide ↗
      </a>
    </Panel>
  )
}

function SetupCommand() {
  const [os, setOs] = useState<"unix" | "win">("unix")
  const [copied, setCopied] = useState(false)
  const lines = [
    `git clone ${REPO}.git`,
    "cd jobTracker",
    os === "unix" ? "./jobtracker.sh" : "powershell -ExecutionPolicy Bypass -File .\\jobtracker.ps1",
  ]
  const copy = async () => {
    await navigator.clipboard.writeText(lines.join("\n"))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <div className="overflow-hidden rounded-lg border bg-background">
      <div className="flex items-center justify-between border-b px-3 py-1.5">
        <div className="flex gap-1 text-xs">
          {([["unix", "macOS / Linux"], ["win", "Windows"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setOs(k)}
                    className={`rounded px-2 py-0.5 ${os === k ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
              {l}
            </button>
          ))}
        </div>
        <button onClick={copy} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" aria-label="Copy commands">
          {copied ? <CheckIcon className="h-3.5 w-3.5" /> : <ClipboardDocumentIcon className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="whitespace-pre-wrap break-all px-4 py-3 font-mono text-[12.5px] leading-6">
        {lines.map(l => <div key={l}><span className="select-none text-brand">$ </span>{l}</div>)}
      </pre>
    </div>
  )
}
