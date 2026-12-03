import 'server-only'
import { db } from '@/shared/server/postgres'
import type { QuestView } from '../contract'

export async function ownedQuest(accountId: string, issueId: string) {
  const { rows } = await db().query<QuestView>(
    `WITH now_at AS MATERIALIZED (SELECT clock_timestamp() AS now)
     SELECT issue.issue_id AS "issueId", issue.run_id AS "runId", issue.state_version AS "stateVersion",
            CASE WHEN issue.state IN ('issued', 'needs_resubmission') AND issue.deadline_at < now_at.now
                 THEN 'expired' ELSE issue.state END AS state,
            issue.published_copy AS action, place.name AS place, entry.label AS entrance,
            to_char(issue.deadline_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "deadlineAt",
            to_char(now_at.now AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "serverNow",
            to_char(receipt.accepted_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "latestReceiptAt",
            review.reason AS "reviewReason"
     FROM quest_issues issue
     JOIN program_participations participant USING (participation_id)
     JOIN quest_definitions definition USING (definition_id)
     JOIN place_versions place USING (place_version_id)
     JOIN place_entrance_versions entry USING (place_version_id, entrance_id)
     LEFT JOIN LATERAL (
       SELECT submission_id, accepted_at FROM quest_submissions WHERE issue_id = issue.issue_id
       ORDER BY attempt_no DESC LIMIT 1
     ) receipt ON TRUE
     LEFT JOIN LATERAL (
       SELECT reason FROM quest_reviews WHERE submission_id = receipt.submission_id AND participant_reason_visible
       ORDER BY state_version DESC LIMIT 1
     ) review ON TRUE
     CROSS JOIN now_at
     WHERE issue.issue_id = $1 AND participant.account_id = $2`,
    [issueId, accountId],
  )
  return rows[0]
}

export async function expireOwnedQuest(accountId: string, issueId: string) {
  await db().query(
    `UPDATE quest_issues issue SET state = 'expired', state_version = issue.state_version + 1
     FROM program_participations participant
     WHERE issue.issue_id = $1 AND issue.participation_id = participant.participation_id
       AND participant.account_id = $2 AND issue.state IN ('issued', 'needs_resubmission')
       AND issue.deadline_at < clock_timestamp()`,
    [issueId, accountId],
  )
  return ownedQuest(accountId, issueId)
}
