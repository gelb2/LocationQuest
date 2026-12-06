import { changeMemberSuspension } from '@/features/manage-members/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

/** { suspended, reason }: a super administrator suspends or lifts a member. [회원 관리](../../../../../../../OPERATOR-SECURITY-CANON.md#회원-관리) */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'super_admin')) throw new HttpError(403, 'SUPER_ADMIN_REQUIRED')
    const body = await parseJsonBody(request, 2048)
    return json(await changeMemberSuspension(actor.accountId, requireUuid((await params).id), body))
  } catch (error) {
    return errorResponse(error)
  }
}
