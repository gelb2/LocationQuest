import 'server-only'
import { createHash } from 'node:crypto'
import { HttpError } from '@/shared/http/response'
import { maxEvidenceBytes, putEvidence, readBoundedBody, readEvidence, removeEvidence } from '@/shared/server/object-storage'
import { db } from '@/shared/server/postgres'
import { locationAnswer } from '@/entities/account/web.server'
import type { CaptureView, SubmissionReceipt } from '@/entities/evidence/contract'

export type DeviceLocation = { latitude: number; longitude: number; accuracy: number }

export function readLocation(value: unknown): DeviceLocation | undefined {
  if (value === undefined) return undefined
  const { latitude, longitude, accuracy } = (value ?? {}) as Record<string, unknown>
  const within = (number: unknown, limit: number) => typeof number === 'number' && Math.abs(number) <= limit
  if (!within(latitude, 90) || !within(longitude, 180) || !within(accuracy, 100_000) || (accuracy as number) < 0) {
    throw new HttpError(400, 'INVALID_LOCATION')
  }
  return { latitude, longitude, accuracy } as DeviceLocation
}

const conflicts: Record<string, string> = {
  capture_expired: 'CAPTURE_EXPIRED', deadline_passed: 'DEADLINE_PASSED',
  state_changed: 'STATE_CHANGED', upload_not_ready: 'UPLOAD_NOT_READY',
  idempotency_conflict: 'IDEMPOTENCY_CONFLICT',
}

function enforce(outcome: string) {
  if (outcome === 'not_found') throw new HttpError(404, 'NOT_FOUND')
  if (outcome === 'invalid_request') throw new HttpError(400, 'INVALID_REQUEST')
  if (conflicts[outcome]) throw new HttpError(409, conflicts[outcome])
}

export async function openSession(accountId: string, issueId: string, key: string) {
  const { rows: [result] } = await db().query<{
    outcome: string; session_id: string; session_expires_at: Date; upload_object: string | null
  }>('SELECT * FROM open_capture($1, $2, $3)', [accountId, issueId, key])
  enforce(result.outcome)
  const view: CaptureView = { sessionId: result.session_id, expiresAt: result.session_expires_at.toISOString() }
  if (result.upload_object) view.uploadPath = '/api/quests/' + issueId + '/capture-sessions/' + result.session_id + '/file'
  return { status: result.outcome === 'issued' ? 201 : 200, view }
}

export async function discardSession(accountId: string, issueId: string, sessionId: string) {
  const { rows: [result] } = await db().query<{ outcome: string; object_key: string | null }>(
    'SELECT * FROM discard_capture($1, $2, $3)', [accountId, issueId, sessionId],
  )
  enforce(result.outcome)
  if (result.object_key) await removeEvidence(result.object_key)
}

async function ownedCapture(accountId: string, issueId: string, sessionId: string, key: string | null = null) {
  const { rows: [result] } = await db().query<{
    object_key: string; deadline_passed: boolean; issue_open: boolean; session_open: boolean; receipt_id: string | null; receipt_at: Date | null
    receipt_session_id: string | null; receipt_digest: Buffer | null
  }>(
    `SELECT receipt.submission_id AS receipt_id, receipt.accepted_at AS receipt_at,
           receipt.capture_session_id AS receipt_session_id, receipt.request_digest AS receipt_digest,
           session.object_key, issue.deadline_at < clock_timestamp() AS deadline_passed,
           issue.state IN ('issued', 'needs_resubmission') AS issue_open,
           (session.state = 'open' AND session.expires_at >= clock_timestamp()) AS session_open
     FROM capture_sessions session JOIN quest_issues issue USING (issue_id)
     JOIN program_participations participant USING (participation_id)
     LEFT JOIN quest_submissions receipt ON receipt.issue_id = issue.issue_id AND receipt.request_key = $4
     WHERE session.capture_session_id = $1 AND issue.issue_id = $2 AND participant.account_id = $3`,
    [sessionId, issueId, accountId, key],
  )
  if (!result) throw new HttpError(404, 'NOT_FOUND')
  return result
}

// In finalize_evidence's order: a capture session ends at the deadline when that comes first (003), so an upload after the deadline
// is told so rather than that the camera was open too long. [시간 제한과 사진 접수](../../../../TIMED-QUEST-EVIDENCE-CANON.md)
export async function uploadPhoto(request: Request, accountId: string, issueId: string, sessionId: string) {
  const { object_key, deadline_passed, issue_open, session_open } = await ownedCapture(accountId, issueId, sessionId)
  if (deadline_passed) throw new HttpError(409, 'DEADLINE_PASSED')
  if (!issue_open) throw new HttpError(409, 'STATE_CHANGED')
  if (!session_open) throw new HttpError(409, 'CAPTURE_EXPIRED')
  const bytes = await readBoundedBody(request, maxEvidenceBytes)
  await putEvidence(object_key, bytes)
}

export async function finalizePhoto(accountId: string, issueId: string, sessionId: string, key: string, location?: DeviceLocation) {
  const capture = await ownedCapture(accountId, issueId, sessionId, key)
  const digest = createHash('sha256').update(sessionId).digest()
  if (capture.receipt_id && capture.receipt_at) {
    if (capture.receipt_session_id !== sessionId || !capture.receipt_digest?.equals(digest)) {
      throw new HttpError(409, 'IDEMPOTENCY_CONFLICT')
    }
    return { status: 200, receipt: { receiptId: capture.receipt_id, acceptedAt: capture.receipt_at.toISOString() } }
  }
  if (location && await locationAnswer(accountId) === 'yes') {
    await db().query('SELECT locate_capture($1, $2, $3, $4, $5, $6)',
      [accountId, issueId, sessionId, location.latitude, location.longitude, location.accuracy])
  }
  const object = await readEvidence(capture.object_key)
  const { rows: [result] } = await db().query<{ outcome: string; receipt_id: string; receipt_at: Date }>(
    'SELECT * FROM finalize_evidence($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
    [accountId, issueId, sessionId, key, digest, capture.object_key, object?.version ?? null,
      object?.digest ?? null, object?.size ?? null, object?.type ?? null],
  )
  enforce(result.outcome)
  const receipt: SubmissionReceipt = { receiptId: result.receipt_id, acceptedAt: result.receipt_at.toISOString() }
  return { status: result.outcome === 'accepted' ? 201 : 200, receipt }
}
