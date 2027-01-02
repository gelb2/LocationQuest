// 정본: [AI 사용 기록](../../../../USER-LLM-CANON.md#ai-사용-기록) · [저장 항목](../../../../PRIVACY-CANON.md#저장-항목)
import 'server-only'
import { AsyncLocalStorage } from 'node:async_hooks'
import { db } from '@/shared/server/postgres'

/**
 * What the server keeps of AI use: each participant MCP tool call and each web chat tool call (arguments less coordinates, outcome),
 * and each typed web chat exchange. An AI app sends only tools/call (name, arguments) to /mcp, never its conversation, so nothing more
 * of it can be kept. Writing never stops an answer. Rows go after 90 days, on closing the account, or from the record screen.
 */
export type AiCallVia = 'mcp' | 'chat_engine' | 'chat_button'
type Outcome = { outcome: 'ok' | 'refused' | 'failed'; code: string | null }
type Chat = { conversationId: string | null; via: 'chat_engine' | 'chat_button'; tools: { tool: string; outcome: string; code: string | null }[] }

const chat = new AsyncLocalStorage<Chat>()
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu
// Keys whose value can place a person are dropped wherever they sit. No participant tool takes one (each input schema is strict), but
// a call is kept before the schema refuses it. Signed handles and keys are kept as a mark only.
// Keys are read word by word, so openai/userLocation, user_lat and GPSLocation count; template or openai/locale do not.
// long is an ordinary word too (longText), so it counts only as the last word of a key or joined to one of the prefixes.
const placingPart = /location|position|coordinate|latitude|longitude|altitude|accuracy|gps|lng|latlon|lonlat|longlat|위도|경도|위치|좌표/u
const prefix = '(?:user|my|current|start|end|device|client|home|origin|dest|destination|center|centre)'
const placingWord = new RegExp(`^(?:${prefix}?(?:lat|lon|loc|geo|coord)s?|${prefix}longs?|geo.+)$`, 'u')
const placing = (key: string) => {
  const plain = key.normalize('NFKC'), split = plain.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2')
  return /(?:^|[^\p{L}])longs?[^\p{L}]*$/iu.test(split)
    || [plain, split].some(text => text.toLowerCase().split(/[^\p{L}]+/u).some(word => placingPart.test(word) || placingWord.test(word)))
}
const sealed = /^(?:plan|token|code|key|secret|password)$/iu
// A photo or file sent as an argument (submit_photo) is kept as its length only.
const bulky = /^(?:photo|image|file|data|content|bytes|base64|blob)$/iu

/** The conversation a web chat request names, or none. */
export const conversationOf = (value: unknown) => typeof value === 'string' && uuid.test(value) ? value.toLowerCase() : null

/** Arguments as kept: no coordinates, no handles, no file contents, strings to 200 characters, 20 entries per level, three levels, 2,000 bytes in all. */
function argumentSummary(value: unknown): Record<string, unknown> {
  const cut = (item: unknown, depth: number): unknown => {
    if (typeof item === 'string') return item.slice(0, 200)
    if (typeof item === 'number' || typeof item === 'boolean' || item === null) return item
    if (Array.isArray(item)) return depth > 2 ? `[${item.length}]` : item.slice(0, 20).map(entry => cut(entry, depth + 1))
    if (typeof item === 'object') {
      if (depth > 2) return '{…}'
      return Object.fromEntries(Object.entries(item as Record<string, unknown>).filter(([key]) => !placing(key)).slice(0, 20)
        .map(([key, entry]) => [key.slice(0, 40), sealed.test(key) ? '(가림)'
          : bulky.test(key) && typeof entry === 'string' ? `(파일 ${entry.length.toLocaleString('ko-KR')}자)` : cut(entry, depth + 1)]))
    }
    return null
  }
  const kept = value && typeof value === 'object' && !Array.isArray(value) ? cut(value, 0) as Record<string, unknown> : {}
  return Buffer.byteLength(JSON.stringify(kept)) <= 2000 ? kept : { cut: true, keys: Object.keys(kept).slice(0, 20) }
}

/** A tool answer's outcome as the MCP route settles it: an error with a code is a refusal, one without is a failure. */
export function outcomeOf(answer: { isError: boolean; structured: Record<string, unknown> | null } | null): Outcome {
  if (!answer) return { outcome: 'failed', code: 'TOOL_FAILED' }
  if (!answer.isError) return { outcome: 'ok', code: null }
  const code = answer.structured?.code
  return typeof code === 'string' && /^[A-Z_]{1,40}$/u.test(code) ? { outcome: 'refused', code } : { outcome: 'failed', code: 'TOOL_FAILED' }
}

/** One tool call. From the web chat the via and conversation come from inChat; from /mcp the caller names the app. */
export async function recordAiToolCall(accountId: string | null, tool: string, args: unknown, event: Outcome, clientId: string | null = null) {
  if (!/^[a-z_]{1,40}$/u.test(tool)) return
  const turn = chat.getStore(), via: AiCallVia = clientId ? 'mcp' : turn?.via ?? 'chat_button'
  turn?.tools.push({ tool, outcome: event.outcome, code: event.code })
  await db().query('SELECT record_ai_tool_call($1, $2, $3, $4, $5, $6::jsonb, $7, $8)',
    [via, accountId, clientId, clientId ? null : turn?.conversationId ?? null, tool, JSON.stringify(argumentSummary(args)), event.outcome, event.code])
    .catch(error => console.error(`AI tool call not kept: ${error?.code ?? error?.name}`))
}

/** Runs a web chat button or card's tool call with its conversation. */
export const inChat = <T>(conversationId: string | null, run: () => Promise<T>) => chat.run({ conversationId, via: 'chat_button', tools: [] }, run)

type Guard = { refused?: string; replaced?: string; rewritten: boolean; problems: string[] }

/** Runs the chat engine with the tools it calls collected, then keeps the question, the answer, those tools, the cards offered and what the
 *  answer check did. */
export async function keepChatTurn<T extends { text: string; cards: { tool: string; arguments: Record<string, unknown> }[]; guard?: Guard }>(
  conversationId: string, accountId: string | null, engine: string, question: string, run: () => Promise<T>,
): Promise<T> {
  const turn: Chat = { conversationId, via: 'chat_engine', tools: [] }
  const answer = await chat.run(turn, run)
  const cards = answer.cards.slice(0, 10).map(card => ({ tool: card.tool, arguments: argumentSummary(card.arguments) }))
  const guard = answer.guard && { ...answer.guard, problems: answer.guard.problems.slice(0, 10).map(problem => String(problem).slice(0, 200)) }
  await db().query('SELECT record_ai_chat_turn($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::jsonb)',
    [conversationId, accountId, engine.toLowerCase().replace(/[^a-z0-9_-]/gu, '-').slice(0, 40) || 'engine', question.slice(0, 2000) || '?',
      answer.text.slice(0, 8000), JSON.stringify(turn.tools.slice(0, 40)), JSON.stringify(cards), guard ? JSON.stringify(guard) : null])
    .catch(error => console.error(`AI chat turn not kept: ${error?.code ?? error?.name}`))
  return answer
}

export type AiHistory = { turns: number; calls: number; last: Date | null; recent: { at: Date; question: string }[] }

/** The participant's own AI usage for the record screen: counts, the last use and the five latest questions. */
export async function aiHistory(accountId: string) {
  const { rows: [row] } = await db().query<AiHistory>(
    `SELECT (SELECT count(*)::integer FROM ai_chat_turns WHERE account_id = $1) AS turns,
       (SELECT count(*)::integer FROM ai_tool_calls WHERE account_id = $1) AS calls,
       greatest((SELECT max(created_at) FROM ai_chat_turns WHERE account_id = $1), (SELECT max(created_at) FROM ai_tool_calls WHERE account_id = $1)) AS last,
       coalesce((SELECT jsonb_agg(jsonb_build_object('at', created_at, 'question', question) ORDER BY created_at DESC)
         FROM (SELECT created_at, question FROM ai_chat_turns WHERE account_id = $1 ORDER BY created_at DESC LIMIT 5) latest), '[]') AS recent`,
    [accountId])
  return row
}

/** Deletes every AI exchange and tool call of the participant. Returns how many rows went. */
export async function forgetAiHistory(accountId: string) {
  const { rows: [{ removed }] } = await db().query<{ removed: number }>('SELECT forget_ai_usage($1) AS removed', [accountId])
  return removed
}
