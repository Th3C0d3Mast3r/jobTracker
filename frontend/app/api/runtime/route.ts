import { NextResponse } from "next/server"

// Tells the landing page whether this copy runs self-hosted (Docker), and if sign-ups are open.
export const dynamic = "force-dynamic"

export async function GET() {
  const backend = process.env.BACKEND_URL
  // A Google OAuth client ID is public (it is sent to Google from the browser), so it can be handed out here.
  const googleClientId = process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || null
  if (process.env.JOBTRACKER_DEPLOYMENT !== "docker" || !backend) {
    return NextResponse.json({ deployment: "web", googleClientId })
  }
  try {
    const r = await fetch(`${backend.replace(/\/$/, "")}/api/v2/config`, { cache: "no-store", signal: AbortSignal.timeout(5000) })
    const cfg = await r.json()
    return NextResponse.json({ deployment: "docker", signup: !!cfg.signup, firstUser: cfg.users === 0, serverUp: true, googleClientId })
  } catch {
    return NextResponse.json({ deployment: "docker", signup: false, firstUser: false, serverUp: false, googleClientId })
  }
}
