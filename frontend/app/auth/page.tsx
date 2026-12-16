"use client"
import { useEffect } from "react"
import { useRouter } from "next/navigation"

// Web App mode has no login: the landing page asks how you want to use JobTracker.
export default function AuthPage() {
  const router = useRouter()
  useEffect(() => router.replace("/#start"), [router])
  return null
}
