import { after } from 'next/server'
import { cleanUpHourly } from '@/features/inspect-evidence/web.server'
import { operatorLogIn } from '@/features/operator-accounts/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'
import { requireWebOrigin } from '@/shared/server/auth'
import { limitRequests } from '@/shared/server/request-limit'

export const runtime = 'nodejs'

// The operator site's sign-in: { username, password }. Answers { first: true } when the password was set by this first sign-in.
export async function POST(request: Request) {
  try {
    requireWebOrigin(request)
    await limitRequests('password', request)
    const signedIn = await operatorLogIn(await parseJsonBody(request, 2048))
    after(cleanUpHourly)
    return json(signedIn)
  } catch (error) {
    return errorResponse(error)
  }
}
