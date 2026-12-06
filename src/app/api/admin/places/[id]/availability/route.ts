import { changePlaceAvailability } from '@/features/manage-places/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'
import { refreshVisitors } from '@/shared/server/visitor-query'

export const runtime = 'nodejs'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'place_admin')) throw new HttpError(403, 'PLACE_ADMIN_REQUIRED')
    const result = await changePlaceAvailability(actor.accountId, requireUuid((await params).id), await parseJsonBody(request, 4096))
    refreshVisitors()
    return json(result)
  } catch (error) {
    return errorResponse(error)
  }
}
