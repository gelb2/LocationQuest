import { createOperatorAccount } from '@/features/operator-accounts/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

/** A new operator account: { username, roles, password, passwordAgain, reason }. The operator types the password themselves. */
export async function POST(request: Request) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'super_admin')) throw new HttpError(403, 'SUPER_ADMIN_REQUIRED')
    return json(await createOperatorAccount(actor.accountId, await parseJsonBody(request, 4096)), 201)
  } catch (error) {
    return errorResponse(error)
  }
}
