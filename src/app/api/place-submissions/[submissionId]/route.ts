import { readPlaceSubmission } from '@/features/manage-places/web.server'
import { errorResponse, HttpError, json, requireUuid } from '@/shared/http/response'
import { readActor, readOperator } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function GET(_request: Request, { params }: { params: Promise<{ submissionId: string }> }) {
  try {
    // The participant who sent it, or a verified place administrator on the operator site.
    const id = requireUuid((await params).submissionId)
    const operator = await readOperator()
    if (operator?.operatorVerified) return json(await readPlaceSubmission(operator.accountId, id, true))
    const actor = await readActor()
    if (!actor) throw new HttpError(401, 'AUTH_REQUIRED')
    return json(await readPlaceSubmission(actor.accountId, id, false))
  } catch (error) {
    return errorResponse(error)
  }
}
