"use client"
import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  ArrowDownTrayIcon, ArrowUpTrayIcon, ArrowsRightLeftIcon, TrashIcon, PencilSquareIcon, ArrowRightStartOnRectangleIcon, ArrowPathIcon,
} from "@heroicons/react/24/outline"
import { exportData, importData, profileDB, wipeAll } from "@/lib/db"
import { setMode, useAppMode, useJobs, useProfile } from "@/lib/hooks"
import { useSession } from "@/lib/session"
import { signOut, syncNow } from "@/lib/sync"

export function ProfileMenu() {
  const router = useRouter()
  const { data: profile } = useProfile()
  const { data: jobs } = useJobs()
  const fileRef = useRef<HTMLInputElement>(null)
  const [confirm, setConfirm] = useState<null | "wipe" | "import">(null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const session = useSession()
  const docker = useAppMode() === "docker" && !!session
  const name = profile?.name ?? session?.user.name ?? "You"
  const initials = name.split(/\s+/).map(p => p[0]).join("").slice(0, 2).toUpperCase()

  const doExport = async () => {
    const blob = await exportData()
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = `jobtracker-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
    toast.success("Backup downloaded")
  }

  const doImport = async () => {
    if (!pendingFile) return
    try {
      const { jobs } = await importData(pendingFile)
      toast.success(`Backup restored (${jobs} applications)`)
    } catch (e: any) {
      toast.error(e?.message ?? "Could not read that file")
    } finally {
      setPendingFile(null)
      setConfirm(null)
    }
  }

  const rename = async () => {
    const next = window.prompt("Your name", name)
    if (next !== null) await profileDB.set(next)
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-9 gap-2 rounded-full px-1.5 pr-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
              {initials || "?"}
            </span>
            <span className="hidden text-sm sm:inline">{name}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>
            <div className="font-medium">{name}</div>
            <div className="text-xs font-normal text-muted-foreground">
              {docker
                ? <>{session!.user.email}<br />Synced to this server · {jobs.length} application{jobs.length === 1 ? "" : "s"}</>
                : <>Web app · {jobs.length} application{jobs.length === 1 ? "" : "s"} saved in this browser</>}
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={rename}><PencilSquareIcon className="h-4 w-4" /> Change name</DropdownMenuItem>
          <DropdownMenuItem onClick={doExport}><ArrowDownTrayIcon className="h-4 w-4" /> Export backup</DropdownMenuItem>
          <DropdownMenuItem onClick={() => fileRef.current?.click()}><ArrowUpTrayIcon className="h-4 w-4" /> Import backup…</DropdownMenuItem>
          <DropdownMenuSeparator />
          {docker ? (
            <>
              <DropdownMenuItem onClick={() => { void syncNow(); toast("Syncing…") }}><ArrowPathIcon className="h-4 w-4" /> Sync now</DropdownMenuItem>
              <DropdownMenuItem onClick={async () => { await signOut(); router.push("/#start") }}>
                <ArrowRightStartOnRectangleIcon className="h-4 w-4" /> Sign out
              </DropdownMenuItem>
            </>
          ) : (
            <>
              <DropdownMenuItem onClick={() => { setMode(null); router.push("/#start") }}>
                <ArrowsRightLeftIcon className="h-4 w-4" /> Switch mode
              </DropdownMenuItem>
              <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={() => setConfirm("wipe")}>
                <TrashIcon className="h-4 w-4" /> Erase local data…
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <input ref={fileRef} type="file" accept="application/json,.json" className="hidden"
             onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) { setPendingFile(f); setConfirm("import") } }} />

      <AlertDialog open={confirm !== null} onOpenChange={o => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === "wipe" ? "Erase all local data?" : "Replace your data with this backup?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "wipe"
                ? `This permanently deletes your ${jobs.length} applications, watchlist and saved results from this browser. Export a backup first if you might need them.`
                : `Everything currently stored here (${jobs.length} applications) will be replaced by the contents of ${pendingFile?.name ?? "the file"}.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={confirm === "wipe" ? "bg-red-600 text-white hover:bg-red-700" : ""}
              onClick={async () => {
                if (confirm === "wipe") {
                  await wipeAll()
                  setMode(null)
                  toast.success("Local data erased")
                  router.push("/")
                } else {
                  await doImport()
                }
              }}
            >
              {confirm === "wipe" ? "Erase everything" : "Restore backup"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
