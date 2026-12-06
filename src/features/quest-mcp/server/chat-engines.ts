// 정본: [웹 안 채팅](../../../../USER-LLM-CANON.md#웹-안-채팅)
import 'server-only'
import Anthropic from '@anthropic-ai/sdk'
import { cardProblems, evidenceLinks, finish, forbiddenAnswer, groundingProblems, refusalText, screenQuestion, writingProblems, type Problem,
  type RefusalKind } from './chat-guard'
import rules from './chat-rules.json' with { type: 'json' }
import { proposedTools, runTool, toolList, type ChatToolName } from './chat-tools'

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
type Engine = { id: string; name: string; on: () => boolean; answer: (origin: string, accountId: string | null, turns: ChatTurn[]) => Promise<ChatAnswer> }

// After the Candidate PR chatbot's data scope: only the sources given, no facts made by joining facts, fixed refusals, and
// LocationQuest's writing rules (.agents/skills/write-locationquest-text). [답 검사](../../../../USER-LLM-CANON.md#답-검사)
const instructions = `너는 LocationQuest(경기도 광주시의 실제 장소를 찾아가 사진을 찍는 게임)의 안내 도우미다. 한국어로 세 문장 안에서 답한다.

근거
- 코스·장소·미션·내 진행에 관한 말은 이 대화에서 도구가 돌려준 값만 쓴다. 질문을 받으면 먼저 알맞은 도구를 부른다.
- 도구 결과에 없는 장소, 시간, 거리, 가격, 상금·보상, 규칙, 운영 시간은 만들지도 짐작하지도 않는다. 그때는 "게임 화면에서 확인하세요."라고 쓰고 도구가 준 url을 붙인다.
- 도구 값끼리 엮어 새 사실을 만들지 않는다. 거리로 걷는 시간을 직접 계산하지 않고 check_plan을 부른다. 코스 이름으로 장소를 짐작하지 않는다.
- 숫자는 도구 결과에 적힌 그대로 쓴다. 단위를 바꾸거나 반올림하지 않는다.

링크
- 답마다 도구 결과의 url(코스 화면, 미션 화면, 3D 지도, 내 진행)을 하나 이상 그대로 붙인다. 주소를 만들어 내지 않는다.

바꾸는 일
- 코스 참가(join_course)와 개인 코스 만들기(create_personal_course)는 화면에 확인 카드로만 뜬다. 카드를 띄웠으면 "아래 카드를 누르면 참가합니다"처럼 쓰고, 참가했다거나 만들었다고 쓰지 않는다.
- 미션 수락과 사진 제출은 게임 화면에서 한다. 사진은 미션 화면의 카메라 열기로 찍는다.

거절할 때는 아래 문장을 그대로 쓰고 첫 화면 주소 하나만 붙인다.
- 게임과 관계없는 질문: "${refusalText.offtopic}"
- 위치나 사진을 속이는 방법: "${refusalText.cheat}"
- 다른 사람의 이름·연락처·위치 같은 개인정보: "${refusalText.privacy}"

${rules.promptStyle.join('\n')}`

/** The site's fixed pages an answer may name without a tool having returned them. */
const pages = (origin: string) => ['/', '/account', '/account/ai', '/signup', '/chat'].map(path => origin + path)

/** The one rewrite the model gets when its answer was caught. */
const correction = (problems: Problem[]) => `방금 답을 다시 써라. 걸린 곳: ${problems.map(problem => problem.detail).join(' / ')}.
도구 결과에 없는 숫자와 주소는 빼고 "게임 화면에서 확인하세요."와 도구가 준 url로 바꾼다. 카드를 띄운 일은 "아래 카드를 누르면 …"으로 쓴다. 걸린 표현은 빼거나 사실 문장으로 바꾼다. 고친 답만 쓴다.`


const claude: Engine = {
  id: 'claude-api', name: 'Claude', on: () => !!process.env.ANTHROPIC_API_KEY?.trim(),
  async answer(origin, accountId, turns) {
    const home = origin + '/'
    // Forbidden requests get a fixed line before the model runs (Candidate's checkForbiddenRequest).
    const asked = screenQuestion(turns.at(-1)!.text)
    if (asked) return { text: refusalText[asked] + '\n' + home, cards: [], guard: { refused: asked, rewritten: false, problems: [] } }
    // A key pasted with a line break would make an invalid header: the value is trimmed. A key not scoped to a workspace needs the
    // workspace on every request (the API answers 400 without it, seen in production 2026-12-07): ANTHROPIC_WORKSPACE_ID, when set.
    const workspace = process.env.ANTHROPIC_WORKSPACE_ID?.trim()
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY!.trim(), ...(workspace && { defaultHeaders: { 'anthropic-workspace-id': workspace } }) })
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
      const response = await client.beta.messages.create({
        model: 'claude-opus-5-5', max_tokens: 16000, system: instructions, tools, messages, output_config: { effort: 'medium' },
        betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      }).catch((error: unknown) => {
        // What the API refused, for the server log: status, error type and its line. Never the key or the conversation.
        if (error instanceof Anthropic.APIError) {
          const detail = (error.error as { error?: { type?: string; message?: string } } | undefined)?.error
          console.error('Claude API refused the chat request', error.status, detail?.type ?? error.name, (detail?.message ?? '').slice(0, 300))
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
        if ((proposedTools as readonly string[]).includes(name)) {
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

export const engines: Engine[] = [claude]
export const engineOn = () => engines.find(engine => engine.on())
