// Decides whether an email is about one of your job applications, and if so:
// which company, which role, and where you stand (applied, interview, offer, rejected).
// Pure functions with no browser APIs, so they can be tested with plain Node.

export type MailStatus = "APPLIED" | "INTERVIEWING" | "OFFERED" | "REJECTED"

export interface MailMessage {
  id: string
  threadId: string
  date: string        // ISO
  from: string        // raw From header: "Stripe Recruiting <no-reply@greenhouse.io>"
  subject: string
  snippet: string
  body: string        // plain text, already trimmed to a few thousand characters
}

export interface DirectoryCompany { id: string; name: string; website?: string | null }

export interface Classified {
  message: MailMessage
  status: MailStatus
  company: string     // "" when it could not be worked out
  companyId?: string
  position: string    // "" when it could not be worked out
  jobRef?: string
  confidence: "high" | "low"
  matched: string     // the phrase that decided the status, shown in the review list
}

// ------------------------------------------------------------------ senders
/** Hiring systems and job boards that send mail on a company's behalf. */
export const HIRING_PLATFORMS = [
  "greenhouse.io", "greenhouse-mail.io", "lever.co", "myworkday.com", "workday.com", "myworkdayjobs.com",
  "smartrecruiters.com", "smartrecruiters.net", "icims.com", "ashbyhq.com", "successfactors.com", "successfactors.eu",
  "sapsf.com", "sapsf.eu", "taleo.net", "oraclecloud.com", "eightfold.ai", "jobvite.com", "bamboohr.com",
  "workable.com", "recruitee.com", "breezy.hr", "teamtailor.com", "teamtailor-mail.com", "personio.de", "avature.net",
  "phenompeople.com", "phenom.com", "hirevue.com", "hackerrank.com", "hackerrankforwork.com", "codility.com",
  "codesignal.com", "karat.io", "karat.com", "darwinbox.in", "darwinbox.com", "keka.com", "zohorecruit.com",
  "zoho.com", "freshteam.com", "hirist.tech", "instahyre.com", "wellfound.com", "angel.co", "cutshort.io",
  "naukri.com", "naukri.in", "linkedin.com", "indeed.com", "indeedemail.com", "foundit.in", "iimjobs.com",
  "glassdoor.com", "unstop.com", "superset.com", "joinsuperset.com", "mettl.com", "imocha.io", "talview.com",
]
const PLATFORM_NAMES = /\b(greenhouse|lever|workday|smartrecruiters|icims|ashby|successfactors|taleo|oracle recruiting|eightfold|jobvite|bamboohr|workable|recruitee|breezy|teamtailor|personio|avature|phenom|hirevue|hackerrank|codility|codesignal|karat|darwinbox|keka|zoho recruit|freshteam|hirist|instahyre|wellfound|cutshort|naukri|linkedin|indeed|foundit|iimjobs|glassdoor|unstop|superset|mettl|imocha|talview)\b/i
const PERSONAL_DOMAINS = new Set(["gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "yahoo.com", "yahoo.co.in", "icloud.com", "proton.me", "protonmail.com", "rediffmail.com"])

export function parseFrom(from: string): { name: string; email: string; domain: string } {
  const m = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>/)
  const email = (m ? m[2] : from).trim().toLowerCase()
  const name = (m ? m[1] : "").trim()
  return { name, email, domain: email.split("@")[1] ?? "" }
}

const domainIs = (domain: string, root: string) => domain === root || domain.endsWith("." + root)
export const isPlatform = (domain: string) => HIRING_PLATFORMS.some(p => domainIs(domain, p))

// ------------------------------------------------------------------ what is not ours
// Job alerts, newsletters and digests mention jobs but are not about an application of yours.
const NOISE_SUBJECT = /job alert|jobs? (for|matching|recommended for) you|recommended jobs|jobs you may|new jobs|top job picks|is hiring|are hiring|hiring now|apply now|similar jobs|jobs near you|people (also )?viewed|who viewed your profile|career fair|webinar|newsletter|weekly digest|daily digest|job recommendations|\d+\+? (new )?(jobs|openings)|salary insights|premium|your job search|complete your profile|update your profile|invitation to connect|endorse/i
const NOISE_NAME = /digest|newsletter|weekly|daily|community|blog|webinar|events?\b|marketing|offers|deals|courses?|learning/i
const NOISE_SENDER = /^(jobalerts-noreply|jobs-listings|jobs-noreply-digest|messages-noreply|invitations|notifications-noreply|newsletters?|digest|marketing|promo|offers|deals)@/i
// Applications that are not for a job.
const NOT_A_JOB = /credit card|loan|mortgage|visa application|passport|insurance|bank account|account opening|admission|university|college|scholarship|tenancy|rental|apartment|membership application|kyc|demat/i
// Words that put a message in hiring territory at all.
const JOB_CONTEXT = /\b(position|role|job|career|candidate|candidacy|recruit\w*|hiring|requisition|opening|talent|interview|application|applied|applying|offer letter|employment|opportunity)\b/i

// ------------------------------------------------------------------ status rules, strongest first
const RULES: { status: MailStatus; re: RegExp }[] = [
  { status: "REJECTED", re: /we regret to (inform|let you know|advise)|regret (to inform|that we)|(not|won't|will not) be (moving|proceeding|progressing|taking) (forward|ahead|your application)|decided (not to (move|proceed|progress|continue|pursue)|to (move|proceed|go) forward with (other|another|a different))|(pursue|proceed with|move forward with|go with|selected) (other|another|a different|more qualified) (candidate|applicant)s?|not (been )?(selected|shortlisted)|were not selected|position has (now )?been filled|no longer (under consideration|being considered|considering)|unable to (offer you|move forward|proceed)|not (a|the right) (match|fit) (for|at) this time|other candidates whose|unfortunately,? (we|after|at this time|your (application|profile|candidacy)|the (position|role)|this time|on this occasion)|not able to (offer|move forward|proceed)|application (was|has been) (unsuccessful|declined|rejected)|will not be considered|not to move forward|closed your application|decided to close/i },
  { status: "OFFERED", re: /pleased to (extend|offer you (the|a|this)\b(?! (interview|opportunity to interview|chance to interview)))|offer letter|extend (you )?(an|a formal|the) offer|offer of employment|(job|employment|formal|verbal) offer\b|we('d| would) like to offer you (the|a|this)\b(?! (interview|chance|opportunity to interview))|your offer (from|at|with|letter|details)|accept(ing)? (the|your|our) offer|congratulations[^.!\n]{0,60}\b(offer|selected|you('ve| have) been selected|hired)|you have been selected for the (role|position)|welcome (aboard|to the team)/i },
  { status: "INTERVIEWING", re: /(schedule|book|arrange|set up|confirm|reschedul\w*) (an?|your|the|a quick|our) (interview|call|chat|phone screen|conversation|meeting with)|interview (invitation|invite|confirmation|scheduled|request|details|slot|with|for|on|round|process|loop)|invit(e|ed|ing|ation)( you)? to (an? |the |our )?(interview|assessment|next (round|stage|step)|online test|coding|technical|hiring event|virtual onsite|onsite)|(online|technical|coding|programming|aptitude|cognitive|skills?) (assessment|test|challenge|round|exercise)|hackerrank|codility|codesignal|hirevue|karat|mettl|imocha|talview|next (round|step|steps|stage) (of|in) (the|our|your) (process|interview|hiring|recruitment|selection)|(move|moving|progress|advance)( you)? (forward|ahead)? ?to the next (round|stage|step)|shortlisted for|phone screen|(first|second|third|final|onsite|on-site|virtual|panel|technical|hr|managerial) (round|interview)|your availability|(select|pick|choose) a (time|slot)|calendly\.com|take-home (assignment|test|exercise)/i },
  { status: "APPLIED", re: /thank(s| you) for (applying|your application|submitting your application|your interest in (joining|working|the|a|our|career)|considering)|application (has been |was |is )?(received|submitted|sent|complete|confirmed)|we('ve| have)? received your application|successfully (applied|submitted|received)|your application (for|to|with|at|has|was|is)|confirm(ing)? (receipt|that we('ve| have)? received)|application confirmation|we('ll| will) (review|be reviewing) your (application|profile|resume)|your application was sent|you applied (for|to)|applied for the|candidate (home|portal|account)|under review/i },
]

const RANK: Record<MailStatus, number> = { APPLIED: 1, INTERVIEWING: 2, OFFERED: 3, REJECTED: 3 }
export const statusRank = (s: MailStatus) => RANK[s]

// ------------------------------------------------------------------ helpers
const clean = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/ /g, " ")

/** "Infosys Limited" and "infosys" compare equal. */
export function companyKey(name: string): string {
  return name.toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/&/g, " and ")
    .replace(/\b(the|inc|incorporated|ltd|limited|llc|llp|plc|pvt|private|corp|corporation|co|company|group|holdings?|technologies|technology|tech|solutions|services|software|systems|labs|india|global|international|careers?|recruiting|talent acquisition)\b\.?/g, " ")
    .replace(/[^a-z0-9]+/g, "")
}

const ROLE_WORD = /\b(engineer|engineering|developer|programmer|analyst|manager|intern|internship|scientist|designer|consultant|associate|architect|specialist|lead|director|sde|swe|sre|devops|administrator|officer|executive|researcher|trainee|graduate|fellow|technician|tester|qa|product|data|software|backend|frontend|full ?stack|cloud|security|ml|ai|mobile|android|ios|web|support|sales|marketing|operations|finance|hr|recruiter|writer|editor|accountant|advisor|coordinator|head|vp|president|member of technical staff|mts)\b/i
const NOT_A_ROLE = /\b(your|our|we|you|this|that|application|applying|interest|thank|update|status|next steps?|regarding|re|fwd?|candidate|opportunity|team|company|careers?)\b/i

function tidyPosition(raw: string): string {
  let p = raw
    .replace(/\s*[\(\[][^)\]]*(req|id|#|\d{4,})[^)\]]*[\)\]]/gi, "")    // (R123456), [Job ID 42]
    .replace(/\s+(at|with|in|for)\s+[A-Z][\w&.\- ]*$/, "")            // "... at Stripe"
    .replace(/\s*[-–|,:]\s*(job|req|requisition)?\s*(id|#)\s*[:#]?\s*[\w-]+$/i, "")
    .replace(/\s*[-–|]\s*[A-Z][a-z]+(,\s*[A-Z][\w ]+)?$/, m => (/\b(remote|india|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|gurgaon|gurugram|noida|chennai|london|usa|us)\b/i.test(m) ? "" : m))
    .replace(/\b(position|role|opening|job|vacancy)\s*$/i, "")
    .replace(/^["'\s]+|["'.,\s]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim()
  if (p.length < 3 || p.length > 80) return ""
  if (!ROLE_WORD.test(p)) return ""
  if (NOT_A_ROLE.test(p) && !/^[A-Z]/.test(p)) return ""
  if (/^(your|our|the|a|an|this|thank|we|you)\b/i.test(p)) return ""
  return p
}

// ------------------------------------------------------------------ extraction
// Subject lines that name the role after a label: "Offer Letter - SDE 2", "Uber | Senior Data Scientist".
const SUBJECT_POSITION: RegExp[] = [
  /^(?:re:\s*|fwd?:\s*)*(?:application (?:received|submitted|confirmation|status|update)|interview(?: invitation| invite| scheduled| confirmation)?|offer(?: letter)?|application status|your application(?: for| to)?|thank(?:s| you) for (?:applying|your application)(?: for| to)?|update on your application(?: for)?|next steps?)\s*[:\-–|]\s*(.{3,80})$/i,
  /^[A-Z][\w&.' ]{1,30}\s+\|\s+(.{3,80})$/,
  /^(.{3,80}?)\s+[-–|:]\s+(?:application|thank|interview|your application|update|next steps)/i,
]

const POSITION_PATTERNS: RegExp[] = [
  /your application was sent to [^\n]+\n\s*([^\n]{3,80})\n/i,     // LinkedIn Easy Apply: the role is the next line
  /(?:application|applying|applied|candidacy|interest|candidature)\s+(?:for|to)\s+(?:the\s+)?(?:position|role|post|job|opening)\s+(?:of\s+)?["']?([^\n"'|]{3,80}?)["']?(?=\s+(?:at|with|in|position|role)\b|[.()\n|!]|,\s|$)/i,
  /(?:application|applying|applied|candidacy|interest|candidature|interview|assessment|offer)\s+(?:for|to)\s+(?:the|our|a|an)?\s*["']?([A-Z][^\n"'|.()]{2,80}?)["']?\s+(?:position|role|opening|job|vacancy|post)\b/,
  /(?:application|applying|applied|candidacy|interest)\s+(?:for|to)\s+(?:the\s+)?["']?([A-Z][^\n"'|,.()!]{2,80}?)["']?(?=\s+(?:at|with|in)\s|\s*[-–(|,.!\n]|$)/,
  /(?:for|about|of) (?:the|our|this) ["']?([A-Z][^\n"'|.()]{2,60}?)["']? (?:position|role|opening|vacancy)/,
  /(?:^|\n)\s*(?:position|role|job title|job|title|designation|opening|requisition title)\s*[:\-–]\s*([^\n|]{3,80})/i,
  /(?:interview|assessment)\s+(?:for|–|-|:)\s+(?:the\s+)?([A-Z][^\n|,.()]{2,80}?)(?=\s+(?:at|with|position|role)\b|[-–(|,.\n]|$)/,
  /\b(?:for|as) (?:an? |our |the )?(?:new )?([A-Z][\w/&+.\- ]{2,60}?)(?=\s+(?:at|with|in)\s+[A-Z]|[,.!\n]|$)/,
]

function findPosition(subject: string, body: string): string {
  for (const re of SUBJECT_POSITION) {
    const m = subject.match(re)
    const p = m && tidyPosition(m[1])
    if (p) return p
  }
  for (const text of [subject, body.slice(0, 2500)]) {
    for (const re of POSITION_PATTERNS) {
      const m = text.match(re)
      const p = m && tidyPosition(m[1])
      if (p) return p
    }
  }
  return ""
}

const JOB_REF = /\b(?:job|req(?:uisition)?|position|reference|ref|vacancy)\s*(?:id|#|no\.?|number|code)\s*[:#.\-]?\s*([A-Z]{0,5}[-_]?\d{3,}[\w-]*)/i
const JOB_REF_PAREN = /\(((?:R|REQ|JR|JOB)[-_]?\d{4,}[\w-]*)\)/i

function companyFromName(raw: string): string {
  const s = raw
    .replace(/\bvia\s+\w+.*$/i, "")
    .replace(/@\s*/g, " ")
    .replace(/\b(recruiting|recruitment|recruiter|careers?|talent( acquisition)?( team)?|hiring( team)?|jobs|hr|people( team)?|team|university( recruiting)?|campus( recruiting)?|no-?reply|do not reply|donotreply|notifications?|workday|at|from|the)\b/gi, " ")
    .replace(/[^\w&.' -]/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
  if (s.length < 2 || PLATFORM_NAMES.test(s) || /^[a-z0-9._-]+$/.test(s) && s.includes(".")) return ""
  return s
}

const COMPANY_PATTERNS: RegExp[] = [
  /your application (?:was|has been) (?:sent|viewed) (?:to|by) ([A-Z][\w&.'\- ]{1,40}?)(?=[\s,.!]*$|\s*\n|[,.!])/,
  /(?:applying|application|interest|applied)\s+(?:to|at|with|in)\s+(?:joining\s+)?([A-Z][\w&.'\-]*(?: [A-Z][\w&.'\-]*){0,3})/,
  /(?:position|role|opportunit(?:y|ies)|career|careers|job|opening)s? (?:at|with) ([A-Z][\w&.'\-]*(?: [A-Z][\w&.'\-]*){0,3})/,
  /(?:interview|offer)\s+(?:at|with|from)\s+([A-Z][\w&.'\-]*(?: [A-Z][\w&.'\-]*){0,3})/,
  /(?:^|\n|\.\s)(?:the |thanks?,?\s*\n?(?:the )?)?([A-Z][\w&.'\-]*(?: [A-Z][\w&.'\-]*){0,2}) (?:recruiting|recruitment|talent acquisition|hiring|careers|people) team/,
  /(?:team|everyone|all of us) at ([A-Z][\w&.'\-]*(?: [A-Z][\w&.'\-]*){0,3})/,
  /(?:^|\n)\s*([A-Z][\w&.'\-]*(?: [A-Z][\w&.'\-]*){0,2}) careers\b/,
]

const STOP_COMPANY = /^(the|our|your|this|we|you|a|an|us|team|applying|application|position|role|job|careers?|hiring|recruiting|interview|regards|thanks|dear|hi|hello|unfortunately|congratulations|linkedin|indeed|naukri|workday|greenhouse|lever|google calendar|calendar)$/i

function matchDirectoryByDomain(domain: string, directory: DirectoryCompany[]): DirectoryCompany | undefined {
  if (!domain || PERSONAL_DOMAINS.has(domain)) return
  return directory.find(c => {
    const site = (c.website ?? "").replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0].toLowerCase()
    return site && domainIs(domain, site)
  })
}

function matchDirectoryByName(name: string, directory: DirectoryCompany[]): DirectoryCompany | undefined {
  const k = companyKey(name)
  if (k.length < 2) return
  return directory.find(c => companyKey(c.name) === k)
    ?? directory.find(c => {
      const ck = companyKey(c.name.split(" (")[0])
      return ck.length >= 3 && (k === ck || (k.length >= 4 && (k.startsWith(ck) || ck.startsWith(k))))
    })
}

function matchDirectoryInText(text: string, directory: DirectoryCompany[]): DirectoryCompany | undefined {
  const names = directory
    .flatMap(c => [c.name, c.name.split(" (")[0]].map(n => ({ c, n })))
    .filter(x => x.n.length >= 3)
    .sort((a, b) => b.n.length - a.n.length)
  for (const { c, n } of names) {
    const esc = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    if (new RegExp(`(^|[^\\w])${esc}([^\\w]|$)`, n.length <= 4 ? "" : "i").test(text)) return c
  }
}

function findCompany(from: ReturnType<typeof parseFrom>, subject: string, body: string, directory: DirectoryCompany[]) {
  const platform = isPlatform(from.domain)
  // 1. A company's own domain (careers@google.com, no-reply@amazon.jobs ...). Not for job boards:
  //    "your application was sent to Zerodha" comes from linkedin.com but is about Zerodha.
  const byDomain = platform ? undefined : matchDirectoryByDomain(from.domain, directory)
  if (byDomain) return { name: byDomain.name, id: byDomain.id, sure: true }

  const candidates: string[] = []
  // 2. Display name, e.g. "Stripe Recruiting" sending through greenhouse.io. Not a person writing from Gmail.
  if (from.name && !PERSONAL_DOMAINS.has(from.domain)) candidates.push(companyFromName(from.name))
  // 3. Phrases in the subject and the first part of the body
  for (const text of [subject, body.slice(0, 3000)]) {
    for (const re of COMPANY_PATTERNS) {
      const m = text.match(re)
      if (m) candidates.push(m[1].trim())
    }
  }
  for (const raw of candidates) {
    const cand = raw.replace(/[.'\s-]+$/, "").trim()
    if (!cand || STOP_COMPANY.test(cand) || PLATFORM_NAMES.test(cand)) continue
    const known = matchDirectoryByName(cand, directory)
    if (known) return { name: known.name, id: known.id, sure: true }
  }
  // 4. Any directory company named in the subject, then the body
  const inSubject = matchDirectoryInText(subject, directory)
  if (inSubject) return { name: inSubject.name, id: inSubject.id, sure: true }
  // 5. A company outside the directory
  for (const raw of candidates) {
    const cand = raw.replace(/[.'\s-]+$/, "").trim()
    if (cand && !STOP_COMPANY.test(cand) && !PLATFORM_NAMES.test(cand) && cand.length <= 40) {
      return { name: cand, id: undefined, sure: platform || !PERSONAL_DOMAINS.has(from.domain) }
    }
  }
  const inBody = matchDirectoryInText(body.slice(0, 1500), directory)
  if (inBody) return { name: inBody.name, id: inBody.id, sure: false }
  // 6. The sender's own domain, if it is a company domain
  if (from.domain && !platform && !PERSONAL_DOMAINS.has(from.domain)) {
    const parts = from.domain.split(".")
    const root = parts.length > 2 && /^(co|com|org|net|ac)$/.test(parts[parts.length - 2]) ? parts[parts.length - 3] : parts[parts.length - 2]
    if (root && root.length > 1) return { name: root[0].toUpperCase() + root.slice(1), id: undefined, sure: false }
  }
  return { name: "", id: undefined, sure: false }
}

/** The sentence a match sits in, for showing the user why an email was read the way it was. */
function sentenceAround(text: string, at: number, len: number): string {
  const before = text.slice(0, at), after = text.slice(at + len)
  const start = Math.max(before.lastIndexOf("\n"), before.search(/[.!?]\s[^.!?]*$/) + 1, 0)
  const endM = after.search(/[.!?\n]/)
  const s = text.slice(start, at + len + (endM < 0 ? after.length : endM + 1)).replace(/\s+/g, " ").trim()
  return s.length > 160 ? s.slice(0, 157) + "…" : s
}

// ------------------------------------------------------------------ main
/** Returns null when the email is not about one of your job applications. */
export function classify(msg: MailMessage, directory: DirectoryCompany[] = []): Classified | null {
  const subject = clean(msg.subject || "")
  const body = clean(msg.body || msg.snippet || "")
  const from = parseFrom(msg.from || "")
  const text = `${subject}\n${body.slice(0, 4000)}`

  if (NOISE_SUBJECT.test(subject) || NOISE_SENDER.test(from.email) || NOISE_NAME.test(from.name)) return null
  if (!JOB_CONTEXT.test(text)) return null
  const platform = isPlatform(from.domain)
  if (!platform && NOT_A_JOB.test(subject)) return null

  // Strongest rule wins, but a rule only counts if it matches the subject or the first part of the body,
  // so a footer line ("unfortunately we can't reply to this address") does not decide anything.
  const head = `${subject}\n${body.slice(0, 2500)}`
  let rule: { status: MailStatus; matched: string } | null = null
  for (const r of RULES) {
    const m = head.match(r.re)
    if (m) { rule = { status: r.status, matched: sentenceAround(head, m.index ?? 0, m[0].length) }; break }
  }
  if (!rule) return null

  const company = findCompany(from, subject, body, directory)
  const position = findPosition(subject, body)
  const ref = (text.match(JOB_REF_PAREN) ?? text.match(JOB_REF))?.[1]

  const subjectSaysSo = RULES.some(r => r.status === rule!.status && r.re.test(subject))
  const confidence: Classified["confidence"] =
    company.name && (company.sure || platform) && (subjectSaysSo || platform || !!company.id) ? "high" : "low"

  return {
    message: msg,
    status: rule.status,
    company: company.name,
    companyId: company.id,
    position,
    jobRef: ref,
    confidence,
    matched: rule.matched.trim(),
  }
}
