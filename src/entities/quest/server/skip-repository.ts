import 'server-only'
import { db } from '@/shared/server/postgres'
import type { SkipReason } from '../contract'

export type PlaceSkips = { id: string; name: string; people: number; reasons: Partial<Record<SkipReason, number>> }

/**
 * Open places passed over in the last 30 days and since their current version, so fixing the place clears the count.
 * Each participant counts once per place and once per reason.
 */
export async function placeSkips(placeId: string | null = null) {
  const { rows } = await db().query<PlaceSkips>(
    `WITH recent AS (
       SELECT place.place_id AS id, version.name, issue.participation_id, skip.reason
       FROM quest_skips skip JOIN quest_issues issue USING (issue_id) JOIN places place ON place.place_id = skip.place_id
       JOIN place_versions version ON version.place_version_id = place.current_public_version_id
       WHERE place.status = 'active' AND skip.skipped_at > version.published_at
         AND skip.skipped_at > statement_timestamp() - interval '30 days' AND ($1::uuid IS NULL OR place.place_id = $1)
     )
     SELECT id, name, count(DISTINCT participation_id)::integer AS people,
       (SELECT jsonb_object_agg(reason, people) FROM (SELECT reason, count(DISTINCT participation_id) AS people
        FROM recent same WHERE same.id = recent.id GROUP BY reason) counted) AS reasons
     FROM recent GROUP BY id, name ORDER BY people DESC, name LIMIT 200`, [placeId])
  return rows
}

/** The reason chosen the last time this mission was skipped. */
export async function skipReason(issueId: string) {
  const { rows: [row] } = await db().query<{ reason: SkipReason }>(
    'SELECT reason FROM quest_skips WHERE issue_id = $1 ORDER BY skipped_at DESC LIMIT 1', [issueId])
  return row?.reason
}
