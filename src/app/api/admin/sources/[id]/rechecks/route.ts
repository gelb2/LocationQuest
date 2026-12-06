import { recheckFeatures } from '@/features/manage-places/source-changes.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

/** Puts features that this source snapshot changed back to waiting for a field check. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'place_admin')) throw new HttpError(403, 'PLACE_ADMIN_REQUIRED')
    const result = await recheckFeatures(actor.accountId, requireUuid((await params).id), await parseJsonBody(request, 16_384))
    return json(result.body, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
