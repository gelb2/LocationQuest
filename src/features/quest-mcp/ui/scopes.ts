/**
 * What each MCP permission lets an AI app do, in the participant's words: one short name each, and the reading one does not say
 * 참가 so it is not taken for joining. [권한과 도구](../../../../USER-LLM-CANON.md#권한과-도구)
 */
export const scopeNames: Record<string, string> = {
  'quest:read': '읽기: 진행 중인 미션·공개 코스·내 진행',
  'quest:join': '코스 참가',
  'course:personal': '나만 보는 코스 만들기',
  'quest:play': '미션 수락·사진 제출',
  'cms:draft': '운영 화면에 코스 초안 저장',
}
/** The permissions of a scope, one name each, in the order granted. */
export const scopeList = (scope: string) => scope.split(' ').filter(Boolean).map(one => scopeNames[one] ?? one)
export const scopeName = (scope: string) => scopeList(scope).join(' · ')
/**
 * Why an account with neither a nickname nor an SNS sign-in is not connected: the connect screen shows it, and the server's refusal of
 * such an approval (403 SIGNUP_REQUIRED) carries it. [연결 화면과 내 기록](../../../../USER-LLM-CANON.md#연결-화면과-내-기록)
 */
export const signupFirst = '휴대폰 게임에서 먼저 회원가입한 뒤 연결하세요. 가입했으면 그 닉네임으로 로그인합니다.'
