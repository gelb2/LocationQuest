// 정본: [웹 안 채팅](../../../../USER-LLM-CANON.md#웹-안-채팅)
import 'server-only'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { missionSeconds, walk, walkGridReady } from '@/entities/quest/walk'
import { currentQuestBrief } from '@/entities/quest/web.server'
import { outcomeOf, recordAiToolCall } from './ai-usage'
import type { TokenActor } from './authorization'
import { registerCourseTools } from './course-tools'
import { registerPlayTools } from './play-tools'

/**
 * The web chat calls the participant MCP tools themselves, in this process: the same registrations as /mcp, with the signed-in
 * participant in place of the token. Reading tools answer at once. Joining a course and making a personal course change the account,
 * so the chat shows them as cards and runs them only when the person presses (the Mac Storage Guardian assistant's proposal cards).
 */
const readingTools = ['find_courses', 'get_course', 'check_plan', 'find_places', 'get_current_quest_brief'] as const
export const proposedTools = ['join_course', 'create_personal_course'] as const
/**
 * Accepting a mission and sending a photo: the engine sees them, and naming one shows the game's own card (미션 받기 with the browser's
 * position, 카메라 열기 to the mission's camera). They are not run through the chat's tool API, which has no position or camera.
 * [AI 앱 수락·제출](../../../../USER-LLM-CANON.md#ai-앱-수락제출)
 */
export const gameTools = ['accept_mission', 'submit_photo'] as const
export type ChatToolName = (typeof readingTools)[number] | (typeof proposedTools)[number] | (typeof gameTools)[number]
export const chatTool = (name: unknown): name is ChatToolName => [...readingTools, ...proposedTools].includes(name as (typeof readingTools)[number])
export type ToolAnswer = { text: string; structured: Record<string, unknown> | null; isError: boolean }

// Someone who has not started yet reads the open courses as an account that has joined none.
const nobody = '00000000-0000-0000-0000-000000000000'
const measure = { ready: walkGridReady, walkMeters: (a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) => walk(a, b).meters, missionSeconds }

function briefTool(server: McpServer, origin: string, accountId: string) {
  server.registerTool('get_current_quest_brief', {
    title: '진행 중인 미션 읽기',
    description: '진행 중인 미션의 공개 문구와 촬영 지점 안내를 읽습니다. url은 그 미션 화면, 미션이 없으면 코스를 고르는 첫 화면입니다.',
    inputSchema: z.strictObject({}),
  }, async () => {
    const found = await currentQuestBrief(accountId).catch(() => null), home = origin + '/'
    if (!found || found.status !== 'active_quest') {
      const text = found?.status === 'multiple_active' ? '진행 중인 미션이 여러 개입니다. 게임에서 미션을 확인하세요.' : '진행 중인 미션이 없습니다. 코스를 고르세요.'
      return { structuredContent: { status: found?.status ?? 'no_active_quest', url: home }, content: [{ type: 'text' as const, text: text + '\n열기: ' + home }] }
    }
    const { issueId, ...result } = found, url = origin + '/quests/' + issueId
    return { structuredContent: { ...result, url, cameraUrl: url + '#camera' }, content: [{ type: 'text' as const, text: [result.place, result.instructions, '열기: ' + url].join('\n') }] }
  })
}

async function connected(origin: string, accountId: string | null) {
  const actor: TokenActor = { accountId: accountId ?? nobody, scope: 'quest:read quest:join course:personal', client: 'LocationQuest 웹 채팅',
    clientId: 'web-chat', grantId: 'web-chat', redirects: [] }
  const server = new McpServer({ name: 'locationquest-web-chat', version: '0.1.0' }, { maxToolInputElements: 200 })
  briefTool(server, origin, actor.accountId)
  registerCourseTools(server, origin, actor, measure)
  registerPlayTools(server, origin, actor)
  const client = new Client({ name: 'locationquest-web-chat', version: '0.1.0' })
  const [here, there] = InMemoryTransport.createLinkedPair()
  await server.connect(there)
  await client.connect(here)
  return { client, close: () => Promise.all([client.close(), server.close()]) }
}

/** Every tool the chat may name, with its JSON schema, as the MCP server lists them. */
export async function toolList(origin: string, accountId: string | null) {
  const { client, close } = await connected(origin, accountId)
  try {
    return (await client.listTools()).tools.filter(tool => chatTool(tool.name) || (gameTools as readonly string[]).includes(tool.name))
  } finally {
    await close()
  }
}

/** One tool call. A proposed tool runs only for a signed-in participant, after the person pressed its card. */
export async function runTool(origin: string, accountId: string | null, name: ChatToolName, args: Record<string, unknown>): Promise<ToolAnswer> {
  if (!accountId && (proposedTools as readonly string[]).includes(name)) {
    const answer = { text: '코스에 참가하거나 개인 코스를 만들려면 먼저 회원가입하세요.', structured: { code: 'SIGN_UP', url: origin + '/signup?next=%2Fchat' }, isError: true }
    await recordAiToolCall(null, name, args, outcomeOf(answer))
    return answer
  }
  const { client, close } = await connected(origin, accountId)
  let answer: ToolAnswer | null = null
  try {
    const result = await client.callTool({ name, arguments: args })
    // The first text is the answer; a second one repeats the structured values as JSON, which `structured` already carries.
    const text = (result.content as { type: string; text?: string }[]).find(part => part.type === 'text')?.text ?? ''
    answer = { text, structured: (result.structuredContent as Record<string, unknown> | undefined) ?? null, isError: !!result.isError }
    return answer
  } finally {
    // Kept with its account, the chat's conversation and arguments less coordinates. [AI 사용 기록](../../../../USER-LLM-CANON.md#ai-사용-기록)
    await recordAiToolCall(accountId, name, args, outcomeOf(answer))
    await close()
  }
}
