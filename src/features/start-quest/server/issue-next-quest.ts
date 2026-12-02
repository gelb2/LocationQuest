import 'server-only'
import { db } from '@/shared/server/postgres'
import { HttpError } from '@/shared/http/response'
import { ownedQuest } from '@/entities/quest/web.server'

type Issued = { outcome: 'issued' | 'open' | 'replay'; issue_id: string }
type Rejected = { outcome: 'invalid_request' | 'not_found' | 'idempotency_conflict' | 'no_candidate'; issue_id: null }

export async function issueNextQuest(accountId: string, runId: string, requestKey: string | null) {
  if (!requestKey || !/^[A-Za-z0-9._-]{1,128}$/u.test(requestKey)) throw new HttpError(400, 'INVALID_REQUEST_KEY')
  const { rows: [result] } = await db().query<Issued | Rejected>(
    'SELECT outcome, issue_id FROM issue_next_quest($1, $2, $3)', [accountId, runId, requestKey],
  )
  if (result.outcome === 'not_found') throw new HttpError(404, 'NOT_FOUND')
  if (result.outcome === 'idempotency_conflict') throw new HttpError(409, 'IDEMPOTENCY_CONFLICT')
  if (result.outcome === 'invalid_request') throw new HttpError(400, 'INVALID_REQUEST')
  if (!result.issue_id) return { status: 200, body: { outcome: 'no_candidate' } }
  const quest = await ownedQuest(accountId, result.issue_id)
  if (!quest) throw new Error('Issued quest not found')
  return { status: result.outcome === 'issued' ? 201 : 200, body: { outcome: result.outcome, quest } }
}
