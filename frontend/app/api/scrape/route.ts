import { NextRequest, NextResponse } from "next/server"
import { runJobScraper } from "@/lib/jobscraper"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Params = Record<string, any>

async function handle(params: Params) {
  const companies: string[] | undefined = Array.isArray(params.companies)
    ? params.companies
    : typeof params.companies === "string" && params.companies
      ? params.companies.split(",")
      : undefined

  // One company → scrape; several (or "all") → scan.
  const isScan = !params.company && (companies || params.all)
  if (!params.company && !isScan) {
    return NextResponse.json({ error: "Pass company, or companies / all=true" }, { status: 400 })
  }
  try {
    const result = await runJobScraper({
      action: isScan ? "scan" : "scrape",
      company: params.company,
      companies,
      mode: params.mode === "agent" ? "agent" : "direct",
      // Older UI fields (keyword / skills / title / region) are mapped by the Python side too.
      query: params.query ?? params.keyword ?? params.skills ?? params.title ?? "",
      location: params.location ?? params.region ?? "",
      limit: Number(params.limit) || 50,
    })
    return NextResponse.json(result)
  } catch (err: any) {
    console.error("[scrape]", err)
    return NextResponse.json({ error: String(err?.message ?? err) }, { status: 500 })
  }
}

// GET /api/scrape?company=amazon&query=sde&location=India
export async function GET(req: NextRequest) {
  const params: Params = {}
  req.nextUrl.searchParams.forEach((v, k) => (params[k] = v))
  return handle(params)
}

// POST /api/scrape  { company, mode, query, location, limit }  or  { companies: [...], ... }
export async function POST(req: NextRequest) {
  let params: Params
  try {
    params = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }
  return handle(params)
}
