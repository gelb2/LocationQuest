import 'server-only'
import { db } from '@/shared/server/postgres'

export type PlaceOutcome = {
  id: string; name: string; areaCode: string
  issued: number; approved: number; expired: number; waiting: number
  photos: number; outsideRadius: number; distanceMeters: number | null; seconds: number | null
}

/**
 * How each place went in the last `days` days. Photos count while the photo point they were taken for has not moved,
 * so a large median distance means the point is probably off now.
 */
export async function placeOutcomes(days = 30) {
  const { rows } = await db().query<PlaceOutcome>(
    `SELECT place.place_id AS id, version.name, version.area_code AS "areaCode",
       count(DISTINCT issue.issue_id)::integer AS issued,
       count(DISTINCT issue.issue_id) FILTER (WHERE issue.state = 'approved')::integer AS approved,
       count(DISTINCT issue.issue_id) FILTER (WHERE issue.state = 'expired' OR missed.issue_id IS NOT NULL
         OR (issue.state IN ('issued', 'needs_resubmission') AND issue.deadline_at < statement_timestamp()))::integer AS expired,
       count(DISTINCT issue.issue_id) FILTER (WHERE issue.state = 'in_review')::integer AS waiting,
       count(photo.submission_id)::integer AS photos,
       count(*) FILTER (WHERE capture.distance_m > 15)::integer AS "outsideRadius",
       round(percentile_cont(0.5) WITHIN GROUP (ORDER BY capture.distance_m))::integer AS "distanceMeters",
       round(percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM photo.accepted_at - issue.started_at)))::integer AS seconds
     FROM quest_issues issue
     JOIN quest_definitions definition USING (definition_id)
     JOIN places place USING (place_id)
     JOIN place_versions version ON version.place_version_id = place.current_public_version_id
     LEFT JOIN quest_missed_attempts missed ON missed.issue_id = issue.issue_id
     LEFT JOIN place_entrance_versions taken ON (taken.place_version_id, taken.entrance_id) = (definition.place_version_id, definition.entrance_id)
     LEFT JOIN place_entrance_versions spot ON (spot.place_version_id, spot.entrance_id, spot.latitude, spot.longitude)
       = (place.current_public_version_id, taken.entrance_id, taken.latitude, taken.longitude)
     LEFT JOIN quest_submissions photo ON photo.issue_id = issue.issue_id AND spot.entrance_id IS NOT NULL
     LEFT JOIN capture_sessions capture ON capture.capture_session_id = photo.capture_session_id
     WHERE issue.started_at > statement_timestamp() - make_interval(days => $1)
     GROUP BY place.place_id, version.name, version.area_code
     ORDER BY "outsideRadius" DESC, expired DESC, version.name LIMIT 200`, [days])
  return rows
}
