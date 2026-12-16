import { NextResponse } from "next/server"
import { runJobScraper } from "@/lib/jobscraper"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// GET /api/scrape/companies -> { companies: [...], agent: { available, reason, provider, model } }
export async function GET() {
  try {
    return NextResponse.json(await runJobScraper({ action: "list" }))
  } catch (err: any) {
    return NextResponse.json({ error: String(err?.message ?? err) }, { status: 500 })
  }
}
