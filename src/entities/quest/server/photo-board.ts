import 'server-only'
import { db } from '@/shared/server/postgres'

export type PendingPhoto = {
  id: string; version: number; place: string; action: string; acceptedAt: Date; distance: number | null
  hold: 'blank' | 'reused' | 'too_fast' | 'exact_point' | null; fileId: string; inspection: 'queued' | 'ready' | 'bad_file' | 'inspection_failed'
  via: 'game' | 'mcp' | 'chat'; app: string | null; withoutLocation: boolean
}

/**
 * The oldest photos waiting for a decision, with how each came in (game, an AI app over MCP and which, the web chat) and whether its
 * mission was received without a location. `ai` keeps only those sent outside the game or received so. The caller checks the reviewer
 * role. [AI 앱 수락·제출](../../../../USER-LLM-CANON.md#ai-앱-수락제출)
 */
export async function pendingPhotos(ai = false) {
  const { rows } = await db().query<PendingPhoto>(
    `SELECT photo.submission_id AS id, issue.state_version AS version, place.name AS place, issue.published_copy AS action, photo.accepted_at AS "acceptedAt",
       session.distance_m AS distance, photo.hold, file.file_id AS "fileId", file.inspection_state AS inspection,
       photo.submitted_via AS via, client.client_name AS app, issue.accepted_without_location AS "withoutLocation"
     FROM quest_submissions photo JOIN quest_issues issue USING (issue_id) JOIN quest_definitions definition USING (definition_id)
     JOIN place_versions place USING (place_version_id) JOIN evidence_files file USING (submission_id)
     JOIN capture_sessions session ON session.capture_session_id = photo.capture_session_id
     LEFT JOIN mcp_clients client ON client.client_id = photo.mcp_client_id
     WHERE photo.status = 'pending' AND issue.state = 'in_review' AND (NOT $1 OR photo.submitted_via <> 'game' OR issue.accepted_without_location)
     ORDER BY photo.accepted_at, photo.submission_id LIMIT 60`, [ai])
  return rows
}

export type DecidedPhoto = {
  id: string; place: string; fileId: string | null; decision: 'approved' | 'failed' | 'needs_resubmission'
  reason: string; reviewedAt: Date; automatic: boolean
}

/** The latest decisions, one row for each photo. The caller checks the reviewer role. */
export async function decidedPhotos(place: string) {
  const { rows } = await db().query<DecidedPhoto>(
    `SELECT review.submission_id AS id, place.name AS place, CASE WHEN file.inspection_state = 'ready' THEN file.file_id END AS "fileId",
       review.decision, review.reason, review.reviewed_at AS "reviewedAt", review.reviewer_id = '00000000-0000-4000-8000-000000000015' AS automatic
     FROM quest_reviews review JOIN quest_issues issue USING (issue_id) JOIN quest_definitions definition USING (definition_id)
     JOIN place_versions place USING (place_version_id) JOIN evidence_files file USING (submission_id)
     WHERE strpos(place.name, $1) > 0 AND NOT EXISTS (
       SELECT 1 FROM quest_reviews later WHERE later.issue_id = review.issue_id AND later.submission_id = review.submission_id AND later.state_version > review.state_version)
     ORDER BY review.reviewed_at DESC LIMIT 60`, [place])
  return rows
}

export type ReviewCause = 'blank' | 'reused' | 'too_fast' | 'exact_point' | 'outside' | 'unlocated' | 'automatic'
export type ReviewLoad = { cause: ReviewCause; photos: number; approved: number; wait: number; seconds: number | null }

/**
 * Why photos reached an operator in the last 30 days, how many were right after all, and what they cost.
 * An operator's time for one photo is the gap since the previous decision. Gaps over five minutes are breaks.
 */
export async function reviewLoad() {
  const { rows } = await db().query<ReviewLoad>(
    `WITH decided AS (
       SELECT review.submission_id, review.decision, review.reviewed_at, photo.accepted_at, photo.hold, capture.distance_m, capture.accuracy_m,
         extract(epoch FROM review.reviewed_at - lag(review.reviewed_at) OVER (PARTITION BY review.reviewer_id ORDER BY review.reviewed_at)) AS gap,
         row_number() OVER (PARTITION BY review.submission_id ORDER BY review.state_version) AS turn
       FROM quest_reviews review JOIN quest_submissions photo USING (issue_id, submission_id)
       JOIN capture_sessions capture ON capture.capture_session_id = photo.capture_session_id
       WHERE review.reviewer_id <> '00000000-0000-4000-8000-000000000015' AND review.request_key <> 'removed'
         AND review.reviewed_at > statement_timestamp() - interval '30 days'
     )
     SELECT coalesce(hold, CASE WHEN distance_m IS NULL THEN 'unlocated' WHEN distance_m > 15 OR accuracy_m > 30 THEN 'outside' ELSE 'automatic' END) AS cause,
       count(*)::integer AS photos, count(*) FILTER (WHERE decision = 'approved')::integer AS approved,
       round(percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM reviewed_at - accepted_at)))::integer AS wait,
       round(avg(gap) FILTER (WHERE gap < 300))::integer AS seconds
     FROM decided WHERE turn = 1 GROUP BY cause ORDER BY photos DESC, cause`)
  return rows
}
