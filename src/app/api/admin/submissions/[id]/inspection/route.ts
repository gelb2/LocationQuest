import { after } from 'next/server'
import { inspectAcceptedEvidence } from '@/features/inspect-evidence/web.server'
import { retryInspection } from '@/features/manage-operations/web.server'
import { errorResponse, HttpError, json, requestKey, requireUuid } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

/** A photo whose inspection used up its tries goes back to the queue. [예약 작업 기록](../../../../../../../OPERATOR-SECURITY-CANON.md#예약-작업-기록) */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'quest_reviewer')) throw new HttpError(403, 'PHOTO_REVIEWER_REQUIRED')
    const result = await retryInspection(actor.accountId, requireUuid((await params).id), requestKey(request))
    if (result.outcome === 'queued') after(inspectAcceptedEvidence)
    return json(result)
  } catch (error) {
    return errorResponse(error)
  }
}
