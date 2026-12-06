import { recover, nicknameBucket } from '@/features/anonymous-account/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'
import { requireWebOrigin } from '@/shared/server/auth'
import { limitRequests } from '@/shared/server/request-limit'

export const runtime = 'nodejs'

export async function POST(request: Request) {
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
