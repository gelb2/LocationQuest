import { editErrorResponse, editorActor, publishDraft } from '@/features/manage-quests/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { json, requireUuid } from '@/shared/http/response'
import { requireWriteOrigin } from '@/shared/server/auth'
import { refreshVisitors } from '@/shared/server/visitor-query'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await editorActor(['quest_publisher'])
    const result = await publishDraft(actor.accountId, requireUuid((await params).id), await parseJsonBody(request, 1024))
    refreshVisitors()
    return json(result, result.outcome === 'published' ? 201 : 200)
  } catch (error) {
    return editErrorResponse(error)
  }
}
