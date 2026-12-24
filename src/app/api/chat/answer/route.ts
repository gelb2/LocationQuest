import { conversationOf, keepChatTurn } from '@/features/quest-mcp/server/ai-usage'
import { answeringEngine, type ChatTurn } from '@/features/quest-mcp/server/chat-engines'
import { parseJsonBody } from '@/shared/http/json-body.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { readActor, requireWriteOrigin } from '@/shared/server/auth'
import { limitRequests } from '@/shared/server/request-limit'
import { webOrigin } from '@/shared/server/web-session/origin'
import { fullGame } from '@/shared/service'

export const runtime = 'nodejs'
export const maxDuration = 120

/** { turns, conversation? }: the chat so far and the id the last answer returned. An engine whose key is in the environment answers with the participant MCP tools; none answers 404 ENGINE_OFF. */
export async function POST(request: Request) {
  if (!fullGame()) return json({ code: 'NOT_FOUND' }, 404)
  try {
    requireWriteOrigin(request)
    const engine = answeringEngine()
    if (!engine) throw new HttpError(404, 'ENGINE_OFF')
    const actor = await readActor()
    await limitRequests('mcp_plan', actor?.accountId ?? request)
    const body = await parseJsonBody(request, 32_768)
    const turns = Array.isArray(body.turns) ? (body.turns as ChatTurn[]).filter(turn =>
      (turn?.role === 'user' || turn?.role === 'assistant') && typeof turn.text === 'string' && turn.text.trim()).slice(-20)
      .map(turn => ({ role: turn.role, text: turn.text.slice(0, 2000) })) : []
    if (!turns.length || turns.at(-1)!.role !== 'user') throw new HttpError(400, 'QUESTION_REQUIRED')
    // The exchange is kept with the tools the engine called. [AI 사용 기록](../../../../../USER-LLM-CANON.md#ai-사용-기록)
    const conversation = conversationOf(body.conversation) ?? crypto.randomUUID(), accountId = actor?.accountId ?? null
    const answer = await keepChatTurn(conversation, accountId, engine.id, turns.at(-1)!.text, () =>
      engine.answer(webOrigin() ?? new URL(request.url).origin, accountId, turns))
    return json({ engine: engine.name, conversation, ...answer })
  } catch (error) {
    return errorResponse(error)
  }
}
