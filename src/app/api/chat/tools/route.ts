import { conversationOf, inChat } from '@/features/quest-mcp/server/ai-usage'
import { chatTool, runTool } from '@/features/quest-mcp/server/chat-tools'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { readActor, requireWriteOrigin } from '@/shared/server/auth'
import { limitRequests } from '@/shared/server/request-limit'
import { webOrigin } from '@/shared/server/web-session/origin'

export const runtime = 'nodejs'

/** { name, arguments, conversation? }: one participant MCP tool for the web chat, as the signed-in participant. [웹 안 채팅](../../../../../USER-LLM-CANON.md#웹-안-채팅) */
export async function POST(request: Request) {
  try {
    requireWriteOrigin(request)
    const actor = await readActor()
    await limitRequests('mcp_read', actor?.accountId ?? request)
    const body = await parseJsonBody(request, 8192)
    if (!chatTool(body.name)) throw new HttpError(400, 'UNKNOWN_TOOL')
    const args = body.arguments && typeof body.arguments === 'object' && !Array.isArray(body.arguments) ? body.arguments as Record<string, unknown> : {}
    if (body.name === 'join_course' || body.name === 'create_personal_course') await limitRequests('accept', actor?.accountId ?? request)
    return json(await inChat(conversationOf(body.conversation), () => runTool(webOrigin() ?? new URL(request.url).origin, actor?.accountId ?? null, body.name, args)))
  } catch (error) {
    return errorResponse(error)
  }
}
