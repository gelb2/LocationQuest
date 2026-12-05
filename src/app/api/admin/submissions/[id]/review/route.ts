import { reviewSubmission } from '@/features/review-evidence/web.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'quest_reviewer')) throw new HttpError(403, 'REVIEW_FORBIDDEN')
    const { id } = await params
    const body = await parseJsonBody(request, 4096)
    const result = await reviewSubmission(actor.accountId, requireUuid(id), body, request.headers.get('idempotency-key'))
    return json({ reviewId: result.reviewId }, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
