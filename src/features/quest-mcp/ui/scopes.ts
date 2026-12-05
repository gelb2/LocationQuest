/** What each MCP permission lets an AI app do, in the participant's words. [권한과 도구](../../../../USER-LLM-CANON.md#권한과-도구) */
export const scopeNames: Record<string, string> = {
  'quest:read': '진행 중인 미션, 누구나 참가하는 코스와 내 진행 읽기',
  'quest:join': '누구나 참가하는 코스에 참가',
  'course:personal': '공개 장소로 나만 보는 개인 코스 만들기',
  'cms:draft': '운영 화면에 코스 초안 저장',
}
export const scopeName = (scope: string) => scope.split(' ').map(one => scopeNames[one] ?? one).join(', ')
