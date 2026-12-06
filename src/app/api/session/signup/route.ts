import { signUp } from '@/features/anonymous-account/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'
import { readActor, requireWebOrigin } from '@/shared/server/auth'
import { limitRequests } from '@/shared/server/request-limit'

export const runtime = 'nodejs'

/** Nickname, password and the password again. Someone who played without signing up keeps that record. */
export async function POST(request: Request) {
  try {
    requireWebOrigin(request)
    const actor = await readActor()
    await (actor ? limitRequests('nickname', actor.accountId) : limitRequests('join', request))
    return json(await signUp(actor?.accountId, await parseJsonBody(request, 2048)), 201)
  } catch (error) {
    return errorResponse(error)
  }
}
