"use client"
import { useState } from "react"

/** Brand logo on a white tile (so dark logos stay visible in dark mode), initials if none loads. */
export function CompanyLogo({ name, logo, website, size = 40, className = "" }: {
  name: string
  logo?: string | null
  website?: string | null
  size?: number
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const initials = name.replace(/\(.*?\)/g, "").replace(/[^A-Za-z0-9 ]/g, " ").trim()
    .split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase()
  const src = (logo || website) && !failed
    ? `/api/logo?${new URLSearchParams({ ...(logo ? { slug: logo } : {}), ...(website ? { site: website } : {}) })}`
    : null

  return (
    <div style={{ width: size, height: size }}
         className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white ${className}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={`${name} logo`} loading="lazy" onError={() => setFailed(true)}
             style={{ width: size * 0.62, height: size * 0.62 }} className="object-contain" />
      ) : (
        <span className="text-sm font-semibold text-neutral-700" style={{ fontSize: size * 0.34 }}>{initials}</span>
      )}
    </div>
  )
}
