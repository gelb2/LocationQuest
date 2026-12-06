// 정본: [AI 앱 수락·제출](../../../../USER-LLM-CANON.md#ai-앱-수락제출)
import 'server-only'
import { createHash } from 'node:crypto'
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

const captureConflicts: Record<string, string> = {
  capture_expired: 'CAPTURE_EXPIRED', deadline_passed: 'DEADLINE_PASSED', state_changed: 'STATE_CHANGED', upload_not_ready: 'UPLOAD_NOT_READY',
  idempotency_conflict: 'IDEMPOTENCY_CONFLICT', not_found: 'NOT_FOUND', invalid_request: 'INVALID_REQUEST',
}
export class AiPhotoRefusal extends Error {
  constructor(readonly code: string) { super(code) }
}
const refuseOn = (outcome: string) => { if (captureConflicts[outcome]) throw new AiPhotoRefusal(captureConflicts[outcome]) }

/**
 * An AI app's photo for the account's open mission, through the game's own steps: open a capture session, store the file (the same
 * type and size check as the camera's upload), confirm the receipt. The receipt is marked as sent over MCP by that app, so automatic
 * approval passes it by and an operator decides. The same image sent again under the same key gets the same receipt.
 */
export async function submitAiPhoto(accountId: string, issueId: string, requestKey: string, bytes: Buffer, clientId: string,
  store: { put: (key: string, bytes: Buffer) => Promise<void>; read: (key: string) => Promise<{ version: string; digest: Buffer; size: number; type: string } | undefined> }) {
  const { rows: [opened] } = await db().query<{ outcome: string; session_id: string; upload_object: string | null }>(
    'SELECT outcome, session_id, upload_object FROM open_capture($1, $2, $3)', [accountId, issueId, requestKey])
  refuseOn(opened.outcome)
  const { rows: [session] } = await db().query<{ object_key: string }>(
    'SELECT object_key FROM capture_sessions WHERE capture_session_id = $1 AND issue_id = $2', [opened.session_id, issueId])
  if (!session) throw new AiPhotoRefusal('NOT_FOUND')
  if (opened.upload_object) await store.put(opened.upload_object, bytes).catch((error: { code?: string }) => {
    if (error?.code !== 'OBJECT_ALREADY_UPLOADED') throw error
  })
  const object = await store.read(session.object_key)
  const digest = createHash('sha256').update(opened.session_id).digest()
  const { rows: [result] } = await db().query<{ outcome: string; receipt_id: string; receipt_at: Date }>(
    'SELECT * FROM finalize_evidence($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
    [accountId, issueId, opened.session_id, requestKey, digest, session.object_key, object?.version ?? null, object?.digest ?? null,
      object?.size ?? null, object?.type ?? null])
  refuseOn(result.outcome)
  await db().query('SELECT mark_mcp_submission($1, $2, $3)', [accountId, result.receipt_id, clientId])
  return { submissionId: result.receipt_id, acceptedAt: result.receipt_at.toISOString(), replayed: result.outcome !== 'accepted' }
}
