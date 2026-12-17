import Link from "next/link"

/** The Applyd mark: a ledger card whose last row is the one that moved forward. */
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

/** "Apply" in the sans, then the past-tense "d" in the italic serif, in the brand colour: the application is done. */
export function BrandName({ className = "" }: { className?: string }) {
  return (
    <span className={`whitespace-nowrap font-semibold tracking-tight ${className}`}>
      Apply<span className="font-display font-normal italic text-brand" style={{ fontSize: "1.22em", marginLeft: "0.02em" }}>d</span>
    </span>
  )
}

export function Wordmark({ href = "/", className = "" }: { href?: string; className?: string }) {
  return (
    <Link href={href} aria-label="Applyd home" className={`group flex items-center gap-2.5 ${className}`}>
      <LogoMark />
      <BrandName className="text-[18px]" />
    </Link>
  )
}
