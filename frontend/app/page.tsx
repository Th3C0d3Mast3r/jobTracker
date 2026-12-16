"use client"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { ThemeToggle } from "@/components/theme-toggle"
import { Footer } from "@/components/footer"
import { Wordmark } from "@/components/brand"
import { GitHubIcon } from "@/components/brand-icons"
import { CompanyLogo } from "@/components/company-logo"
import { ModeChooser } from "@/components/mode-chooser"
import { useAppMode } from "@/lib/hooks"
import { STATUS_META } from "@/lib/status"
import type { JobStatus } from "@/lib/db"
import { ArrowRightIcon, ArrowDownIcon } from "@heroicons/react/20/solid"

const REPO = "https://github.com/Th3C0d3Mast3r/jobTracker"

// Brands shown in the strip: square marks only (wordmarks shrink to nothing at this size).
const STRIP = ["google", "apple", "nvidia", "stripe", "atlassian", "netflix", "visa", "mastercard", "razorpay",
  "swiggy", "paypal", "jetbrains", "spotify", "hsbc", "amd", "uber", "tesla", "docker", "kubernetes", "notion",
  "postman", "huawei", "phonepe", "bankofamerica"]

// Illustration only: what a week in the tracker looks like.
const SAMPLE: { company: string; logo?: string; site: string; role: string; status: JobStatus; when: string }[] = [
  { company: "NVIDIA", logo: "nvidia", site: "nvidia.com", role: "Senior Systems Software Engineer", status: "INTERVIEWING", when: "Today" },
  { company: "Stripe", logo: "stripe", site: "stripe.com", role: "Backend Engineer, Payments", status: "APPLIED", when: "Mon" },
  { company: "Atlassian", logo: "atlassian", site: "atlassian.com", role: "Software Engineer II", status: "APPLIED", when: "Mon" },
  { company: "Razorpay", logo: "razorpay", site: "razorpay.com", role: "SDE 2, Platform", status: "OFFERED", when: "Sat" },
  { company: "Google", logo: "google", site: "google.com", role: "Software Engineer, Cloud", status: "SAVED", when: "Fri" },
  { company: "Amazon", site: "amazon.com", role: "SDE I, Prime Video", status: "REJECTED", when: "Thu" },
]

const STEPS = [
  { n: "01", title: "Search", text: "Type a role and a city once. JobTracker reads the careers pages of 87 companies, from FAANG and banks to Indian startups, and lists what is open." },
  { n: "02", title: "Fine-tune", text: "Each company keeps its own filters: position, location, experience, team. Set Google to senior roles in Bengaluru and Stripe to anything remote." },
  { n: "03", title: "Follow through", text: "Save a job or mark it applied in one click. Move it through interviews and offers; every change is dated, so nothing goes quiet without you noticing." },
]

export default function LandingPage() {
  const mode = useAppMode()

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 border-b bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Wordmark />
          <nav className="hidden items-center gap-7 text-sm text-muted-foreground md:flex">
            <a href="#how" className="hover:text-foreground">How it works</a>
            <a href="#companies" className="hover:text-foreground">Companies</a>
            <a href="#start" className="hover:text-foreground">Web or Docker</a>
          </nav>
          <div className="flex items-center gap-1">
            <a href={REPO} target="_blank" rel="noopener noreferrer" aria-label="GitHub"
               className="rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-foreground">
              <GitHubIcon className="h-[18px] w-[18px]" />
            </a>
            <ThemeToggle />
            {mode ? (
              <Button asChild size="sm" className="ml-2">
                <Link href="/dashboard">Open app <ArrowRightIcon className="ml-1 h-4 w-4" /></Link>
              </Button>
            ) : (
              <Button asChild size="sm" className="ml-2"><a href="#start">Get started</a></Button>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden border-b">
        <div className="paper-grid pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-6 pb-20 pt-20 lg:grid-cols-[1.05fr_1fr] lg:pt-28">
          <div>
            <p className="eyebrow mb-6">Job search, kept in order</p>
            <h1 className="font-display text-[56px] leading-[0.98] tracking-tight sm:text-7xl lg:text-[84px]">
              Every application,
              <br />
              <em className="text-brand">accounted for.</em>
            </h1>
            <p className="mt-7 max-w-lg text-lg leading-relaxed text-muted-foreground">
              One search across the careers pages of 87 companies, and one ledger for everything you apply to.
              Runs in your browser with no account, or on your own machine with Docker.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className="h-11 px-6">
                <a href="#start">Start in your browser <ArrowRightIcon className="ml-1.5 h-4 w-4" /></a>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 px-6">
                <a href="#start">Self-host with Docker</a>
              </Button>
            </div>
            <dl className="mt-10 grid max-w-md grid-cols-3 divide-x border-y text-sm">
              {[["87", "companies"], ["0", "sign-ups needed"], ["MIT", "open source"]].map(([v, l]) => (
                <div key={l} className="px-4 py-3 first:pl-0">
                  <dt className="font-mono text-lg text-foreground">{v}</dt>
                  <dd className="text-xs text-muted-foreground">{l}</dd>
                </div>
              ))}
            </dl>
          </div>

          <LedgerPreview />
        </div>
      </section>

      {/* Companies strip */}
      <section id="companies" className="scroll-mt-20 border-b py-10">
        <p className="eyebrow mb-6 text-center">Reads the careers pages of</p>
        <div className="relative overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
          <div className="flex w-max animate-marquee items-center gap-14 pr-14 hover:[animation-play-state:paused]">
            {[...STRIP, ...STRIP].map((slug, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={`${slug}-${i}`} src={`/api/logo?slug=${slug}`} alt={slug} loading="lazy"
                   className="h-8 w-8 opacity-60 grayscale transition hover:opacity-100 hover:grayscale-0 dark:invert dark:hover:invert-0" />
            ))}
          </div>
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          …and 63 more, across banking, consulting, chips, automotive and Indian startups.
        </p>
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-6 py-24">
        <div className="mb-14 max-w-2xl">
          <p className="eyebrow mb-4">How it works</p>
          <h2 className="font-display text-5xl leading-tight tracking-tight">
            Less tab-hopping. <em>More applying.</em>
          </h2>
        </div>
        <div className="grid gap-10 md:grid-cols-3">
          {STEPS.map(s => (
            <div key={s.n} className="border-t border-foreground/80 pt-5">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-sm text-brand">{s.n}</span>
                <h3 className="text-lg font-semibold">{s.title}</h3>
              </div>
              <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Mode choice: always here */}
      <section id="start" className="scroll-mt-20 border-t bg-card/40">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <div className="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="eyebrow mb-4">Two ways to run it</p>
              <h2 className="font-display text-5xl leading-tight tracking-tight">Web app or Docker. <em>Your call.</em></h2>
            </div>
            <p className="max-w-sm text-sm text-muted-foreground">
              Both have every feature. The difference is where your data lives. You can switch at any time from
              the profile menu.
            </p>
          </div>
          <ModeChooser />
        </div>
      </section>

      <Footer />
    </div>
  )
}

function LedgerPreview() {
  return (
    <div className="relative">
      <div className="absolute -inset-3 -z-10 rotate-[-1.5deg] rounded-2xl border bg-card/60" />
      <div className="overflow-hidden rounded-xl border bg-card shadow-[0_1px_0_0_var(--border),0_24px_48px_-24px_color-mix(in_oklch,var(--foreground)_25%,transparent)]">
        <div className="flex items-center justify-between border-b px-5 py-3.5">
          <div>
            <p className="text-sm font-semibold">This week</p>
            <p className="text-xs text-muted-foreground">6 applications · 1 offer</p>
          </div>
          <span className="eyebrow rounded border px-2 py-0.5">Example</span>
        </div>
        <ul className="divide-y">
          {SAMPLE.map(r => {
            const m = STATUS_META[r.status]
            return (
              <li key={r.role} className="flex items-center gap-3 px-5 py-3">
                <CompanyLogo name={r.company} logo={r.logo} website={r.site} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{r.role}</p>
                  <p className="text-xs text-muted-foreground">{r.company}</p>
                </div>
                <span className={`hidden rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset sm:inline ${m.pill}`}>{m.label}</span>
                <span className="w-10 text-right font-mono text-[11px] text-muted-foreground">{r.when}</span>
              </li>
            )
          })}
        </ul>
        <a href="#start" className="flex items-center justify-center gap-1 border-t py-3 text-xs text-muted-foreground hover:text-foreground">
          Yours starts empty <ArrowDownIcon className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  )
}
