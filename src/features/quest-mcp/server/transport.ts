import { fullGame } from '@/shared/service'
import 'server-only'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { z } from 'zod'
import { currentQuestBrief } from '@/entities/quest/web.server'
import { HttpError } from '@/shared/http/response'
import { db } from '@/shared/server/postgres'
import { limitRequests } from '@/shared/server/request-limit'
import { challenge, ScopeNeeded } from './access'
import { recordAiToolCall } from './ai-usage'
import { chatGptClient, participantScope, personalScope, playScope, questJoinScope, questReadScope, type McpConfig, type TokenActor } from './authorization'
import { link, registerCourseTools, secured, showLink } from './course-tools'
import { registerPlayTools } from './play-tools'
import type { PersonalMeasure } from '@/entities/quest/web.server'

// A photo for submit_photo travels in the body as base64; the token is checked before the body is read. Vercel's limit is 4.5 MB.
const maxRequestBytes = 4_500_000
/**
 * While the game is paused (src/shared/service.ts, PAUSE-TODO-PLAN H) public courses, missions and photos are frozen: these tools
 * are not listed and a call to one is refused with GAME_PAUSED, and any token acts with reading and personal courses only. The code
 * stays for LOCATIONQUEST_FULL_GAME=on. [권한과 도구](../../../../USER-LLM-CANON.md#권한과-도구)
 */
export const frozenTools = new Set(['join_course', 'accept_mission', 'submit_photo'])
const pausedScopes = new Set([questReadScope, personalScope])
/** The scopes each tool needs; tools not listed need quest:read. */
const toolScopes: Record<string, string[]> = {
  join_course: [questReadScope, questJoinScope], create_personal_course: [questReadScope, personalScope],
  accept_mission: [questReadScope, playScope], submit_photo: [questReadScope, playScope],
}

export async function readPayload(request: Request) {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json') || !request.body) {
    throw new HttpError(415, 'JSON_REQUIRED')
  }
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let bytes = 0
  let text = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > maxRequestBytes) {
        await reader.cancel()
        throw new HttpError(413, 'MCP_REQUEST_TOO_LARGE')
      }
      text += decoder.decode(value, { stream: true })
    }
  } finally {
    reader.releaseLock()
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text + decoder.decode())
  } catch {
    throw new HttpError(400, 'INVALID_JSON')
  }
  // The tools need neither transport sessions nor a message batch.
  if (Array.isArray(parsed)) throw new HttpError(400, 'MCP_BATCH_UNSUPPORTED')
  return parsed as { id?: unknown; method?: unknown; params?: { name?: unknown; arguments?: unknown } } | null
}

/** The tool a tools/call request names, or undefined for any other request. */
export const calledTool = (body: Awaited<ReturnType<typeof readPayload>>) =>
  body?.method === 'tools/call' ? String(body.params?.name ?? '').slice(0, 60) : undefined

export type ToolOutcome = { outcome: 'ok' | 'refused' | 'failed'; code: string | null }
type CallResult = { isError?: boolean; structuredContent?: { code?: unknown }; content?: { type: string; text?: string }[] }

const failedText = '도구를 지금 실행하지 못했습니다. 잠시 뒤 다시 부르세요.'

/**
 * What became of a tools/call. A thrown error reaches the host as the SDK's message, which can be a database's: it is logged here
 * with the tool's name and replaced by one line and the code TOOL_FAILED. Argument errors (-32602) keep the SDK's line.
 */
function settle(tool: string, message: { result?: CallResult; error?: { code?: number } }, home?: string): ToolOutcome {
  if (message.error) return { outcome: 'refused', code: message.error.code === -32602 ? 'INVALID_PARAMS' : 'PROTOCOL_ERROR' }
  const result = message.result
  if (!result?.isError) return { outcome: 'ok', code: null }
  const code = result.structuredContent?.code
  if (typeof code === 'string' && /^[A-Z_]{1,40}$/u.test(code)) return { outcome: 'refused', code }
  const text = result.content?.[0]?.text ?? ''
  if (/^MCP error -32602\b/u.test(text)) return { outcome: 'refused', code: 'INVALID_PARAMS' }
  console.error(`MCP tool ${tool} failed: ${text.slice(0, 200)}`)
  result.structuredContent = { code: 'TOOL_FAILED', ...(home && { url: home }) }
  result.content = [{ type: 'text', text: failedText + (home ? '\n열기: ' + home : '') }]
  return { outcome: 'failed', code: 'TOOL_FAILED' }
}

/**
 * A refusal's details go as JSON in a last text block instead of structuredContent: clients that check structuredContent against the
 * tool's output schema do it for error results too (the official SDK client 1.32.2 does), and a refusal does not fit the success schema.
 */
function unstructured(result?: CallResult & { structuredContent?: Record<string, unknown> }) {
  if (!result?.isError || !result.structuredContent) return
  result.content = [...(result.content ?? []), { type: 'text', text: JSON.stringify(result.structuredContent) }]
  delete result.structuredContent
}

/** A tool call's event, kept without arguments or text. Never stops the answer. */
export async function recordToolEvent(resource: 'participant' | 'operator', actor: TokenActor, tool: string, event: ToolOutcome,
  draftId: string | null = null) {
  if (!/^[a-z_]{1,40}$/u.test(tool)) return
  await db().query('SELECT record_mcp_tool_event($1, $2, $3, $4, $5, $6, $7, $8)',
    [resource, tool, event.outcome, event.code, actor.clientId, actor.grantId, actor.accountId, draftId])
    .catch(error => console.error(`MCP tool event not kept: ${error?.code ?? error?.name}`))
}

/**
 * Answers one MCP request with a server built for it: no transport session, JSON responses (MCP 2025-11-25 and earlier; a request
 * in the 2026-07-28 shape gets the SDK's 400, which tells a host that speaks both to fall back). `after` sees how a tool call ended.
 */
export async function serveMcp(request: Request, parsedBody: unknown, build: (server: McpServer) => void,
  after?: (tool: string, event: ToolOutcome) => Promise<void>, home?: string) {
  const server = new McpServer({ name: 'locationquest', version: '0.3.0' }, { maxToolInputElements: 200 })
  build(server)
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  try {
    await server.connect(transport)
    const response = await transport.handleRequest(request, { parsedBody })
    const headers = new Headers(response.headers)
    headers.set('Cache-Control', 'private, no-store')
    const tool = calledTool(parsedBody as Awaited<ReturnType<typeof readPayload>>)
    if (tool === undefined || !headers.get('content-type')?.includes('application/json')) {
      return new Response(response.body, { status: response.status, headers })
    }
    let message = await response.json().catch(() => null)
    if (!message) return new Response(null, { status: response.status, headers })
    // MCP tools: an unknown tool is a protocol error (-32602), not a tool result. The SDK answers it as a result.
    if (message.result?.isError && /^MCP error -32602: Tool \S+ not found$/u.test(message.result.content?.[0]?.text ?? '')) {
      message = { jsonrpc: '2.0', id: message.id, error: { code: -32602, message: `Unknown tool: ${tool}` } }
    }
    const event = settle(tool, message, home)
    unstructured(message.result)
    await after?.(tool, event)
    headers.delete('content-length')
    return new Response(JSON.stringify(message), { status: response.status, headers })
  } finally {
    await server.close()
  }
}

/**
 * ChatGPT asks the person to connect again from a tool result carrying the challenge, not from the HTTP status: an error result with
 * `_meta["mcp/www_authenticate"]`. Other hosts get 403 and the WWW-Authenticate header. [ChatGPT 인가](https://developers.openai.com/apps-sdk/build/auth)
 */
function scopeResult(config: McpConfig, id: unknown, scope: string, metadata = config.metadata, guide = '/account/ai', needed = scope) {
  const description = needed.includes(questJoinScope) ? '코스에 참가하려면 참가 권한으로 다시 연결하세요.'
    : needed.includes(personalScope) ? '개인 코스를 만들려면 개인 코스 권한으로 다시 연결하세요.'
    : needed.includes(playScope) ? '미션을 수락하거나 사진을 내려면 미션 수락·사진 제출 권한으로 다시 연결하세요.' : '권한을 다시 승인하세요.'
  const url = config.origin + guide
  return Response.json({
    jsonrpc: '2.0', id: id ?? null,
    result: {
      isError: true, content: [{ type: 'text', text: description + '\n열기: ' + url }, { type: 'text', text: JSON.stringify({ code: 'INSUFFICIENT_SCOPE', scope, url }) }],
      _meta: { 'mcp/www_authenticate': [challenge(config, 'insufficient_scope', scope, description, metadata)] },
    },
  }, { headers: { 'Cache-Control': 'private, no-store' } })
}

/** A call to a frozen tool while the game is paused: an error result the AI app shows, nothing written. */
function pausedResult(config: McpConfig, id: unknown) {
  const url = config.origin + '/', text = '지금은 공개 코스·미션 수락·사진 제출을 멈췄습니다. 장소를 골라 개인 코스를 만들 수 있습니다.'
  return Response.json({ jsonrpc: '2.0', id: id ?? null, result: { isError: true,
    content: [{ type: 'text', text: text + '\n열기: ' + url }, { type: 'text', text: JSON.stringify({ code: 'GAME_PAUSED', url }) }] } },
  { headers: { 'Cache-Control': 'private, no-store' } })
}

const brief = z.looseObject({
  status: z.enum(['active_quest', 'multiple_active', 'no_active_quest']), url: link, recordUrl: link,
  place: z.string().max(200).optional(), instructions: z.string().max(500).optional(), photoPoint: z.string().max(200).optional(),
})

export async function handleQuestMcp(request: Request, config: McpConfig, actor: TokenActor, measure: PersonalMeasure) {
  const { accountId } = actor
  const parsedBody = await readPayload(request)
  const calling = calledTool(parsedBody)
  // Each tool's required scope must be within the token's, checked by name before the SDK runs anything. The challenge names the
  // whole set the tool needs; nothing is written.
  const paused = !fullGame()
  if (paused && calling !== undefined && frozenTools.has(calling)) {
    await recordAiToolCall(accountId, calling, parsedBody?.params?.arguments, { outcome: 'refused', code: 'GAME_PAUSED' }, actor.clientId)
    return pausedResult(config, parsedBody?.id)
  }
  const granted = actor.scope.split(' ').filter(part => !paused || pausedScopes.has(part)), required = toolScopes[calling ?? ''] ?? [questReadScope]
  if (calling !== undefined && !required.every(part => granted.includes(part))) {
    await recordToolEvent('participant', actor, calling, { outcome: 'refused', code: 'INSUFFICIENT_SCOPE' })
    await recordAiToolCall(accountId, calling, parsedBody?.params?.arguments, { outcome: 'refused', code: 'INSUFFICIENT_SCOPE' }, actor.clientId)
    // The challenge names what the token holds with what the tool needs: apps do not reliably carry an earlier step-up forward.
    const asked = participantScope([...granted, ...required].join(' ')) ?? required.join(' ')
    if (chatGptClient(actor)) return scopeResult(config, parsedBody?.id, asked, config.metadata, '/account/ai', required.join(' '))
    throw new ScopeNeeded(asked)
  }
  // Counted per account in the database, so every server process shares the count.
  if (calling !== undefined) await limitRequests('mcp_read', accountId)
  if (calling === 'check_plan' || calling === 'create_personal_course' || calling === 'submit_photo') await limitRequests('mcp_plan', accountId)
  // Joining shares the hourly count of mission acceptance in the game.
  if (calling === 'join_course' || calling === 'accept_mission') await limitRequests('accept', accountId)
  return serveMcp(request, parsedBody, server => {
    server.registerTool('get_current_quest_brief', {
      title: '진행 중인 미션 읽기',
      description: '연결된 참가자의 진행 중인 미션에서 공개 문구와 촬영점 안내만 읽습니다. url은 그 미션 화면, 미션이 없으면 코스를 고르는 첫 화면입니다. recordUrl은 내 진행입니다.' + showLink,
      _meta: secured(questReadScope),
      inputSchema: z.strictObject({}),
      outputSchema: brief,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    }, async () => {
      const found = await currentQuestBrief(accountId).catch(() => null), home = config.origin + '/', recordUrl = config.origin + '/account'
      if (!found) return { isError: true, structuredContent: { code: 'UNAVAILABLE', url: home }, content: [{ type: 'text', text: '미션을 지금 읽을 수 없습니다.\n열기: ' + home }] }
      if (found.status !== 'active_quest') {
        const text = found.status === 'multiple_active'
          ? '진행 중인 미션이 여러 개입니다. 게임에서 미션을 확인하세요.'
          : '진행 중인 미션이 없습니다. 게임에서 코스를 고르세요.'
        return { structuredContent: { ...found, url: home, recordUrl }, content: [{ type: 'text', text: text + '\n열기: ' + home }] }
      }
      const { issueId, ...result } = found, url = config.origin + '/quests/' + issueId
      return {
        structuredContent: { ...result, url, recordUrl },
        content: [{ type: 'text', text: [result.place, result.instructions, '촬영 지점 · ' + result.photoPoint, '열기: ' + url].join('\n') }],
      }
    })
    registerCourseTools(server, config.origin, actor, measure, paused)
    if (!paused) registerPlayTools(server, config.origin, actor)
  }, async (tool, event) => {
    if (event.outcome !== 'ok') await recordToolEvent('participant', actor, tool, event)
    // Every call, ok included, with its account, app and arguments less coordinates. [AI 사용 기록](../../../../USER-LLM-CANON.md#ai-사용-기록)
    await recordAiToolCall(accountId, tool, parsedBody?.params?.arguments, event, actor.clientId)
  }, config.origin + '/')
}
