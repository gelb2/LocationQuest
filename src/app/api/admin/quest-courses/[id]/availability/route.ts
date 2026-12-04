import { changeAvailability, editErrorResponse, editorActor } from '@/features/manage-quests/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { json, requireUuid } from '@/shared/http/response'
import { requireWriteOrigin } from '@/shared/server/auth'
import { refreshVisitors } from '@/shared/server/visitor-query'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await editorActor(['quest_publisher'])
    const result = await changeAvailability(actor.accountId, requireUuid((await params).id), await parseJsonBody(request, 2048))
    refreshVisitors()
    return json(result)
  } catch (error) {
    return editErrorResponse(error)
  }
}
