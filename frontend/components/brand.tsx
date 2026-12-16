import Link from "next/link"

/** The JobTracker mark: a ledger card whose last row is the one that moved forward. */
export function LogoMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="1.5" y="1.5" width="29" height="29" rx="7" className="fill-foreground" />
      <rect x="8" y="9" width="16" height="2.6" rx="1.3" className="fill-background" opacity=".45" />
      <rect x="8" y="14.7" width="11" height="2.6" rx="1.3" className="fill-background" opacity=".7" />
      <rect x="8" y="20.4" width="8" height="2.6" rx="1.3" className="fill-background" />
      <circle cx="22.2" cy="21.7" r="2.6" className="fill-brand" />
    </svg>
  )
}

export function Wordmark({ href = "/", className = "" }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={`group flex items-center gap-2.5 ${className}`}>
      <LogoMark />
      <span className="text-[17px] font-semibold tracking-tight">
        Job<span className="font-display text-[21px] font-normal italic">Tracker</span>
      </span>
    </Link>
  )
}
