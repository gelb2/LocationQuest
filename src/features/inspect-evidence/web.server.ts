import 'server-only'
import { setTimeout as sleep } from 'node:timers/promises'
import { Pool } from 'pg'
import { evidenceStore, type EvidenceStore } from '@/shared/server/evidence-store.mjs'
import { processEvidence, removeExpired } from './server/process-evidence.mjs'

async function withWorker<T>(task: (pool: Pool, store: EvidenceStore) => Promise<T>) {
  const connectionString = process.env.LOCATIONQUEST_EVIDENCE_DATABASE_URL
  const store = evidenceStore()
  if (!connectionString || !store) return undefined
  const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 5_000 })
  try {
    return await task(pool, store)
  } finally {
    await pool.end()
  }
}

export function inspectAndClean() {
  return withWorker(async (pool, store) => ({ ...await processEvidence(pool, store), removed: await removeExpired(pool, store) }))
}

/** A photo that could not be read is due again 10 and then 20 seconds later. */
export async function inspectAcceptedEvidence() {
  try {
    for (const seconds of [0, 11, 21]) {
      await sleep(seconds * 1000)
      if (!(await withWorker(processEvidence))?.retry) return
    }
  } catch (error) {
    console.error('Evidence inspection failed', error instanceof Error ? error.name : typeof error)
  }
}
