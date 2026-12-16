import { NextRequest } from "next/server"
import * as simpleIcons from "simple-icons"

// GET /api/logo?slug=nvidia&site=nvidia.com
// 1. the brand's SVG from Simple Icons (CC0), filled with its brand colour
// 2. otherwise the website's own icon, via Google's favicon service
// 3. otherwise 404, and the card shows the company's initials
export const runtime = "nodejs"

type Icon = { slug: string; svg: string; hex: string }
const BY_SLUG = new Map<string, Icon>(
  Object.values(simpleIcons as unknown as Record<string, Icon>)
    .filter(i => i && typeof i === "object" && "slug" in i)
    .map(i => [i.slug, i]),
)
const favicons = new Map<string, { body: ArrayBuffer; type: string } | null>()
const CACHE = "public, max-age=604800, immutable"

function tooLight(hex: string) {
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16))
  return 0.299 * r + 0.587 * g + 0.114 * b > 225
}

/** A 16px icon looks blurry on a 40px tile; initials read better. */
function tinyPng(buf: ArrayBuffer) {
  const b = new Uint8Array(buf)
  const isPng = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
  return isPng && new DataView(buf).getUint32(16) < 24
}

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("slug") ?? ""
  const site = req.nextUrl.searchParams.get("site") ?? ""

  const icon = /^[a-z0-9]+$/.test(slug) ? BY_SLUG.get(slug) : undefined
  if (icon) {
    const fill = tooLight(icon.hex) ? "111111" : icon.hex
    const svg = icon.svg.replace("<svg ", `<svg fill="#${fill}" `)
    return new Response(svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": CACHE } })
  }

  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(site)) return new Response("not found", { status: 404 })
  if (!favicons.has(site)) {
    try {
      const r = await fetch(`https://www.google.com/s2/favicons?domain=${site}&sz=128`, { signal: AbortSignal.timeout(8000) })
      const body = r.ok ? await r.arrayBuffer() : null
      favicons.set(site, body && !tinyPng(body) ? { body, type: r.headers.get("content-type") ?? "image/png" } : null)
    } catch {
      return new Response("unavailable", { status: 502 })   // not cached: retry next time
    }
  }
  const hit = favicons.get(site)
  if (!hit) return new Response("not found", { status: 404, headers: { "Cache-Control": "public, max-age=86400" } })
  return new Response(hit.body, { headers: { "Content-Type": hit.type, "Cache-Control": CACHE } })
}
