// 정본: [심사와 시험 보상](../../../TIMED-QUEST-EVIDENCE-CANON.md#작업-임대와-시험-보상)
import 'server-only'
import { db } from '@/shared/server/postgres'
import { HttpError } from '@/shared/http/response'

export async function claimReward(accountId: string, awardId: string) {
  const { rows: [row] } = await db().query<{ outcome: string; points: number; claimed_at: Date }>(
    'SELECT * FROM claim_test_reward($1, $2)', [accountId, awardId],
  )
  if (row.outcome === 'not_found') throw new HttpError(404, 'NOT_FOUND')
  return { status: row.outcome === 'claimed' ? 201 : 200, body: { points: row.points, claimedAt: row.claimed_at.toISOString() } }
}

export async function rewardForQuest(accountId: string, issueId: string) {
  const { rows: [row] } = await db().query<{ id: string; points: number; claimedAt: Date | null }>(
    `SELECT award.award_id AS id, award.amount AS points, claim.claimed_at AS "claimedAt"
     FROM test_reward_awards award JOIN program_participations p USING (participation_id)
     JOIN quest_issues issue ON issue.issue_id = award.issue_id AND issue.state = 'approved'
     LEFT JOIN test_reward_claims claim ON claim.award_id = award.award_id
     WHERE award.issue_id = $1 AND p.account_id = $2`,
    [issueId, accountId],
  )
  return row
}
