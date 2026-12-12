import 'server-only'
import { db } from '@/shared/server/postgres'

// What the participant AI tools read and the one thing they write. [권한과 도구](../../../../USER-LLM-CANON.md#권한과-도구)

export type McpCourse = {
  id: string; programId: string; title: string | null; places: number; kinds: string[]
  joined: boolean; done: number; skipped: number; remainingSeconds: number[]
  /** The middle of the course's mission points, for telling its city. */
  latitude: number; longitude: number
}

/**
 * Courses anyone may join and the ones this account joined, not paused, with the account's progress. Place names are not read:
 * a course card shows none before joining, and neither do the tools. `remainingSeconds` are the time limits of the missions
 * the account has neither had approved nor skipped.
 */
/** `personalOnly`: while the game is paused only the account's own personal courses are listed (PAUSE-TODO-PLAN H). */
export async function mcpCourses(accountId: string, runId: string | null = null, personalOnly = false) {
  const { rows } = await db().query<McpCourse>(
    `SELECT course.run_id AS id, program.program_id AS "programId", coalesce(draft.title, program.name) AS title,
       participant.participation_id IS NOT NULL AS joined, count(*)::integer AS places,
       array_agg(place.kind ORDER BY definition.definition_id) AS kinds,
       count(*) FILTER (WHERE progress.approved)::integer AS done,
       count(*) FILTER (WHERE progress.skipped AND NOT progress.approved)::integer AS skipped,
       coalesce(array_agg(definition.duration_seconds ORDER BY definition.definition_id)
         FILTER (WHERE NOT (coalesce(progress.approved, false) OR coalesce(progress.skipped, false))), '{}') AS "remainingSeconds",
       avg(entry.latitude) AS latitude, avg(entry.longitude) AS longitude
     FROM course_runs course
     JOIN programs program USING (program_id)
     LEFT JOIN program_participations participant ON participant.program_id = program.program_id AND participant.account_id = $1
     LEFT JOIN quest_course_drafts draft ON draft.published_run_id = course.run_id
     JOIN course_slots slot ON slot.run_id = course.run_id
     JOIN quest_definitions definition ON definition.definition_id = slot.definition_id
     JOIN place_versions place ON place.place_version_id = definition.place_version_id
     JOIN place_entrance_versions entry ON entry.place_version_id = definition.place_version_id AND entry.entrance_id = definition.entrance_id
     LEFT JOIN LATERAL (
       SELECT bool_or(issue.state = 'approved') AS approved, bool_or(issue.state = 'skipped') AS skipped FROM quest_issues issue
       WHERE issue.participation_id = participant.participation_id AND issue.quest_identity_id = definition.quest_identity_id
     ) progress ON true
     WHERE course.paused_at IS NULL AND (program.open_join OR participant.participation_id IS NOT NULL)
       AND ($2::uuid IS NULL OR course.run_id = $2)
       AND (NOT $3::boolean OR EXISTS (SELECT 1 FROM personal_courses own WHERE own.run_id = course.run_id AND own.account_id = $1))
     GROUP BY course.run_id, course.course_version, program.program_id, draft.title, participant.participation_id
     ORDER BY course.course_version DESC, course.run_id LIMIT 60`,
    [accountId, runId, personalOnly],
  )
  return rows
}

/** The mission the course screen would offer this account now, read without writing (PRD LQ-02). */
export async function nextMission(accountId: string, runId: string) {
  const { rows } = await db().query<{ issue_id: string | null; place_name: string | null; duration_seconds: number | null; retry: boolean }>(
    'SELECT issue_id, place_name, duration_seconds, retry FROM quest_offer_for_run($1, $2)', [accountId, runId])
  const [row] = rows
  if (!row) return undefined
  return row.issue_id ? { open: true as const } : row.place_name ? { open: false as const, place: row.place_name, seconds: row.duration_seconds ?? 0, retry: row.retry } : undefined
}

/** Joins the course's program if anyone may join it. True when the account takes part, whether new or already. */
export async function joinOpenProgram(accountId: string, programId: string) {
  const { rows: [row] } = await db().query<{ joined: boolean }>('SELECT join_open_program($1, $2) AS joined', [accountId, programId])
  return row.joined
}

/**
 * Areas that have public places, with how many and of which kinds, for an AI host to start from. The middle of their checked entrances
 * tells the area's city; an area without one has none.
 */
export async function placeAreas() {
  const { rows } = await db().query<{ areaCode: string; places: number; kinds: string[]; latitude: number | null; longitude: number | null }>(
    `SELECT version.area_code AS "areaCode", count(*)::integer AS places, array_agg(DISTINCT version.kind ORDER BY version.kind) AS kinds,
       avg(entrance.latitude) AS latitude, avg(entrance.longitude) AS longitude
     FROM places place JOIN place_versions version ON version.place_version_id = place.current_public_version_id
     LEFT JOIN LATERAL (SELECT latitude, longitude FROM place_entrance_versions WHERE place_version_id = version.place_version_id
       AND verified_at <= statement_timestamp() ORDER BY verified_at, entrance_id LIMIT 1) entrance ON true
     WHERE place.status = 'active' GROUP BY version.area_code ORDER BY version.area_code LIMIT 100`)
  return rows
}

/**
 * Public places with a checked entrance by exact name, for an AI app that sent names instead of IDs. A name more than one such place
 * carries maps to nothing, so a guess is never made.
 */
export async function publicPlaceIdsByName(names: string[]) {
  const { rows } = await db().query<{ name: string; ids: string[] }>(
    `SELECT version.name, array_agg(place.place_id) AS ids
     FROM places place JOIN place_versions version ON version.place_version_id = place.current_public_version_id
     WHERE place.status = 'active' AND version.name = ANY($1::text[]) AND EXISTS (SELECT 1 FROM place_entrance_versions entrance
       WHERE entrance.place_version_id = version.place_version_id AND entrance.verified_at <= statement_timestamp())
     GROUP BY version.name`, [names])
  return new Map(rows.filter(row => row.ids.length === 1).map(row => [row.name, row.ids[0]]))
}

/** Public places of an area with a checked entrance, and their features a place admin confirmed on site. */
export async function placesIn(areaCode: string, kind: string | null) {
  const { rows } = await db().query<{ id: string; name: string; kind: string; latitude: number; longitude: number;
    features: { id: string; kind: string; value: string }[] }>(
    `SELECT place.place_id AS id, version.name, version.kind, round(entrance.latitude::numeric, 5)::float AS latitude,
       round(entrance.longitude::numeric, 5)::float AS longitude,
       coalesce((SELECT json_agg(json_build_object('id', feature.feature_id, 'kind', feature.kind, 'value', feature.value) ORDER BY feature.kind, feature.value)
         FROM place_features feature WHERE feature.place_id = place.place_id AND feature.status = 'field_check'), '[]') AS features
     FROM places place JOIN place_versions version ON version.place_version_id = place.current_public_version_id
     JOIN LATERAL (SELECT latitude, longitude FROM place_entrance_versions WHERE place_version_id = version.place_version_id
       AND verified_at <= statement_timestamp() ORDER BY verified_at, entrance_id LIMIT 1) entrance ON true
     WHERE place.status = 'active' AND version.area_code = $1 AND ($2::text IS NULL OR version.kind = $2)
     ORDER BY version.name, place.place_id LIMIT 60`, [areaCode, kind])
  return rows
}
