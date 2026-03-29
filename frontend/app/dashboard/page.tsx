"use client"
import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { DashboardLayout } from "@/components/dashboard-layout"
import { AddJobDialog } from "@/components/add-job-dialog"
import {
  PlusIcon,
  CheckCircleIcon,
  ClockIcon,
  XCircleIcon,
  PencilIcon,
  CheckIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline"
import { Footer } from "@/components/footer"
import { toast } from "sonner"
import { indexedDBJobs, JobApplication } from "@/lib/indexedDB"

const statusOrder: JobApplication["status"][] = ["APPLIED", "INTERVIEWING", "OFFERED", "REJECTED"]

const statusConfig = {
  applied: { label: "Applied", color: "bg-gray-500", icon: ClockIcon },
  interviewing: { label: "Interviewing", color: "bg-yellow-500", icon: ClockIcon },
  offered: { label: "Offered", color: "bg-green-500", icon: CheckCircleIcon },
  rejected: { label: "Rejected", color: "bg-red-500", icon: XCircleIcon },
}

export default function DashboardPage() {
  const [jobs, setJobs] = useState<JobApplication[]>([])
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [isAddJobOpen, setIsAddJobOpen] = useState(false)
  const [editingJob, setEditingJob] = useState<JobApplication | null>(null)
  const [inlineEditId, setInlineEditId] = useState<string | null>(null)
  const [inlineEditData, setInlineEditData] = useState<Partial<JobApplication>>({})

  useEffect(() => {
    const loadJobs = async () => {
      try {
        const savedJobs = await indexedDBJobs.getAll()
        savedJobs.sort((a, b) => new Date(b.lastUpdate).getTime() - new Date(a.lastUpdate).getTime())
        setJobs(savedJobs)
      } catch (err) {
        console.error("Error reading jobs from IndexedDB:", err)
      }
    }

    loadJobs()
  }, [])

  const statusCounts = {
    all: jobs.length,
    applied: jobs.filter((j) => j.status.toLowerCase() === "applied").length,
    interviewing: jobs.filter((j) => j.status.toLowerCase() === "interviewing").length,
    offered: jobs.filter((j) => j.status.toLowerCase() === "offered").length,
    rejected: jobs.filter((j) => j.status.toLowerCase() === "rejected").length,
  }

  const handleAddJob = async (newJob: Omit<JobApplication, "id" | "appliedDate" | "lastUpdate">) => {
    try {
      const job = await indexedDBJobs.add(newJob)
      setJobs((prev) => [job, ...prev])
      toast.success("Application added locally")
      setIsAddJobOpen(false)
    } catch (err) {
      console.error("Error adding job locally:", err)
      toast.error("Failed to save application")
    }
  }

  const handleEditJob = async (updatedJob: JobApplication) => {
    try {
      const job = await indexedDBJobs.update(updatedJob)
      setJobs((prev) => prev.map((j) => (j.id === job.id ? job : j)))
      toast.success("Application updated locally")
      setInlineEditId(null)
      setInlineEditData({})
    } catch (err) {
      console.error("Error updating job locally:", err)
      toast.error("Update failed")
    }
  }

  const handleRemoveJob = async (jobId: string) => {
    try {
      await indexedDBJobs.remove(jobId)
      setJobs((prev) => prev.filter((j) => j.id !== jobId))
      toast.success("Application deleted")
    } catch (err) {
      console.error("Error deleting job locally:", err)
      toast.error("Unable to delete application")
    }
  }

  const cycleStatus = async (job: JobApplication) => {
    const currentIndex = statusOrder.indexOf(job.status)
    const nextStatus = statusOrder[(currentIndex + 1) % statusOrder.length]

    try {
      const updatedJob = await indexedDBJobs.update({ ...job, status: nextStatus })
      setJobs((prev) => prev.map((j) => (j.id === job.id ? updatedJob : j)))
      toast.success(`Status changed to ${nextStatus}`)
    } catch (err) {
      console.error("Error updating status locally:", err)
      toast.error("Could not update status")
    }
  }

  const filteredJobs =
    statusFilter === "all"
      ? jobs
      : jobs.filter((j) => j.status.toLowerCase() === statusFilter.toLowerCase())

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Job Applications</h1>
            <p className="text-muted-foreground">Track and manage your job application progress locally</p>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => setIsAddJobOpen(true)} className="flex items-center gap-2">
              <PlusIcon className="h-4 w-4" /> Add Application
            </Button>
          </div>
        </div>

        {/* Status Filters */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {Object.entries(statusCounts).map(([status, count]) => {
            const config = statusConfig[status as keyof typeof statusConfig]
            const isAll = status === "all"
            return (
              <Card
                key={status}
                className={`cursor-pointer transition-colors ${
                  statusFilter === status ? "ring-2 ring-primary" : "hover:bg-accent"
                }`}
                onClick={() => setStatusFilter(statusFilter === status ? "all" : status)}
              >
                <CardContent className="p-4 text-center">
                  <div className="text-2xl font-bold text-foreground">{count}</div>
                  <div className="text-sm text-muted-foreground">{isAll ? "Total" : config?.label || status}</div>
                </CardContent>
              </Card>
            )
          })}
        </div>

        {/* Jobs List */}
        <div className="space-y-4">
          {filteredJobs.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">No applications found.</CardContent>
            </Card>
          ) : (
            filteredJobs.map((job) => {
              const config = statusConfig[job.status.toLowerCase() as keyof typeof statusConfig]
              const StatusIcon = config.icon
              const isEditing = inlineEditId === job.id

              return (
                <Card key={job.id} className="hover:shadow-md transition-shadow">
                  <CardContent className="p-6">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                      <div className="flex-1 space-y-2">
                        {isEditing ? (
                          <div className="space-y-2">
                            <input
                              className="border rounded p-1 w-full"
                              value={inlineEditData.position || job.position}
                              onChange={(e) => setInlineEditData({ ...inlineEditData, position: e.target.value })}
                            />
                            <input
                              className="border rounded p-1 w-full"
                              value={inlineEditData.company || job.company}
                              onChange={(e) => setInlineEditData({ ...inlineEditData, company: e.target.value })}
                            />
                            <textarea
                              className="border rounded p-1 w-full"
                              value={inlineEditData.description || job.description || ""}
                              onChange={(e) => setInlineEditData({ ...inlineEditData, description: e.target.value })}
                            />
                          </div>
                        ) : (
                          <div className="flex items-start justify-between">
                            <div>
                              <h3 className="text-lg font-semibold text-foreground">{job.position}</h3>
                              <p className="text-base text-muted-foreground font-medium">{job.company}</p>
                            </div>
                            <button
                              onClick={() => cycleStatus(job)}
                              className={`${config.color} text-white flex items-center gap-1 px-2 py-1 rounded-md transition hover:opacity-90`}
                            >
                              <StatusIcon className="h-3 w-3" />
                              {config.label}
                            </button>
                          </div>
                        )}

                        <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                          <span>{job.location}</span>
                          {job.salary && <span>{job.salary}</span>}
                          <span>Applied: {new Date(job.appliedDate).toLocaleDateString()}</span>
                          <span>Updated: {new Date(job.lastUpdate).toLocaleDateString()}</span>
                        </div>

                        {job.description && !isEditing && (
                          <p className="text-sm text-muted-foreground mt-2">{job.description}</p>
                        )}
                      </div>

                      <div className="flex gap-2">
                        {isEditing ? (
                          <>
                            <Button size="sm" onClick={() => handleEditJob({ ...job, ...inlineEditData })}>
                              <CheckIcon className="h-4 w-4" /> Save
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setInlineEditId(null)
                                setInlineEditData({})
                              }}
                            >
                              <XMarkIcon className="h-4 w-4" /> Cancel
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setInlineEditId(job.id)
                                setInlineEditData(job)
                              }}
                            >
                              <PencilIcon className="h-4 w-4" /> Edit
                            </Button>
                            <Button variant="destructive" size="sm" onClick={() => handleRemoveJob(job.id)}>
                              REMOVE
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )
            })
          )}
        </div>
      </div>

      <Footer />

      <AddJobDialog open={isAddJobOpen} onOpenChange={setIsAddJobOpen} onAddJob={handleAddJob} editingJob={editingJob} />
    </DashboardLayout>
  )
}
