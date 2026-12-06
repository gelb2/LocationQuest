import { resetOperatorAuthenticator } from '@/features/operator-accounts/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

/** Removes another operator's authenticator with a reason. Not on any screen since 2026-12-06, when the sign-in stopped asking for one;
 *  kept for turning the authenticator back on. [인증 앱](../../../../../../../OPERATOR-SECURITY-CANON.md#최고관리자-계정) */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'super_admin')) throw new HttpError(403, 'SUPER_ADMIN_REQUIRED')
    const body = await parseJsonBody(request, 4096)
    return json(await resetOperatorAuthenticator(actor.accountId, requireUuid((await params).id), body))
  } catch (error) {
    return errorResponse(error)
  }
}
