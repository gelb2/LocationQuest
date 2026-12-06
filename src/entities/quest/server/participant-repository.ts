import 'server-only'
import { cache } from 'react'
import { db, readNamed } from '@/shared/server/postgres'
import type { QuestState } from '../contract'

type JoinedCourse = { id: string; title: string | null; version: number; places: number; done: number; skipped: number; personal: boolean }
type ParticipantQuest = { id: string; place: string; state: QuestState; unclaimed: boolean }

/**
 * The joined courses, the latest missions, the claimed points, the courses walked to the end and every joined program, in one statement.
 * The home screen, the account screen and the next-mission API each ask for several of these; one request reads them once. Callers get
 * their own copy of each list, since screens sort them. React keeps one read per request only while rendering a page, so an API route
 * calls `participantOverview` once itself. The walked courses read only this participant's missions: written as `NOT EXISTS` over every
 * mission, PostgreSQL hashed all participants' missions (3.4ms at 400 missions, growing with them). [공개 코스 자료](../../../../INFRASTRUCTURE-MIGRATION-CANON.md#공개-코스-자료)
 */
export async function participantOverview(accountId: string) {
  const { rows: [row] } = await readNamed<{ courses: JoinedCourse[]; quests: ParticipantQuest[]; points: number; walked: string[]; joined: string[] }>(
    `SELECT
       coalesce((SELECT json_agg(json_build_object('id', id, 'title', title, 'version', version, 'personal', personal, 'places', places,
           'done', done, 'skipped', skipped) ORDER BY version DESC, id) FROM (
         SELECT course.run_id AS id, coalesce(draft.title, program.name) AS title, course.course_version AS version,
           EXISTS (SELECT 1 FROM personal_courses personal WHERE personal.program_id = program.program_id) AS personal,
           (SELECT count(*)::integer FROM course_slots slot WHERE slot.run_id = course.run_id) AS places,
           (SELECT count(DISTINCT issue.quest_identity_id)::integer
            FROM course_slots slot JOIN quest_definitions definition USING (definition_id) JOIN quest_issues issue USING (quest_identity_id)
            WHERE slot.run_id = course.run_id AND issue.participation_id = participant.participation_id AND issue.state = 'approved') AS done,
           (SELECT count(DISTINCT issue.quest_identity_id)::integer
            FROM course_slots slot JOIN quest_definitions definition USING (definition_id) JOIN quest_issues issue USING (quest_identity_id)
            WHERE slot.run_id = course.run_id AND issue.participation_id = participant.participation_id AND issue.state = 'skipped') AS skipped
         FROM program_participations participant
         JOIN programs program USING (program_id)
         JOIN course_runs course USING (program_id)
         LEFT JOIN quest_course_drafts draft ON draft.published_run_id = course.run_id
         WHERE participant.account_id = $1 AND course.paused_at IS NULL
         ORDER BY course.course_version DESC, course.run_id LIMIT 50) joined), '[]') AS courses,
       coalesce((SELECT json_agg(json_build_object('id', id, 'place', place, 'state', state, 'unclaimed', unclaimed) ORDER BY unclaimed DESC, started_at DESC, id) FROM (
         SELECT issue.issue_id AS id, place.name AS place, issue.started_at,
           CASE WHEN issue.state IN ('issued', 'needs_resubmission') AND issue.deadline_at < statement_timestamp()
                THEN 'expired' ELSE issue.state END AS state,
           award.award_id IS NOT NULL AND claim.award_id IS NULL AS unclaimed
         FROM program_participations participant
         JOIN quest_issues issue USING (participation_id)
         JOIN quest_definitions definition USING (definition_id)
         JOIN place_versions place USING (place_version_id)
         LEFT JOIN test_reward_awards award ON award.issue_id = issue.issue_id AND issue.state = 'approved'
         LEFT JOIN test_reward_claims claim ON claim.award_id = award.award_id
         WHERE participant.account_id = $1
         ORDER BY (award.award_id IS NOT NULL AND claim.award_id IS NULL) DESC, issue.started_at DESC, issue.issue_id LIMIT 30) latest), '[]') AS quests,
       (SELECT coalesce(sum(award.amount), 0)::integer
        FROM program_participations participant
        JOIN test_reward_awards award USING (participation_id) JOIN test_reward_claims claim USING (award_id)
        JOIN quest_issues issue ON issue.issue_id = award.issue_id AND issue.state = 'approved'
        WHERE participant.account_id = $1) AS points,
       ARRAY(SELECT course.run_id FROM program_participations participant JOIN course_runs course USING (program_id)
         CROSS JOIN LATERAL (SELECT array_agg(issue.quest_identity_id) AS given FROM quest_issues issue
           WHERE issue.participation_id = participant.participation_id AND NOT quest_retry_left(issue, statement_timestamp())) mine
         WHERE participant.account_id = $1 AND NOT EXISTS (
           SELECT 1 FROM course_slots slot JOIN quest_definitions listed USING (definition_id)
           WHERE slot.run_id = course.run_id AND listed.quest_identity_id <> ALL (coalesce(mine.given, '{}')))) AS walked,
       ARRAY(SELECT program_id FROM program_participations WHERE account_id = $1) AS joined`,
    [accountId],
  )
  return row
}

const participantLists = cache(participantOverview)

export async function participantCourses(accountId: string) {
  return (await participantLists(accountId)).courses.slice()
}

export async function participantQuests(accountId: string) {
  return (await participantLists(accountId)).quests.slice()
}

/** Courses in which every mission has been given out and no missed one can be taken again. */
export async function walkedCourses(accountId: string) {
  return (await participantLists(accountId)).walked.slice()
}

/** Every program this participant has joined, paused courses included. */
export async function joinedPrograms(accountId: string) {
  return (await participantLists(accountId)).joined
}

/**
 * Places this participant has finished, newest first, for one course or for the map. One row a place: a place with two missions,
 * or one opened again in a new course edition, comes once, with the name and entrance of its latest finished mission.
 */
export async function finishedPlaces(accountId: string, runId: string | null = null) {
  const { rows } = await db().query<{ issueId: string; place: string; latitude: number; longitude: number }>(
    `SELECT "issueId", place, latitude, longitude FROM (
     SELECT DISTINCT ON (definition.place_id) issue.issue_id AS "issueId", place.name AS place, entry.latitude, entry.longitude, issue.started_at
     FROM program_participations participant
     JOIN quest_issues issue USING (participation_id)
     JOIN quest_definitions definition USING (definition_id)
     JOIN place_versions place USING (place_version_id)
     JOIN place_entrance_versions entry USING (place_version_id, entrance_id)
     WHERE participant.account_id = $1 AND issue.state = 'approved' AND ($2::uuid IS NULL OR issue.quest_identity_id IN (
       SELECT listed.quest_identity_id FROM course_slots slot JOIN quest_definitions listed USING (definition_id) WHERE slot.run_id = $2))
     ORDER BY definition.place_id, issue.started_at DESC, issue.issue_id) finished
     ORDER BY started_at DESC, "issueId" LIMIT 200`, [accountId, runId],
  )
  return rows
}

export async function claimedPoints(accountId: string) {
  return (await participantLists(accountId)).points
}
