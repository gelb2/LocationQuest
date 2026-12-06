// 정본: [AI 앱 수락·제출](../../../../USER-LLM-CANON.md#ai-앱-수락제출)
import 'server-only'
import { db } from '@/shared/server/postgres'

export type AiAccept =
  | { outcome: 'issued' | 'replayed' | 'open'; issueId: string }
  | { outcome: 'not_found' | 'no_candidate' | 'paused' | 'changed' }

/**
 * An AI app accepts the mission the course screen would offer now, as the game's acceptance does (issue_next_quest with the offer's
 * digest, read on the server, so no signed token travels). The app sends no location: the mission is marked as received without one.
 */
export async function acceptForAiApp(accountId: string, runId: string, requestKey: string): Promise<AiAccept> {
  const { rows } = await db().query<{ issue_id: string | null; offer_digest: Buffer | null }>(
    'SELECT issue_id, offer_digest FROM quest_offer_for_run($1, $2)', [accountId, runId])
  if (!rows.length) return { outcome: 'not_found' }
  if (rows[0].issue_id) return { outcome: 'open', issueId: rows[0].issue_id }
  const offer = rows.find(row => row.offer_digest)
  if (!offer) return { outcome: 'no_candidate' }
  const { rows: [result] } = await db().query<{ outcome: string; issue_id: string | null }>(
    'SELECT outcome, issue_id FROM issue_next_quest($1, $2, $3, $4)', [accountId, runId, requestKey, offer.offer_digest])
  if (result.outcome === 'paused') return { outcome: 'paused' }
  if (result.outcome === 'not_found') return { outcome: 'not_found' }
  if (!result.issue_id) return { outcome: 'changed' }
  if (result.outcome === 'issued') await db().query('SELECT mark_issue_without_location($1, $2)', [accountId, result.issue_id])
  return { outcome: result.outcome === 'issued' ? 'issued' : result.outcome === 'open' ? 'open' : 'replayed', issueId: result.issue_id }
}
