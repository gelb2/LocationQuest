import { editErrorResponse, editorActor, missionCandidates } from '@/features/manage-quests/web.server'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { json, requireUuid } from '@/shared/http/response'
import { requireWriteOrigin } from '@/shared/server/auth'

/** Rule candidates for chosen places. Nothing is written. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireWriteOrigin(request)
    await editorActor(['quest_editor'])
    return json(await missionCandidates(requireUuid((await params).id), await parseJsonBody(request, 4096)))
  } catch (error) {
    return editErrorResponse(error)
  }
}
