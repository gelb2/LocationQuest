import { operatorLogIn, usernameBucket } from '@/features/operator-accounts/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'
import { requireWebOrigin } from '@/shared/server/auth'
import { limitRequests } from '@/shared/server/request-limit'

export const runtime = 'nodejs'

// The operator site's sign-in: { username, password }. Answers with whether the account still has to register its authenticator.
export async function POST(request: Request) {
  try {
    requireWebOrigin(request)
    await limitRequests('password', request)
    const input = await parseJsonBody(request, 2048)
    await limitRequests('password_name', usernameBucket(input.username))
    await operatorLogIn(input)
    return json({})
  } catch (error) {
    return errorResponse(error)
  }
}
