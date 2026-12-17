"use client"
import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { DashboardLayout } from "@/components/dashboard-layout"
import { CompanyLogo } from "@/components/company-logo"
import {
  EnvelopeIcon, LockClosedIcon, EyeSlashIcon, ShieldCheckIcon, ArrowPathIcon, PencilIcon, CheckIcon,
  ExclamationTriangleIcon, ArrowTopRightOnSquareIcon, ClipboardDocumentIcon, ChevronDownIcon, ArrowRightIcon,
} from "@heroicons/react/24/outline"
import { mailDB, type JobStatus } from "@/lib/db"
import { useJobs, useLiveQuery } from "@/lib/hooks"
import { useCompanies, brandOf } from "@/lib/companies"
import { useRuntime } from "@/lib/runtime"
import { STATUS_META, timeAgo } from "@/lib/status"
import { connectGmail, MailError, type MailSource } from "@/lib/mail/gmail"
import type { MailStatus } from "@/lib/mail/classify"
import type { Proposal } from "@/lib/mail/plan"
import {
  applyPlan, clientIdStore, gmailLink, mailState, scanMailbox, MAX_MESSAGES, type MailState, type ScanProgress, type ScanResult,
} from "@/lib/mail/sync"

const MAIL_STATUSES: MailStatus[] = ["APPLIED", "INTERVIEWING", "OFFERED", "REJECTED"]
const RANGES = [{ months: 3, label: "3 months" }, { months: 6, label: "6 months" }, { months: 12, label: "1 year" }]

// The Gmail connection lives in memory for this tab (never stored), so moving between pages keeps it.
let connection: MailSource | null = null

export default function InboxPage() {
  return (
    <DashboardLayout>
      <EmailSync />
    </DashboardLayout>
  )
}

type Stage =
  | { name: "idle" }
  | { name: "scanning"; progress: ScanProgress }
  | { name: "review"; result: ScanResult }
  | { name: "done"; created: number; updated: number; dismissed: number }

function EmailSync() {
  const runtime = useRuntime()
  const { companies } = useCompanies()
  const { data: jobs } = useJobs()
  const { data: state, refresh: refreshState } = useLiveQuery<MailState>(mailState.get, ["meta"], {})
  const { data: handled } = useLiveQuery(() => mailDB.getAll(), ["mail"], [])
  const [localId, setLocalId] = useState("")
  const [editingId, setEditingId] = useState(false)
  const [range, setRange] = useState(12)
  const [account, setAccount] = useState(connection?.account ?? "")
  const [stage, setStage] = useState<Stage>({ name: "idle" })
  const abort = useRef<AbortController | null>(null)

  useEffect(() => setLocalId(clientIdStore.get()), [])
  useEffect(() => { if (state.lastRange) setRange(state.lastRange) }, [state.lastRange])

  const clientId = localId || runtime?.googleClientId || ""
  const needsSetup = runtime !== null && !clientId
  const fake = process.env.NODE_ENV !== "production" && typeof window !== "undefined" && !!window.__JT_FAKE_MAILBOX__

  const counts = useMemo(() => {
    const c = { imported: 0, unchanged: 0, dismissed: 0, "not-job": 0 }
    handled.forEach(h => (c[h.decision] += 1))
    return c
  }, [handled])

  const start = async () => {
    try {
      if (!connection) {
        connection = await connectGmail(clientId, state.account)
        setAccount(connection.account)
      }
      const since = new Date()
      // A first scan, or a wider range than before, reads the whole range. Later scans start just before the last one.
      const full = !state.lastSyncAt || (state.lastRange ?? 0) < range || state.account !== connection.account
      if (full) since.setMonth(since.getMonth() - range)
      else since.setTime(new Date(state.lastSyncAt!).getTime() - 2 * 86400_000)

      abort.current = new AbortController()
      setStage({ name: "scanning", progress: { phase: "search", done: 0, total: 0, found: 0 } })
      const result = await scanMailbox(connection, {
        since, directory: companies, existing: jobs, signal: abort.current.signal,
        onProgress: progress => setStage({ name: "scanning", progress }),
      })
      if (!result.plan.proposals.length) {
        await applyPlan(result, [], range)
        refreshState()
        setStage({ name: "idle" })
        toast.success(result.examined
          ? `Read ${result.examined} new email${result.examined === 1 ? "" : "s"}. Nothing to change.`
          : "No new emails since your last sync.")
        return
      }
      setStage({ name: "review", result })
    } catch (e: any) {
      setStage({ name: "idle" })
      if (e?.name === "AbortError") return toast("Scan stopped. Nothing was changed.")
      if (e instanceof MailError && e.code === "expired") { connection = null; setAccount("") }
      toast.error(e?.message ?? "Email sync failed")
    }
  }

  const disconnect = async () => {
    await connection?.disconnect()
    connection = null
    setAccount("")
    toast("Gmail disconnected. Google no longer lets this page read your email.")
  }

  const forget = async () => {
    await mailDB.clear()
    await mailState.clear()
    toast("Email history cleared. The next sync reads the whole range again.")
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Email sync · read-only · runs in your browser</p>
          <h1 className="mt-3 font-display text-5xl tracking-tight">Inbox</h1>
          <p className="mt-2 max-w-xl text-muted-foreground">
            Find application confirmations, interview invites, offers and rejections in your Gmail, and update your applications from them.
          </p>
        </div>
        {account && stage.name !== "scanning" && (
          <div className="flex items-center gap-2 rounded-full border bg-card py-1 pl-3 pr-1 text-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            <span className="max-w-[220px] truncate">{account}</span>
            <Button variant="ghost" size="sm" className="h-7 rounded-full" onClick={disconnect}>Disconnect</Button>
          </div>
        )}
      </div>

      {stage.name === "scanning" ? (
        <Scanning progress={stage.progress} onStop={() => abort.current?.abort()} />
      ) : stage.name === "review" ? (
        <Review result={stage.result} companies={companies} account={account}
                onCancel={() => setStage({ name: "idle" })}
                onApply={async approved => {
                  const r = await applyPlan(stage.result, approved, range)
                  refreshState()
                  setStage({ name: "done", ...r })
                }} />
      ) : stage.name === "done" ? (
        <Done {...stage} onAgain={() => setStage({ name: "idle" })} />
      ) : needsSetup || editingId ? (
        <Setup initial={localId} onSave={id => { clientIdStore.set(id); setLocalId(id); setEditingId(false) }}
               onCancel={editingId ? () => setEditingId(false) : undefined} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <section className="rounded-xl border bg-card p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand/10 text-brand"><EnvelopeIcon className="h-5 w-5" /></span>
              <div>
                <h2 className="font-medium">{state.lastSyncAt ? "Check for new emails" : "Scan your Gmail"}</h2>
                <p className="text-sm text-muted-foreground">
                  {state.lastSyncAt
                    ? <>Last synced {timeAgo(state.lastSyncAt)}{state.account ? <> · {state.account}</> : null}. Only newer emails are read.</>
                    : "Reads the emails that match a job search, then shows you every change before saving it."}
                </p>
              </div>
            </div>

            <div className="mt-6">
              <div className="eyebrow mb-2">How far back</div>
              <div className="inline-flex rounded-lg border p-0.5">
                {RANGES.map(r => (
                  <button key={r.months} onClick={() => setRange(r.months)}
                          className={`rounded-md px-4 py-1.5 text-sm transition-colors ${range === r.months ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button onClick={start} disabled={runtime === null} className="gap-2">
                {account ? <ArrowPathIcon className="h-4 w-4" /> : <GoogleG />}
                {account ? "Scan now" : "Connect Gmail and scan"}
              </Button>
              {fake && <span className="eyebrow rounded border border-dashed px-2 py-1">Test mailbox</span>}
              {!runtime?.googleClientId && clientId && (
                <button className="text-sm text-muted-foreground underline-offset-4 hover:underline" onClick={() => setEditingId(true)}>Change client ID</button>
              )}
            </div>

            {handled.length > 0 && (
              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-4 font-mono text-xs text-muted-foreground">
                <span>{counts.imported} imported</span>
                <span>{counts.unchanged} matched</span>
                <span>{counts.dismissed} dismissed</span>
                <span>{counts["not-job"]} not about a job</span>
                <span className="ml-auto flex gap-3 font-sans">
                  {counts.dismissed > 0 && <button className="hover:text-foreground hover:underline" onClick={() => mailDB.undismiss().then(() => toast("Dismissed emails will be suggested again."))}>Suggest dismissed again</button>}
                  <button className="hover:text-foreground hover:underline" onClick={forget}>Forget email history</button>
                </span>
              </div>
            )}
          </section>

          <Privacy />
        </div>
      )}
    </div>
  )
}

// ------------------------------------------------------------------ pieces
function Privacy() {
  const rows = [
    { icon: LockClosedIcon, title: "Read-only", text: "Google's \"view your email\" permission. JobTracker can't send, delete, label or change anything." },
    { icon: EyeSlashIcon, title: "Only job emails", text: "Gmail itself filters by a job search before anything is downloaded. Emails that turn out not to be about a job are dropped; only their Gmail ID is kept so they're skipped next time." },
    { icon: ShieldCheckIcon, title: "Stays in this browser", text: "Your browser talks to Gmail directly. No JobTracker server sees your email or your Google token, which lives in memory and expires within an hour." },
  ]
  return (
    <section className="rounded-xl border border-dashed p-6">
      <div className="eyebrow mb-4">What happens to your email</div>
      <ul className="space-y-4">
        {rows.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3">
            <Icon className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
            <div>
              <div className="text-sm font-medium">{title}</div>
              <p className="text-sm text-muted-foreground">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Setup({ initial, onSave, onCancel }: { initial: string; onSave: (id: string) => void; onCancel?: () => void }) {
  const [id, setId] = useState(initial)
  const origin = typeof window !== "undefined" ? window.location.origin : ""
  const valid = /^[\w-]+\.apps\.googleusercontent\.com$/.test(id.trim())
  const steps = [
    <>Open the <a className="text-brand underline-offset-4 hover:underline" href="https://console.cloud.google.com/apis/library/gmail.googleapis.com" target="_blank" rel="noopener noreferrer">Gmail API page</a> in Google Cloud, pick or create a project, and click <b>Enable</b>.</>,
    <>Under <b>Google Auth Platform → Audience</b>, choose <b>External</b>, keep it in <b>Testing</b>, and add your Gmail address as a test user.</>,
    <>Under <b>Data Access</b>, add the scope <code className="rounded bg-muted px-1 font-mono text-xs">gmail.readonly</code>.</>,
    <>Under <b>Clients</b>, create a client of type <b>Web application</b>. Add this address to <b>Authorized JavaScript origins</b>:
      <span className="mt-2 flex items-center gap-2">
        <code className="rounded border bg-muted px-2 py-1 font-mono text-xs">{origin}</code>
        <Button variant="ghost" size="icon" className="h-7 w-7" title="Copy"
                onClick={() => navigator.clipboard.writeText(origin).then(() => toast("Copied"))}><ClipboardDocumentIcon className="h-4 w-4" /></Button>
      </span>
    </>,
    <>Copy the <b>Client ID</b> and paste it below. It isn't a secret: it only names your Google project.</>,
  ]
  return (
    <section className="grid gap-8 rounded-xl border bg-card p-6 lg:grid-cols-[1.4fr_1fr]">
      <div>
        <h2 className="font-display text-3xl">Connect your own Google project</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Gmail only lets an app read mail through a Google project you approve. It takes about five minutes, once. Google will say the app is unverified: that's expected for a project only you use.
        </p>
        <ol className="mt-6 space-y-4">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-3 text-sm">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs">{i + 1}</span>
              <div className="pt-0.5">{s}</div>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex flex-col justify-end gap-3 rounded-lg border border-dashed p-5">
        <label className="eyebrow" htmlFor="client-id">OAuth client ID</label>
        <Input id="client-id" placeholder="1234567890-abc….apps.googleusercontent.com" value={id} onChange={e => setId(e.target.value)} className="font-mono text-xs" />
        {id && !valid && <p className="text-xs text-rose-600">That doesn't look like a client ID. It ends in .apps.googleusercontent.com.</p>}
        <div className="flex gap-2">
          <Button disabled={!valid} onClick={() => onSave(id.trim())}>Save</Button>
          {onCancel && <Button variant="ghost" onClick={onCancel}>Cancel</Button>}
          {initial && <Button variant="ghost" className="ml-auto text-muted-foreground" onClick={() => onSave("")}>Remove</Button>}
        </div>
        <p className="text-xs text-muted-foreground">Saved in this browser. Self-hosting? Set <code className="font-mono">GOOGLE_CLIENT_ID</code> instead and everyone using your copy skips this step.</p>
      </div>
    </section>
  )
}

function Scanning({ progress, onStop }: { progress: ScanProgress; onStop: () => void }) {
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0
  const label = progress.phase === "search"
    ? progress.done ? `Gmail found ${progress.done.toLocaleString()} possible matches…` : "Asking Gmail for job-related emails…"
    : progress.phase === "read" ? `Reading ${progress.done.toLocaleString()} of ${progress.total.toLocaleString()}`
    : "Matching with your applications…"
  return (
    <section className="rounded-xl border bg-card p-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="eyebrow">Scanning</div>
          <p className="mt-2 font-display text-3xl">{label}</p>
        </div>
        <Button variant="outline" onClick={onStop}>Stop</Button>
      </div>
      <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className={`h-full bg-brand transition-all ${progress.phase === "search" ? "w-1/3 animate-pulse" : ""}`}
             style={progress.phase === "search" ? undefined : { width: `${progress.phase === "match" ? 100 : pct}%` }} />
      </div>
      <p className="mt-3 font-mono text-xs text-muted-foreground">
        {progress.found} about your applications so far{progress.done >= MAX_MESSAGES ? ` · capped at ${MAX_MESSAGES.toLocaleString()} emails` : ""}
      </p>
    </section>
  )
}

function Review({ result, companies, account, onApply, onCancel }: {
  result: ScanResult
  companies: ReturnType<typeof useCompanies>["companies"]
  account: string
  onApply: (approved: Proposal[]) => Promise<void>
  onCancel: () => void
}) {
  const [items, setItems] = useState(() => result.plan.proposals.map(p => ({ ...p })))
  const [picked, setPicked] = useState(() => new Set(result.plan.proposals.filter(p => p.confidence === "high").map(p => p.key)))
  const [busy, setBusy] = useState(false)
  const creates = items.filter(p => p.kind === "create")
  const updates = items.filter(p => p.kind === "update")
  const chosen = items.filter(p => picked.has(p.key))

  const edit = (key: string, patch: Partial<Proposal>) => setItems(all => all.map(p => (p.key === key ? { ...p, ...patch } : p)))
  const toggle = (key: string, on: boolean) => setPicked(s => { const n = new Set(s); on ? n.add(key) : n.delete(key); return n })
  const setAll = (list: Proposal[], on: boolean) => setPicked(s => { const n = new Set(s); list.forEach(p => (on ? n.add(p.key) : n.delete(p.key))); return n })

  return (
    <div className="space-y-8 pb-24">
      <p className="text-sm text-muted-foreground">
        Read <b className="text-foreground">{result.examined.toLocaleString()}</b> email{result.examined === 1 ? "" : "s"}
        {result.skipped ? <> (skipped {result.skipped.toLocaleString()} already handled)</> : null}.{" "}
        <b className="text-foreground">{result.found.length}</b> {result.found.length === 1 ? "is" : "are"} about your applications.
        {result.capped && <> Only the newest {MAX_MESSAGES.toLocaleString()} were read; scan again to continue.</>}
        {" "}Rows marked <span className="whitespace-nowrap rounded bg-amber-500/10 px-1 text-amber-700 dark:text-amber-300">check</span> are guesses and start unticked.
      </p>

      {[{ title: "Status updates", hint: "Applications you already track", list: updates },
        { title: "New applications", hint: "Not in your list yet", list: creates }].map(sec => sec.list.length > 0 && (
        <section key={sec.title}>
          <div className="mb-3 flex items-end justify-between">
            <div>
              <h2 className="font-display text-3xl">{sec.title} <span className="font-mono text-base text-muted-foreground">{sec.list.length}</span></h2>
              <p className="text-sm text-muted-foreground">{sec.hint}</p>
            </div>
            <div className="flex gap-3 text-sm text-muted-foreground">
              <button className="hover:text-foreground hover:underline" onClick={() => setAll(sec.list, true)}>Tick all</button>
              <button className="hover:text-foreground hover:underline" onClick={() => setAll(sec.list, false)}>Untick all</button>
            </div>
          </div>
          <div className="divide-y overflow-hidden rounded-xl border bg-card">
            {sec.list.map(p => (
              <ProposalRow key={p.key} p={p} on={picked.has(p.key)} account={account}
                           brand={brandOf(companies, { company: p.company, companyId: p.companyId })}
                           onToggle={on => toggle(p.key, on)} onEdit={patch => edit(p.key, patch)} />
            ))}
          </div>
        </section>
      ))}

      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
          <p className="text-sm text-muted-foreground">
            <b className="text-foreground">{chosen.filter(p => p.kind === "create").length}</b> to add ·{" "}
            <b className="text-foreground">{chosen.filter(p => p.kind === "update").length}</b> to update ·{" "}
            {items.length - chosen.length} dismissed
          </p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
            <Button disabled={busy} onClick={async () => { setBusy(true); try { await onApply(chosen) } finally { setBusy(false) } }}>
              <CheckIcon className="mr-1.5 h-4 w-4" /> Apply {chosen.length} change{chosen.length === 1 ? "" : "s"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function StatusPill({ status }: { status: JobStatus }) {
  const m = STATUS_META[status]
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs ring-1 ring-inset ${m.pill}`}><span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />{m.label}</span>
}

function ProposalRow({ p, on, brand, account, onToggle, onEdit }: {
  p: Proposal; on: boolean; brand?: { logo?: string | null; website?: string | null }; account: string
  onToggle: (on: boolean) => void; onEdit: (patch: Partial<Proposal>) => void
}) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const newest = p.emails[p.emails.length - 1]
  return (
    <div className={`transition-colors ${on ? "" : "bg-muted/30"}`}>
      <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <Checkbox checked={on} onCheckedChange={v => onToggle(!!v)} aria-label="Apply this change" />
          <CompanyLogo name={p.company || "?"} logo={brand?.logo} website={brand?.website} size={40} className={on ? "" : "opacity-60"} />
        </div>
        <div className="min-w-0 flex-1">
          {editing && p.kind === "create" ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input className="h-8" value={p.position} placeholder="Role" onChange={e => onEdit({ position: e.target.value })} />
              <Input className="h-8 sm:w-48" value={p.company} placeholder="Company" onChange={e => onEdit({ company: e.target.value, companyId: undefined })} />
              <Button size="sm" variant="outline" className="h-8" onClick={() => setEditing(false)}>Done</Button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <h3 className={`truncate pr-1 font-medium ${p.position ? "" : "italic text-muted-foreground"}`}>{p.position || "Role not stated"}</h3>
                {p.confidence === "low" && (
                  <span title="The company, role or status is a guess. Check before applying."
                        className="flex items-center gap-1 rounded bg-amber-500/10 px-1.5 py-px text-[11px] text-amber-700 dark:text-amber-300">
                    <ExclamationTriangleIcon className="h-3 w-3" /> check
                  </span>
                )}
                {p.kind === "create" && (
                  <button className="text-muted-foreground hover:text-foreground" title="Edit role and company" onClick={() => setEditing(true)}><PencilIcon className="h-3.5 w-3.5" /></button>
                )}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
                <span className="text-foreground/80">{p.company}</span>
                <span className="truncate">“{newest.subject}”</span>
              </div>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          {p.kind === "update" && p.current && (<><StatusPill status={p.current} /><ArrowRightIcon className="h-3.5 w-3.5 text-muted-foreground" /></>)}
          <Select value={p.status} onValueChange={(v: MailStatus) => onEdit({ status: v, timeline: retarget(p, v) })}>
            <SelectTrigger className={`h-8 w-36 rounded-full border-0 ring-1 ring-inset ${STATUS_META[p.status].pill}`}><SelectValue /></SelectTrigger>
            <SelectContent>
              {MAIL_STATUSES.map(s => (
                <SelectItem key={s} value={s}><span className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${STATUS_META[s].dot}`} />{STATUS_META[s].label}</span></SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="ghost" size="sm" className="gap-1 font-mono text-xs" onClick={() => setOpen(o => !o)}>
            {p.emails.length} <EnvelopeIcon className="h-3.5 w-3.5" />
            <ChevronDownIcon className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
          </Button>
        </div>
      </div>
      {open && (
        <ol className="space-y-2 border-t border-dashed px-5 py-4 pl-[92px] text-sm">
          {[...p.emails].reverse().map(e => (
            <li key={e.id} className="flex items-center gap-3">
              <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_META[e.status].dot}`} />
              <span className="w-24 shrink-0 font-mono text-xs text-muted-foreground">{new Date(e.date).toLocaleDateString()}</span>
              <span className="min-w-0 flex-1 truncate">{e.subject || "(no subject)"}</span>
              <a href={gmailLink(e.threadId, account)} target="_blank" rel="noopener noreferrer" title="Open in Gmail"
                 className="text-muted-foreground hover:text-foreground"><ArrowTopRightOnSquareIcon className="h-4 w-4" /></a>
            </li>
          ))}
          <li className="pt-1 text-xs text-muted-foreground">Decided by: “{p.matched}”</li>
        </ol>
      )}
    </div>
  )
}

/** If the user overrides the status, the history ends with their choice. */
function retarget(p: Proposal, status: MailStatus): Proposal["timeline"] {
  const t = p.timeline.slice(0, -1)
  const last = p.emails[p.emails.length - 1].date
  return t[t.length - 1]?.status === status ? t : [...t, { status, date: last }]
}

function Done({ created, updated, dismissed, onAgain }: { created: number; updated: number; dismissed: number; onAgain: () => void }) {
  return (
    <section className="rounded-xl border bg-card px-6 py-14 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600"><CheckIcon className="h-6 w-6" /></span>
      <h2 className="mt-4 font-display text-4xl">Your applications are up to date</h2>
      <p className="mt-2 text-muted-foreground">
        {created} added · {updated} updated{dismissed ? ` · ${dismissed} dismissed (they won't be suggested again)` : ""}
      </p>
      <div className="mt-6 flex justify-center gap-2">
        <Button asChild><Link href="/dashboard">View applications</Link></Button>
        <Button variant="outline" onClick={onAgain}>Back to email sync</Button>
      </div>
    </section>
  )
}

function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}
