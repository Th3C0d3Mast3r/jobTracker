"use client"
import { useEffect, useState } from "react"
import type React from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { JOB_STATUSES, type JobApplication, type JobStatus, type NewJob } from "@/lib/db"
import { STATUS_META } from "@/lib/status"

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSave: (job: NewJob, existing?: JobApplication) => Promise<void> | void
  editingJob?: JobApplication | null
}

const EMPTY = { company: "", jobID: "", position: "", location: "", salary: "", status: "APPLIED" as JobStatus,
                url: "", description: "", notes: "" }

export function AddJobDialog({ open, onOpenChange, onSave, editingJob }: Props) {
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setForm(editingJob
      ? { company: editingJob.company, jobID: editingJob.jobID ?? "", position: editingJob.position,
          location: editingJob.location ?? "", salary: editingJob.salary ?? "", status: editingJob.status,
          url: editingJob.url ?? "", description: editingJob.description ?? "", notes: editingJob.notes ?? "" }
      : EMPTY)
  }, [open, editingJob])

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      await onSave({
        company: form.company.trim(), position: form.position.trim(), jobID: form.jobID.trim(),
        location: form.location.trim(), status: form.status,
        salary: form.salary.trim() || undefined, url: form.url.trim() || undefined,
        description: form.description.trim() || undefined, notes: form.notes.trim() || undefined,
        source: editingJob?.source ?? "manual", companyId: editingJob?.companyId,
      }, editingJob ?? undefined)
      onOpenChange(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>{editingJob ? "Edit application" : "Add application"}</DialogTitle>
          <DialogDescription>Saved in this browser only.</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Company *"><Input value={form.company} onChange={set("company")} placeholder="Google" required /></Field>
            <Field label="Position *"><Input value={form.position} onChange={set("position")} placeholder="Software Engineer" required /></Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Location"><Input value={form.location} onChange={set("location")} placeholder="Bengaluru, India" /></Field>
            <Field label="Status">
              <Select value={form.status} onValueChange={(v: JobStatus) => setForm(f => ({ ...f, status: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {JOB_STATUSES.map(s => <SelectItem key={s} value={s}>{STATUS_META[s].label}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Job ID"><Input value={form.jobID} onChange={set("jobID")} placeholder="JR-12345" /></Field>
            <Field label="Salary"><Input value={form.salary} onChange={set("salary")} placeholder="₹30–40 LPA" /></Field>
          </div>
          <Field label="Job link"><Input type="url" value={form.url} onChange={set("url")} placeholder="https://…" /></Field>
          <Field label="Description">
            <Textarea rows={2} value={form.description} onChange={set("description")} placeholder="What the role is about" />
          </Field>
          <Field label="Notes">
            <Textarea rows={2} value={form.notes} onChange={set("notes")} placeholder="Referral, recruiter name, next steps…" />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{editingJob ? "Save changes" : "Add application"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  )
}
