import { editErrorResponse, editorActor } from '@/features/manage-quests/web.server'
import { republishCourse } from '@/features/manage-quests/server/editions'
import { json, requireUuid } from '@/shared/http/response'
import { requireWriteOrigin } from '@/shared/server/auth'
import { refreshVisitors } from '@/shared/server/visitor-query'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await editorActor(['quest_publisher'])
    const result = await republishCourse(actor.accountId, requireUuid((await params).id))
    refreshVisitors()
    return json(result, 201)
  } catch (error) {
    return editErrorResponse(error)
  }
}
