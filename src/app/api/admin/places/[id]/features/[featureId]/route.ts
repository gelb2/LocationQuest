import { checkFeature } from '@/features/manage-places/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

/** Records a field check of the feature. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string; featureId: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'place_admin')) throw new HttpError(403, 'PLACE_ADMIN_REQUIRED')
    const { id, featureId } = await params
    return json(await checkFeature(actor.accountId, requireUuid(id), requireUuid(featureId), await parseJsonBody(request, 2048)))
  } catch (error) {
    return errorResponse(error)
  }
}
