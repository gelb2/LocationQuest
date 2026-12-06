// 정본: [웹 안 채팅](../../../../USER-LLM-CANON.md#웹-안-채팅)
import 'server-only'
import Anthropic from '@anthropic-ai/sdk'
import { proposedTools, runTool, toolList, type ChatToolName } from './chat-tools'

/**
 * Engines that write the chat's answers. Each one is on only while its key is in the server's environment; nothing asks for a key or
 * stores one. The engine sees the participant MCP tools; reading tools run at once, a proposed tool becomes a card the person presses.
 * Another provider (OpenAI's API with this site's remote MCP server as a tool) fits the same shape and is not built yet.
 */
export type ChatTurn = { role: 'user' | 'assistant'; text: string }
export type ChatCard = { tool: ChatToolName; arguments: Record<string, unknown> }
export type ChatAnswer = { text: string; cards: ChatCard[] }
type Engine = { id: string; name: string; on: () => boolean; answer: (origin: string, accountId: string | null, turns: ChatTurn[]) => Promise<ChatAnswer> }

const instructions = `너는 LocationQuest(경기도 광주시에서 실제 장소를 찾아가 사진을 찍는 게임)의 안내 도우미다. 한국어로 짧게 답한다.
코스·미션·장소는 반드시 도구로 확인한 값만 말하고, 도구가 돌려준 url을 그대로 링크로 붙인다. 지어낸 장소·거리·시간을 말하지 않는다.
코스 참가(join_course)와 개인 코스 만들기(create_personal_course)는 부르면 사용자 화면에 확인 카드로만 뜨고, 사용자가 눌러야 실행된다고 알린다.
미션 수락과 사진 제출은 게임 화면에서 한다. 사진을 찍을 때는 미션 화면의 카메라 열기를 쓰라고 안내한다.`

const claude: Engine = {
  id: 'claude-api', name: 'Claude', on: () => !!process.env.ANTHROPIC_API_KEY,
  async answer(origin, accountId, turns) {
    const client = new Anthropic()
    const tools = (await toolList(origin, accountId)).map(tool => ({
      name: tool.name, description: tool.description ?? '', input_schema: tool.inputSchema as Anthropic.Beta.BetaTool.InputSchema,
    }))
    const messages: Anthropic.Beta.BetaMessageParam[] = turns.map(turn => ({ role: turn.role, content: turn.text }))
    const cards: ChatCard[] = []
    for (let round = 0; round < 6; round++) {
      const response = await client.beta.messages.create({
        model: 'claude-opus-5-5', max_tokens: 16000, system: instructions, tools, messages, output_config: { effort: 'medium' },
        betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      })
      const text = response.content.flatMap(block => block.type === 'text' ? [block.text] : []).join('\n').trim()
      if (response.stop_reason === 'refusal') return { text: '이 질문에는 답할 수 없습니다. 코스나 미션에 대해 물어보세요.', cards }
      const calls = response.content.filter((block): block is Anthropic.Beta.BetaToolUseBlock => block.type === 'tool_use')
      if (response.stop_reason !== 'tool_use' || !calls.length) return { text: text || '답을 만들지 못했습니다. 다시 물어보세요.', cards }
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
        results.push({ type: 'tool_result', tool_use_id: call.id, is_error: answer.isError,
          content: answer.text + (answer.structured ? '\n' + JSON.stringify(answer.structured).slice(0, 12000) : '') })
      }
      messages.push({ role: 'user', content: results })
    }
    return { text: '도구를 여러 번 불러도 답을 마치지 못했습니다. 질문을 나눠 다시 물어보세요.', cards }
  },
}

export const engines: Engine[] = [claude]
export const engineOn = () => engines.find(engine => engine.on())
