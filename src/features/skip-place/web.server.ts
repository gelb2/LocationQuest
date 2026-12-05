// 정본: [건너뛰기](../../../QUEST-COURSE-CANON.md#코스-정책) · [API](../../../TIMED-QUEST-EVIDENCE-CANON.md#2-api-계약)
import 'server-only'
import { skipReasons } from '@/entities/quest/contract'
import { ownedQuest } from '@/entities/quest/web.server'
import { HttpError } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'
import { limitRequests } from '@/shared/server/request-limit'

const refused: Record<string, [number, string]> = {
  invalid_request: [400, 'INVALID_REQUEST'], not_found: [404, 'NOT_FOUND'],
  state_changed: [409, 'STATE_CHANGED'], deadline_passed: [409, 'DEADLINE_PASSED'],
}

/** Passes over a place that cannot be photographed. A skip shares the hourly limit of accepting missions. */
export async function skipPlace(accountId: string, issueId: string, reason: unknown) {
  if (typeof reason !== 'string' || !Object.hasOwn(skipReasons, reason)) throw new HttpError(400, 'INVALID_REQUEST')
  await limitRequests('accept', accountId)
  const { rows: [{ outcome }] } = await db().query<{ outcome: string }>('SELECT skip_quest($1, $2, $3) AS outcome', [accountId, issueId, reason])
  if (refused[outcome]) throw new HttpError(...refused[outcome])
  return ownedQuest(accountId, issueId)
}
