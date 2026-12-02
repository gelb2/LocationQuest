import 'server-only'
import { createHash } from 'node:crypto'
import { HttpError } from '@/shared/http/response'
import { maxEvidenceBytes, putEvidence, readBoundedBody, readEvidence } from '@/shared/server/object-storage'
import { db } from '@/shared/server/postgres'
import type { CaptureView, SubmissionReceipt } from '@/entities/evidence/contract'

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

export function submissionKey(request: Request) {
  const key = request.headers.get('idempotency-key')
  if (!key || !/^[A-Za-z0-9._-]{1,128}$/u.test(key)) throw new HttpError(400, 'INVALID_REQUEST_KEY')
  return key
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

async function ownedCapture(accountId: string, issueId: string, sessionId: string) {
  const { rows: [result] } = await db().query<{ object_key: string; can_upload: boolean }>(
    `SELECT session.object_key, (session.state = 'open' AND session.expires_at >= clock_timestamp()
           AND issue.state IN ('issued', 'needs_resubmission') AND issue.deadline_at >= clock_timestamp()) AS can_upload
     FROM capture_sessions session JOIN quest_issues issue USING (issue_id)
     JOIN program_participations participant USING (participation_id)
     WHERE session.capture_session_id = $1 AND issue.issue_id = $2 AND participant.account_id = $3`,
    [sessionId, issueId, accountId],
  )
  if (!result) throw new HttpError(404, 'NOT_FOUND')
  return result
}

export async function uploadPhoto(request: Request, accountId: string, issueId: string, sessionId: string) {
  const { object_key, can_upload } = await ownedCapture(accountId, issueId, sessionId)
  if (!can_upload) throw new HttpError(409, 'CAPTURE_EXPIRED')
  const bytes = await readBoundedBody(request, maxEvidenceBytes)
  await putEvidence(object_key, bytes)
}

export async function finalizePhoto(accountId: string, issueId: string, sessionId: string, key: string) {
  const { object_key } = await ownedCapture(accountId, issueId, sessionId)
  const object = await readEvidence(object_key)
  const digest = createHash('sha256').update(sessionId).digest()
  const { rows: [result] } = await db().query<{ outcome: string; receipt_id: string; receipt_at: Date }>(
    'SELECT * FROM finalize_evidence($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
    [accountId, issueId, sessionId, key, digest, object_key, object?.version ?? null,
      object?.digest ?? null, object?.size ?? null, object?.type ?? null],
  )
  enforce(result.outcome)
  const receipt: SubmissionReceipt = { receiptId: result.receipt_id, acceptedAt: result.receipt_at.toISOString() }
  return { status: result.outcome === 'accepted' ? 201 : 200, receipt }
}
