// 정본: [PRD 서비스 방향](../../PRD.md#서비스-방향) · [서비스 화면](../../design/UI-CANON.md#서비스-화면)
/**
 * 2026-12-12 사용자 결정(할 일 H): 웹 회원가입·참가자 로그인, 공개 코스, 미션 수락, 사진 제출, 순위·점수를 멈춘다. 참가자 계정은
 * MCP 연결에서만 만들고 개인 코스만 보인다. 멈춘 화면의 코드는 지우지 않고 `LOCATIONQUEST_FULL_GAME=on`일 때만 연다(전체 시험).
 */
export const fullGame = () => process.env.LOCATIONQUEST_FULL_GAME === 'on'
