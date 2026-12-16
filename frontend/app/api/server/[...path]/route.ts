import { NextRequest, NextResponse } from "next/server"

// Forwards /api/server/<path> to the backend's /api/v2/<path> (self-hosted version).
// The browser only ever talks to this site, so no CORS setup is needed.
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const BACKEND = process.env.BACKEND_URL

async function forward(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  if (!BACKEND) return NextResponse.json({ error: "This site is not connected to a JobTracker server." }, { status: 404 })
  const { path } = await params
  const url = `${BACKEND.replace(/\/$/, "")}/api/v2/${path.map(encodeURIComponent).join("/")}${req.nextUrl.search}`
  try {
    const res = await fetch(url, {
      method: req.method,
      headers: {
        "Content-Type": "application/json",
        ...(req.headers.get("authorization") ? { Authorization: req.headers.get("authorization")! } : {}),
      },
      body: ["GET", "HEAD"].includes(req.method) ? undefined : await req.text(),
      cache: "no-store",
    })
    return new NextResponse(await res.text(), { status: res.status, headers: { "Content-Type": "application/json" } })
  } catch {
    return NextResponse.json({ error: "The JobTracker server is not answering." }, { status: 502 })
  }
}

export { forward as GET, forward as POST, forward as PUT, forward as DELETE }
