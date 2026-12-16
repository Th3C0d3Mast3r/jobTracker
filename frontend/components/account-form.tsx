"use client"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ArrowRightIcon } from "@heroicons/react/20/solid"
import { api, setSession, type Session } from "@/lib/session"
import { setMode } from "@/lib/hooks"
import { profileDB } from "@/lib/db"

/** Sign in / create account on a self-hosted JobTracker server. */
export function AccountForm({ signup, firstUser }: { signup: boolean; firstUser: boolean }) {
  const router = useRouter()
  const [tab, setTab] = useState<"in" | "up">(firstUser ? "up" : "in")
  const [form, setForm] = useState({ name: "", email: "", password: "" })
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const field = (k: keyof typeof form) => ({
    value: form[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [k]: e.target.value })),
  })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setBusy(true)
    try {
      const s = await api<Session>(tab === "in" ? "auth/login" : "auth/register", { method: "POST", body: JSON.stringify(form) })
      setSession(s)
      setMode("docker")
      if (tab === "up") await profileDB.set(s.user.name)   // the account's own database now
      router.push("/dashboard")
    } catch (err: any) {
      setError(err?.message ?? "Something went wrong")
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {firstUser && <p className="rounded-md border border-brand/30 bg-brand/5 px-3 py-2 text-xs">New server: the first account you create is yours.</p>}
      <div className="flex gap-1 text-sm">
        {(["in", "up"] as const).filter(t => t === "in" || signup).map(t => (
          <button key={t} type="button" onClick={() => { setTab(t); setError("") }}
                  className={`rounded-md px-3 py-1 ${tab === t ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            {t === "in" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>
      {tab === "up" && <Input className="h-11" placeholder="Name" autoComplete="name" {...field("name")} />}
      <Input className="h-11" type="email" required placeholder="Email" autoComplete="email" {...field("email")} />
      <Input className="h-11" type="password" required minLength={tab === "up" ? 8 : undefined}
             placeholder={tab === "up" ? "Password (8+ characters)" : "Password"}
             autoComplete={tab === "up" ? "new-password" : "current-password"} {...field("password")} />
      {error && <p className="text-sm text-destructive-foreground">{error}</p>}
      <Button type="submit" size="lg" className="h-11 w-full" disabled={busy}>
        {busy ? "One moment…" : tab === "in" ? "Sign in" : "Create account"} <ArrowRightIcon className="ml-1.5 h-4 w-4" />
      </Button>
    </form>
  )
}
