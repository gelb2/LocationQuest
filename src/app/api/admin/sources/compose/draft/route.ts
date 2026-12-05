import { saveComposition } from '@/features/manage-sources/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'quest_editor')) throw new HttpError(403, 'QUEST_OPERATOR_REQUIRED')
    const result = await saveComposition(actor.accountId, await parseJsonBody(request, 4096))
    return json({ draftId: result.draftId }, result.status)
  } catch (error) {
    return errorResponse(error)
  }
}
