import { draftRevisions, editErrorResponse, editorActor, readDraft } from '@/features/manage-quests/web.server'
import { json, requireUuid } from '@/shared/http/response'

/** Saved revisions of a course draft, newest first. Read only. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await editorActor()
    const draft = await readDraft(requireUuid((await params).id))
    return json({ revisions: await draftRevisions(draft.id) })
  } catch (error) {
    return editErrorResponse(error)
  }
}
