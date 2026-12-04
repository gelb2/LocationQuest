import { createDraft, editErrorResponse, editorActor } from '@/features/manage-quests/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { json } from '@/shared/http/response'
import { requireWriteOrigin } from '@/shared/server/auth'

export async function POST(request: Request) {
  try {
    requireWriteOrigin(request)
    const actor = await editorActor(['quest_editor'])
    const result = await createDraft(actor.accountId, await parseJsonBody(request, 4096))
    return json(result.draft, result.status)
  } catch (error) {
    return editErrorResponse(error)
  }
}
