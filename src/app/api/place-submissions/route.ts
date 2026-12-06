import { submitPlace } from '@/features/manage-places/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json, requestKey } from '@/shared/http/response'
import { requireActor, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'
import { limitRequests } from '@/shared/server/request-limit'
import { refreshVisitors } from '@/shared/server/visitor-query'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    requireWriteOrigin(request)
    const input = await parseJsonBody(request, 32_768)
    // A participant's report, or a place administrator's direct publication from the operator site with its own sign-in.
    const publishing = input.publishReason !== undefined && input.publishReason !== null
    const actor = publishing ? await requireOperatorActor() : await requireActor()
    await limitRequests('place', actor.accountId)
    const result = await submitPlace(actor.accountId, requestKey(request), input)
    // A place administrator's direct publication changes what everyone reads.
    if (publishing) refreshVisitors()
    return json({ submissionId: result.submissionId }, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
