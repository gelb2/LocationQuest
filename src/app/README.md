# Next.js 진입점

[안내](../../CANONICAL.md#문서-등급) · [LocationQuest PRD](../../PRD.md) · 정본: [약식 FSD와 의존성](../../WEB-ARCHITECTURE-CANON.md#약식-fsd와-의존성)

페이지와 Route Handler는 요청을 받은 뒤 기능의 `web.server.ts`를 호출해 화면이나 HTTP 응답을 만든다. 파일을 고칠 때는 경로에 연결된 정본에서 처리 조건을 확인한다.

| 경로 | 담당 정본 |
| --- | --- |
| 홈 [`page.tsx`](page.tsx)와 미리 만든 방문자 홈 [`visitor/`](visitor/), 코스 [`runs/`](runs/), 미션 [`quests/`](quests/) | [퀘스트 발급](../../QUEST-SYSTEM-CANON.md) · [시간 제한·사진 접수](../../TIMED-QUEST-EVIDENCE-CANON.md) |
| 순위 [`ranking/`](ranking/) | [순위와 완료 기록](../../QUEST-SYSTEM-CANON.md#순위와-완료-기록) |
| 본인 정보 [`account/`](account/), 처리방침 [`privacy/`](privacy/), 위치 약관 [`location-terms/`](location-terms/) | [개인정보와 위치정보](../../PRIVACY-CANON.md) |
| 회원가입 [`signup/`](signup/), 로그인 [`login/`](login/) | [익명 계정](../../WEB-ARCHITECTURE-CANON.md#익명-계정) |
| AI 채팅 [`chat/`](chat/), AI 앱 연결 안내 [`account/ai/`](account/ai/) | [웹 안 채팅](../../USER-LLM-CANON.md#웹-안-채팅) · [연결 안내](../../USER-LLM-CANON.md#연결-안내) |
| 라이선스 [`licenses/`](licenses/) | [화면 배치](../../design/UI-CANON.md#화면-배치) |
| 장소 제보 [`places/`](places/) | [장소 데이터](../../PLACE-DATA-CANON.md#등록수정-정책) |
| 휴대폰 점검 [`check/`](check/) | [휴대폰 점검](../../FIELD-CHECK-GUIDE.md#휴대폰-점검) |
| 운영 화면 [`admin/`](admin/), 운영 API [`api/admin/`](api/admin/) | [운영 CMS와 접근 제어](../../OPERATOR-SECURITY-CANON.md) |
| 참가자 API [`api/`](api/) | [API 계약](../../TIMED-QUEST-EVIDENCE-CANON.md#2-api-계약) · [세션](../../WEB-ARCHITECTURE-CANON.md#익명-계정) · [상태 점검](../../INFRASTRUCTURE-MIGRATION-CANON.md#상태-점검) |
| 참가자·운영 MCP [`mcp/`](mcp/), [`.well-known/`](.well-known/) | [참가자 AI](../../USER-LLM-CANON.md#권한과-도구) |
| 배치·글자·색 [`layout.tsx`](layout.tsx), [`styles.css`](styles.css) | [UI](../../design/UI-CANON.md) · [시각 디자인](../../VISUAL-DESIGN-CANON.md) |
