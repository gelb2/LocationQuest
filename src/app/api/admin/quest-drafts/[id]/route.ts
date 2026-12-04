import { archiveDraft, editDraft, editErrorResponse, editorActor, readDraft } from '@/features/manage-quests/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { json, requireUuid } from '@/shared/http/response'
import { requireWriteOrigin } from '@/shared/server/auth'

type Params = { params: Promise<{ id: string }> }

export async function GET(_request: Request, { params }: Params) {
  try {
    await editorActor()
    return json(await readDraft(requireUuid((await params).id)))
  } catch (error) {
    return editErrorResponse(error)
  }
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    requireWriteOrigin(request)
    const actor = await editorActor(['quest_editor'])
    return json(await editDraft(actor.accountId, requireUuid((await params).id), await parseJsonBody(request, 32_768)))
  } catch (error) {
    return editErrorResponse(error)
  }
}

export async function DELETE(request: Request, { params }: Params) {
  try {
    requireWriteOrigin(request)
    const actor = await editorActor(['quest_editor'])
    return json(await archiveDraft(actor.accountId, requireUuid((await params).id), await parseJsonBody(request, 1024)))
  } catch (error) {
    return editErrorResponse(error)
  }
}
