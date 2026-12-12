import { fullGame } from '@/shared/service'
import { recover, nicknameBucket } from '@/features/anonymous-account/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'
import { requireWebOrigin } from '@/shared/server/auth'
import { limitRequests } from '@/shared/server/request-limit'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  // Paused with the game: accounts are made by an AI app's connection (src/shared/service.ts).
  if (!fullGame()) return json({ code: 'NOT_FOUND' }, 404)
  try {
    requireWebOrigin(request)
    await limitRequests('password', request)
    const input = await parseJsonBody(request, 2048)
    await limitRequests('password_name', nicknameBucket(input.nickname))
    const result = await recover(input)
    return json(result ?? {})
  } catch (error) {
    return errorResponse(error)
  }
}
