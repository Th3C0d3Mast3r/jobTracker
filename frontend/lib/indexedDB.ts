// Kept so older imports keep working; the data layer now lives in ./db.ts.
export { jobsDB as indexedDBJobs } from "./db"
export type { JobApplication, JobStatus } from "./db"
