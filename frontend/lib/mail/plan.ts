// Turns classified emails into a list of proposed changes the user reviews:
// "add this application" or "move this one to Interviewing". Pure, testable with Node.
import type { JobApplication, JobStatus } from "../db"
import { companyKey, statusRank, type Classified, type MailStatus } from "./classify"

export interface EmailRef {
  id: string
  threadId: string
  subject: string
  date: string
  status: MailStatus
}

export interface Proposal {
  key: string
  kind: "create" | "update"
  company: string
  companyId?: string
  position: string
  jobRef?: string
  status: MailStatus            // where the emails say you are now
  current?: JobStatus           // for updates: the status you have now
  target?: JobApplication       // for updates: the application it changes
  emails: EmailRef[]            // oldest first
  timeline: { status: MailStatus; date: string }[]
  confidence: "high" | "low"
  matched: string               // phrase from the newest email, for display
}

export interface Plan {
  proposals: Proposal[]
  /** Job emails that changed nothing: they confirm what you already track. */
  unchanged: { appId: string; emails: EmailRef[] }[]
}

const tokens = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9+#]+/g, " ").split(" ").filter(w => w.length > 1 && !/^(i|ii|iii|iv|the|and|of|for|at|in|a|an)$/.test(w)))

/** 0..1, how alike two job titles are. */
export function titleSimilarity(a: string, b: string): number {
  const x = tokens(a), y = tokens(b)
  if (!x.size || !y.size) return 0
  let common = 0
  x.forEach(w => y.has(w) && common++)
  return common / Math.min(x.size, y.size)
}

const sameCompany = (a: { company: string; companyId?: string }, b: { company: string; companyId?: string }) => {
  if (a.companyId && b.companyId) return a.companyId === b.companyId
  const ka = companyKey(a.company), kb = companyKey(b.company)
  return !!ka && !!kb && (ka === kb || (Math.min(ka.length, kb.length) >= 4 && (ka.startsWith(kb) || kb.startsWith(ka))))
}

const ref = (c: Classified): EmailRef => ({
  id: c.message.id, threadId: c.message.threadId, subject: c.message.subject, date: c.message.date, status: c.status,
})

interface Group { company: string; companyId?: string; position: string; jobRef?: string; threads: Set<string>; items: Classified[] }

/** Where a run of emails leaves you: the newest one, except that a late "we got your application" never undoes an interview. */
function settle(items: Classified[]): { status: MailStatus; timeline: Proposal["timeline"] } {
  let status: MailStatus = items[0].status
  const timeline: Proposal["timeline"] = []
  for (const it of items) {
    if (statusRank(it.status) >= statusRank(status) || it.status === "REJECTED" || it.status === "OFFERED") status = it.status
    if (timeline[timeline.length - 1]?.status !== status) timeline.push({ status, date: it.message.date })
  }
  return { status, timeline }
}

export function buildPlan(found: Classified[], existing: JobApplication[]): Plan {
  // Emails already linked to an application are done.
  const linked = new Set(existing.flatMap(j => j.emails?.map(e => e.id) ?? []))
  const items = found.filter(c => c.company && !linked.has(c.message.id))
    .sort((a, b) => a.message.date.localeCompare(b.message.date))

  // 1. Group: same company and same role (or same job id, or same email thread).
  const groups: Group[] = []
  for (const c of items) {
    const g = groups.find(g => sameCompany(g, c) && (
      g.threads.has(c.message.threadId) ||
      (!!c.jobRef && g.jobRef === c.jobRef) ||
      (!!c.position && !!g.position && titleSimilarity(g.position, c.position) >= 0.75)))
    if (g) {
      g.items.push(c)
      g.threads.add(c.message.threadId)
      g.position ||= c.position
      g.jobRef ||= c.jobRef
      g.companyId ||= c.companyId
    } else {
      groups.push({ company: c.company, companyId: c.companyId, position: c.position, jobRef: c.jobRef, threads: new Set([c.message.threadId]), items: [c] })
    }
  }
  // An email with no role ("Your interview with Stripe") joins the company's only role, if there is just one
  // and the dates fit: from a few days before that application to four months after its latest email.
  const DAY = 86400_000
  const fits = (g: Group, o: Group) => {
    const t = (c: Classified) => Date.parse(c.message.date)
    const start = t(o.items[0]) - 3 * DAY, end = t(o.items[o.items.length - 1]) + 120 * DAY
    return g.items.every(i => t(i) >= start && t(i) <= end)
  }
  for (const g of [...groups]) {
    if (g.position) continue
    const named = groups.filter(o => o !== g && o.position && sameCompany(o, g) && fits(g, o))
    if (named.length === 1) {
      named[0].items.push(...g.items)
      named[0].items.sort((a, b) => a.message.date.localeCompare(b.message.date))
      g.items.forEach(i => named[0].threads.add(i.message.threadId))
      groups.splice(groups.indexOf(g), 1)
    }
  }

  // 2. Match each group with an application you already track.
  const proposals: Proposal[] = []
  const unchanged: Plan["unchanged"] = []
  for (const g of groups) {
    const { status, timeline } = settle(g.items)
    const emails = g.items.map(ref)
    const newest = g.items[g.items.length - 1]
    const confidence: Proposal["confidence"] = g.items.some(i => i.confidence === "high") ? "high" : "low"
    const sameCo = existing.filter(j => sameCompany({ company: j.company, companyId: j.companyId }, g))
    const target =
      sameCo.find(j => g.jobRef && j.jobID && j.jobID.toLowerCase() === g.jobRef.toLowerCase()) ??
      sameCo.filter(j => g.position && titleSimilarity(j.position, g.position) >= 0.6)
        .sort((a, b) => titleSimilarity(b.position, g.position) - titleSimilarity(a.position, g.position))[0] ??
      (!g.position && sameCo.length === 1 ? sameCo[0] : undefined) ??
      (sameCo.length === 1 && /unknown|^$/i.test(sameCo[0].position) ? sameCo[0] : undefined)

    const base = {
      key: `${companyKey(g.company)}|${g.position.toLowerCase() || g.jobRef || [...g.threads][0]}`,
      company: target?.company ?? g.company,
      companyId: target?.companyId ?? g.companyId,
      position: target?.position || g.position,
      jobRef: g.jobRef, status, emails, timeline, confidence, matched: newest.matched,
    }
    if (!target) {
      proposals.push({ ...base, kind: "create" })
      continue
    }
    const moves = target.status !== status &&
      (statusRank(status) > statusRank(target.status as MailStatus) || status === "REJECTED" || target.status === "SAVED")
    if (moves) proposals.push({ ...base, kind: "update", current: target.status, target })
    else unchanged.push({ appId: target.id, emails })
  }

  proposals.sort((a, b) => b.emails[b.emails.length - 1].date.localeCompare(a.emails[a.emails.length - 1].date))
  return { proposals, unchanged }
}
