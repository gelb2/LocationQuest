# 참가자 AI 연동 연구 정본

[PRD의 LQ-02](PRD.md#첫-시험-범위)를 따른다. 앱 안에서 받는 서버 과제가 기본이다. 참가자 AI는 별도 연결과 동의를 갖춘 뒤 제공할 선택 기능이다. 읽기 전용에서 참가자의 받기 제안, 운영자의 초안 작성으로 넓히는 기획안은 [참가자·운영자 AI 기획안](research/USER-LLM-QUEST-REVIEW.md)에 있다. 인가 서버를 계정 DB로 직접 만드는 것은 정해졌고, 시험할 AI 앱, 개인 코스, 운영자 AI 요금은 사용자 결정 대기다.

## 참가자가 받는 과제

1. 게임의 **미션**에 들어가면 서버가 고른 과제의 장소·행동·촬영 지점과 제한 시간을 확인한다.
2. **미션 수락**을 누르면 서버가 조건을 다시 확인해 발급하고 시작·마감을 고정한다. 이미 받은 미션은 목록에서 다시 연다.
3. 시간과 사진 조건, 심사와 보상은 서버가 관리한다. AI 계정이나 연결 상태는 수락과 제출 조건에 포함하지 않는다. [퀘스트 발급 정본](QUEST-SYSTEM-CANON.md)

## 읽기 전용 MCP 실험

사용자가 자기 AI 호스트에 LocationQuest MCP를 연결하면, AI 호스트는 사용자가 이미 인증한 모델 계정을 사용한다. LocationQuest 서버는 그 모델의 키나 로그인 토큰을 받지 않는다. 사용자는 LocationQuest 계정으로 따로 로그인해 미션 공개 지시의 읽기 권한을 승인한다. 공급자별 외부 연결 지원과 이용 조건, 해당 계정의 실제 청구 방식은 출시 전에 실계정으로 확인한다. [MCP HTTP 인증](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)

`get_current_quest_brief`는 연결한 본인의 진행 중 미션을 찾아 공개 지시와 촬영 조건만 반환한다. 코스 도구는 [권한과 도구](#권한과-도구)에 있다. 도구 인수로 사용자 ID나 사진·위치·인증 값을 받지 않는다. 수락·사진 접수·판정·보상 지급은 게임 화면과 기존 게임 서버 경로를 쓴다.

토큰 권한은 [권한과 도구](#권한과-도구)를 따른다. 참가자 리소스는 `quest:read` 하나, 또는 `quest:read quest:join`을 담은 토큰만 받는다. [추가 과제 A0975·A0979](AUDIT-EXPANSION.md)

- `POST /mcp`는 게임 계정 DB의 [인가 서버](#인가-서버)가 발급한 토큰만 받는다. 요청마다 토큰의 리소스 대상·만료·연결·계정을 DB에서 확인하고 그 연결의 계정으로 미션을 찾는다. 원래 내부 계정 UUID나 다른 서비스의 토큰을 보내도 이 서버가 발급하지 않았으면 401이다. 도구 토큰은 일반 게임 세션에 쓸 수 없다. [MCP HTTP 인증](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)
- 여러 프로그램에 진행 중인 미션이 동시에 있으면 도구에서 대상을 추측하지 않는다. 게임에서 확인하라고 알리고 과제 내용을 반환하지 않는다.
- 인터넷에 연결하기 전에 운영 인가 서버에서 사용자 동의, PKCE, 리디렉션 제한, 철회 및 사용자별 호출 제한을 검증한다. MCP 연결 토큰을 다른 API의 자격 증명으로 전달하지 않는다. [MCP 보안 사례](https://modelcontextprotocol.io/specification/2025-11-25/basic/security_best_practices)
- 검증에는 합성 계정과 토큰으로 읽기 성공, 다른 계정과 대상 거절, 만료·범위 누락·철회·외부 계정 연결 해제, 키와 개인정보 미노출, 도구 호출의 게임 상태 쓰기 0건을 포함한다. 토큰은 `Authorization` 헤더로만 받는다. 주소의 `access_token`과 게임 세션 쿠키로 보낸 요청은 인가 서버에 묻지 않고 401이다. 만료된 토큰, 다른 리소스의 토큰, 닫은 계정의 토큰은 401, 권한이 다른 토큰은 403이다. 인가 서버의 철회 주소(RFC 7009)로 거두거나 게임에서 끊은 연결의 토큰은 다음 호출부터 401이고, 같은 토큰을 게임 API(`/api/quests`, `/api/me/*`, `/api/admin/*`)에 보내면 토큰 없이 보낸 것과 같은 응답을 받는다. 요청마다 상태를 조회하고 결과를 저장하지 않아 철회는 바로 적용된다. [MCP 검사](verification/check_mcp_lab.py) · [LLM 키 관리 정본](LLM-SECRET-CANON.md)
- **비용 확인**은 사용자 AI 호스트의 이용 한도와 LocationQuest의 읽기 요청 운영비를 실제로 구분해 확인한다. MCP 연결 자체로 실제 모델 청구 주체를 확정하지 않는다.

[실행 과제](AUDIT-BACKLOG.md#llm문구비용)

## 코스 사실과 게임 주소

장소 수·거리·예상 시간·난이도·테마와 코스의 게임 주소는 [코스 사실](src/entities/quest/course-facts.ts)이 [코스 정책](QUEST-COURSE-CANON.md#코스-정책)으로 계산한다. 코스 카드와 링크 미리보기가 이 함수를 쓰고, 참가자 AI 도구도 같은 함수의 값을 돌려줘 화면과 AI가 같은 숫자를 말한다. 게임 주소는 웹 주소 뒤에 `/runs/<코스>`를 붙인 것이다.

- 참가한 계정의 브라우저로 열면 코스 이름 바로 아래에 미션 제안이 나온다. 참가는 AI 도구가 했어도 같다.
- 게임 세션이 없는 브라우저(AI 앱 안의 브라우저 등)로 열면 코스 소개와 `참가하기`, 그 아래 `로그인하고 이어 하기`가 나온다. 로그인하면 같은 주소로 돌아와 제안을 보여 준다. `참가하기`를 누르면 새 익명 계정이 생겨 AI가 연결된 계정과 달라진다.

## 권한과 도구

2026-12-06 조정자가 정한 방향에 따라 [PRD LQ-02·LQ-07](PRD.md#첫-시험-범위)의 권한을 넓혔다. 참가자 리소스의 도구 다섯 개는 구현했다([도구](src/features/quest-mcp/server/course-tools.ts) · [조회](src/entities/quest/server/mcp-course-repository.ts) · [검사](verification/check_mcp_courses.py)). 운영 리소스는 아래 순서로 만든다. [기획안 3·4절](research/USER-LLM-QUEST-REVIEW.md#3-참가자-내-ai로-퀘스트-받기)

| 리소스 | 받는 토큰의 권한 | 도구 |
| --- | --- | --- |
| `<게임 주소>/mcp` | `quest:read`에 `quest:join`·`course:personal`을 0~2개 더한 것 | 읽기: `get_current_quest_brief`, `find_courses`, `get_course`, `check_plan`, `find_places`. 참가(`quest:join`): `join_course`. 개인 코스(`course:personal`): `create_personal_course` |
| `<게임 주소>/mcp/operator` | `cms:draft` 하나 | `list_places`, `list_place_features`, `list_action_templates`, `preview_draft`, `save_draft` |

- **조합.** 표 밖의 조합, 다른 리소스의 권한이 섞인 토큰은 거절한다(403). 승인 요청의 범위는 순서와 관계없이 받고 `quest:read quest:join` 순서로 저장한다. `join_course`는 모든 토큰의 도구 목록에 나오고, `quest:join`이 없는 토큰으로 부르면 도구가 돌기 전에 403과 `WWW-Authenticate: … scope="quest:read quest:join", error="insufficient_scope"`를 돌려준다. AI 앱은 그 범위로 다시 승인을 받는다.
- **읽기 도구가 돌려주는 것.** `find_courses`(지역 9곳·최대 분·난이도·제한 시간 없음·테마로 거름, 10개까지)와 `get_course`는 ID, 이름, 지역, 장소 수, 거리, 예상 시간, 난이도, 제한 시간 없음, 테마별 장소 수, 참가 여부, 게임 주소를 준다. 참가한 코스는 찾은 수·건너뛴 수·남은 수를 더하고, `get_course`는 게임의 코스 화면이 지금 보여 줄 미션의 장소와 제한 시간(분)을 쓰기 없이 읽어 준다. 참가하지 않은 코스의 장소 이름은 주지 않는다. 걸은 길이가 없는 코스(운영 화면에서 만든 코스)는 예상 시간이 없어 시간으로 거르면 빠진다.
- **`check_plan`.** 아직 시작하지 않은 코스는 코스 카드의 예상 시간을, 진행 중이면 남은 미션의 제한 시간 합(분)을 요청한 분과 비교해 `fits`와 사유(`OVER_TIME`, 다 마치면 `FINISHED`)를 준다. 제한 시간은 앞 장소에서 걷는 시간에 5분을 더한 값이라 그 합은 남은 시간의 위쪽 한계다. 제한 시간이 없는 코스가 진행 중이면 계산하지 않고 `UNTIMED_PARTWAY`를 준다. 남은 미션의 순서별 제한 시간은 웹 실행 역할이 슬롯 순서를 읽지 못해 주지 않는다.
- **참가.** `join_course`는 지금 참가 API의 함수로 공개 프로그램에 참가만 하고 미션을 발급하지 않는다. 같은 요청에는 같은 답을 준다. 미션 수락은 게임에서 한다. 제한 시간 안에 갈 수 있는지는 휴대폰의 위치로 확인하고, 좌표를 AI 대화로 보내지 않는다. [위치정보 정본](PRIVACY-CANON.md)
- **값.** 도구가 돌려주는 장소 수·거리·예상 시간·난이도·테마와 게임 주소는 [코스 사실](#코스-사실과-게임-주소)의 값이다. AI가 보낸 이름·숫자는 쓰지 않고 ID로만 받는다. 없는 ID나 규칙 위반은 `UNKNOWN_COURSE`·`UNKNOWN_PLACE`·`UNVERIFIED_FEATURE`·`RULE_FAILED`를 도구 실행 오류(`isError: true`)로 돌려주고 아무것도 쓰지 않는다.
- **운영 MCP.** 연결 승인은 인증 앱 추가 인증 뒤 30분 안에만 하고, 도구를 부를 때마다 현재 편집 역할을 확인한다. `save_draft`는 CMS와 같은 검사와 미리보기를 지난 초안만 저장하고 출처를 `assist-mcp`와 클라이언트 이름으로 남긴다. 게시·발급 중지·사진 판정·권한 변경 도구는 없다.
- **호출 상한.** 읽기 도구는 계정마다 1분에 20번이다. `check_plan`·`preview_draft`는 시간당 60번, `join_course`는 미션 수락과 같은 시간당 200번을 함께 쓴다.
- **사용자 결정 대기.** 실제 AI 앱에서의 시험(6단계), 운영자가 쓰는 AI 앱의 요금. 개인 코스(4단계)는 2026-12-06 사용자가 정했다. 아래 [개인 코스](#개인-코스).

## 개인 코스

2026-12-06 사용자 결정으로 만든다. 세부는 조정자가 정했다. [PRD LQ-02](PRD.md#첫-시험-범위)

- **만들기.** 참가자의 AI가 `find_places`(지역 없이 부르면 공개 장소가 있는 지역 목록, 지역을 주면 그 지역의 공개 장소 60곳까지와 현장 확인한 특징)로 장소를 고르고, `create_personal_course`에 장소 ID와 순서(`stops: [{ placeId, featureId? }]`), 선택한 시간 예산(`maxMinutes`, 15~240)을 보낸다. 권한 `course:personal`이 필요하다. 없으면 도구가 돌기 전에 403과 `scope="… course:personal"`이다.
- **서버가 다시 만든다.** 공개 상태이고 검수한 입구가 있는 장소만 받는다. 특징 ID는 그 장소에서 장소 관리자가 현장 확인한(`field_check`) 특징이어야 한다. 장소 사이 걷는 거리는 [코스 조합기](SOURCE-PIPELINE-CANON.md#코스-조합기)와 같은 시내 격자로 재고, 코스 시간은 조합기의 식(분당 63m, 장소마다 2분, 5분 단위)이다. 미션은 입구 표지 미션이고 제한 시간은 코스 등록과 같은 식(앞 장소에서 걷는 시간에 5분, 첫 장소는 500m, 10분 이상)으로 서버가 계산한다. AI가 보낸 거리·시간·이름은 쓰지 않는다. 그다음 CMS 게시와 같은 [미션 검사](src/entities/quest/server/course/mission-spec.ts)를 지난다.
- **한도.** 장소 3~12곳, 한 지역, 같은 장소 한 번, 버스 정류장은 절반까지, 걷는 거리 300~6,000m, 시간 예산을 주면 그 안. 계정마다 한국 날짜로 하루 3개.
- **답.** 없는 장소 ID는 `UNKNOWN_PLACE`와 `placeIds`, 확인하지 않은 특징은 `UNVERIFIED_FEATURE`와 `featureIds`, 규칙 위반은 `RULE_FAILED`와 `blockers`(코드 `TOO_FEW_PLACES`·`TOO_MANY_PLACES`·`SAME_PLACE`·`AREAS_DIFFER`·`TOO_MANY_STOPS`·`WALK_TOO_SHORT`·`WALK_TOO_LONG`·`OVER_TIME`·`MISSION_CHECK`, 이유 문장, 서버가 잰 값)를 모두 돌려준다. 하루 한도는 `DAILY_LIMIT`. 어느 것도 쓰지 않는다. 만들면 `{ outcome: "created", runId, name, places, meters, minutes, level, limitsMinutes, address }`이고, 같은 계획(장소·특징·시간 예산이 같음)을 다시 보내면 `{ outcome: "existing", runId, address }`로 같은 코스를 준다.
- **저장.** 참가자 한 사람만 참가한 비공개 프로그램(`open_join` 거짓)과 그 코스 판본 하나다. 이름은 `내 코스 · <첫 장소> 외 N곳`이다. `personal_courses`에 계정, 출처 `assist-mcp`, 클라이언트 이름, 요청 해시, 만든 시각을 남긴다. 미션 제안·수락·사진·판정은 다른 코스와 같다. 수락할 때 타이머가 시작된다.
- **순위·도장·겨루기.** 전체 순위는 공개 프로그램만 세므로 들어가지 않는다. 코스 순위는 본인만 본다. 동네 도장은 등록한 코스 이름으로 동네를 찾으므로 이름이 겹치지 않는 개인 코스는 받지 않는다. 겨루기는 같은 프로그램의 참가자끼리라 다른 사람이 들어올 수 없다.
- **계정을 닫으면** 그 계정의 `personal_courses` 행을 지우고 코스의 새 발급을 멈춘다. 미션 결과는 다른 기록처럼 누구의 것인지 알 수 없게 남는다.
- **화면 계약(product).** `GET /api/me/personal-courses`(로그인 필요)가 `{ courses: [{ runId, name, places, client, createdAt, paused }] }`를 최근 것부터 50개까지 준다. 내 기록의 코스 목록(`participantCourses`)은 행마다 `personal`(참/거짓)을 함께 준다. 개인 코스 표시와 순위 안내는 product가 만든다.

[개인 코스 검사](verification/check_mcp_personal.py)는 17개 코스를 등록한 일회용 앱에서 공식 형식의 MCP 요청으로 합성 계획 100개를 보내 규칙을 지킨 계획만 코스가 되는지 본다.

## 연결 화면과 내 기록

AI 앱이 승인을 요청하면 인가 서버가 같은 질의로 `/account/connect`를 연다. 화면은 돌아갈 주소의 호스트를 맨 위에, 앱 이름(앱이 등록할 때 밝힌 이름, 확인하지 않음)과 `허락하는 일`을 보여 주고 `연결하기`와 `거절`을 둔다. `허락하는 일`에서 `quest:read`(`진행 중인 미션, 누구나 참가하는 코스와 내 진행 읽기`)는 늘 포함하고, 앱이 청한 `quest:join`(`누구나 참가하는 코스에 참가`)과 `course:personal`(`공개 장소로 나만 보는 개인 코스 만들기`)은 켜진 스위치로 보여 참가자가 끌 수 있다. `연결하기`는 켜 둔 것만 `POST /api/oauth/consent`의 `scopes`로 보내고, 답에 있는 주소로 이동한다. 게임 세션이 없으면 닉네임 로그인과(설정한 경우) SNS 로그인을 보여 주고, 로그인하면 같은 질의로 돌아온다. 닉네임·SNS 로그인이 없는 익명 계정이면 `휴대폰 게임에서 닉네임을 먼저 등록한 뒤 연결하세요. 등록했으면 그 닉네임으로 로그인합니다.`와 로그인 양식을 보여 주고 `연결하기`는 두지 않는다. 익명 계정은 이 브라우저를 떠나면 다시 열 수 없어 AI 앱이 빈 기록에 묶이기 때문이다. 잘못된 요청은 모두 이 화면에 `연결 요청을 확인하지 못했습니다. AI 앱에서 다시 연결하세요.`로 보이고 돌아갈 주소로 보내지 않는다. MCP가 꺼져 있으면 404다. [화면](src/app/account/connect/page.tsx) · [권한 스위치](src/features/quest-mcp/ui/ConnectAnswer.tsx)

내 기록의 SNS 연동 아래 `AI 연결`은 MCP가 켜져 있을 때 나온다. 끊지 않은 연결마다 앱 이름, 허락한 일, 연결한 날과 `끊기`를 보여 준다. `끊기`는 `DELETE /api/me/ai-connections?id=`로 그 연결의 토큰을 모두 멈춘다. 연결이 없으면 `연결한 AI 앱이 없습니다.` [목록](src/features/quest-mcp/ui/AiConnections.tsx) · [검사](verification/check_ai_connect_screen.py)

### 연결 안내

`AI 연결` 맨 아래 `Claude·ChatGPT에 연결하는 방법`이 `/account/ai`를 연다. 로그인 없이 열리고 검색에는 내놓지 않는다. 화면은 MCP 리소스 주소(`mcpConfig().resource`, 운영에서는 `https://locationquest-self.vercel.app/mcp`)와 `주소 복사`, 닉네임을 등록한 계정이어야 한다는 것, 대화는 참가자의 AI 요금제로 처리되고 서버는 AI를 부르지 않는다는 것, Claude와 ChatGPT에 붙이는 순서와 요금제 조건, 허락하는 일 세 가지(연결 화면과 같은 문구), 게임에서만 하는 일, 끊는 법을 보여 준다. 단계 이름은 각 회사의 공식 문서를 따르고, 바뀌면 [참가자 AI 연결 안내](AI-CONNECT-GUIDE.md)의 출처를 다시 읽어 화면과 문서를 함께 고친다. MCP가 꺼져 있으면 `내 기록`에 `AI 연결`이 없고 `/account/ai`는 주소 없이 `AI 연결은 준비 중입니다.`다. 요청마다 설정을 읽어 MCP를 켜면 다시 빌드하지 않아도 바로 보인다. [안내 화면](src/app/account/ai/page.tsx) · [검사](verification/check_ai_guide.py)

## 인가 서버

2026-12-06 조정자 결정이다. 참가자 AI의 MCP 접근은 외부 인증 서비스 없이 게임 계정 DB에 둔 OAuth 인가 서버가 승인한다. [기획안 8절](research/USER-LLM-QUEST-REVIEW.md#8-사용자가-정할-것) 인가 서버의 출처는 게임 주소다. 운영에서는 `LOCATIONQUEST_MCP=on`일 때만 열리고, 꺼져 있으면 아래 주소가 모두 404다. 로컬 시험은 `LOCATIONQUEST_MCP_ORIGIN`에 루프백 주소를 준다. [MCP HTTP 인가](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)

| 주소 | 하는 일 |
| --- | --- |
| `/.well-known/oauth-protected-resource/mcp` | 보호 리소스(`<게임 주소>/mcp`), 인가 서버, 권한 `quest:read`·`quest:join` (RFC 9728) |
| `/.well-known/oauth-authorization-server` | 인가 서버 발견 문서. 승인 코드와 PKCE S256, 비밀 없는 공개 클라이언트, 갱신 토큰, 권한 `quest:read`·`quest:join` (RFC 8414) |
| `POST /api/oauth/register` | AI 호스트가 클라이언트를 등록한다. 돌아갈 주소는 HTTPS 또는 이 컴퓨터의 루프백 HTTP만, 다섯 개까지, 조각(`#`) 없이 정확히 받는다 (RFC 7591) |
| `GET /api/oauth/authorize` | 클라이언트와 돌아갈 주소를 모르면 400이다. 그 밖의 잘못은 돌아갈 주소로 OAuth 오류를 보낸다. 맞으면 같은 질의로 게임의 연결 화면 `/account/connect`로 보낸다 |
| `GET·POST /api/oauth/consent` | 연결 화면이 클라이언트 이름, 돌아갈 주소의 호스트, 권한을 읽고, 참가자의 연결·거절을 보낸다. 게임 로그인이 필요하고 POST는 같은 출처만 받는다 |
| `POST /api/oauth/token` | 승인 코드 + PKCE 검증 값, 또는 갱신 토큰으로 토큰을 준다 |
| `POST /api/oauth/revoke` | 호스트가 토큰을 거둔다. 그 연결의 토큰이 모두 멈춘다 (RFC 7009) |
| `GET·DELETE /api/me/ai-connections` | 참가자가 내 기록에서 연결한 AI를 보고 끊는다 |

- **저장.** 토큰과 승인 코드는 SHA-256만 DB에 둔다. 웹 실행 역할은 토큰·코드 표를 읽지 못하고 정해진 함수로만 발급·확인·철회한다. 연결(`mcp_grants`)은 계정, 클라이언트, 리소스, 권한, 만든 시각, 끊은 시각이다.
- **수명.** 승인 코드는 10분에 한 번, 접근 토큰은 1시간, 갱신 토큰은 30일이고 쓸 때마다 새것으로 바뀐다. 이미 쓴 코드나 갱신 토큰이 다시 오면 그 연결을 끊는다. 다른 사람이 먼저 썼을 수 있어서다. [OAuth 2.0 보안 모범 사례](https://www.rfc-editor.org/rfc/rfc9700#section-4.14.2)
- **승인.** 같은 계정이 같은 클라이언트를 다시 승인하면 앞 연결을 끊고 새로 만든다. 닫은 계정의 토큰은 바로 멈춘다.
- **확인.** MCP 요청마다 토큰의 리소스·만료·연결·계정을 DB에서 확인한다. 저장해 둔 결과를 쓰지 않으므로 철회와 끊기는 다음 요청부터 적용된다. 읽기 도구는 [권한과 도구](#권한과-도구)의 조합을 따른다. 지금 구현은 권한이 정확히 `quest:read`인 토큰만 받고, 조합은 코스 읽기 도구와 함께 넓힌다.
- **호출 상한.** 도구 호출은 계정마다 1분에 20번이고, `check_plan`은 시간당 60번, `join_course`는 미션 수락과 같은 시간당 200번을 함께 센다. 서버 프로세스가 여럿이어도 DB의 같은 칸에서 센다. 클라이언트 등록과 토큰 요청은 통신망마다 한 시간에 30번, 600번이다.
- **연결 화면.** [연결 화면](#연결-화면과-내-기록) `/account/connect`는 질의를 그대로 `GET /api/oauth/consent?<질의>`에 보내 `{ client, redirectHost, scopes }`를 받아 보여 주고, 연결·거절을 `POST /api/oauth/consent`에 `{ query: "<질의>", allow: true|false }`로 보낸 뒤 돌려받은 `redirect`로 이동한다. 돌아갈 주소의 호스트를 크게 보여 준다. 로그인하지 않았으면 401이다.

[MCP 검사](verification/check_mcp_lab.py)는 일회용 앱에서 발견 문서, 등록 주소 검사, 승인·거절, PKCE와 코드 재사용, 갱신 회전과 재사용, 호스트 철회와 게임에서 끊기, 만료·닫은 계정·추가 권한, 헤더 밖 토큰과 게임 API 재사용, 공식 SDK 조회, 호출 상한, 해시만 저장과 로그 미노출, 게임 DB 쓰기 0건을 확인한다.

### 기술 검토 반영 (2026-12-06)

사용자 지시로 MCP 연동을 따로 기술 검토했다(기준: MCP 2026-07-28 인가·Streamable HTTP·보안 모범 사례, Claude·ChatGPT 공식 문서). 해시만 저장, PKCE S256, `resource` 묶기, 돌아갈 주소 정확 비교, 갱신 회전, 토큰 전달 없음, 상태 없는 JSON 전송, 401과 `WWW-Authenticate`는 맞다고 확인받았다. 고친 것:

- **동의 전 되돌려 보내지 않는다(H1).** `/api/oauth/authorize`는 늘 같은 질의로 연결 화면에 보낸다. 모르는 클라이언트·주소를 포함한 모든 잘못은 연결 화면에 보이고(`GET /api/oauth/consent`가 400 `{ code }`), 요청이 적은 주소로는 보내지 않는다. 참가자가 연결하거나 거절한 뒤에만 그 앱의 주소로 간다.
- **연결 화면(H1).** 돌아갈 호스트를 맨 위에 쓰고 앱 이름은 `앱이 밝힌 이름, 확인하지 않음`으로 보인다. `claude.ai`·`chatgpt.com`이 아니면 경고를, 이 컴퓨터 주소면 그 사실을 보인다. `GET /api/oauth/consent`가 `{ client, clientVerified: false, redirectHost, knownHost, loopback, scopes }`를 준다.
- **등록(H1·H2·L3).** Claude·Anthropic·ChatGPT·OpenAI·LocationQuest로 보이는 이름은 돌아갈 주소가 모두 그 제품의 호스트일 때만 받는다(LocationQuest는 받지 않는다). 방향을 바꾸는 제어 문자(U+202A~202E, U+2066~2069 등)도 거절한다. 같은 이름과 주소 묶음은 먼저 등록한 클라이언트를 돌려준다. 다른 인증 방식을 청하면 `none`으로 답한다.
- **호출 상한(H2·L2).** 토큰 요청은 클라이언트마다 시간당 120번(클라이언트 ID가 없으면 통신망), 등록은 통신망마다 시간당 300번이다. AI 앱들은 같은 나가는 주소를 함께 쓴다. MCP 경로의 401은 통신망마다 시간당 300번까지 센다. 넘으면 429와 `Retry-After`, 인가 서버 경로는 `{ error: "temporarily_unavailable" }`이다.
- **동시 갱신(M1).** 바로 앞에 쓴 갱신 토큰이 60초 안에 한 번 더 오면 연결을 끊지 않고 새 쌍을 준다. 더 새 갱신 토큰을 쓴 뒤 옛 토큰이 오면 그 연결을 끊는다. [마이그레이션 049](db/migrations/049_mcp_review_fixes.sql)
- **`iss`(M3).** 인가 응답은 코드든 `access_denied`든 `iss`(게임 주소)를 붙인다. 발견 문서에 `authorization_response_iss_parameter_supported: true`.
- **이 컴퓨터 주소의 포트(M5).** 등록한 `http://127.0.0.1`·`localhost`·`[::1]` 주소는 포트만 달라도 같은 주소로 본다. 경로와 질의는 같아야 한다.
- **돌아올 주소(M6).** 로그인 뒤 `/account/connect?<질의>`로 돌아온다(1,800자까지).
- **내 기록의 AI 연결(M7).** 끝나지 않았고 유효한 토큰이 남은 연결만 보인다. 30일 쓰지 않으면 갱신 토큰이 끝나 목록에서 빠진다. 20개씩 `?before=<마지막 createdAt>`으로 이어 읽고, `DELETE /api/me/ai-connections?all=1`이 모두 끊는다. 같은 계정이 같은 앱을 다시 승인하면 앞 연결이 끝난다.
- **권한(L1·M2).** 이 리소스가 주지 않는 권한이 섞인 토큰은 401 `invalid_token`이다. 도구마다 필요한 권한이 토큰에 모두 있는지 SDK보다 먼저 이름으로 보고, 모자라면 403과 그 도구가 필요한 권한 전체(`scope="quest:read quest:join"`)를 준다. 도구는 목록에 늘 보인다. 승인 요청은 `quest:read quest:join`을 함께 청하고, 연결 화면이 참가를 끈 채 보내면(`POST /api/oauth/consent`의 `scopes`) `quest:read`만 승인한다. 도구마다 ChatGPT용 `_meta.securitySchemes`를 단다.
- **도구 답(S3).** 거절은 `isError`와 `structuredContent { code, rejected, … }`, 다음에 할 일 한 줄이다(예: `find_courses가 돌려준 courseId만 쓰세요.`). 설명도 그렇게 적는다.
- **발견 문서(L8).** 보호 리소스 문서를 `/.well-known/oauth-protected-resource`에도 둔다. MCP 주소는 정확히 `<게임 주소>/mcp`이다(끝 `/` 없음).
- **저장하지 않는 값(L9).** ChatGPT가 보내는 `_meta["openai/userLocation"]` 같은 위치 값은 읽지도 저장하지도 않는다.

남은 것: 클라이언트 ID 메타데이터 문서(CIMD, M4)와 그 SSRF 막기, 도구의 `outputSchema`와 오류 기록(L5), 2026-07-28 형식 요청과 이전 형식 대체 시험(L11), `check_plan` 결과에 계정에 묶은 HMAC 계획 서명, ChatGPT의 `_meta["mcp/www_authenticate"]` 도전, 운영 MCP(S5)의 H3 조건(12시간 절대 수명, 알려진 호스트나 CIMD만, 호출마다 역할·계정·인증 앱 등록 확인, `save_draft`마다 연결·클라이언트 기록과 저장 직전 재검사). 운영 주소에서 MCP(`LOCATIONQUEST_MCP=on`)를 켜는 일은 사용자 결정이고, H1·H2·M1·M6를 고치기 전에는 켜지 않는다(C1). 시험은 Claude Code CLI의 이 컴퓨터 주소나 로컬 DB에 붙인 터널로 한다.

## 운영 후보 검사

실제 HTTPS 게임 주소를 지정해 `node scripts/check-mcp-deployment.mjs <게임 주소>`를 실행한다. 인가 서버가 게임 주소와 다르면 두 번째 인수로 준다. 승인 전 도구 응답의 401 안내, 대상 리소스와 권한, 인가 서버 발견 문서, PKCE S256, 클라이언트 등록 방식, 토큰 철회 주소를 검사한다. `LOCATIONQUEST_MCP=on`으로 켠 배포에서 이 검사가 통과한 뒤 AI 호스트에 주소를 알린다. 허용한 동일 인가 서버 출처에 있는 주소만 사용한다. [MCP HTTP 인가](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization) · [ChatGPT 플러그인 인가](https://developers.openai.com/plugins/build/auth)

인가 서버가 발급한 읽기 전용 시험 토큰을 서버 전용 `LOCATIONQUEST_MCP_QA_BEARER`로 주입하면 SDK 초기화·도구 목록·응답 범위를 추가 확인한다. 응답에는 상태 또는 미션의 공개 장소·지시·촬영점만 포함된다. 비교할 때 운영자가 승인한 시험 계정만 사용한다. 이 검사는 토큰·인가 코드·응답 본문을 출력하지 않는다.

실제 AI 호스트의 사용자 승인과 해제, 청구는 호스트 안에서 각각 확인한다. 연결을 해제하고 같은 토큰이 거절되는지 재확인한다. 운영 청구 결과와 게임 서버 비용은 별도로 기록한다.

ChatGPT 계정에 로그인된 Codex에서 별도 모델 API 키 없이 로컬의 합성 미션을 MCP로 한 번 읽었다. MCP 조회용 임시 토큰은 모델 키와 별개다. 호출 전후 게임 DB 쓰기는 0건이었고, 임시 토큰도 실행 출력에 남지 않았다. Codex는 입력 38,185토큰, 그중 캐시 입력 32,768토큰, 출력 162토큰을 보고했다. 이 수치는 실행 사용량이며 실제 청구 기록은 별도다. [Codex MCP 안내](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)
