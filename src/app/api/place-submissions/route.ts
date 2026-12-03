import { placeRequestKey, submitPlace } from '@/features/manage-places/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    requireWriteOrigin(request)
    const actor = await requireActor()
    const result = await submitPlace(actor.accountId, placeRequestKey(request), await parseJsonBody(request, 32_768))
    return json({ submissionId: result.submissionId }, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
