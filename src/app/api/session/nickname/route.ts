import { fullGame } from '@/shared/service'
import { registerNickname } from '@/features/anonymous-account/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'
import { requireActor, requireWebOrigin } from '@/shared/server/auth'
import { limitRequests } from '@/shared/server/request-limit'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  // Paused with the game: accounts are made by an AI app's connection (src/shared/service.ts).
  if (!fullGame()) return json({ code: 'NOT_FOUND' }, 404)
  try {
    requireWebOrigin(request)
    const actor = await requireActor()
    await limitRequests('nickname', actor.accountId)
    return json(await registerNickname(actor.accountId, await parseJsonBody(request, 2048)), 201)
  } catch (error) {
    return errorResponse(error)
  }
}
