import { draftFromCandidates, sourceActor } from '@/features/manage-sources/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, json } from '@/shared/http/response'
import { requireWriteOrigin } from '@/shared/server/auth'

export async function POST(request: Request) {
  try {
    requireWriteOrigin(request)
    const actor = await sourceActor(['quest_editor'])
    const result = await draftFromCandidates(actor.accountId, await parseJsonBody(request, 8192))
    return json({ draftId: result.draftId }, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
