import 'server-only'
import { db, readNamed } from '@/shared/server/postgres'
import type { QuestState } from '../contract'

export async function participantCourses(accountId: string) {
  const { rows } = await readNamed<{ id: string; title: string | null; version: number; places: number; done: number; skipped: number; personal: boolean }>(
    `SELECT course.run_id AS id, coalesce(draft.title, program.name) AS title, course.course_version AS version,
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
     ORDER BY course.course_version DESC, course.run_id LIMIT 50`,
    [accountId],
  )
  return rows
}

export async function participantQuests(accountId: string) {
  const { rows } = await readNamed<{ id: string; place: string; state: QuestState; unclaimed: boolean }>(
    `SELECT issue.issue_id AS id, place.name AS place,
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
     ORDER BY (award.award_id IS NOT NULL AND claim.award_id IS NULL) DESC, issue.started_at DESC, issue.issue_id LIMIT 30`,
    [accountId],
  )
  return rows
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
  const { rows: [row] } = await readNamed<{ points: number }>(
    `SELECT coalesce(sum(award.amount), 0)::integer AS points
     FROM program_participations participant
     JOIN test_reward_awards award USING (participation_id) JOIN test_reward_claims claim USING (award_id)
     JOIN quest_issues issue ON issue.issue_id = award.issue_id AND issue.state = 'approved'
     WHERE participant.account_id = $1`, [accountId],
  )
  return row.points
}
