import 'server-only'
import { db } from '@/shared/server/postgres'

export type QuestBrief = { issueId: string; place: string; instructions: string; photoPoint: string }

export async function currentQuestBrief(accountId: string) {
  const { rows } = await db().query<QuestBrief>(
    `SELECT issue.issue_id AS "issueId", place.name AS place, issue.published_copy AS instructions, entry.label AS "photoPoint"
     FROM program_participations participant
     JOIN quest_issues issue USING (participation_id)
     JOIN quest_definitions definition USING (definition_id)
     JOIN place_versions place USING (place_version_id)
     JOIN place_entrance_versions entry USING (place_version_id, entrance_id)
     WHERE participant.account_id = $1
       AND issue.state IN ('issued', 'needs_resubmission')
       AND issue.deadline_at >= statement_timestamp()
     LIMIT 2`,
    [accountId],
  )
  if (rows.length > 1) return { status: 'multiple_active' as const }
  if (!rows[0]) return { status: 'no_active_quest' as const }
  return { status: 'active_quest' as const, ...rows[0] }
}
