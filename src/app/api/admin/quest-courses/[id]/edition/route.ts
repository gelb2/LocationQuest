import { editErrorResponse, editorActor } from '@/features/manage-quests/web.server'
import { republishCourse } from '@/features/manage-quests/server/editions'
import { json, requireUuid } from '@/shared/http/response'
import { requireWriteOrigin } from '@/shared/server/auth'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    const actor = await editorActor(['quest_publisher'])
    return json(await republishCourse(actor.accountId, requireUuid((await params).id)), 201)
  } catch (error) {
    return editErrorResponse(error)
  }
}
