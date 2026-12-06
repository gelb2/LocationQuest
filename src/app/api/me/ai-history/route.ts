import { forgetAiHistory } from '@/features/quest-mcp/web.server'
import { errorResponse, json } from '@/shared/http/response'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'

export const runtime = 'nodejs'

// Deletes every AI chat exchange and AI tool call of the signed-in participant. [AI 사용 기록](../../../../../USER-LLM-CANON.md#ai-사용-기록)
export async function DELETE(request: Request) {
  try {
    requireWriteOrigin(request)
    return json({ removed: await forgetAiHistory((await requireActor()).accountId) })
  } catch (error) {
    return errorResponse(error)
  }
}
