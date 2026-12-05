# 참가자 AI 연동 연구 정본

[PRD의 LQ-02](PRD.md#첫-시험-범위)를 따른다. 앱 안에서 받는 서버 과제가 기본이다. 참가자 AI는 별도 연결과 동의를 갖춘 뒤 제공할 선택 기능이다. 읽기 전용에서 참가자의 받기 제안, 운영자의 초안 작성으로 넓히는 기획안은 [참가자·운영자 AI 기획안](research/USER-LLM-QUEST-REVIEW.md)에 있다(제안, 사용자 결정 전).

## 참가자가 받는 과제

1. 게임의 **미션**에 들어가면 서버가 고른 과제의 장소·행동·촬영 지점과 제한 시간을 확인한다.
2. **미션 수락**을 누르면 서버가 조건을 다시 확인해 발급하고 시작·마감을 고정한다. 이미 받은 미션은 목록에서 다시 연다.
3. 시간과 사진 조건, 심사와 보상은 서버가 관리한다. AI 계정이나 연결 상태는 수락과 제출 조건에 포함하지 않는다. [퀘스트 발급 정본](QUEST-SYSTEM-CANON.md)

## 읽기 전용 MCP 실험

사용자가 자기 AI 호스트에 LocationQuest MCP를 연결하면, AI 호스트는 사용자가 이미 인증한 모델 계정을 사용한다. LocationQuest 서버는 그 모델의 키나 로그인 토큰을 받지 않는다. 사용자는 LocationQuest 계정으로 따로 로그인해 미션 공개 지시의 읽기 권한을 승인한다. 공급자별 외부 연결 지원과 이용 조건, 해당 계정의 실제 청구 방식은 출시 전에 실계정으로 확인한다. [MCP HTTP 인증](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)

로컬 실험의 도구는 `get_current_quest_brief` 하나다. 서버는 연결한 본인의 진행 중 미션을 찾아 공개 지시와 촬영 조건만 반환한다. 도구 인수로 사용자 ID나 사진·위치·인증 값을 받지 않는다. 수락·사진 접수·판정·보상 지급은 게임 화면과 기존 게임 서버 경로를 쓴다.

토큰 권한은 `quest:read` 한 가지다. 발급자가 읽기와 추가 권한을 함께 내려주면 토큰을 거절한다. 인가 주체 문자열이 같아도 발급자별 연결을 각각 조회한다. [추가 과제 A0975·A0979](AUDIT-EXPANSION.md)

- 로컬 시험의 `POST /mcp`는 루프백에서만 켠다. 보호 리소스 메타데이터는 허용한 인가 서버를 알린다. 게임 서버는 토큰 상태를 해당 인가 서버에 조회해 발급자·리소스 대상·만료·`quest:read`를 검사한다. 토큰의 발급자와 외부 사용자 식별자를 등록한 내부 참가자 계정에 대응한다. 원래 내부 계정 UUID를 직접 토큰의 사용자 식별자로 보내도 그 외부 연결이 등록돼 있지 않으면 거절한다. 인가 서버가 응답하지 않으면 도구 요청을 종료한다. 도구 토큰은 일반 게임 세션에 사용할 수 없다. [MCP HTTP 인증](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization) · [OAuth 토큰 상태 조회](https://www.rfc-editor.org/rfc/rfc7662)
- 여러 프로그램에 진행 중인 미션이 동시에 있으면 도구에서 대상을 추측하지 않는다. 게임에서 확인하라고 알리고 과제 내용을 반환하지 않는다.
- 인터넷에 연결하기 전에 운영 인가 서버에서 사용자 동의, PKCE, 리디렉션 제한, 철회 및 사용자별 호출 제한을 검증한다. MCP 연결 토큰을 다른 API의 자격 증명으로 전달하지 않는다. [MCP 보안 사례](https://modelcontextprotocol.io/specification/2025-11-25/basic/security_best_practices)
- 검증에는 합성 계정과 토큰으로 읽기 성공, 다른 계정과 대상 거절, 만료·범위 누락·철회·외부 계정 연결 해제, 키와 개인정보 미노출, 도구 호출의 게임 상태 쓰기 0건을 포함한다. 토큰은 `Authorization` 헤더로만 받는다. 주소의 `access_token`과 게임 세션 쿠키로 보낸 요청은 인가 서버에 묻지 않고 401이다. 만료 시각이 없거나 정수가 아닌 토큰, 대상이 없거나 다른 토큰은 401, 권한이 없는 토큰은 403이다. 인가 서버의 철회 주소(RFC 7009)로 거둔 토큰은 다음 호출부터 401이고, 같은 토큰을 게임 API(`/api/quests`, `/api/me/*`, `/api/admin/*`)에 보내면 토큰 없이 보낸 것과 같은 응답을 받는다. 요청마다 상태를 조회하고 결과를 저장하지 않아 철회는 바로 적용된다. [MCP 검사](verification/check_mcp_lab.py) · [LLM 키 관리 정본](LLM-SECRET-CANON.md)
- **비용 확인**은 사용자 AI 호스트의 이용 한도와 LocationQuest의 읽기 요청 운영비를 실제로 구분해 확인한다. MCP 연결 자체로 실제 모델 청구 주체를 확정하지 않는다.

[실행 과제](AUDIT-BACKLOG.md#llm문구비용)

## 로컬 설정

`LOCATIONQUEST_MCP_LAB=1`일 때만 시험한다. `LOCATIONQUEST_MCP_ORIGIN`은 게임의 루프백 주소, `LOCATIONQUEST_MCP_ISSUER`는 인가 서버의 루프백 발급자 주소, `LOCATIONQUEST_MCP_INTROSPECTION_URL`은 같은 주소의 토큰 상태 조회 경로다. 상태 조회 서비스 계정은 `LOCATIONQUEST_MCP_INTROSPECTION_CLIENT_ID`와 `LOCATIONQUEST_MCP_INTROSPECTION_CLIENT_SECRET`을 서버 전용으로 주입한다. 로컬 회귀 시험은 일회용 값과 대역을 만든다. 게임에 로그인하거나 미션을 수락할 때 이 설정을 요구하지 않는다. 로컬 읽기 도구 한도는 계정당 분당 20회로 시험한다. 이 한도는 단일 시험 프로세스의 값이다.

## 운영 후보 검사

실제 HTTPS 게임 주소와 승인된 HTTPS 인가 서버 주소를 지정해 `node scripts/check-mcp-deployment.mjs <게임 주소> <인가 서버 주소>`를 실행한다. 승인 전 도구 응답의 401 안내, 대상 리소스와 권한, 인가 서버 발견 문서, PKCE S256, 클라이언트 등록 방식, 토큰 철회와 상태 조회 주소를 검사한다. 허용한 동일 인가 서버 출처에 있는 주소만 사용한다. [MCP HTTP 인가](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization) · [ChatGPT 플러그인 인가](https://developers.openai.com/plugins/build/auth)

인가 서버가 발급한 읽기 전용 시험 토큰을 서버 전용 `LOCATIONQUEST_MCP_QA_BEARER`로 주입하면 SDK 초기화·도구 목록·응답 범위를 추가 확인한다. 응답에는 상태 또는 미션의 공개 장소·지시·촬영점만 포함된다. 비교할 때 운영자가 승인한 시험 계정만 사용한다. 이 검사는 토큰·인가 코드·응답 본문을 출력하지 않는다.

실제 AI 호스트의 사용자 승인과 해제, 청구는 호스트 안에서 각각 확인한다. 연결을 해제하고 같은 토큰이 거절되는지 재확인한다. 운영 청구 결과와 게임 서버 비용은 별도로 기록한다.

ChatGPT 계정에 로그인된 Codex에서 별도 모델 API 키 없이 로컬의 합성 미션을 MCP로 한 번 읽었다. MCP 조회용 임시 토큰은 모델 키와 별개다. 호출 전후 게임 DB 쓰기는 0건이었고, 임시 토큰도 실행 출력에 남지 않았다. Codex는 입력 38,185토큰, 그중 캐시 입력 32,768토큰, 출력 162토큰을 보고했다. 이 수치는 실행 사용량이며 실제 청구 기록은 별도다. [Codex MCP 안내](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)
