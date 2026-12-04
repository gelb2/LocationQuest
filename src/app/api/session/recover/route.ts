import { recover } from '@/features/anonymous-account/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'
import { requireWebOrigin } from '@/shared/server/auth'
import { limitRequests } from '@/shared/server/request-limit'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    requireWebOrigin(request)
    await limitRequests('password', request)
    const result = await recover(await parseJsonBody(request, 2048))
    return json(result ?? {})
  } catch (error) {
    return errorResponse(error)
  }
}
