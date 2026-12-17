"use client"
import { jobsDB, mailDB, metaDB, type JobApplication, type MailSeen } from "../db"
import { classify, HIRING_PLATFORMS, type Classified, type DirectoryCompany } from "./classify"
import type { MailSource } from "./gmail"
import { buildPlan, type Plan, type Proposal } from "./plan"

// ------------------------------------------------------------------ the Gmail search
// Gmail runs this search on its side, so messages that do not match are never downloaded.
const PHRASES = [
  "thank you for applying", "thanks for applying", "your application", "application received", "received your application",
  "application submitted", "we regret", "not moving forward", "move forward with other", "other candidates", "offer letter",
  "offer of employment", "schedule an interview", "interview invitation", "invite you to interview", "online assessment",
  "coding assessment", "coding test", "next round", "your candidacy",
]
const SUBJECT_WORDS = ["application", "applying", "applied", "interview", "offer", "candidacy", "candidature", "assessment", "\"next steps\"", "recruiting", "recruitment", "hiring", "position"]
// Job boards are left out: they send far more alerts than application updates. Their "application sent"
// mails are still caught by the phrases above.
const BOARDS = /^(linkedin|indeed|indeedemail|naukri|naukri\.in|foundit|iimjobs|glassdoor|unstop|zoho|oraclecloud|wellfound|angel)\./
const SENDERS = HIRING_PLATFORMS.filter(d => !BOARDS.test(d))

export function buildQuery(since: Date): string {
  const any = [
    ...PHRASES.map(p => `"${p}"`),
    ...SUBJECT_WORDS.map(w => `subject:${w}`),
    ...SENDERS.map(d => `from:${d}`),
  ]
  return `after:${Math.floor(since.getTime() / 1000)} {${any.join(" ")}} -"job alert" -"job alerts" -from:jobalerts-noreply@linkedin.com -in:chats`
}

// ------------------------------------------------------------------ local state
export interface MailState {
  account?: string
  lastSyncAt?: string     // when the last completed scan started
  lastRange?: number      // months
  lastFound?: number
}
const STATE_KEY = "mail.state"     // in "meta", never synced to a server
export const mailState = {
  get: async () => (await metaDB.get<MailState>(STATE_KEY)) ?? {},
  set: async (patch: Partial<MailState>) => metaDB.set(STATE_KEY, { ...(await mailState.get()), ...patch }),
  clear: () => metaDB.set<MailState>(STATE_KEY, {}),
}

const CLIENT_KEY = "jobtracker.googleClientId"
export const clientIdStore = {
  get: () => (typeof window === "undefined" ? "" : window.localStorage.getItem(CLIENT_KEY) ?? ""),
  set: (v: string) => (v ? window.localStorage.setItem(CLIENT_KEY, v.trim()) : window.localStorage.removeItem(CLIENT_KEY)),
}

// ------------------------------------------------------------------ scan
export interface ScanProgress { phase: "search" | "read" | "match"; done: number; total: number; found: number }
export interface ScanResult { plan: Plan; found: Classified[]; examined: number; skipped: number; capped: boolean; startedAt: string }

export const MAX_MESSAGES = 3000

export async function scanMailbox(source: MailSource, opts: {
  since: Date
  directory: DirectoryCompany[]
  existing: JobApplication[]
  onProgress: (p: ScanProgress) => void
  signal?: AbortSignal
}): Promise<ScanResult> {
  const startedAt = new Date().toISOString()
  const { since, directory, existing, onProgress, signal } = opts
  onProgress({ phase: "search", done: 0, total: 0, found: 0 })
  const ids = await source.list(buildQuery(since), MAX_MESSAGES, n => onProgress({ phase: "search", done: n, total: 0, found: 0 }))
  const seen = await mailDB.seenIds()
  const todo = ids.filter(m => !seen.has(m.id))

  const found: Classified[] = []
  const notJob: MailSeen[] = []
  let done = 0
  const queue = [...todo]
  const worker = async () => {
    while (queue.length) {
      if (signal?.aborted) return
      const next = queue.shift()!
      const msg = await source.get(next.id)
      const c = classify(msg, directory)
      if (c) found.push(c)
      else notJob.push({ id: msg.id, date: msg.date, decision: "not-job" })   // only the id is kept, never the content
      done++
      onProgress({ phase: "read", done, total: todo.length, found: found.length })
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker))
  if (signal?.aborted) throw new DOMException("Stopped", "AbortError")

  // Job emails that name no company can't become an application: don't read them again either.
  found.filter(c => !c.company).forEach(c => notJob.push({ id: c.message.id, date: c.message.date, decision: "not-job" }))
  await mailDB.mark(notJob)
  onProgress({ phase: "match", done, total: todo.length, found: found.length })
  const plan = buildPlan(found, existing)
  await mailState.set({ account: source.account })
  return { plan, found, examined: todo.length, skipped: ids.length - todo.length, capped: ids.length >= MAX_MESSAGES, startedAt }
}

// ------------------------------------------------------------------ apply what the user approved
export async function applyPlan(result: ScanResult, approved: Proposal[], rangeMonths: number) {
  const ok = new Set(approved.map(p => p.key))
  const seen: MailSeen[] = []
  let created = 0, updated = 0

  for (const p of result.plan.proposals) {
    const mark = (decision: MailSeen["decision"]) => p.emails.forEach(e => seen.push({ id: e.id, date: e.date, decision }))
    if (!ok.has(p.key)) { mark("dismissed"); continue }
    const edited = approved.find(a => a.key === p.key)!
    if (p.kind === "create") {
      await jobsDB.addFromEmail({
        jobID: edited.jobRef ?? "",
        company: edited.company,
        companyId: edited.companyId,
        position: edited.position || "Role not stated",
        location: "",
        status: edited.status,
        appliedDate: p.emails[0].date,
        timeline: edited.timeline,
        emails: p.emails,
      })
      created++
    } else if (p.target) {
      await jobsDB.updateFromEmail(p.target.id, edited.status, p.emails, edited.timeline)
      updated++
    }
    mark("imported")
  }
  for (const u of result.plan.unchanged) {
    await jobsDB.linkEmails(u.appId, u.emails)
    u.emails.forEach(e => seen.push({ id: e.id, date: e.date, decision: "unchanged" }))
  }
  await mailDB.mark(seen)
  await mailState.set({ lastSyncAt: result.startedAt, lastRange: rangeMonths, lastFound: result.found.length })
  return { created, updated, dismissed: result.plan.proposals.length - approved.length }
}

/** Gmail link for an email (opens it in the Gmail web app). */
export const gmailLink = (threadId: string, account?: string) =>
  `https://mail.google.com/mail/${account ? `?authuser=${encodeURIComponent(account)}` : "u/0/"}#all/${threadId}`
