import { reviewPlace } from '@/features/manage-places/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json, requestKey, requireUuid } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'
import { refreshVisitors } from '@/shared/server/visitor-query'

export const runtime = 'nodejs'

export async function POST(request: Request, { params }: { params: Promise<{ submissionId: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'place_admin')) throw new HttpError(403, 'PLACE_ADMIN_REQUIRED')
    const result = await reviewPlace(actor.accountId, requireUuid((await params).submissionId),
      requestKey(request), await parseJsonBody(request, 4096))
    refreshVisitors()
    return json({ state: result.state }, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
