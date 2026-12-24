// 정본: [사진 검사와 재시도](../../../TIMED-QUEST-EVIDENCE-CANON.md#3-저장-데이터와-상태-전이)
import 'server-only'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { Pool } from 'pg'
import { evidenceStore, type EvidenceStore } from '@/shared/server/evidence-store.mjs'
import { deploymentName } from '@/shared/server/host.mjs'
import { putEvidence, readEvidence, removeEvidence } from '@/shared/server/object-storage'
import { prepareEvidencePreview } from './server/evidence-image.mjs'
import { processEvidence, runCleanupJob } from './server/process-evidence.mjs'

async function withWorker<T>(task: (pool: Pool, store: EvidenceStore) => Promise<T>) {
  const connectionString = process.env.LOCATIONQUEST_EVIDENCE_DATABASE_URL
  const store = evidenceStore()
  if (!connectionString || !store) return undefined
  const pool = new Pool({ connectionString, max: 4, connectionTimeoutMillis: 5_000 })
  // A connection lost while idle: the query that needs one opens another.
  pool.on('error', () => undefined)
  try {
    return await task(pool, store)
  } finally {
    await pool.end()
  }
}

// Uploads never submitted, ended sessions and records past their keeping go at most once an hour on each server, after a photo's
// inspection, a mission's acceptance, an operator's sign-in or a new AI app connection (the last two also run while the game is
// paused): there is no scheduled job (user instruction 2026-12-12). [예약 작업 기록](../../../OPERATOR-SECURITY-CANON.md#예약-작업-기록)
let cleaned = 0
export async function cleanUpHourly() {
  // The local checks that count each request's writes turn it off; the cleanup run has its own check.
  if (process.env.LOCATIONQUEST_CLEANUP === 'off' || Date.now() - cleaned < 3_600_000) return
  cleaned = Date.now()
  await withWorker((pool, store) => runCleanupJob(pool, store, deploymentName() ?? null))
    .catch(error => console.error('Evidence cleanup failed', error instanceof Error ? error.name : typeof error))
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
      if (!(await inspectTogether())?.retry) break
    }
  } catch (error) {
    console.error('Evidence inspection failed', error instanceof Error ? error.name : typeof error)
  }
  await cleanUpHourly()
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
