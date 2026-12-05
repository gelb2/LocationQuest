# 참가자 AI 연동 연구 정본

[PRD의 LQ-02](PRD.md#첫-시험-범위)를 따른다. 앱 안에서 받는 서버 과제가 기본이다. 참가자 AI는 별도 연결과 동의를 갖춘 뒤 제공할 선택 기능이다. 읽기 전용에서 참가자의 받기 제안, 운영자의 초안 작성으로 넓히는 기획안은 [참가자·운영자 AI 기획안](research/USER-LLM-QUEST-REVIEW.md)에 있다(제안, 사용자 결정 전).

## 참가자가 받는 과제

1. 게임의 **미션**에 들어가면 서버가 고른 과제의 장소·행동·촬영 지점과 제한 시간을 확인한다.
2. **미션 수락**을 누르면 서버가 조건을 다시 확인해 발급하고 시작·마감을 고정한다. 이미 받은 미션은 목록에서 다시 연다.
3. 시간과 사진 조건, 심사와 보상은 서버가 관리한다. AI 계정이나 연결 상태는 수락과 제출 조건에 포함하지 않는다. [퀘스트 발급 정본](QUEST-SYSTEM-CANON.md)

## 읽기 전용 MCP 실험

사용자가 자기 AI 호스트에 LocationQuest MCP를 연결하면, AI 호스트는 사용자가 이미 인증한 모델 계정을 사용한다. LocationQuest 서버는 그 모델의 키나 로그인 토큰을 받지 않는다. 사용자는 LocationQuest 계정으로 따로 로그인해 미션 공개 지시의 읽기 권한을 승인한다. 공급자별 외부 연결 지원과 이용 조건, 해당 계정의 실제 청구 방식은 출시 전에 실계정으로 확인한다. [MCP HTTP 인증](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)

로컬 실험의 도구는 `get_current_quest_brief` 하나다. 서버는 연결한 본인의 진행 중 미션을 찾아 공개 지시와 촬영 조건만 반환한다. 도구 인수로 사용자 ID나 사진·위치·인증 값을 받지 않는다. 수락·사진 접수·판정·보상 지급은 게임 화면과 기존 게임 서버 경로를 쓴다.

토큰 권한은 `quest:read` 한 가지다. 읽기와 추가 권한이 함께 담긴 토큰은 거절한다. [추가 과제 A0975·A0979](AUDIT-EXPANSION.md)

- `POST /mcp`는 게임 계정 DB의 [인가 서버](#인가-서버)가 발급한 토큰만 받는다. 요청마다 토큰의 리소스 대상·만료·연결·계정을 DB에서 확인하고 그 연결의 계정으로 미션을 찾는다. 원래 내부 계정 UUID나 다른 서비스의 토큰을 보내도 이 서버가 발급하지 않았으면 401이다. 도구 토큰은 일반 게임 세션에 쓸 수 없다. [MCP HTTP 인증](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)
- 여러 프로그램에 진행 중인 미션이 동시에 있으면 도구에서 대상을 추측하지 않는다. 게임에서 확인하라고 알리고 과제 내용을 반환하지 않는다.
- 인터넷에 연결하기 전에 운영 인가 서버에서 사용자 동의, PKCE, 리디렉션 제한, 철회 및 사용자별 호출 제한을 검증한다. MCP 연결 토큰을 다른 API의 자격 증명으로 전달하지 않는다. [MCP 보안 사례](https://modelcontextprotocol.io/specification/2025-11-25/basic/security_best_practices)
- 검증에는 합성 계정과 토큰으로 읽기 성공, 다른 계정과 대상 거절, 만료·범위 누락·철회·외부 계정 연결 해제, 키와 개인정보 미노출, 도구 호출의 게임 상태 쓰기 0건을 포함한다. 토큰은 `Authorization` 헤더로만 받는다. 주소의 `access_token`과 게임 세션 쿠키로 보낸 요청은 인가 서버에 묻지 않고 401이다. 만료된 토큰, 다른 리소스의 토큰, 닫은 계정의 토큰은 401, 권한이 다른 토큰은 403이다. 인가 서버의 철회 주소(RFC 7009)로 거두거나 게임에서 끊은 연결의 토큰은 다음 호출부터 401이고, 같은 토큰을 게임 API(`/api/quests`, `/api/me/*`, `/api/admin/*`)에 보내면 토큰 없이 보낸 것과 같은 응답을 받는다. 요청마다 상태를 조회하고 결과를 저장하지 않아 철회는 바로 적용된다. [MCP 검사](verification/check_mcp_lab.py) · [LLM 키 관리 정본](LLM-SECRET-CANON.md)
- **비용 확인**은 사용자 AI 호스트의 이용 한도와 LocationQuest의 읽기 요청 운영비를 실제로 구분해 확인한다. MCP 연결 자체로 실제 모델 청구 주체를 확정하지 않는다.

[실행 과제](AUDIT-BACKLOG.md#llm문구비용)

## 인가 서버

2026-12-06 조정자 결정이다. 참가자 AI의 MCP 접근은 외부 인증 서비스 없이 게임 계정 DB에 둔 OAuth 인가 서버가 승인한다. [기획안 8절](research/USER-LLM-QUEST-REVIEW.md#8-사용자가-정할-것) 인가 서버의 출처는 게임 주소다. 운영에서는 `LOCATIONQUEST_MCP=on`일 때만 열리고, 꺼져 있으면 아래 주소가 모두 404다. 로컬 시험은 `LOCATIONQUEST_MCP_ORIGIN`에 루프백 주소를 준다. [MCP HTTP 인가](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)

| 주소 | 하는 일 |
| --- | --- |
| `/.well-known/oauth-protected-resource/mcp` | 보호 리소스(`<게임 주소>/mcp`), 인가 서버, 권한 `quest:read` (RFC 9728) |
| `/.well-known/oauth-authorization-server` | 인가 서버 발견 문서. 승인 코드와 PKCE S256, 비밀 없는 공개 클라이언트, 갱신 토큰 (RFC 8414) |
| `POST /api/oauth/register` | AI 호스트가 클라이언트를 등록한다. 돌아갈 주소는 HTTPS 또는 이 컴퓨터의 루프백 HTTP만, 다섯 개까지, 조각(`#`) 없이 정확히 받는다 (RFC 7591) |
| `GET /api/oauth/authorize` | 클라이언트와 돌아갈 주소를 모르면 400이다. 그 밖의 잘못은 돌아갈 주소로 OAuth 오류를 보낸다. 맞으면 같은 질의로 게임의 연결 화면 `/account/connect`로 보낸다 |
| `GET·POST /api/oauth/consent` | 연결 화면이 클라이언트 이름, 돌아갈 주소의 호스트, 권한을 읽고, 참가자의 연결·거절을 보낸다. 게임 로그인이 필요하고 POST는 같은 출처만 받는다 |
| `POST /api/oauth/token` | 승인 코드 + PKCE 검증 값, 또는 갱신 토큰으로 토큰을 준다 |
| `POST /api/oauth/revoke` | 호스트가 토큰을 거둔다. 그 연결의 토큰이 모두 멈춘다 (RFC 7009) |
| `GET·DELETE /api/me/ai-connections` | 참가자가 내 기록에서 연결한 AI를 보고 끊는다 |

- **저장.** 토큰과 승인 코드는 SHA-256만 DB에 둔다. 웹 실행 역할은 토큰·코드 표를 읽지 못하고 정해진 함수로만 발급·확인·철회한다. 연결(`mcp_grants`)은 계정, 클라이언트, 리소스, 권한, 만든 시각, 끊은 시각이다.
- **수명.** 승인 코드는 10분에 한 번, 접근 토큰은 1시간, 갱신 토큰은 30일이고 쓸 때마다 새것으로 바뀐다. 이미 쓴 코드나 갱신 토큰이 다시 오면 그 연결을 끊는다. 다른 사람이 먼저 썼을 수 있어서다. [OAuth 2.0 보안 모범 사례](https://www.rfc-editor.org/rfc/rfc9700#section-4.14.2)
- **승인.** 같은 계정이 같은 클라이언트를 다시 승인하면 앞 연결을 끊고 새로 만든다. 닫은 계정의 토큰은 바로 멈춘다.
- **확인.** MCP 요청마다 토큰의 리소스·만료·연결·계정을 DB에서 확인한다. 저장해 둔 결과를 쓰지 않으므로 철회와 끊기는 다음 요청부터 적용된다. 읽기 도구는 권한이 정확히 `quest:read`인 토큰만 받는다(PRD LQ-02).
- **호출 상한.** 도구 호출은 계정마다 1분에 20번이다. 서버 프로세스가 여럿이어도 DB의 같은 칸에서 센다. 클라이언트 등록과 토큰 요청은 통신망마다 한 시간에 30번, 600번이다.
- **연결 화면.** `/account/connect`는 product가 만든다. 질의를 그대로 `GET /api/oauth/consent?<질의>`에 보내 `{ client, redirectHost, scopes }`를 받아 보여 주고, 연결·거절을 `POST /api/oauth/consent`에 `{ query: "<질의>", allow: true|false }`로 보낸 뒤 돌려받은 `redirect`로 이동한다. 돌아갈 주소의 호스트를 크게 보여 준다. 로그인하지 않았으면 401이다.

[MCP 검사](verification/check_mcp_lab.py)는 일회용 앱에서 발견 문서, 등록 주소 검사, 승인·거절, PKCE와 코드 재사용, 갱신 회전과 재사용, 호스트 철회와 게임에서 끊기, 만료·닫은 계정·추가 권한, 헤더 밖 토큰과 게임 API 재사용, 공식 SDK 조회, 호출 상한, 해시만 저장과 로그 미노출, 게임 DB 쓰기 0건을 확인한다.

## 운영 후보 검사

실제 HTTPS 게임 주소를 지정해 `node scripts/check-mcp-deployment.mjs <게임 주소>`를 실행한다. 인가 서버가 게임 주소와 다르면 두 번째 인수로 준다. 승인 전 도구 응답의 401 안내, 대상 리소스와 권한, 인가 서버 발견 문서, PKCE S256, 클라이언트 등록 방식, 토큰 철회 주소를 검사한다. `LOCATIONQUEST_MCP=on`으로 켠 배포에서 이 검사가 통과한 뒤 AI 호스트에 주소를 알린다. 허용한 동일 인가 서버 출처에 있는 주소만 사용한다. [MCP HTTP 인가](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization) · [ChatGPT 플러그인 인가](https://developers.openai.com/plugins/build/auth)

인가 서버가 발급한 읽기 전용 시험 토큰을 서버 전용 `LOCATIONQUEST_MCP_QA_BEARER`로 주입하면 SDK 초기화·도구 목록·응답 범위를 추가 확인한다. 응답에는 상태 또는 미션의 공개 장소·지시·촬영점만 포함된다. 비교할 때 운영자가 승인한 시험 계정만 사용한다. 이 검사는 토큰·인가 코드·응답 본문을 출력하지 않는다.

실제 AI 호스트의 사용자 승인과 해제, 청구는 호스트 안에서 각각 확인한다. 연결을 해제하고 같은 토큰이 거절되는지 재확인한다. 운영 청구 결과와 게임 서버 비용은 별도로 기록한다.

ChatGPT 계정에 로그인된 Codex에서 별도 모델 API 키 없이 로컬의 합성 미션을 MCP로 한 번 읽었다. MCP 조회용 임시 토큰은 모델 키와 별개다. 호출 전후 게임 DB 쓰기는 0건이었고, 임시 토큰도 실행 출력에 남지 않았다. Codex는 입력 38,185토큰, 그중 캐시 입력 32,768토큰, 출력 162토큰을 보고했다. 이 수치는 실행 사용량이며 실제 청구 기록은 별도다. [Codex MCP 안내](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)
