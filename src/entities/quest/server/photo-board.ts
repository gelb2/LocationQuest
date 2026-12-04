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
