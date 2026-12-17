"use client"
import { useMemo, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { DashboardLayout } from "@/components/dashboard-layout"
import { AddJobDialog } from "@/components/add-job-dialog"
import {
  PlusIcon, PencilIcon, TrashIcon, MagnifyingGlassIcon, ArrowTopRightOnSquareIcon, MapPinIcon,
  ChevronDownIcon, BanknotesIcon, EnvelopeIcon,
} from "@heroicons/react/24/outline"
import { gmailLink } from "@/lib/mail/sync"
import { JOB_STATUSES, jobsDB, type JobApplication, type JobStatus, type NewJob } from "@/lib/db"
import { useJobs, useProfile } from "@/lib/hooks"
import { STATUS_META, timeAgo } from "@/lib/status"
import { brandOf, useCompanies, type Company } from "@/lib/companies"
import { CompanyLogo } from "@/components/company-logo"

type Filter = "ALL" | JobStatus
type Sort = "updated" | "added" | "company"

export default function DashboardPage() {
  return (
    <DashboardLayout>
      <Applications />
    </DashboardLayout>
  )
}

function Applications() {
  const { data: jobs, loading, error } = useJobs()
  const { data: profile } = useProfile()
  const { companies } = useCompanies()
  const [filter, setFilter] = useState<Filter>("ALL")
  const [search, setSearch] = useState("")
  const [sort, setSort] = useState<Sort>("updated")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<JobApplication | null>(null)

  const counts = useMemo(() => {
    const c = Object.fromEntries(JOB_STATUSES.map(s => [s, 0])) as Record<JobStatus, number>
    jobs.forEach(j => (c[j.status] += 1))
    return c
  }, [jobs])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = jobs.filter(j =>
      (filter === "ALL" || j.status === filter) &&
      (!q || [j.company, j.position, j.location, j.notes].some(v => v?.toLowerCase().includes(q))))
    const by: Record<Sort, (a: JobApplication, b: JobApplication) => number> = {
      updated: (a, b) => b.lastUpdate.localeCompare(a.lastUpdate),
      added: (a, b) => b.appliedDate.localeCompare(a.appliedDate),
      company: (a, b) => a.company.localeCompare(b.company),
    }
    return [...list].sort(by[sort])
  }, [jobs, filter, search, sort])

  const active = counts.APPLIED + counts.INTERVIEWING
  const responseRate = jobs.length ? Math.round(((counts.INTERVIEWING + counts.OFFERED) / Math.max(1, jobs.length - counts.SAVED)) * 100) : 0

  const save = async (data: NewJob, existing?: JobApplication) => {
    try {
      if (existing) {
        await jobsDB.update({ ...existing, ...data })
        toast.success("Application updated")
      } else {
        await jobsDB.add(data)
        toast.success(`${data.position} at ${data.company} added`)
      }
    } catch {
      toast.error("Could not save. Is browser storage blocked?")
      throw new Error("save failed")
    }
  }

  const changeStatus = async (job: JobApplication, status: JobStatus) => {
    await jobsDB.setStatus(job, status)
    toast.success(`${job.company}: ${STATUS_META[status].label}`)
  }

  const remove = async (job: JobApplication) => {
    await jobsDB.remove(job.id)
    toast(`Removed ${job.position} at ${job.company}`, {
      action: { label: "Undo", onClick: () => jobsDB.restore(job) },
    })
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">{profile?.name ? `${profile.name}'s ledger` : "Your ledger"} · {new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1 className="mt-3 font-display text-5xl tracking-tight">Applications</h1>
          <p className="mt-2 text-muted-foreground">
            {jobs.length
              ? `${active} in progress · ${counts.OFFERED} offer${counts.OFFERED === 1 ? "" : "s"} · ${responseRate}% response rate`
              : "Add applications yourself or save them from Job Discovery."}
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link href="/scraping"><MagnifyingGlassIcon className="mr-1.5 h-4 w-4" /> Find jobs</Link>
          </Button>
          <Button onClick={() => { setEditing(null); setDialogOpen(true) }}>
            <PlusIcon className="mr-1.5 h-4 w-4" /> Add application
          </Button>
        </div>
      </div>

      {/* Pipeline */}
      <div className="grid grid-cols-3 overflow-hidden rounded-xl border bg-card lg:grid-cols-6 [&>*]:border-b [&>*]:border-r lg:[&>*]:border-b-0 [&>*:nth-child(3n)]:border-r-0 lg:[&>*:nth-child(3n)]:border-r lg:[&>*:last-child]:border-r-0">
        <StatCard label="All" count={jobs.length} active={filter === "ALL"} onClick={() => setFilter("ALL")} />
        {JOB_STATUSES.map(s => (
          <StatCard key={s} label={STATUS_META[s].label} dot={STATUS_META[s].dot} count={counts[s]}
                    active={filter === s} onClick={() => setFilter(filter === s ? "ALL" : s)} />
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search company, role, location or notes" value={search}
                 onChange={e => setSearch(e.target.value)} />
        </div>
        <Select value={sort} onValueChange={(v: Sort) => setSort(v)}>
          <SelectTrigger className="sm:w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="updated">Recently updated</SelectItem>
            <SelectItem value="added">Recently added</SelectItem>
            <SelectItem value="company">Company A–Z</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* List */}
      {error ? (
        <EmptyState title="Browser storage is unavailable" text={error.message} />
      ) : loading ? (
        <div className="space-y-px overflow-hidden rounded-xl border">{[0, 1, 2].map(i => <div key={i} className="h-[72px] animate-pulse bg-muted/60" />)}</div>
      ) : visible.length === 0 ? (
        jobs.length === 0 ? (
          <EmptyState title="No applications yet"
                      text="Find openings in Job Discovery and save them here, or add one you applied to elsewhere."
                      action={<Button asChild><Link href="/scraping">Explore companies</Link></Button>} />
        ) : (
          <EmptyState title="Nothing matches" text="Try another filter or search." />
        )
      ) : (
        <div className="divide-y overflow-hidden rounded-xl border bg-card">
          {visible.map(job => (
            <JobRow key={job.id} job={job} brand={brandOf(companies, job)} onStatus={s => changeStatus(job, s)}
                    onEdit={() => { setEditing(job); setDialogOpen(true) }} onRemove={() => remove(job)} />
          ))}
        </div>
      )}

      <AddJobDialog open={dialogOpen} onOpenChange={setDialogOpen} onSave={save} editingJob={editing} />
    </div>
  )
}

function StatCard({ label, count, dot, active, onClick }: { label: string; count: number; dot?: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick}
            className={`relative px-5 py-4 text-left transition-colors ${active ? "bg-accent" : "hover:bg-accent/50"}`}>
      {active && <span className="absolute inset-x-0 top-0 h-0.5 bg-brand" />}
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {dot ? <span className={`h-1.5 w-1.5 rounded-full ${dot}`} /> : <span className="h-1.5 w-1.5 rounded-full border border-foreground/40" />} {label}
      </div>
      <div className="mt-2 font-mono text-3xl tabular-nums tracking-tight">{count}</div>
    </button>
  )
}

function JobRow({ job, brand, onStatus, onEdit, onRemove }: {
  job: JobApplication; brand?: Company; onStatus: (s: JobStatus) => void; onEdit: () => void; onRemove: () => void
}) {
  const [open, setOpen] = useState(false)
  const meta = STATUS_META[job.status]
  return (
    <div className={`group transition-colors ${open ? "bg-accent/30" : "hover:bg-accent/30"}`}>
      <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
        <CompanyLogo name={job.company} logo={brand?.logo} website={brand?.website} size={40} />
        <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(o => !o)}>
          <div className="flex items-center gap-2">
            <h3 className="truncate font-medium">{job.position}</h3>
            {job.source === "discovery" && <span className="eyebrow rounded border px-1.5 py-px text-[9.5px]">Found here</span>}
            {!!job.emails?.length && (
              <span className="flex items-center gap-1 rounded border px-1.5 py-px font-mono text-[10px] text-muted-foreground" title="Emails linked by email sync">
                <EnvelopeIcon className="h-3 w-3" />{job.emails.length}
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span className="text-foreground/80">{job.company}</span>
            {job.location && <span className="flex items-center gap-1"><MapPinIcon className="h-3.5 w-3.5" />{job.location}</span>}
            {job.salary && <span className="flex items-center gap-1"><BanknotesIcon className="h-3.5 w-3.5" />{job.salary}</span>}
            <span className="font-mono text-xs">{timeAgo(job.lastUpdate)}</span>
          </div>
        </button>
        <div className="flex items-center gap-1">
          <Select value={job.status} onValueChange={(v: JobStatus) => onStatus(v)}>
            <SelectTrigger className={`h-8 w-36 rounded-full border-0 ring-1 ring-inset ${meta.pill}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {JOB_STATUSES.map(s => (
                <SelectItem key={s} value={s}>
                  <span className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${STATUS_META[s].dot}`} />{STATUS_META[s].label}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {job.url && (
            <Button asChild variant="ghost" size="icon" title="Open job posting">
              <a href={job.url} target="_blank" rel="noopener noreferrer"><ArrowTopRightOnSquareIcon className="h-4 w-4" /></a>
            </Button>
          )}
          <Button variant="ghost" size="icon" onClick={onEdit} title="Edit" className="sm:opacity-0 sm:group-hover:opacity-100"><PencilIcon className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" onClick={onRemove} title="Remove" className="sm:opacity-0 sm:group-hover:opacity-100"><TrashIcon className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" onClick={() => setOpen(o => !o)} title="Details">
            <ChevronDownIcon className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
          </Button>
        </div>
      </div>
      {open && (
        <div className="grid gap-6 border-t border-dashed px-5 py-5 pl-[76px] text-sm sm:grid-cols-2">
          <div className="space-y-3">
            {job.description && <Detail label="Description">{job.description}</Detail>}
            {job.notes && <Detail label="Notes">{job.notes}</Detail>}
            {job.jobID && <Detail label="Job ID">{job.jobID}</Detail>}
            {!job.description && !job.notes && !job.jobID && !job.emails?.length && <p className="text-muted-foreground">No notes yet. Use Edit to add some.</p>}
            {!!job.emails?.length && (
              <div>
                <div className="eyebrow">Emails</div>
                <ul className="mt-1 space-y-1">
                  {[...job.emails].reverse().map(e => (
                    <li key={e.id}>
                      <a href={gmailLink(e.threadId)} target="_blank" rel="noopener noreferrer"
                         className="group/mail flex items-center gap-2 hover:text-foreground">
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_META[e.status]?.dot ?? "bg-muted-foreground"}`} />
                        <span className="w-20 shrink-0 font-mono text-xs text-muted-foreground">{new Date(e.date).toLocaleDateString()}</span>
                        <span className="truncate group-hover/mail:underline">{e.subject || "(no subject)"}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <div>
            <div className="eyebrow mb-3">History</div>
            <ol className="space-y-2 border-l pl-4">
              {[...(job.timeline ?? [])].reverse().map((t, i) => (
                <li key={i} className="relative">
                  <span className={`absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-background ${STATUS_META[t.status].dot}`} />
                  <span className="font-medium">{STATUS_META[t.status].label}</span>
                  <span className="ml-2 text-muted-foreground">{new Date(t.date).toLocaleString()}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  )
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="eyebrow">{label}</div>
      <p className="mt-0.5 whitespace-pre-wrap">{children}</p>
    </div>
  )
}

function EmptyState({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed px-6 py-16 text-center">
      <h3 className="font-display text-3xl">{title}</h3>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
