import { previewComposition } from '@/features/manage-sources/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { hasRole, requireOperatorActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

/** The course the rules make for the request. Nothing is written. [코스 조합기](../../../../../../SOURCE-PIPELINE-CANON.md#코스-조합기) */
export async function POST(request: Request) {
  try {
    requireWriteOrigin(request)
    const actor = await requireOperatorActor()
    if (!await hasRole(actor.accountId, 'quest_editor')) throw new HttpError(403, 'QUEST_OPERATOR_REQUIRED')
    return json(await previewComposition(await parseJsonBody(request, 4096)))
  } catch (error) {
    return errorResponse(error)
  }
}
