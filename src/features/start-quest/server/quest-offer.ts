import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { db } from '@/shared/server/postgres'
import { HttpError } from '@/shared/http/response'
import { ownedQuest } from '@/entities/quest/web.server'
import type { QuestOffer, QuestOfferResult } from '@/entities/quest/contract'

function signOffer(accountId: string, runId: string, digest: string) {
  const key = process.env.LOCATIONQUEST_OFFER_KEY
  if (!key || !/^[A-Za-z0-9_-]{43}$/u.test(key)) throw new Error('Quest offer signing is unavailable')
  return createHmac('sha256', Buffer.from(key, 'base64url')).update(`quest-offer:v1:${accountId}:${runId}:${digest}`).digest('hex')
}

export async function questOfferForRun(accountId: string, runId: string): Promise<QuestOfferResult | undefined> {
  const { rows } = await db().query<{
    issue_id: string | null; action: string; place_name: string; entrance_label: string
    duration_seconds: number; offer_digest: Buffer | null; retry: boolean
  }>('SELECT * FROM quest_offer_for_run($1, $2)', [accountId, runId])
  if (!rows.length) return undefined
  if (rows[0].issue_id) return { outcome: 'open', issueId: rows[0].issue_id }
  const [offer, missed] = rows.flatMap<QuestOffer>(row => {
    const digest = row.offer_digest?.toString('hex')
    return digest ? {
      action: row.action, place: row.place_name, entrance: row.entrance_label,
      durationSeconds: row.duration_seconds, offerToken: digest + '.' + signOffer(accountId, runId, digest), retry: row.retry,
    } : []
  })
  return offer ? { outcome: 'offer', offer, missed } : { outcome: 'no_candidate' }
}

export async function acceptQuestOffer(accountId: string, runId: string, requestKey: string | null, offerToken: unknown) {
  if (!requestKey || !/^[A-Za-z0-9._-]{1,128}$/u.test(requestKey)) throw new HttpError(400, 'INVALID_REQUEST_KEY')
  if (typeof offerToken !== 'string' || !/^[a-f0-9]{64}\.[a-f0-9]{64}$/u.test(offerToken)) {
    throw new HttpError(400, 'OFFER_REQUIRED')
  }
  const [digest, signature] = offerToken.split('.')
  if (!timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(signOffer(accountId, runId, digest), 'hex'))) {
    throw new HttpError(409, 'OFFER_CHANGED')
  }

  const { rows: [result] } = await db().query<{ outcome: string; issue_id: string | null }>(
    'SELECT outcome, issue_id FROM issue_next_quest($1, $2, $3, $4)',
    [accountId, runId, requestKey, Buffer.from(digest, 'hex')],
  )
  if (result.outcome === 'not_found') throw new HttpError(404, 'NOT_FOUND')
  if (result.outcome === 'idempotency_conflict') throw new HttpError(409, 'IDEMPOTENCY_CONFLICT')
  if (result.outcome === 'invalid_request') throw new HttpError(400, 'INVALID_REQUEST')
  if (!result.issue_id) throw new HttpError(409, 'OFFER_CHANGED')
  const quest = await ownedQuest(accountId, result.issue_id)
  if (!quest) throw new Error('Accepted quest not found')
  return { status: result.outcome === 'issued' ? 201 : 200, body: { outcome: result.outcome, quest } }
}
