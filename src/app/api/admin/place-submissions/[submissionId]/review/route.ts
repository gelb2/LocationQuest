import { placeRequestKey, reviewPlace } from '@/features/manage-places/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json, requireUuid } from '@/shared/http/response'
import { requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function POST(request: Request, { params }: { params: Promise<{ submissionId: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    const result = await reviewPlace(actor.accountId, requireUuid((await params).submissionId),
      placeRequestKey(request), await parseJsonBody(request, 4096))
    return json({ state: result.state }, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
