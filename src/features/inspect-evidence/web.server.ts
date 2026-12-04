import 'server-only'
import { Pool } from 'pg'
import { evidenceStore } from '@/shared/server/evidence-store.mjs'
import { processEvidence } from './server/process-evidence.mjs'

export async function inspectEvidence() {
  const connectionString = process.env.LOCATIONQUEST_EVIDENCE_DATABASE_URL
  const store = evidenceStore()
  if (!connectionString || !store) return undefined
  const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 5_000 })
  try {
    return await processEvidence(pool, store)
  } finally {
    await pool.end()
  }
}

export async function inspectAcceptedEvidence() {
  try {
    await inspectEvidence()
  } catch (error) {
    console.error('Evidence inspection failed', error instanceof Error ? error.name : typeof error)
  }
}
