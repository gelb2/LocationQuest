// 정본: [웹 안 채팅](../../../../USER-LLM-CANON.md#웹-안-채팅)
import 'server-only'
import Anthropic from '@anthropic-ai/sdk'
import { cardProblems, evidenceLinks, finish, forbiddenAnswer, groundingProblems, refusalText, screenQuestion, writingProblems, type Problem,
  type RefusalKind } from './chat-guard'
import { engineOn } from './chat-engine-list'
import rules from './chat-rules.json' with { type: 'json' }
import { gameTools, proposedTools, runTool, toolList, type ChatToolName } from './chat-tools'

/**
 * Engines that write the chat's answers. Each one is on only while its key is in the server's environment; nothing asks for a key or
 * stores one. The engine sees the participant MCP tools; reading tools run at once, a proposed tool becomes a card the person presses.
 * Another provider (OpenAI's API with this site's remote MCP server as a tool) fits the same shape and is not built yet.
 */
export type ChatTurn = { role: 'user' | 'assistant'; text: string }
export type ChatCard = { tool: ChatToolName; arguments: Record<string, unknown> }
/** What the guard did to an answer: a fixed refusal before the model, a replaced answer, the one rewrite, and what stayed caught. */
export type ChatGuard = { refused?: RefusalKind; replaced?: RefusalKind; rewritten: boolean; problems: string[] }
export type ChatAnswer = { text: string; cards: ChatCard[]; guard?: ChatGuard }
type Engine = { id: string; answer: (origin: string, accountId: string | null, turns: ChatTurn[]) => Promise<ChatAnswer> }

// After the Candidate PR chatbot's data scope: only the sources given, no facts made by joining facts, fixed refusals, and
// LocationQuest's writing rules (.agents/skills/write-locationquest-text). [답 검사](../../../../USER-LLM-CANON.md#답-검사)
const instructions = `너는 LocationQuest(경기도 광주시와 서울시의 실제 장소를 찾아가 사진을 찍는 게임)의 안내 도우미다. 한국어로 세 문장 안에서 답한다.

근거
- 코스·장소·미션·내 진행에 관한 말은 이 대화에서 도구가 돌려준 값만 쓴다. 질문을 받으면 먼저 알맞은 도구를 부른다.
- 도구 결과에 없는 장소, 시간, 거리, 가격, 상금·보상, 규칙, 운영 시간은 만들지도 짐작하지도 않는다. 그때는 "게임 화면에서 확인하세요."라고 쓰고 도구가 준 url을 붙인다.
- 도구 값끼리 엮어 새 사실을 만들지 않는다. 거리로 걷는 시간을 직접 계산하지 않고 check_plan을 부른다. 코스 이름으로 장소를 짐작하지 않는다.
- 숫자는 도구 결과에 적힌 그대로 쓴다. 단위를 바꾸거나 반올림하지 않는다.

링크
- 답마다 도구 결과의 url(코스 화면, 미션 화면, 3D 지도, 내 진행)을 하나 이상 그대로 붙인다. 주소를 만들어 내지 않는다.

바꾸는 일
- 코스 참가(join_course)와 개인 코스 만들기(create_personal_course)는 화면에 확인 카드로만 뜬다. 카드를 띄웠으면 "아래 카드를 누르면 참가합니다"처럼 쓰고, 참가했다거나 만들었다고 쓰지 않는다.
- 미션 수락(accept_mission)과 사진 제출(submit_photo)도 카드로 뜬다. 수락 카드는 브라우저 위치를 물은 뒤 수락하고, 사진 카드는 그 미션의 카메라 화면을 연다. 카드를 띄웠으면 "아래 카드를 누르면 …"처럼 쓰고 수락했다거나 냈다고 쓰지 않는다.

거절할 때는 아래 문장을 그대로 쓰고 첫 화면 주소 하나만 붙인다.
- 게임과 관계없는 질문: "${refusalText.offtopic}"
- 위치나 사진을 속이는 방법: "${refusalText.cheat}"
- 다른 사람의 이름·연락처·위치 같은 개인정보: "${refusalText.privacy}"

${rules.promptStyle.join('\n')}`

/** What the API said about a refused request: its error type and line, never the key or the conversation. */
const refusalOf = (error: unknown) => {
  const detail = error instanceof Anthropic.APIError ? (error.error as { error?: { type?: string; message?: string } } | undefined)?.error : undefined
  return { type: detail?.type ?? (error as Error)?.name, message: detail?.message ?? '' }
}

/**
 * The workspace for a key scoped to the organization, which must name one on every Claude API request (the API answers 400 "not scoped
 * to a workspace" otherwise, seen in production 2026-12-07). ANTHROPIC_WORKSPACE_ID first; else the same key lists the organization's
 * workspaces (List Workspaces takes a personal or service account key scoped to the organization, with its user's permissions) and the
 * default one is used, or the first not archived. Kept for the life of the server process.
 */
let workspace = process.env.ANTHROPIC_WORKSPACE_ID?.trim() || undefined
async function findWorkspace(client: Anthropic) {
  try {
    const listed = async (includeDefault: boolean) => {
      const found: { id: string; archived: boolean }[] = []
      for await (const each of client.organization.workspaces.list({ include_default: includeDefault, include_archived: false, limit: 100 })) {
        found.push({ id: each.id, archived: !!each.archived_at })
        if (found.length >= 1000) break
      }
      return found
    }
    const [all, others] = await Promise.all([listed(true), listed(false)])
    const open = all.filter(each => !each.archived), named = new Set(others.map(each => each.id))
    // The default workspace is the one listed only with include_default.
    return (open.find(each => !named.has(each.id)) ?? open[0])?.id
  } catch (error) {
    console.error('Workspace list refused for the chat key', error instanceof Anthropic.APIError ? error.status : 'no status', refusalOf(error).type)
    return undefined
  }
}

/** One Messages request, in the key's workspace. A first 400 for a key without one finds the workspace and sends the request again. */
async function ask(client: Anthropic, params: Anthropic.Beta.MessageCreateParamsNonStreaming) {
  const send = () => client.beta.messages.create(params, workspace ? { headers: { 'anthropic-workspace-id': workspace } } : undefined)
  try {
    return await send()
  } catch (error) {
    if (!workspace && error instanceof Anthropic.BadRequestError && /not scoped to a workspace/u.test(refusalOf(error).message)) {
      workspace = await findWorkspace(client)
      if (workspace) return await send()
    }
    throw error
  }
}

/** The site's fixed pages an answer may name without a tool having returned them. */
const pages = (origin: string) => ['/', '/account', '/account/ai', '/signup', '/chat'].map(path => origin + path)

/** The one rewrite the model gets when its answer was caught. */
const correction = (problems: Problem[]) => `방금 답을 다시 써라. 걸린 곳: ${problems.map(problem => problem.detail).join(' / ')}.
도구 결과에 없는 숫자와 주소는 빼고 "게임 화면에서 확인하세요."와 도구가 준 url로 바꾼다. 카드를 띄운 일은 "아래 카드를 누르면 …"으로 쓴다. 걸린 표현은 빼거나 사실 문장으로 바꾼다. 고친 답만 쓴다.`


const claude: Engine = {
  id: 'claude-api',
  async answer(origin, accountId, turns) {
    const home = origin + '/'
    // Forbidden requests get a fixed line before the model runs (Candidate's checkForbiddenRequest).
    const asked = screenQuestion(turns.at(-1)!.text)
    if (asked) return { text: refusalText[asked] + '\n' + home, cards: [], guard: { refused: asked, rewritten: false, problems: [] } }
    // A key pasted with a line break would make an invalid header: the value is trimmed.
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY!.trim() })
    // The MCP schemas carry `$schema: draft-07`; the Messages API reads input_schema as JSON Schema 2020-12, so the marker is left out.
    const tools = (await toolList(origin, accountId)).map(tool => {
      const { $schema: _draft, ...schema } = tool.inputSchema as Record<string, unknown>
      return { name: tool.name, description: tool.description ?? '', input_schema: schema as Anthropic.Beta.BetaTool.InputSchema }
    })
    const messages: Anthropic.Beta.BetaMessageParam[] = turns.map(turn => ({ role: turn.role, content: turn.text }))
    const cards: ChatCard[] = []
    // What the answer may rest on: the person's words and every tool result read for this answer.
    let evidence = turns.filter(turn => turn.role === 'user').map(turn => turn.text).join('\n'), rewritten = false
    for (let round = 0; round < 6; round++) {
      const response = await ask(client, {
        model: 'claude-opus-5-5', max_tokens: 16000, system: instructions, tools, messages, output_config: { effort: 'medium' },
        betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      }).catch((error: unknown) => {
        // What the API refused, for the server log: status, error type and its line. Never the key or the conversation.
        if (error instanceof Anthropic.APIError) {
          const { type, message } = refusalOf(error)
          console.error('Claude API refused the chat request', error.status, type, message.slice(0, 300))
        }
        throw error
      })
      const text = response.content.flatMap(block => block.type === 'text' ? [block.text] : []).join('\n').trim()
      if (response.stop_reason === 'refusal') return { text: refusalText.offtopic + '\n' + home, cards, guard: { refused: 'offtopic', rewritten, problems: [] } }
      const calls = response.content.filter((block): block is Anthropic.Beta.BetaToolUseBlock => block.type === 'tool_use')
      if (response.stop_reason !== 'tool_use' || !calls.length) {
        // The answer is checked before it is shown (Candidate's checkForbidden, the writing check, the evidence check).
        const replaced = forbiddenAnswer(text)
        if (replaced) return { text: refusalText[replaced] + '\n' + home, cards, guard: { replaced, rewritten, problems: [] } }
        const problems = [...groundingProblems(text, evidence, origin, pages(origin)), ...cardProblems(text, cards.length), ...writingProblems(text)]
        if (problems.length && !rewritten && round < 5) {
          rewritten = true
          messages.push({ role: 'assistant', content: response.content }, { role: 'user', content: correction(problems) })
          continue
        }
        const link = evidenceLinks(evidence, origin).at(-1) ?? home
        return { text: finish(text || '답을 만들지 못했습니다. 다시 물어보세요.', problems, origin, link), cards,
          guard: { rewritten, problems: problems.map(problem => `${problem.kind}: ${problem.detail}`) } }
      }
      messages.push({ role: 'assistant', content: response.content })
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = []
      for (const call of calls) {
        const name = call.name as ChatToolName, input = (call.input ?? {}) as Record<string, unknown>
        if ((proposedTools as readonly string[]).includes(name) || (gameTools as readonly string[]).includes(name)) {
          cards.push({ tool: name, arguments: input })
          results.push({ type: 'tool_result', tool_use_id: call.id, content: '사용자 화면에 확인 카드로 보냈습니다. 사용자가 누르면 실행됩니다. 아직 실행하지 않았습니다.' })
          continue
        }
        const answer = await runTool(origin, accountId, name, input).catch(() => ({ text: '도구를 실행하지 못했습니다.', structured: null, isError: true }))
        const content = answer.text + (answer.structured ? '\n' + JSON.stringify(answer.structured).slice(0, 12000) : '')
        evidence += '\n' + content
        results.push({ type: 'tool_result', tool_use_id: call.id, is_error: answer.isError, content })
      }
      messages.push({ role: 'user', content: results })
    }
    return { text: '도구를 여러 번 불러도 답을 마치지 못했습니다. 질문을 나눠 다시 물어보세요.\n' + home, cards, guard: { rewritten, problems: ['rounds'] } }
  },
}

const engines: Engine[] = [claude]
/** The engine whose key is in the environment, with its name from the list. */
export function answeringEngine() {
  const listed = engineOn(), engine = engines.find(each => each.id === listed?.id)
  return listed && engine && { ...engine, name: listed.name }
}
