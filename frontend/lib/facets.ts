// Turns a company's scraped jobs into filter options (location, team, type, experience)
// and applies a company's fine-tune settings to them. Everything here runs in the browser.
import type { CompanyPrefs, ScrapedJob } from "./db"

export const EXPERIENCE_LEVELS = [
  { id: "intern", label: "Intern / Trainee" },
  { id: "entry", label: "Entry level" },
  { id: "mid", label: "Mid level" },
  { id: "senior", label: "Senior" },
  { id: "lead", label: "Lead / Staff / Principal" },
  { id: "manager", label: "Manager & above" },
] as const
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number]["id"]

const RULES: [ExperienceLevel, RegExp][] = [
  ["intern", /\b(intern(ship)?|trainee|apprentice|co-?op|summer analyst|working student|student)\b/i],
  ["manager", /\b(manager|director|head of|vice president|vp|chief|cto|cfo|ceo|partner|managing director|md)\b/i],
  ["lead", /\b(lead|staff|principal|architect|distinguished|fellow|expert)\b/i],
  ["senior", /\b(senior|sr\.?|snr|iii|iv|level 3|l5|e5|avp)\b/i],
  ["entry", /\b(junior|jr\.?|entry|graduate|new grad|fresher|associate|early career|analyst|i|level 1|l3|e3)\b/i],
]

/** Best guess from the title; careers sites rarely expose experience as data. */
export function experienceOf(title: string): ExperienceLevel {
  for (const [level, re] of RULES) if (re.test(title)) return level
  return "mid"
}

export function experienceLabel(id: string) {
  return EXPERIENCE_LEVELS.find(l => l.id === id)?.label ?? id
}

/** Locations worth offering in a dropdown, whatever the job page calls them. */
export const LOCATION_PRESETS = [
  "India", "Bengaluru", "Hyderabad", "Pune", "Chennai", "Mumbai", "Gurugram", "Noida", "Delhi", "Kolkata",
  "Remote", "United States", "United Kingdom", "Germany", "Ireland", "Netherlands", "Singapore", "Canada",
  "Japan", "Australia", "Poland", "France", "Spain", "Switzerland", "United Arab Emirates",
]

const JUNK = /^(\d+\s+locations?|multiple locations|various|other|n\/a|-|ind|usa|us|gbr|in)$/i

/** City/country names that appear in the jobs, most common first. */
export function locationsIn(jobs: ScrapedJob[]): string[] {
  const n = new Map<string, number>()
  for (const j of jobs)
    for (const raw of (j.location ?? "").split(/[,;|/·]| - /)) {
      const part = raw.replace(/\(.*?\)/g, "").trim()
      if (part.length < 3 || JUNK.test(part) || /\d{3,}/.test(part)) continue
      const key = part.replace(/\bBangalore\b/i, "Bengaluru").replace(/\bGurgaon\b/i, "Gurugram")
      n.set(key, (n.get(key) ?? 0) + 1)
    }
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k)
}

function counted(values: (string | undefined)[]) {
  const n = new Map<string, number>()
  for (const v of values) {
    const k = v?.trim()
    if (k) n.set(k, (n.get(k) ?? 0) + 1)
  }
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, count }))
}

export interface Facets {
  locations: string[]
  departments: { value: string; count: number }[]
  types: { value: string; count: number }[]
  experience: { value: ExperienceLevel; count: number }[]
}

export function facetsOf(jobs: ScrapedJob[]): Facets {
  const exp = counted(jobs.map(j => experienceOf(j.title)))
  return {
    locations: locationsIn(jobs),
    departments: counted(jobs.map(j => j.department)),
    types: counted(jobs.map(j => j.type)),
    experience: EXPERIENCE_LEVELS
      .map(l => ({ value: l.id as ExperienceLevel, count: exp.find(e => e.value === l.id)?.count ?? 0 }))
      .filter(e => e.count),
  }
}

/** Client-side filters a result view can add on top of the saved prefs. */
export interface ViewFilter {
  location?: string
  experience?: string[]
  departments?: string[]
  types?: string[]
  text?: string
}

const SYN: Record<string, string[]> = {
  bengaluru: ["bengaluru", "bangalore"], gurugram: ["gurugram", "gurgaon"],
  india: ["india", "bengaluru", "bangalore", "hyderabad", "pune", "mumbai", "chennai", "gurugram", "gurgaon",
          "noida", "delhi", "kolkata", "ahmedabad", "ind"],
  "united states": ["united states", "usa", " us", "u.s"], "united kingdom": ["united kingdom", "uk", "london", "england", "gbr"],
  remote: ["remote", "anywhere", "virtual", "work from home"],
}

export function locationMatch(jobLocation: string | undefined, wanted: string) {
  const hay = ` ${(jobLocation ?? "").toLowerCase()} `
  const w = wanted.toLowerCase().trim()
  return (SYN[w] ?? [w]).some(n => new RegExp(`(?<![a-z])${n.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z])`).test(hay))
}

export function applyFilters(jobs: ScrapedJob[], f: ViewFilter): ScrapedJob[] {
  const text = f.text?.trim().toLowerCase()
  return jobs.filter(j =>
    (!f.location || locationMatch(j.location, f.location)) &&
    (!f.experience?.length || f.experience.includes(experienceOf(j.title))) &&
    (!f.departments?.length || (!!j.department && f.departments.includes(j.department.trim()))) &&
    (!f.types?.length || (!!j.type && f.types.includes(j.type.trim()))) &&
    (!text || `${j.title} ${j.location ?? ""} ${j.department ?? ""}`.toLowerCase().includes(text)))
}

/** The parts of a company's prefs that are applied in the browser (query/location go to the scraper). */
export function prefsFilter(p?: CompanyPrefs): ViewFilter {
  return p ? { experience: p.experience, departments: p.departments, types: p.types } : {}
}

/** Short tag strings for a company card. */
export function prefsTags(p?: CompanyPrefs): string[] {
  if (!p) return []
  return [
    p.query && `“${p.query}”`,
    p.location,
    ...(p.experience ?? []).map(experienceLabel),
    ...(p.departments ?? []),
    ...(p.types ?? []),
  ].filter(Boolean) as string[]
}
