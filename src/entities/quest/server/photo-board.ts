import 'server-only'
import { db } from '@/shared/server/postgres'

export type PendingPhoto = {
  id: string; version: number; place: string; action: string; acceptedAt: Date; distance: number | null
  hold: 'blank' | 'reused' | 'too_fast' | 'exact_point' | null; fileId: string; inspection: 'queued' | 'ready' | 'bad_file' | 'inspection_failed'
}

/** The oldest photos waiting for a decision. The caller checks the reviewer role. */
export async function pendingPhotos() {
  const { rows } = await db().query<PendingPhoto>(
    `SELECT photo.submission_id AS id, issue.state_version AS version, place.name AS place, issue.published_copy AS action, photo.accepted_at AS "acceptedAt",
       session.distance_m AS distance, photo.hold, file.file_id AS "fileId", file.inspection_state AS inspection
     FROM quest_submissions photo JOIN quest_issues issue USING (issue_id) JOIN quest_definitions definition USING (definition_id)
     JOIN place_versions place USING (place_version_id) JOIN evidence_files file USING (submission_id)
     JOIN capture_sessions session ON session.capture_session_id = photo.capture_session_id
     WHERE photo.status = 'pending' AND issue.state = 'in_review' ORDER BY photo.accepted_at, photo.submission_id LIMIT 60`)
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
