import 'server-only'
import { db } from '@/shared/server/postgres'
import { HttpError } from '@/shared/http/response'

export async function reviewSubmission(reviewer: string, submissionId: string, body: Record<string, unknown>, key: string | null) {
  const { decision, reason, stateVersion } = body
  if (!key || !/^[A-Za-z0-9._-]{1,128}$/u.test(key) || typeof reason !== 'string' || !reason.trim() ||
      reason.length > 600 || typeof stateVersion !== 'number' || !Number.isSafeInteger(stateVersion) ||
      stateVersion < 1 || stateVersion >= 2_147_483_647 ||
      !['approved', 'failed', 'needs_resubmission'].includes(String(decision))) {
    throw new HttpError(400, 'INVALID_REVIEW')
  }
  const { rows: [row] } = await db().query<{ outcome: string; review_id: string | null }>(
    'SELECT * FROM review_evidence($1, $2, $3, $4, $5, $6)',
    [reviewer, submissionId, stateVersion, decision, reason, key],
  )
  if (row.outcome === 'forbidden') throw new HttpError(403, 'REVIEW_FORBIDDEN')
  if (row.outcome === 'not_found') throw new HttpError(404, 'NOT_FOUND')
  if (row.outcome === 'invalid_request') throw new HttpError(400, 'INVALID_REVIEW')
  if (!row.review_id) throw new HttpError(409, row.outcome.toUpperCase())
  return { reviewId: row.review_id, status: row.outcome === 'reviewed' ? 201 : 200 }
}

export async function reviewState(reviewer: string, submissionId: string) {
  const { rows: [row] } = await db().query<{
    state: string; version: number; instructions: string; fileId: string; inspection: 'queued' | 'ready' | 'bad_file' | 'inspection_failed' | 'removed'
    exifStatus: 'present' | 'absent' | 'unreadable' | 'not_applicable' | null
    hasEarlierIdenticalPhoto: boolean; hold: 'blank' | 'reused' | 'too_fast' | 'exact_point' | null; distance: number | null; accuracy: number | null
    changeTo: 'approved' | 'failed' | null
    history: { decision: 'approved' | 'failed' | 'needs_resubmission'; reason: string; reviewer: string; at: string }[]
  }>(`SELECT issue.state, issue.state_version AS version, issue.published_copy AS instructions,
              file.file_id AS "fileId", file.inspection_state AS inspection,
              file.exif_status AS "exifStatus", session.distance_m AS distance, session.accuracy_m AS accuracy,
              submission.hold, submission.hold IS DISTINCT FROM 'reused' AND file.inspection_state = 'ready' AND EXISTS (
                SELECT 1 FROM evidence_files previous_file
                JOIN quest_submissions previous_submission USING (submission_id)
                JOIN quest_issues previous_issue USING (issue_id)
                WHERE previous_file.inspection_state = 'ready' AND previous_file.sha256 = file.sha256
                  AND previous_issue.program_id = issue.program_id
                  AND (previous_submission.accepted_at, previous_submission.submission_id)
                      < (submission.accepted_at, submission.submission_id)
              ) AS "hasEarlierIdenticalPhoto",
              CASE WHEN submission.status = 'pending' OR issue.state NOT IN ('approved', 'failed', 'needs_resubmission', 'expired') OR EXISTS (
                  SELECT 1 FROM quest_submissions later WHERE later.issue_id = issue.issue_id AND later.attempt_no > submission.attempt_no) THEN NULL
                WHEN submission.status = 'approved' THEN 'failed' WHEN file.inspection_state = 'ready' THEN 'approved' END AS "changeTo",
              (SELECT coalesce(jsonb_agg(jsonb_build_object('decision', review.decision, 'reason', review.reason, 'at', review.reviewed_at,
                  'reviewer', CASE review.reviewer_id WHEN '00000000-0000-4000-8000-000000000015' THEN '자동'
                    WHEN participant.account_id THEN '참가자' ELSE coalesce(credential.nickname, '운영자') END) ORDER BY review.state_version), '[]')
               FROM quest_reviews review LEFT JOIN account_credentials credential ON credential.account_id = review.reviewer_id
               WHERE review.submission_id = submission.submission_id) AS history
       FROM quest_submissions submission JOIN quest_issues issue USING (issue_id)
       JOIN evidence_files file USING (submission_id) JOIN program_participations participant USING (participation_id)
       JOIN capture_sessions session ON session.capture_session_id = submission.capture_session_id
       WHERE submission.submission_id = $1 AND EXISTS (
         SELECT 1 FROM account_roles WHERE account_id = $2 AND role = 'quest_reviewer'
       )`, [submissionId, reviewer])
  return row
}

export async function reviewQueue(reviewer: string) {
  const { rows } = await db().query<{ id: string; action: string; acceptedAt: Date; place: string; fileId: string | null; distance: number | null }>(
    `SELECT submission.submission_id AS id, issue.published_copy AS action, submission.accepted_at AS "acceptedAt",
       place.name AS place, session.distance_m AS distance,
       (SELECT file.file_id FROM evidence_files file
        WHERE file.submission_id = submission.submission_id AND file.inspection_state = 'ready') AS "fileId"
     FROM quest_submissions submission JOIN quest_issues issue USING (issue_id)
     JOIN quest_definitions definition USING (definition_id)
     JOIN place_versions place USING (place_version_id)
     JOIN capture_sessions session ON session.capture_session_id = submission.capture_session_id
     WHERE submission.status = 'pending' AND issue.state = 'in_review' AND EXISTS (
       SELECT 1 FROM account_roles WHERE account_id = $1 AND role = 'quest_reviewer'
     ) ORDER BY submission.accepted_at, submission.submission_id LIMIT 25`,
    [reviewer],
  )
  return rows
}
