"use client"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  AdjustmentsHorizontalIcon, ArrowTopRightOnSquareIcon, BookmarkIcon, CheckIcon, ExclamationTriangleIcon, LinkIcon,
  MagnifyingGlassIcon, XMarkIcon,
} from "@heroicons/react/24/outline"
import { CompanyLogo } from "@/components/company-logo"
import { jobsDB, type CompanyPrefs, type JobApplication, type JobStatus, type ScrapeRecord, type ScrapedJob } from "@/lib/db"
import { applyFilters, experienceLabel, experienceOf, facetsOf, prefsFilter, prefsTags, type ViewFilter } from "@/lib/facets"
import { STATUS_META, timeAgo } from "@/lib/status"

export interface Brand { name: string; logo?: string | null; website?: string | null }

interface Props {
  open: boolean
  onOpenChange: (o: boolean) => void
  records: ScrapeRecord[]
  tracked: Map<string, JobApplication>   // url -> tracked application
  prefs: Map<string, CompanyPrefs>
  brands: Map<string, Brand>
  focusCompany?: string | null           // show only this company when set
  onTune?: (companyId: string) => void
}

const ANY = "__any"

export function JobResultsSheet({ open, onOpenChange, records, tracked, prefs, brands, focusCompany, onTune }: Props) {
  const [view, setView] = useState<ViewFilter>({})
  useEffect(() => { if (open) setView({}) }, [open, focusCompany])

  // Each company's saved fine-tune settings apply first; the dropdowns here narrow further.
  const base = useMemo(() => records
    .filter(r => !focusCompany || r.company_id === focusCompany)
    .map(r => ({ ...r, all: r.jobs.length, jobs: applyFilters(r.jobs, prefsFilter(prefs.get(r.company_id))) })),
  [records, focusCompany, prefs])
  const facets = useMemo(() => facetsOf(base.flatMap(r => r.jobs)), [base])
  const shown = useMemo(() => base
    .map(r => ({ ...r, jobs: applyFilters(r.jobs, view) }))
    .sort((a, b) => b.jobs.length - a.jobs.length), [base, view])

  const total = shown.reduce((n, r) => n + r.jobs.length, 0)
  const withJobs = shown.filter(r => r.jobs.length).length
  const viewActive = !!(view.location || view.experience?.length || view.departments?.length || view.types?.length || view.text)
  const focus = focusCompany ? brands.get(focusCompany) : undefined

  const track = async (r: ScrapeRecord, j: ScrapedJob, status: JobStatus) => {
    const existing = tracked.get(j.url)
    if (existing) {
      await jobsDB.setStatus(existing, status)
    } else {
      await jobsDB.add({
        company: r.company, companyId: r.company_id, position: j.title, location: j.location ?? "",
        jobID: j.job_id ?? "", url: j.url, status, source: "discovery",
        description: [j.department, j.type, j.posted && `Posted ${j.posted}`].filter(Boolean).join(" · ") || undefined,
      })
    }
    toast.success(`${status === "SAVED" ? "Saved" : "Marked as applied"}: ${j.title}`)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
        <SheetHeader className="space-y-3 border-b p-5">
          <div className="flex items-center gap-3 pr-6">
            {focus && <CompanyLogo name={focus.name} logo={focus.logo} website={focus.website} size={40} />}
            <div className="min-w-0 flex-1">
              <SheetTitle>{focus ? focus.name : "Discovered jobs"}</SheetTitle>
              <SheetDescription>
                {total} job{total === 1 ? "" : "s"}{!focus && ` across ${withJobs} compan${withJobs === 1 ? "y" : "ies"}`}
                {viewActive && " (filtered)"}. Save the ones you like to your tracker.
              </SheetDescription>
            </div>
            {focusCompany && onTune && (
              <Button size="sm" variant="outline" onClick={() => onTune(focusCompany)}>
                <AdjustmentsHorizontalIcon className="mr-1 h-4 w-4" /> Fine-tune
              </Button>
            )}
          </div>

          <div className="relative">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" placeholder="Filter by title, team or location" value={view.text ?? ""}
                   onChange={e => setView(v => ({ ...v, text: e.target.value }))} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Facet label="Location" value={view.location} onChange={v => setView(f => ({ ...f, location: v }))}
                   options={facets.locations.slice(0, 40).map(l => ({ value: l, label: l }))} />
            <Facet label="Experience" value={view.experience?.[0]} onChange={v => setView(f => ({ ...f, experience: v ? [v] : [] }))}
                   options={facets.experience.map(e => ({ value: e.value, label: experienceLabel(e.value), count: e.count }))} />
            {facets.departments.length > 0 && (
              <Facet label="Team" value={view.departments?.[0]} onChange={v => setView(f => ({ ...f, departments: v ? [v] : [] }))}
                     options={facets.departments.slice(0, 40).map(d => ({ value: d.value, label: d.value, count: d.count }))} />
            )}
            {facets.types.length > 0 && (
              <Facet label="Job type" value={view.types?.[0]} onChange={v => setView(f => ({ ...f, types: v ? [v] : [] }))}
                     options={facets.types.map(t => ({ value: t.value, label: t.value, count: t.count }))} />
            )}
            {viewActive && (
              <Button size="sm" variant="ghost" className="h-8" onClick={() => setView({})}>
                <XMarkIcon className="mr-1 h-3.5 w-3.5" /> Clear
              </Button>
            )}
          </div>
        </SheetHeader>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {shown.length === 0 && <p className="text-sm text-muted-foreground">Nothing scanned yet.</p>}
          {shown.map(r => {
            const b = brands.get(r.company_id)
            const tags = prefsTags(prefs.get(r.company_id))
            return (
              <section key={r.company_id}>
                <div className="mb-2 flex items-center gap-3">
                  {!focus && <CompanyLogo name={r.company} logo={b?.logo} website={b?.website} size={32} />}
                  <div className="min-w-0 flex-1">
                    {!focus && <h3 className="font-semibold">{r.company}</h3>}
                    <p className="text-xs text-muted-foreground">
                      {r.status === "success"
                        ? `${r.jobs.length}${r.jobs.length < r.all ? ` of ${r.all} loaded` : ""} jobs${r.total_jobs > r.all ? ` · ${r.total_jobs} on the site` : ""}`
                        : r.status === "no-jobs" ? "No matching jobs" : r.status === "link" ? "Open the site to browse" : "Couldn't scan"}
                      {r.query || r.location ? ` · “${[r.query, r.location].filter(Boolean).join(" in ")}”` : ""} · {timeAgo(r.fetchedAt)}
                    </p>
                    {tags.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {tags.map(t => <span key={t} className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">{t}</span>)}
                      </div>
                    )}
                  </div>
                  <a href={r.search_url} target="_blank" rel="noopener noreferrer"
                     className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                    Careers site <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
                  </a>
                </div>
                {r.status === "error" && (
                  <p className="flex items-start gap-2 rounded-lg bg-rose-500/10 p-3 text-sm text-rose-700 dark:text-rose-300">
                    <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" /> {r.error}
                  </p>
                )}
                {r.status === "link" && (
                  <p className="flex items-start gap-2 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
                    <LinkIcon className="mt-0.5 h-4 w-4 shrink-0" /> {r.note || "This site can't be scanned automatically."}
                  </p>
                )}
                {r.status === "success" && r.all > 0 && r.jobs.length === 0 && (
                  <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">None of the {r.all} loaded jobs match these filters.</p>
                )}
                {r.jobs.length > 0 && (
                  <ul className="divide-y rounded-xl border">
                    {r.jobs.map((j, i) => {
                      const t = tracked.get(j.url)
                      return (
                        <li key={`${j.url}-${i}`} className="flex items-center gap-3 p-3">
                          <div className="min-w-0 flex-1">
                            <a href={j.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline">{j.title}</a>
                            <p className="truncate text-xs text-muted-foreground">
                              {[j.location, j.department, j.type, j.posted].filter(Boolean).join(" · ")}
                            </p>
                            <span className="mt-1 inline-block rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                              {experienceLabel(experienceOf(j.title))}
                            </span>
                          </div>
                          {t ? (
                            <span className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ring-1 ring-inset ${STATUS_META[t.status].pill}`}>
                              <CheckIcon className="h-3 w-3" /> {STATUS_META[t.status].label}
                            </span>
                          ) : (
                            <div className="flex shrink-0 gap-1">
                              <Button size="sm" variant="outline" onClick={() => track(r, j, "SAVED")}>
                                <BookmarkIcon className="mr-1 h-3.5 w-3.5" /> Save
                              </Button>
                              <Button size="sm" onClick={() => track(r, j, "APPLIED")}>Applied</Button>
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            )
          })}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function Facet({ label, value, options, onChange }: {
  label: string
  value?: string
  options: { value: string; label: string; count?: number }[]
  onChange: (v: string | undefined) => void
}) {
  if (!options.length) return null
  return (
    <Select value={value ?? ANY} onValueChange={v => onChange(v === ANY ? undefined : v)}>
      <SelectTrigger className={`h-8 w-auto min-w-28 gap-1 rounded-full text-xs ${value ? "border-primary text-primary" : ""}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        <SelectItem value={ANY}>Any {label.toLowerCase()}</SelectItem>
        {options.map(o => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}{o.count !== undefined && <span className="ml-1 text-muted-foreground">{o.count}</span>}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
