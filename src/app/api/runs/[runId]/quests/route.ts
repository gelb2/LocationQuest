import { after } from 'next/server'
import { cleanUpHourly } from '@/features/inspect-evidence/web.server'
import { acceptQuestOffer, questOfferForRun } from '@/features/start-quest/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json, requestKey, requireUuid } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'
import { limitRequests } from '@/shared/server/request-limit'
import { extendWebSession } from '@/shared/server/web-session/store'
import { fullGame } from '@/shared/service'

export const runtime = 'nodejs'

type Context = { params: Promise<{ runId: string }> }

export async function GET(_request: Request, { params }: Context) {
  if (!fullGame()) return json({ code: 'NOT_FOUND' }, 404)
  try {
    const actor = await requireActor()
    const result = await questOfferForRun(actor.accountId, requireUuid((await params).runId))
    if (!result) throw new HttpError(404, 'NOT_FOUND')
    return json(result)
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request, { params }: Context) {
  if (!fullGame()) return json({ code: 'NOT_FOUND' }, 404)
  try {
    requireWriteOrigin(request)
    const actor = await requireActor()
    await limitRequests('accept', actor.accountId)
    const { runId } = await params
    if (!request.body || request.headers.get('content-length') === '0') throw new HttpError(400, 'OFFER_REQUIRED')
    const body = await parseJsonBody(request, 1024)
    if (Object.keys(body).length !== 1) throw new HttpError(400, 'OFFER_REQUIRED')
    const result = await acceptQuestOffer(actor.accountId, requireUuid(runId), requestKey(request), body.offerToken)
    await extendWebSession()
    // Records past their keeping go after an acceptance too, at most hourly: there is no scheduled job.
    if (result.status < 300) after(cleanUpHourly)
    return json(result.body, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
