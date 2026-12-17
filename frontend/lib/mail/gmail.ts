"use client"
// Talks to Gmail straight from this browser. No JobTracker server sees your email or your Google token:
// Google's sign-in popup hands the token to this page, it is kept in memory only, and it expires within an hour.
import type { MailMessage } from "./classify"

export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly"
const API = "https://gmail.googleapis.com/gmail/v1/users/me"

export interface MailSource {
  account: string
  list(query: string, max: number, onPage?: (count: number) => void): Promise<{ id: string; threadId: string }[]>
  get(id: string): Promise<MailMessage>
  disconnect(): Promise<void>
}

export class MailError extends Error {
  constructor(message: string, public code: "config" | "denied" | "expired" | "rate" | "network" | "gmail") { super(message) }
}

// ------------------------------------------------------------------ Google sign-in (Google Identity Services)
declare global {
  interface Window {
    google?: any
    /** Development only: a stand-in mailbox for testing (see lib/mail/fake.ts). */
    __JT_FAKE_MAILBOX__?: { account: string; messages: MailMessage[] }
  }
}

let gisLoading: Promise<void> | null = null
function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  gisLoading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script")
    s.src = "https://accounts.google.com/gsi/client"
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => { gisLoading = null; reject(new MailError("Could not load Google sign-in. Check your connection or ad blocker.", "network")) }
    document.head.appendChild(s)
  })
  return gisLoading
}

function requestToken(clientId: string, hint?: string): Promise<{ token: string; expiresAt: number }> {
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: GMAIL_SCOPE,
      hint,
      prompt: "",
      callback: (r: any) => {
        if (r.error) return reject(new MailError(r.error_description || r.error, r.error === "access_denied" ? "denied" : "gmail"))
        if (!window.google.accounts.oauth2.hasGrantedAllScopes(r, GMAIL_SCOPE)) {
          return reject(new MailError("Gmail access was not granted. Tick the Gmail box on Google's consent screen.", "denied"))
        }
        resolve({ token: r.access_token, expiresAt: Date.now() + (Number(r.expires_in) || 3600) * 1000 })
      },
      error_callback: (e: any) => reject(new MailError(
        e?.type === "popup_closed" ? "The Google sign-in window was closed." :
        e?.type === "popup_failed_to_open" ? "The browser blocked Google's sign-in popup. Allow popups for this site and try again." :
        "Google sign-in failed.", "denied")),
    })
    client.requestAccessToken()
  })
}

// ------------------------------------------------------------------ message parsing
const b64 = (data: string) => {
  const bin = atob(data.replace(/-/g, "+").replace(/_/g, "/"))
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

function htmlToText(html: string): string {
  try {
    const doc = new DOMParser().parseFromString(html.replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d)[^>]*>/gi, "$&\n"), "text/html")
    doc.querySelectorAll("style,script,head").forEach(n => n.remove())
    return doc.body?.textContent ?? ""
  } catch {
    return html.replace(/<[^>]+>/g, " ")
  }
}

function bodyText(payload: any): string {
  const plain: string[] = [], html: string[] = []
  const walk = (p: any) => {
    if (!p || p.filename) return                      // attachments are never read
    if (p.body?.data && p.mimeType === "text/plain") plain.push(b64(p.body.data))
    else if (p.body?.data && p.mimeType === "text/html") html.push(b64(p.body.data))
    p.parts?.forEach(walk)
  }
  walk(payload)
  const text = plain.length ? plain.join("\n") : htmlToText(html.join("\n"))
  return text.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 6000)
}

export function parseMessage(m: any): MailMessage {
  const h = (name: string) => m.payload?.headers?.find((x: any) => x.name.toLowerCase() === name)?.value ?? ""
  return {
    id: m.id,
    threadId: m.threadId,
    date: new Date(Number(m.internalDate) || Date.parse(h("date")) || Date.now()).toISOString(),
    from: h("from"),
    subject: h("subject"),
    snippet: (m.snippet ?? "").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&"),
    body: bodyText(m.payload),
  }
}

// ------------------------------------------------------------------ Gmail API
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

function gmailSource(account: string, auth: { token: string; expiresAt: number }): MailSource {
  async function call(path: string, params: Record<string, string>) {
    if (Date.now() > auth.expiresAt - 30_000) throw new MailError("Your Gmail session expired. Connect again to continue.", "expired")
    const url = `${API}/${path}?${new URLSearchParams(params)}`
    for (let attempt = 0; ; attempt++) {
      let r: Response
      try {
        r = await fetch(url, { headers: { Authorization: `Bearer ${auth.token}` } })
      } catch {
        if (attempt < 3) { await sleep(1000 * 2 ** attempt); continue }
        throw new MailError("Could not reach Gmail. Check your connection.", "network")
      }
      if (r.ok) return r.json()
      if (r.status === 401) throw new MailError("Your Gmail session expired. Connect again to continue.", "expired")
      if ((r.status === 429 || r.status >= 500 || r.status === 403) && attempt < 5) {
        const body = r.status === 403 ? await r.json().catch(() => ({})) : {}
        if (r.status === 403 && !/rate|quota|limit/i.test(JSON.stringify(body))) {
          throw new MailError(body?.error?.message ?? "Gmail refused the request.", "gmail")
        }
        await sleep(Math.min(16000, 1000 * 2 ** attempt) + Math.random() * 400)
        continue
      }
      const err = await r.json().catch(() => ({}))
      throw new MailError(err?.error?.message ?? `Gmail error ${r.status}`, r.status === 429 ? "rate" : "gmail")
    }
  }

  return {
    account,
    async list(query, max, onPage) {
      const out: { id: string; threadId: string }[] = []
      let pageToken = ""
      do {
        const page = await call("messages", {
          q: query, maxResults: String(Math.min(500, max - out.length)), includeSpamTrash: "false",
          fields: "messages(id,threadId),nextPageToken", ...(pageToken ? { pageToken } : {}),
        })
        out.push(...(page.messages ?? []))
        onPage?.(out.length)
        pageToken = page.nextPageToken ?? ""
      } while (pageToken && out.length < max)
      return out
    },
    async get(id) {
      // Only the fields needed: headers, the text parts, and the date. Attachments are skipped.
      return parseMessage(await call(`messages/${id}`, {
        format: "full", fields: "id,threadId,internalDate,snippet,payload(mimeType,filename,headers(name,value),body/data,parts(mimeType,filename,headers(name,value),body/data,parts(mimeType,filename,body/data,parts(mimeType,filename,body/data))))",
      }))
    },
    async disconnect() {
      await new Promise<void>(resolve => {
        try { window.google?.accounts?.oauth2?.revoke(auth.token, () => resolve()) } catch { resolve() }
      })
      auth.token = ""
      auth.expiresAt = 0
    },
  }
}

/** Opens Google's sign-in popup and returns a read-only connection to the chosen Gmail account. */
export async function connectGmail(clientId: string, hint?: string): Promise<MailSource> {
  if (process.env.NODE_ENV !== "production" && window.__JT_FAKE_MAILBOX__) return fakeSource(window.__JT_FAKE_MAILBOX__)
  if (!clientId) throw new MailError("Add a Google OAuth client ID first.", "config")
  await loadGis()
  const auth = await requestToken(clientId, hint)
  const profile = await fetch(`${API}/profile`, { headers: { Authorization: `Bearer ${auth.token}` } })
    .then(r => (r.ok ? r.json() : Promise.reject(new MailError("Could not read your Gmail address.", "gmail"))))
  return gmailSource(profile.emailAddress, auth)
}

// ------------------------------------------------------------------ development stand-in
function fakeSource(box: NonNullable<Window["__JT_FAKE_MAILBOX__"]>): MailSource {
  const after = (q: string) => Number(q.match(/after:(\d+)/)?.[1] ?? 0) * 1000
  return {
    account: box.account,
    async list(q, max, onPage) {
      await sleep(300)
      const list = box.messages.filter(m => Date.parse(m.date) >= after(q)).slice(0, max).map(m => ({ id: m.id, threadId: m.threadId }))
      onPage?.(list.length)
      return list
    },
    async get(id) {
      await sleep(15)
      const m = box.messages.find(x => x.id === id)
      if (!m) throw new MailError("not found", "gmail")
      return m
    },
    async disconnect() {},
  }
}
