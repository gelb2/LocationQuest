import 'server-only'
import { db } from '@/shared/server/postgres'
import type { QuestState } from '../contract'

export async function participantCourses(accountId: string) {
  const { rows } = await db().query<{ id: string; title: string | null; version: number; places: number; done: number }>(
    `SELECT course.run_id AS id, coalesce(draft.title, program.name) AS title, course.course_version AS version,
       (SELECT count(*)::integer FROM course_slots slot WHERE slot.run_id = course.run_id) AS places,
       (SELECT count(DISTINCT issue.definition_id)::integer FROM quest_issues issue
        WHERE issue.run_id = course.run_id AND issue.participation_id = participant.participation_id AND issue.state = 'approved') AS done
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
  const { rows } = await db().query<{ id: string; place: string; state: QuestState; unclaimed: boolean }>(
    `SELECT issue.issue_id AS id, place.name AS place,
       CASE WHEN issue.state IN ('issued', 'needs_resubmission') AND issue.deadline_at < statement_timestamp()
            THEN 'expired' ELSE issue.state END AS state,
       award.award_id IS NOT NULL AND claim.award_id IS NULL AS unclaimed
     FROM program_participations participant
     JOIN quest_issues issue USING (participation_id)
     JOIN quest_definitions definition USING (definition_id)
     JOIN place_versions place USING (place_version_id)
     LEFT JOIN test_reward_awards award ON award.issue_id = issue.issue_id
     LEFT JOIN test_reward_claims claim ON claim.award_id = award.award_id
     WHERE participant.account_id = $1
     ORDER BY (award.award_id IS NOT NULL AND claim.award_id IS NULL) DESC, issue.started_at DESC, issue.issue_id LIMIT 30`,
    [accountId],
  )
  return rows
}
