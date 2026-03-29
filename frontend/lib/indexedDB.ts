export interface JobApplication {
  id: string
  jobID: string
  company: string
  position: string
  location: string
  salary?: string
  status: "APPLIED" | "INTERVIEWING" | "OFFERED" | "REJECTED"
  appliedDate: string
  lastUpdate: string
  description?: string
}

const DB_NAME = "jobtracker-indexeddb"
const DB_VERSION = 1
const STORE_JOBS = "jobs"

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_JOBS)) {
        const store = db.createObjectStore(STORE_JOBS, { keyPath: "id" })
        store.createIndex("status", "status")
      }
    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function withStore<T>(storeName: string, mode: IDBTransactionMode, cb: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  return openDB().then(db =>
    new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode)
      const store = tx.objectStore(storeName)
      const request = cb(store)

      request.onsuccess = () => resolve(request.result as T)
      request.onerror = () => reject(request.error)

      tx.oncomplete = () => db.close()
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  )
}

export const indexedDBJobs = {
  getAll: async (): Promise<JobApplication[]> => {
    return withStore<JobApplication[]>(STORE_JOBS, "readonly", store => store.getAll())
  },

  add: async (job: Omit<JobApplication, "id" | "appliedDate" | "lastUpdate">): Promise<JobApplication> => {
    const id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`
    const now = new Date().toISOString()
    const readyJob: JobApplication = {
      id,
      appliedDate: now,
      lastUpdate: now,
      ...job,
    }
    await withStore<void>(STORE_JOBS, "readwrite", store => store.add(readyJob))
    return readyJob
  },

  update: async (job: JobApplication): Promise<JobApplication> => {
    const updatedJob = { ...job, lastUpdate: new Date().toISOString() }
    await withStore<void>(STORE_JOBS, "readwrite", store => store.put(updatedJob))
    return updatedJob
  },

  remove: async (id: string): Promise<void> => {
    await withStore<void>(STORE_JOBS, "readwrite", store => store.delete(id))
  },

  clear: async (): Promise<void> => {
    await withStore<void>(STORE_JOBS, "readwrite", store => store.clear())
  },
}
