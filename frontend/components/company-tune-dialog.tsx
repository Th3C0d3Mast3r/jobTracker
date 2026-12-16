"use client"
import { useEffect, useMemo, useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CompanyLogo } from "@/components/company-logo"
import type { CompanyPrefs, ScrapeRecord } from "@/lib/db"
import { EXPERIENCE_LEVELS, LOCATION_PRESETS, applyFilters, facetsOf, prefsFilter } from "@/lib/facets"

export interface TuneCompany {
  id: string
  name: string
  logo?: string | null
  website?: string | null
}

const ROLE_PRESETS = [
  "Software Engineer", "Backend", "Frontend", "Full Stack", "Data Scientist", "Data Engineer", "Machine Learning",
  "DevOps", "Site Reliability", "Security", "Cloud", "QA / Test", "Product Manager", "Data Analyst", "Designer",
  "Hardware", "Embedded", "Firmware",
]
const ANY = "__any"

export function CompanyTuneDialog({ company, prefs, record, globalQuery, globalLocation, open, onOpenChange, onSave }: {
  company: TuneCompany | null
  prefs?: CompanyPrefs
  record?: ScrapeRecord
  globalQuery: string
  globalLocation: string
  open: boolean
  onOpenChange: (o: boolean) => void
  onSave: (p: CompanyPrefs, scan: boolean) => void
}) {
  const [draft, setDraft] = useState<CompanyPrefs>({ company_id: "" })
  const [customLoc, setCustomLoc] = useState("")

  useEffect(() => {
    if (open && company) {
      setDraft({ company_id: company.id, ...prefs })
      setCustomLoc("")
    }
  }, [open, company, prefs])

  const jobs = record?.jobs ?? []
  const facets = useMemo(() => facetsOf(jobs), [jobs])
  const seenLocations = facets.locations.filter(l => !LOCATION_PRESETS.includes(l)).slice(0, 15)
  const preview = applyFilters(jobs, prefsFilter(draft)).length

  if (!company) return null
  const toggle = (key: "experience" | "departments" | "types", v: string) =>
    setDraft(d => {
      const cur = d[key] ?? []
      return { ...d, [key]: cur.includes(v) ? cur.filter(x => x !== v) : [...cur, v] }
    })
  const location = draft.location ?? ""
  const locationInList = !location || LOCATION_PRESETS.includes(location) || seenLocations.includes(location)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <CompanyLogo name={company.name} logo={company.logo} website={company.website} size={44} />
            <div>
              <DialogTitle>Fine-tune {company.name}</DialogTitle>
              <DialogDescription>Only for {company.name}. Anything left empty uses the main search.</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-5">
          {/* Position */}
          <div className="space-y-2">
            <Label htmlFor="tune-q">Position / keywords</Label>
            <Input id="tune-q" value={draft.query ?? ""} placeholder={globalQuery ? `Main search: ${globalQuery}` : "Any role"}
                   onChange={e => setDraft(d => ({ ...d, query: e.target.value }))} />
            <Chips options={ROLE_PRESETS.map(r => ({ value: r }))} selected={draft.query ? [draft.query] : []}
                   onToggle={v => setDraft(d => ({ ...d, query: d.query === v ? "" : v }))} />
          </div>

          {/* Location */}
          <div className="space-y-2">
            <Label>Location</Label>
            <div className="flex gap-2">
              <Select value={location && locationInList ? location : ANY}
                      onValueChange={v => setDraft(d => ({ ...d, location: v === ANY ? "" : v }))}>
                <SelectTrigger className="flex-1"><SelectValue /></SelectTrigger>
                <SelectContent className="max-h-72">
                  <SelectItem value={ANY}>{globalLocation ? `Main search: ${globalLocation}` : "Anywhere"}</SelectItem>
                  {seenLocations.length > 0 && (
                    <>
                      <SelectSeparator />
                      <SelectGroup>
                        <SelectLabel>Where {company.name} is hiring</SelectLabel>
                        {seenLocations.map(l => <SelectItem key={l} value={l}>{l}</SelectItem>)}
                      </SelectGroup>
                    </>
                  )}
                  <SelectSeparator />
                  <SelectGroup>
                    <SelectLabel>Common</SelectLabel>
                    {LOCATION_PRESETS.map(l => <SelectItem key={l} value={l}>{l}</SelectItem>)}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <Input className="w-40" placeholder="Other place…" value={locationInList ? customLoc : location}
                     onChange={e => { setCustomLoc(e.target.value); setDraft(d => ({ ...d, location: e.target.value })) }} />
            </div>
          </div>

          {/* Experience */}
          <div className="space-y-2">
            <Label>Experience</Label>
            <Chips options={EXPERIENCE_LEVELS.map(l => ({
                     value: l.id, label: l.label, count: facets.experience.find(e => e.value === l.id)?.count }))}
                   selected={draft.experience ?? []} onToggle={v => toggle("experience", v)} />
            <p className="text-xs text-muted-foreground">Worked out from job titles (e.g. “Senior”, “Intern”, “Staff”).</p>
          </div>

          {/* Team / type: from this company's own results */}
          {facets.departments.length > 0 && (
            <div className="space-y-2">
              <Label>Team / category</Label>
              <Chips options={facets.departments.slice(0, 16)} selected={draft.departments ?? []} onToggle={v => toggle("departments", v)} />
            </div>
          )}
          {facets.types.length > 0 && (
            <div className="space-y-2">
              <Label>Job type</Label>
              <Chips options={facets.types.slice(0, 8)} selected={draft.types ?? []} onToggle={v => toggle("types", v)} />
            </div>
          )}
          {!jobs.length && (
            <p className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
              Scan {company.name} once to also filter by its own teams, job types and locations.
            </p>
          )}
        </div>

        <DialogFooter className="items-center gap-2 sm:justify-between">
          <span className="text-xs text-muted-foreground">
            {jobs.length ? `${preview} of ${jobs.length} current results match` : ""}
          </span>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => onSave({ company_id: company.id }, false)}>Reset</Button>
            <Button variant="outline" onClick={() => onSave(draft, false)}>Save</Button>
            <Button onClick={() => onSave(draft, true)}>Save &amp; scan</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Chips({ options, selected, onToggle }: {
  options: { value: string; label?: string; count?: number }[]
  selected: string[]
  onToggle: (v: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(o => {
        const on = selected.includes(o.value)
        return (
          <button key={o.value} type="button" onClick={() => onToggle(o.value)}
                  className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                    on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent"}`}>
            {o.label ?? o.value}
            {o.count !== undefined && <span className="ml-1 opacity-60">{o.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
