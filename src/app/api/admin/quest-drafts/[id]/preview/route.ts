import { editErrorResponse, editorActor, previewDraft } from '@/features/manage-quests/web.server'
import { json, requireUuid } from '@/shared/http/response'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await editorActor()
    return json(await previewDraft(actor.accountId, requireUuid((await params).id)))
  } catch (error) {
    return editErrorResponse(error)
  }
}
