# 참가자 AI 안내 정본

[PRD의 LQ-02](PRD.md#첫-시험-범위)를 따른다. 고객이 말한 AI 지시와 사용자 토큰 요구를 검증할 수 있도록, 서버가 정한 퀘스트에 참가자의 AI 안내를 붙인다.

## 서버 퀘스트와 참가자 AI의 연결

1. 서버는 검수한 지역 장소·행동·촬영 조건으로 만든 코스에서 다음 후보를 고른다. 제안은 조회만 한다. 수락 시 서버가 같은 프로그램의 발급 이력과 후보를 확인해 지시·시작·마감을 저장한다. [퀘스트 정본](QUEST-SYSTEM-CANON.md)
2. 진행 중인 미션에서 참가자는 **내 AI에 물어보기**를 열어 공개 지시와 풀이 요청 문구를 복사한다. 자신이 이미 쓰는 ChatGPT·Claude·Gemini 등에 붙여넣을 수 있다. 이때 LocationQuest는 모델 API를 호출하지 않는다.
3. 로컬에서 직접 호출을 켜면 참가자는 지출 한도를 설정한 OpenRouter API 키로 안내를 한 번 요청할 수 있다. 모델은 수행 순서를 한국어로 설명한다. 페이지에 공식 지시와 함께 보여 주고, 사진 접수와 심사에는 공식 조건을 쓴다.
4. 키 누락, 지출 한도, 공급자 오류, 응답 시간 초과가 나도 미션 화면과 촬영을 계속 쓸 수 있다. 키 없이 복사 경로를 쓸 수 있다. 안내를 몇 번 받아도 신규 퀘스트로 집계하지 않는다.

## 키·비용·구현 경계

보관·서버 주입·웹 노출 금지는 [LLM 키 관리 정본](LLM-SECRET-CANON.md)을 따른다.

- 로컬 직접 호출은 `LOCATIONQUEST_OPENROUTER_GUIDE=1`과 `LOCATIONQUEST_OPENROUTER_MODEL`을 설정하고 기존 루프백 세션으로 로그인할 때 시험한다. 운영 웹에서 키 입력을 제공하려면 운영 로그인과 별도 연결 검증이 필요하다.
- 요청은 같은 Origin과 로그인, 해당 발급의 소유권, 진행 또는 재촬영 상태를 확인한다. 모델과 공급자 주소는 서버가 고정한다. 키는 현재 요청에만 쓰고 저장하거나 로그에 쓰지 않는다. 회사 환경 키를 읽지 않는다.
- OpenRouter에서 참가자의 한도와 잔여액, 일반 추론 키인지 확인한다. 확인을 통과하면 공개 미션 지시에 대해 출력 토큰 240개 한도로 한 번 요청한다. 한도 확인과 생성 합계에 8초를 적용한다. 공급자 데이터 수집과 자동 대체 호출을 제한하고 광고·검색 플러그인이나 실행 도구는 넘기지 않는다. 초과·오류 응답을 자동으로 재시도하지 않는다. [키 정보](https://openrouter.ai/docs/api/api-reference/api-keys/get-current-api-key) · [채팅 요청](https://openrouter.ai/docs/api/api-reference/chat/create-a-chat-completion) · [공급자 라우팅](https://openrouter.ai/docs/guides/routing/provider-selection)
- 공개 지시만 모델 입력에 넣는다. 실제 촬영 파일, 계정·발급 ID, 참가자 현재 위치, 개인 마감, 심사·보상 기록은 전달하지 않는다. 응답은 안내 화면의 일반 텍스트로만 쓴다. 안내 경로는 발급·마감·심사·보상 테이블에 쓰지 않고 별도의 주기 작업도 만들지 않는다. 승인한 퀘스트 지시의 버전과 캐시는 기존 저장 규칙을 따른다.

## 운영 연동 후보

| 경로 | 참가자 비용과 확인할 조건 |
| --- | --- |
| OpenRouter OAuth | 참가자 승인 뒤 그 계정의 키로 요청하므로 참가자 크레딧에서 차감된다. 키 입력을 없앨 경우 우선 검토한다. 운영 로그인과 연결한 일회용 PKCE·state, 사용 한도·만료, 키 암호화와 해제, 참가자별 호출 제한을 검증한다. [OpenRouter OAuth](https://openrouter.ai/docs/guides/overview/auth/oauth) |
| Sign in with ChatGPT | 플랜 사용은 공식 지원 대상·등록과 조건을 확인해야 한다. 공개 호스팅 앱은 접근 신청 경로를 확인한다. 자격이 있는 Pro와 Business의 API 크레딧은 참가자가 소유한 API 조직에 연결하는 별도 경로다. [Sign in with ChatGPT](https://developers.openai.com/siwc) · [공식 사용 조건](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt#usage-policy-and-terms) · [ChatGPT API 크레딧](https://developers.openai.com/api/docs/guides/chatgpt-api-credits) |
| Claude Platform OAuth | Linked billing은 적격 고객 조직의 Claude 사용료로 청구한다. 조직 관리자 또는 청구 담당자 승인과 앱 및 서버 신원 구성이 필요한 경로다. [Claude Platform OAuth](https://platform.claude.com/docs/en/manage-claude/oauth-apps/overview) |
| Gemini API | 참가자 프로젝트에 결제를 연결하는 경로다. 사용자가 이미 쓰는 Gemini 웹에는 복사 문구를 붙여넣을 수 있다. [Gemini API 결제](https://ai.google.dev/gemini-api/docs/billing) |

실계정 운영 연동과 청구 검증에는 참가자 승인, 해당 키의 지출 한도, 사용 내역 대조가 필요하다. 로컬 회귀 검사는 합성 키와 공급자 대역을 쓴다.
