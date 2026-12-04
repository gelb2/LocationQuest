import { changeAvailability, editErrorResponse, editorActor } from '@/features/manage-quests/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { json, requireUuid } from '@/shared/http/response'
import { requireWriteOrigin } from '@/shared/server/auth'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await editorActor(['quest_publisher'])
    return json(await changeAvailability(actor.accountId, requireUuid((await params).id), await parseJsonBody(request, 2048)))
  } catch (error) {
    return editErrorResponse(error)
  }
}
