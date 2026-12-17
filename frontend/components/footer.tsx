import Link from "next/link"
import { BugAntIcon, TagIcon, BookOpenIcon } from "@heroicons/react/24/outline"
import { DockerIcon, GitHubIcon } from "@/components/brand-icons"
import { Wordmark } from "@/components/brand"

const REPO = "https://github.com/Th3C0d3Mast3r/jobTracker"
const VERSION = "v1.1.0"

const COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "Applications", href: "/dashboard" },
      { label: "Job Discovery", href: "/scraping" },
      { label: "Email sync", href: "/inbox" },
      { label: "Choose how to run it", href: "/#start" },
    ],
  },
  {
    title: "Project",
    links: [
      { label: "Source code", href: REPO, external: true },
      { label: "Self-host with Docker", href: `${REPO}#readme`, external: true },
      { label: "Version history", href: `${REPO}?tab=readme-ov-file#version-history`, external: true },
    ],
  },
]

export function Footer({ className = "" }: { className?: string }) {
  return (
    <footer className={`border-t bg-card/40 ${className}`}>
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="max-w-xs space-y-4">
          <Wordmark />
          <p className="text-sm leading-relaxed text-muted-foreground">
            A job search ledger. Find openings across 87 careers pages and follow every application to the end.
          </p>
          <div className="flex items-center gap-1">
            <IconLink href={REPO} label="GitHub repository"><GitHubIcon className="h-[18px] w-[18px]" /></IconLink>
            <IconLink href={`${REPO}/issues`} label="Report an issue"><BugAntIcon className="h-[18px] w-[18px]" /></IconLink>
            <IconLink href={`${REPO}/releases`} label="Releases"><TagIcon className="h-[18px] w-[18px]" /></IconLink>
            <IconLink href={`${REPO}#readme`} label="Documentation"><BookOpenIcon className="h-[18px] w-[18px]" /></IconLink>
            <IconLink href={`${REPO}#readme`} label="Run it with Docker"><DockerIcon className="h-[18px] w-[18px]" /></IconLink>
          </div>
        </div>
        {COLUMNS.map(col => (
          <div key={col.title}>
            <h3 className="eyebrow mb-4">{col.title}</h3>
            <ul className="space-y-2.5 text-sm">
              {col.links.map(l => (
                <li key={l.label}>
                  {"external" in l && l.external ? (
                    <a href={l.href} target="_blank" rel="noopener noreferrer" className="text-foreground/80 hover:text-foreground">{l.label} ↗</a>
                  ) : (
                    <Link href={l.href} className="text-foreground/80 hover:text-foreground">{l.label}</Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-6 py-5 text-xs text-muted-foreground sm:flex-row">
          <p>© {new Date().getFullYear()} JobTracker · Made by <span className="text-foreground">Devesh Acharya</span></p>
          <a href={`${REPO}/releases`} target="_blank" rel="noopener noreferrer"
             className="inline-flex items-center gap-2 font-mono hover:text-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {VERSION}
          </a>
        </div>
      </div>
    </footer>
  )
}

function IconLink({ href, label, children }: { href: string; label: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}
       className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
      {children}
    </a>
  )
}
