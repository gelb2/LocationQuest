import { verifyOperatorCode } from '@/features/operator-accounts/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { readOperator, requireWebOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

// The authenticator step after the password: { code } or, for the first one, { code, secret }. The sign-in has not asked for it since
// 2026-12-06; the route stays for turning it back on.
export async function POST(request: Request) {
  try {
    requireWebOrigin(request)
    const operator = await readOperator()
    if (!operator) throw new HttpError(401, 'AUTH_REQUIRED')
    await verifyOperatorCode(operator.accountId, await parseJsonBody(request, 1024))
    return json({})
  } catch (error) {
    return errorResponse(error)
  }
}
