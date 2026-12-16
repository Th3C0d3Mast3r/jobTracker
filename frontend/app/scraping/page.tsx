"use client"
import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DashboardLayout } from "@/components/dashboard-layout"
import { JobResultsSheet, type Brand } from "@/components/job-results-sheet"
import { CompanyLogo } from "@/components/company-logo"
import { CompanyTuneDialog } from "@/components/company-tune-dialog"
import {
  MagnifyingGlassIcon, MapPinIcon, SparklesIcon, BoltIcon, StarIcon, ArrowTopRightOnSquareIcon,
  BookmarkIcon, XMarkIcon, ArrowPathIcon, AdjustmentsHorizontalIcon, ArrowRightIcon,
} from "@heroicons/react/24/outline"
import { StarIcon as StarSolid } from "@heroicons/react/24/solid"
import {
  metaDB, prefsActive, prefsDB, scrapesDB, searchesDB, watchlistDB,
  type CompanyPrefs, type JobApplication, type ScrapeRecord,
} from "@/lib/db"
import { useJobs, usePrefs, useSavedSearches, useScrapes, useWatchlist } from "@/lib/hooks"
import { applyFilters, prefsFilter, prefsTags } from "@/lib/facets"
import { timeAgo } from "@/lib/status"
import { useCompanies, type Company } from "@/lib/companies"

type Mode = "direct" | "agent"
const WATCHLIST = "★ Watchlist"
const CONCURRENCY = 6

export default function ScrapingPage() {
  return (
    <DashboardLayout>
      <Discovery />
    </DashboardLayout>
  )
}

function Discovery() {
  const { companies, agent, error: loadError } = useCompanies()
  const [category, setCategory] = useState("All")
  const [companyFilter, setCompanyFilter] = useState("")
  const [query, setQuery] = useState("")
  const [location, setLocation] = useState("")
  const [mode, setMode] = useState<Mode>("direct")
  const [busy, setBusy] = useState<Set<string>>(new Set())
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [sheet, setSheet] = useState<{ open: boolean; company: string | null }>({ open: false, company: null })
  const [tuning, setTuning] = useState<string | null>(null)
  const cancelRef = useRef(false)

  const { data: scrapes } = useScrapes()
  const { data: watchlist } = useWatchlist()
  const { data: searches } = useSavedSearches()
  const { data: jobs } = useJobs()
  const { data: prefList } = usePrefs()

  useEffect(() => {
    metaDB.get<{ query: string; location: string }>("discovery.lastSearch").then(s => {
      if (s) { setQuery(s.query); setLocation(s.location) }
    })
  }, [])

  const byCompany = useMemo(() => new Map(scrapes.map(r => [r.company_id, r])), [scrapes])
  const tracked = useMemo(() => {
    const m = new Map<string, JobApplication>()
    jobs.forEach(j => j.url && m.set(j.url, j))
    return m
  }, [jobs])
  const starred = useMemo(() => new Set(watchlist), [watchlist])
  const prefs = useMemo(() => new Map(prefList.map(p => [p.company_id, p])), [prefList])
  const brands = useMemo(() => new Map<string, Brand>(companies.map(c => [c.id, c])), [companies])

  const categories = useMemo(() => ["All", WATCHLIST, ...Array.from(new Set(companies.map(c => c.category)))], [companies])
  const visible = companies.filter(c =>
    (category === "All" || (category === WATCHLIST ? starred.has(c.id) : c.category === category)) &&
    c.name.toLowerCase().includes(companyFilter.toLowerCase()))
  const scannable = visible.filter(c => c.ats !== "link" || mode === "agent")
  const grouped = useMemo(() => {
    const g: Record<string, Company[]> = {}
    for (const c of visible) (g[c.category] ??= []).push(c)
    return g
  }, [visible])
  const totalFound = scrapes.reduce((n, r) => n + applyFilters(r.jobs, prefsFilter(prefs.get(r.company_id))).length, 0)

  /** A company's own fine-tune settings win over the main search box. */
  const searchFor = (c: Company, p = prefs.get(c.id)) => {
    return { query: p?.query || query, location: p?.location || location }
  }

  const scrapeOne = async (c: Company, limit: number, p?: CompanyPrefs): Promise<Omit<ScrapeRecord, "fetchedAt">> => {
    try {
      const res = await fetch("/api/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company: c.id, mode, ...searchFor(c, p), limit }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Scrape failed")
      return data
    } catch (e: any) {
      return { company: c.name, company_id: c.id, status: "error", error: String(e.message ?? e), jobs: [],
               total_jobs: 0, search_url: c.careers_url.replace("{query}", "").replace("{location}", "") }
    }
  }

  /** `fresh` = settings just saved for one company, before the live query has reloaded them. */
  const scan = async (list: Company[], fresh?: CompanyPrefs) => {
    const prefOf = (c: Company) => (fresh?.company_id === c.id ? fresh : prefs.get(c.id))
    if (!list.length) return
    cancelRef.current = false
    metaDB.set("discovery.lastSearch", { query, location })
    setBusy(new Set(list.map(c => c.id)))
    setProgress({ done: 0, total: list.length })
    let next = 0, found = 0
    const worker = async () => {
      while (next < list.length && !cancelRef.current) {
        const c = list[next++]
        // Load more jobs when this company has extra filters, so enough survive them.
        const p = prefOf(c)
        const limit = list.length === 1 ? 100 : prefsActive(p) ? 60 : 30
        const rec = await scrapeOne(c, limit, p)
        found += applyFilters(rec.jobs, prefsFilter(p)).length
        await scrapesDB.putMany([rec], searchFor(c, p))
        setBusy(prev => { const s = new Set(prev); s.delete(c.id); return s })
        setProgress(p => p && { ...p, done: p.done + 1 })
      }
    }
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, list.length) }, worker))
    setBusy(new Set())
    setProgress(null)
    if (list.length === 1) setSheet({ open: true, company: list[0].id })
    else toast.success(`${found} jobs found across ${list.length} companies`, {
      action: { label: "View", onClick: () => setSheet({ open: true, company: null }) },
    })
  }

  const saveSearch = async () => {
    if (!query && !location) return toast.error("Type keywords or a location first")
    await searchesDB.add(query, location)
    toast.success("Search saved")
  }

  const openLink = (c: Company) =>
    c.careers_url.replace("{query}", encodeURIComponent(query)).replace("{location}", encodeURIComponent(location))

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Job discovery · {companies.length || "…"} careers pages</p>
          <h1 className="mt-3 font-display text-5xl tracking-tight">Find openings</h1>
          <p className="mt-2 text-muted-foreground">Search them all at once, or fine-tune one company at a time.</p>
        </div>
        {totalFound > 0 && (
          <Button variant="outline" onClick={() => setSheet({ open: true, company: null })}>
            View results <span className="ml-1.5 font-mono text-xs text-muted-foreground">{totalFound}</span>
          </Button>
        )}
      </div>

      {/* Search panel */}
      <div className="space-y-3">
        <form onSubmit={e => { e.preventDefault(); scan(scannable) }}
              className="relative flex flex-col overflow-hidden rounded-xl border bg-card shadow-[0_12px_32px_-20px_color-mix(in_oklch,var(--foreground)_30%,transparent)] focus-within:border-foreground/30 md:flex-row md:items-center">
          <label className="flex flex-1 items-center gap-3 px-4 py-1">
            <MagnifyingGlassIcon className="h-[18px] w-[18px] shrink-0 text-muted-foreground" />
            <input className="h-12 w-full bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
                   placeholder="Role or keywords, e.g. software engineer" value={query} onChange={e => setQuery(e.target.value)} />
          </label>
          <label className="flex flex-1 items-center gap-3 border-t px-4 py-1 md:border-l md:border-t-0">
            <MapPinIcon className="h-[18px] w-[18px] shrink-0 text-muted-foreground" />
            <input className="h-12 w-full bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
                   placeholder="Location, e.g. India, Bengaluru, Remote" value={location} onChange={e => setLocation(e.target.value)} />
          </label>
          <div className="flex items-center gap-2 border-t p-2 md:border-t-0">
            <Button type="button" variant="ghost" size="icon" onClick={saveSearch} title="Save this search">
              <BookmarkIcon className="h-4 w-4" />
            </Button>
            {progress ? (
              <Button type="button" variant="secondary" className="h-10 flex-1 font-mono md:flex-none" onClick={() => (cancelRef.current = true)}>
                Stop {progress.done}/{progress.total}
              </Button>
            ) : (
              <Button type="submit" className="h-10 flex-1 md:flex-none" disabled={!scannable.length}>
                Scan {scannable.length} {scannable.length === 1 ? "company" : "companies"}
              </Button>
            )}
          </div>
          {progress && (
            <div className="absolute inset-x-0 bottom-0 h-0.5 bg-transparent">
              <div className="h-full bg-brand transition-all duration-500" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
            </div>
          )}
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <div className="mr-2 inline-flex rounded-lg border bg-card p-0.5">
            <ModeButton active={mode === "direct"} onClick={() => setMode("direct")} icon={BoltIcon} label="Direct" />
            <ModeButton active={mode === "agent"} disabled={!agent?.available} onClick={() => setMode("agent")} icon={SparklesIcon}
                        label={agent?.available ? "AI agent" : "AI agent (off)"}
                        title={agent?.available ? `${agent.provider} · ${agent.model}` : agent?.reason ?? "Agent mode is not configured"} />
          </div>
          {searches.map(s => (
            <span key={s.id} className="group inline-flex items-center gap-1 rounded-full border bg-card py-1 pl-3 pr-1 text-xs">
              <button onClick={() => { setQuery(s.query); setLocation(s.location) }} className="hover:underline">
                {[s.query, s.location].filter(Boolean).join(" · ")}
              </button>
              <button onClick={() => searchesDB.remove(s.id)} className="rounded-full p-0.5 text-muted-foreground hover:bg-muted" title="Remove">
                <XMarkIcon className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      </div>

      {/* Category chips */}
      <div className="flex flex-wrap items-center gap-2">
        {categories.map(cat => {
          const n = cat === "All" ? companies.length : cat === WATCHLIST ? starred.size : companies.filter(c => c.category === cat).length
          return (
            <button key={cat} onClick={() => setCategory(cat)}
                    className={`rounded-full border px-3 py-1 text-[13px] transition-colors ${
                      category === cat ? "border-foreground bg-foreground text-background" : "bg-card text-foreground/80 hover:border-foreground/30"}`}>
              {cat} <span className="ml-0.5 font-mono text-[11px] opacity-60">{n}</span>
            </button>
          )
        })}
        <Input className="ml-auto h-8 w-full bg-card sm:w-56" placeholder="Filter companies…" value={companyFilter}
               onChange={e => setCompanyFilter(e.target.value)} />
      </div>

      {loadError && <p className="text-sm text-red-600">Could not load companies: {loadError}</p>}
      {!loadError && !companies.length && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-36 animate-pulse rounded-xl border bg-card" />)}
        </div>
      )}
      {category === WATCHLIST && !starred.size && companies.length > 0 && (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Star companies to keep them here.
        </p>
      )}

      {Object.entries(grouped).map(([cat, list]) => (
        <section key={cat} className="space-y-3">
          <h2 className="eyebrow flex items-center gap-3">{cat}<span className="h-px flex-1 bg-border" /></h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {list.map(c => (
              <CompanyCard key={c.id} c={c} record={byCompany.get(c.id)} busy={busy.has(c.id)} starred={starred.has(c.id)}
                           prefs={prefs.get(c.id)} onTune={() => setTuning(c.id)}
                           linkOnly={c.ats === "link" && mode === "direct"} openHref={openLink(c)}
                           onStar={() => watchlistDB.toggle(c.id, !starred.has(c.id))}
                           onScan={() => scan([c])}
                           onView={() => setSheet({ open: true, company: c.id })} />
            ))}
          </div>
        </section>
      ))}

      <JobResultsSheet open={sheet.open} onOpenChange={o => setSheet(s => ({ ...s, open: o }))}
                       records={scrapes} tracked={tracked} prefs={prefs} brands={brands}
                       focusCompany={sheet.company} onTune={setTuning} />

      <CompanyTuneDialog
        company={tuning ? companies.find(c => c.id === tuning) ?? null : null}
        prefs={tuning ? prefs.get(tuning) : undefined}
        record={tuning ? byCompany.get(tuning) : undefined}
        globalQuery={query} globalLocation={location}
        open={!!tuning} onOpenChange={o => !o && setTuning(null)}
        onSave={async (p, andScan) => {
          await prefsDB.set(p)
          const c = companies.find(x => x.id === p.company_id)
          setTuning(null)
          toast.success(prefsActive(p) ? `Saved filters for ${c?.name}` : `Cleared filters for ${c?.name}`)
          if (andScan && c && (c.ats !== "link" || mode === "agent")) {
            scan([c], p)
          }
        }} />
    </div>
  )
}

function ModeButton({ active, disabled, onClick, icon: Icon, label, title }: {
  active: boolean; disabled?: boolean; onClick: () => void; icon: React.ComponentType<{ className?: string }>; label: string; title?: string
}) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} title={title}
            className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
              active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
      <Icon className="h-3.5 w-3.5" /> {label}
    </button>
  )
}

function CompanyCard({ c, record, busy, starred, linkOnly, openHref, prefs, onStar, onScan, onView, onTune }: {
  c: Company; record?: ScrapeRecord; busy: boolean; starred: boolean; linkOnly: boolean; openHref: string
  prefs?: CompanyPrefs; onStar: () => void; onScan: () => void; onView: () => void; onTune: () => void
}) {
  const tags = prefsTags(prefs)
  const matching = record ? applyFilters(record.jobs, prefsFilter(prefs)).length : 0
  const summary = record && (
    record.status === "success"
      ? `${matching}${matching < record.jobs.length ? ` of ${record.jobs.length}` : ""} job${record.jobs.length === 1 ? "" : "s"}`
      : record.status === "no-jobs" ? "No matches" : record.status === "error" ? "Scan failed" : null)
  return (
    <div className="group flex flex-col rounded-xl border bg-card transition-colors hover:border-foreground/25">
      <div className="flex items-start gap-3 p-4 pb-3">
        <CompanyLogo name={c.name} logo={c.logo} website={c.website} size={40} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-medium leading-tight">{c.name}</h3>
          <p className="eyebrow mt-1 text-[10px]">{linkOnly ? "careers site" : c.ats.replace("_", " ")}</p>
        </div>
        <div className="-mr-1 flex">
          {!linkOnly && (
            <button onClick={onTune} title="Fine-tune position, location, experience…"
                    className={`rounded-md p-1.5 hover:bg-accent ${tags.length ? "text-brand" : "text-muted-foreground"}`}>
              <AdjustmentsHorizontalIcon className="h-4 w-4" />
            </button>
          )}
          <button onClick={onStar} title={starred ? "Remove from watchlist" : "Add to watchlist"}
                  className="rounded-md p-1.5 text-muted-foreground hover:bg-accent">
            {starred ? <StarSolid className="h-4 w-4 text-amber-500" /> : <StarIcon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {tags.length > 0 && (
        <button onClick={onTune} className="flex flex-wrap gap-1 px-4 pb-3 text-left">
          {tags.slice(0, 4).map(t => (
            <span key={t} className="rounded border border-brand/30 bg-brand/5 px-1.5 py-0.5 text-[10.5px] text-brand">{t}</span>
          ))}
          {tags.length > 4 && <span className="px-1 text-[10.5px] text-muted-foreground">+{tags.length - 4}</span>}
        </button>
      )}

      {c.note && linkOnly && <p className="line-clamp-2 px-4 pb-3 text-xs leading-relaxed text-muted-foreground">{c.note}</p>}

      <div className="mt-auto flex items-center justify-between gap-2 border-t px-4 py-2.5 text-xs">
        {summary ? (
          <button onClick={onView} className="flex min-w-0 items-center gap-2 hover:underline">
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${record?.status === "error" ? "bg-rose-500" : record?.status === "success" ? "bg-emerald-500" : "bg-muted-foreground/40"}`} />
            <span className={`truncate ${record?.status === "error" ? "text-rose-600 dark:text-rose-400" : "font-medium"}`}>{summary}</span>
            <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground">{timeAgo(record?.fetchedAt)}</span>
          </button>
        ) : (
          <span className="text-muted-foreground">{linkOnly ? "Can't be scanned" : "Not scanned yet"}</span>
        )}
        {linkOnly ? (
          <a href={openHref} target="_blank" rel="noopener noreferrer"
             className="flex shrink-0 items-center gap-1 font-medium hover:text-brand">
            Open site <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
          </a>
        ) : (
          <button onClick={onScan} disabled={busy}
                  className="flex shrink-0 items-center gap-1 font-medium hover:text-brand disabled:text-muted-foreground">
            {busy ? <><ArrowPathIcon className="h-3.5 w-3.5 animate-spin" /> Scanning</> : <>{record ? "Rescan" : "Scan"} <ArrowRightIcon className="h-3.5 w-3.5" /></>}
          </button>
        )}
      </div>
    </div>
  )
}
