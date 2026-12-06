// 정본: [AI 사용 기록](../../../USER-LLM-CANON.md#ai-사용-기록)
import type { OperatorRole } from '@/shared/operator-roles'

/** Question and answer text of participants: the super administrator only. */
export const aiUsageRoles: OperatorRole[] = ['super_admin']
export const aiUsageDays = [7, 30, 90] as const
export type AiVia = 'mcp' | 'chat_engine' | 'chat_button'
export const aiViaLabel: Record<AiVia, string> = { mcp: 'AI 앱(MCP)', chat_engine: '웹 채팅 AI', chat_button: '웹 채팅 단추·카드' }
// The participant tools' titles as /mcp registers them.
export const aiToolLabel: Record<string, string> = {
  find_courses: '코스 찾기', get_course: '코스 읽기', check_plan: '시간 안에 끝나는지 계산', join_course: '코스 참가',
  find_places: '장소 찾기', create_personal_course: '개인 코스 만들기', get_current_quest_brief: '진행 중인 미션 읽기',
  accept_mission: '미션 수락', submit_photo: '사진 제출',
}
export const aiToolName = (tool: string) => aiToolLabel[tool] ?? tool
// The web chat's answer check (chat-guard): why a fixed line answered.
export const aiRefusalLabel: Record<string, string> = { cheat: '조작 요령', privacy: '개인정보', offtopic: '게임과 무관' }
export const aiOutcomeLabel: Record<string, string> = { ok: '성공', refused: '거절', failed: '실패' }

export type AiFigures = { turns: number; conversations: number; calls: number; members: number; anonymousTurns: number }
export type AiToolRow = { tool: string; via: AiVia; calls: number; refused: number; failed: number; members: number }
export type AiMemberRow = { accountId: string; nickname: string | null; operator: boolean; turns: number; calls: number; apps: string[]; last: Date }
export type AiTurnRow = {
  at: Date; accountId: string | null; nickname: string | null; engine: string; question: string; answer: string; conversationId: string
  tools: { tool: string; outcome: string; code: string | null }[]; cards: { tool: string; arguments: Record<string, unknown> }[]
  guard: { refused?: string; replaced?: string; rewritten: boolean; problems: string[] } | null
}
export type AiCallRow = { at: Date; via: AiVia; tool: string; app: string | null; arguments: Record<string, unknown>; outcome: string; code: string | null }
export type AiActRow = AiCallRow & { accountId: string | null; nickname: string | null }
