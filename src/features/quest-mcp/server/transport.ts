import 'server-only'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { z } from 'zod'
import { currentQuestBrief } from '@/entities/quest/web.server'
import { HttpError } from '@/shared/http/response'
import { limitRequests } from '@/shared/server/request-limit'
import { ScopeNeeded } from './access'
import { personalScope, questJoinScope, questReadScope, type McpConfig } from './authorization'
import { registerCourseTools } from './course-tools'
import type { PersonalMeasure } from '@/entities/quest/web.server'

const maxRequestBytes = 8192
/** The scopes each tool needs; tools not listed need quest:read. */
export const toolScopes: Record<string, string[]> = {
  join_course: [questReadScope, questJoinScope], create_personal_course: [questReadScope, personalScope],
}

async function readPayload(request: Request) {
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
  try {
    return JSON.parse(text + decoder.decode())
  } catch {
    throw new HttpError(400, 'INVALID_JSON')
  }
}

export async function handleQuestMcp(request: Request, config: McpConfig, actor: { accountId: string; scope: string; client: string },
  measure: PersonalMeasure) {
  const { accountId } = actor
  const parsedBody = await readPayload(request)
  // The tools need neither transport sessions nor a message batch.
  if (Array.isArray(parsedBody)) throw new HttpError(400, 'MCP_BATCH_UNSUPPORTED')
  const calling = parsedBody?.method === 'tools/call' ? String(parsedBody?.params?.name ?? '') : undefined
  // Joining needs quest:join: the host gets 403 with the scope to ask the participant for, and nothing is written.
  // Each tool's required scope must be within the token's, checked by name before the SDK runs anything. The challenge names the
  // whole set the tool needs.
  const granted = actor.scope.split(' '), required = toolScopes[calling ?? ''] ?? [questReadScope]
  if (calling !== undefined && !required.every(part => granted.includes(part))) throw new ScopeNeeded(required.join(' '))
  // Counted per account in the database, so every server process shares the count.
  if (calling !== undefined) await limitRequests('mcp_read', accountId)
  if (calling === 'check_plan' || calling === 'create_personal_course') await limitRequests('mcp_plan', accountId)
  // Joining shares the hourly count of mission acceptance in the game.
  if (calling === 'join_course') await limitRequests('accept', accountId)
  const server = new McpServer({ name: 'locationquest', version: '0.2.0' })
  server.registerTool('get_current_quest_brief', {
    title: '진행 중인 미션 읽기',
    description: '연결된 참가자의 진행 중인 미션에서 공개 문구와 촬영점 안내만 읽습니다.',
    inputSchema: z.strictObject({}),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async () => {
    const result = await currentQuestBrief(accountId).catch(() => null)
    if (!result) return { isError: true, content: [{ type: 'text', text: '미션을 지금 읽을 수 없습니다.' }] }
    if (result.status !== 'active_quest') {
      const text = result.status === 'multiple_active'
        ? '진행 중인 미션이 여러 개입니다. 게임에서 미션을 확인하세요.'
        : '진행 중인 미션이 없습니다.'
      return { structuredContent: result, content: [{ type: 'text', text }] }
    }
    return {
      structuredContent: result,
      content: [{ type: 'text', text: [result.place, result.instructions, '촬영 지점 · ' + result.photoPoint].join('\n') }],
    }
  })
  registerCourseTools(server, config.origin, accountId, actor.client, measure)
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })
  try {
    await server.connect(transport)
    const response = await transport.handleRequest(request, { parsedBody })
    const headers = new Headers(response.headers)
    headers.set('Cache-Control', 'private, no-store')
    return new Response(response.body, { status: response.status, headers })
  } finally {
    await server.close()
  }
}
