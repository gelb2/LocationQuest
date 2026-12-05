import { revokeInvite } from '@/features/manage-programs/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string; inviteId: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'super_admin')) throw new HttpError(403, 'SUPER_ADMIN_REQUIRED')
    const { inviteId } = await params
    return json(await revokeInvite(actor.accountId, requireUuid(inviteId), await parseJsonBody(request, 2048)))
  } catch (error) {
    return errorResponse(error)
  }
}
