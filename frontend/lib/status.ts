import type { JobStatus } from "./db"

export const STATUS_META: Record<JobStatus, { label: string; dot: string; pill: string }> = {
  SAVED: { label: "Saved", dot: "bg-slate-400", pill: "bg-slate-500/10 text-slate-600 dark:text-slate-300 ring-slate-500/20" },
  APPLIED: { label: "Applied", dot: "bg-blue-500", pill: "bg-blue-500/10 text-blue-600 dark:text-blue-300 ring-blue-500/20" },
  INTERVIEWING: { label: "Interviewing", dot: "bg-amber-500", pill: "bg-amber-500/10 text-amber-700 dark:text-amber-300 ring-amber-500/20" },
  OFFERED: { label: "Offered", dot: "bg-emerald-500", pill: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-emerald-500/20" },
  REJECTED: { label: "Rejected", dot: "bg-rose-500", pill: "bg-rose-500/10 text-rose-700 dark:text-rose-300 ring-rose-500/20" },
}

export function timeAgo(iso?: string): string {
  if (!iso) return ""
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return "just now"
  const m = s / 60, h = m / 60, d = h / 24
  if (m < 60) return `${Math.floor(m)}m ago`
  if (h < 24) return `${Math.floor(h)}h ago`
  if (d < 30) return `${Math.floor(d)}d ago`
  return new Date(iso).toLocaleDateString()
}
