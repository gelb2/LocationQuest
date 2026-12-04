import { placeRequestKey, submitPlace } from '@/features/manage-places/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'
import { requireActor, requireOperatorVerification, requireWriteOrigin } from '@/shared/server/auth'
import { limitRequests } from '@/shared/server/request-limit'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    requireWriteOrigin(request)
    const actor = await requireActor()
    await limitRequests('place', actor.accountId)
    const input = await parseJsonBody(request, 32_768)
    if (input.publishReason !== undefined && input.publishReason !== null) requireOperatorVerification(actor)
    const result = await submitPlace(actor.accountId, placeRequestKey(request), input)
    return json({ submissionId: result.submissionId }, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
