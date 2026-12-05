import 'server-only'
import { evidenceStore } from './evidence-store.mjs'
import { db } from './postgres'

type Health = { database: boolean; storage: boolean; schema?: boolean; photos?: boolean }

/** False names the part that needs an operator. `photos` is false when a photo has waited 2 hours for its file check. */
async function serviceHealth(): Promise<Health> {
  const storage = evidenceStore() !== undefined
  try {
    const { rows: [state] } = await db().query<{ schema: boolean; photos: boolean }>(
      `SELECT (SELECT max(version) FROM schema_migrations) >= $1 AS schema, NOT EXISTS (
         SELECT 1 FROM quest_submissions photo JOIN evidence_files file USING (submission_id)
         WHERE photo.status = 'pending' AND file.inspection_state = 'queued' AND photo.accepted_at < statement_timestamp() - interval '2 hours'
       ) AS photos`, [Number(process.env.LQ_SCHEMA_VERSION)])
    return { database: true, storage, ...state }
  } catch (error) {
    console.error('Health check failed', error instanceof Error && 'code' in error ? error.code : typeof error)
    return { database: false, storage }
  }
}

// Anyone may ask, so an answer the database gave is kept a minute in this process and asking at once shares one check.
// A new deployment starts new processes: its first answer is checked. [상태 점검](../../../INFRASTRUCTURE-MIGRATION-CANON.md#상태-점검)
const keepMs = 1000 * Number(process.env.LOCATIONQUEST_HEALTH_SECONDS ?? 60)
let kept: { until: number; answer: Promise<Health> } | undefined

export function recentServiceHealth() {
  const now = Date.now()
  if (kept && kept.until > now) return kept.answer
  const answer = serviceHealth()
  const entry = kept = { until: Infinity, answer }
  // Until it answers, others wait for this check; an answer without the database is not kept.
  void answer.then(health => {
    if (kept === entry) kept = health.database ? { until: Date.now() + keepMs, answer } : undefined
  })
  return answer
}
