import { readPlaceSubmission } from '@/features/manage-places/web.server'
import { errorResponse, json, requireUuid } from '@/shared/http/response'
import { requireActor } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function GET(_request: Request, { params }: { params: Promise<{ submissionId: string }> }) {
  try {
    const actor = await requireActor()
    return json(await readPlaceSubmission(actor.accountId, requireUuid((await params).submissionId), actor.operatorVerified))
  } catch (error) {
    return errorResponse(error)
  }
}
