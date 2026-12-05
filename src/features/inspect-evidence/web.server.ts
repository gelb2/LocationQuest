// 정본: [사진 검사와 재시도](../../../TIMED-QUEST-EVIDENCE-CANON.md#3-저장-데이터와-상태-전이)
import 'server-only'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { Pool } from 'pg'
import { evidenceStore, type EvidenceStore } from '@/shared/server/evidence-store.mjs'
import { putEvidence, readEvidence, removeEvidence } from '@/shared/server/object-storage'
import { prepareEvidencePreview } from './server/evidence-image.mjs'
import { processEvidence, runEvidenceJob } from './server/process-evidence.mjs'

async function withWorker<T>(task: (pool: Pool, store: EvidenceStore) => Promise<T>) {
  const connectionString = process.env.LOCATIONQUEST_EVIDENCE_DATABASE_URL
  const store = evidenceStore()
  if (!connectionString || !store) return undefined
  const pool = new Pool({ connectionString, max: 4, connectionTimeoutMillis: 5_000 })
  try {
    return await task(pool, store)
  } finally {
    await pool.end()
  }
}

/** The hourly run, recorded in job_runs. [예약 작업 기록](../../../OPERATOR-SECURITY-CANON.md#예약-작업-기록) */
export function inspectAndClean() {
  const deployment = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || process.env.VERCEL_DEPLOYMENT_ID?.slice(0, 64) || null
  return withWorker((pool, store) => runEvidenceJob(pool, store, deployment))
}

type Outcomes = Awaited<ReturnType<typeof processEvidence>> | undefined
let last: Promise<Outcomes> = Promise.resolve(undefined)
let next: typeof last | undefined

/** One run at a time on each server, so a crowd does not use up the database connections. Photos accepted meanwhile share the next run. */
function inspectTogether() {
  return next ??= last = last.catch(() => undefined).then(() => {
    next = undefined
    return withWorker(processEvidence)
  })
}

/** A photo that could not be read is due again 10 and then 20 seconds later. */
export async function inspectAcceptedEvidence() {
  try {
    for (const seconds of [0, 11, 21]) {
      await sleep(seconds * 1000)
      if (!(await inspectTogether())?.retry) return
    }
  } catch (error) {
    console.error('Evidence inspection failed', error instanceof Error ? error.name : typeof error)
  }
}

/** Stores a photo, reads it back and inspects it the way a submission is, then removes it. The database is not involved. */
export async function tryPhoto(photo: Buffer) {
  const key = randomUUID()
  try {
    await putEvidence(key, photo)
    const saved = await readEvidence(key)
    const { result, blank } = await prepareEvidencePreview(photo)
    return { readable: saved?.size === photo.length && result === 'ready', blank: blank === true }
  } finally {
    await removeEvidence(key).catch(() => removeEvidence(key))
  }
}
