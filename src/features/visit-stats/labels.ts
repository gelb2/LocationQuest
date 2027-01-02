/** Days the screen can look back. */
export const visitRanges = [7, 30, 90]
export const deviceLabel: Record<string, string> = { phone: '휴대전화', tablet: '태블릿', desktop: '컴퓨터' }
export const sourceLabel: Record<string, string> = { direct: '직접 열기', search: '검색', social: '소셜', internal: '이 사이트의 다른 화면', other: '다른 사이트' }
/** The names of src/shared/server/request-limit.ts, the operator sign-in and the counting itself. */
export const limitLabel: Record<string, string> = {
  operator_login: '운영 로그인', operator_new: '운영 로그인(처음 쓰는 브라우저)', join: '초대 코드로 참가', password: '비밀번호 로그인(통신망)', password_name: '비밀번호 로그인(닉네임)', nickname: '닉네임 확인',
  accept: '미션 수락', photo: '사진 제출', place: '장소 제보', check: '사진 미리 검사(통신망)', checks: '사진 미리 검사(전체)', mcp_read: 'AI 도구 읽기',
  mcp_plan: 'AI 코스 짜기', mcp_client: 'AI 앱 등록', mcp_document: 'AI 앱 정보 읽기(통신망)', mcp_documents: 'AI 앱 정보 읽기(전체)', mcp_token: 'AI 앱 토큰', mcp_unauthorized: '인증 없는 AI 요청', visits: '방문 신호', failures: '화면 오류 보고',
}
const regions = new Intl.DisplayNames(['ko'], { type: 'region' })
export const countryLabel = (code: string) => /^[A-Z]{2}$/u.test(code) ? regions.of(code) ?? code : '알 수 없음'
