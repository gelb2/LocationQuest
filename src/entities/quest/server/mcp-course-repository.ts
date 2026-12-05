import 'server-only'
import { db } from '@/shared/server/postgres'

// What the participant AI tools read and the one thing they write. [권한과 도구](../../../../USER-LLM-CANON.md#권한과-도구)

export type McpCourse = {
  id: string; programId: string; title: string | null; places: number; kinds: string[]
  joined: boolean; done: number; skipped: number; remainingSeconds: number[]
}

/**
 * Courses anyone may join and the ones this account joined, not paused, with the account's progress. Place names are not read:
 * a course card shows none before joining, and neither do the tools. `remainingSeconds` are the time limits of the missions
 * the account has neither had approved nor skipped.
 */
export async function mcpCourses(accountId: string, runId: string | null = null) {
  const { rows } = await db().query<McpCourse>(
    `SELECT course.run_id AS id, program.program_id AS "programId", coalesce(draft.title, program.name) AS title,
       participant.participation_id IS NOT NULL AS joined, count(*)::integer AS places,
       array_agg(place.kind ORDER BY definition.definition_id) AS kinds,
       count(*) FILTER (WHERE progress.approved)::integer AS done,
       count(*) FILTER (WHERE progress.skipped AND NOT progress.approved)::integer AS skipped,
       coalesce(array_agg(definition.duration_seconds ORDER BY definition.definition_id)
         FILTER (WHERE NOT (coalesce(progress.approved, false) OR coalesce(progress.skipped, false))), '{}') AS "remainingSeconds"
     FROM course_runs course
     JOIN programs program USING (program_id)
     LEFT JOIN program_participations participant ON participant.program_id = program.program_id AND participant.account_id = $1
     LEFT JOIN quest_course_drafts draft ON draft.published_run_id = course.run_id
     JOIN course_slots slot ON slot.run_id = course.run_id
     JOIN quest_definitions definition ON definition.definition_id = slot.definition_id
     JOIN place_versions place ON place.place_version_id = definition.place_version_id
     LEFT JOIN LATERAL (
       SELECT bool_or(issue.state = 'approved') AS approved, bool_or(issue.state = 'skipped') AS skipped FROM quest_issues issue
       WHERE issue.participation_id = participant.participation_id AND issue.quest_identity_id = definition.quest_identity_id
     ) progress ON true
     WHERE course.paused_at IS NULL AND (program.open_join OR participant.participation_id IS NOT NULL)
       AND ($2::uuid IS NULL OR course.run_id = $2)
     GROUP BY course.run_id, course.course_version, program.program_id, draft.title, participant.participation_id
     ORDER BY course.course_version DESC, course.run_id LIMIT 60`,
    [accountId, runId],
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
