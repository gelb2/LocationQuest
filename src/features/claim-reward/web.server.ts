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
  const { rows: [row] } = await db().query<{ id: string; points: number; claimed: boolean }>(
    `SELECT award.award_id AS id, award.amount AS points, claim.award_id IS NOT NULL AS claimed
     FROM test_reward_awards award JOIN program_participations p USING (participation_id)
     LEFT JOIN test_reward_claims claim ON claim.award_id = award.award_id
     WHERE award.issue_id = $1 AND p.account_id = $2`,
    [issueId, accountId],
  )
  return row
}
