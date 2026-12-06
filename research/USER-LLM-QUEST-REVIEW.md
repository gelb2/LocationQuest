# 참가자·운영자의 AI로 퀘스트를 받고 만드는 구조: 사례 조사와 구현 계획

[기록](../CANONICAL.md#문서-등급) · [LocationQuest PRD LQ-02·LQ-07](../PRD.md#첫-시험-범위) · [참가자 AI 연구](../USER-LLM-CANON.md) · [퀘스트 생성 기획안](QUEST-GENERATION-REVIEW.md) · [퀘스트 발급](../QUEST-SYSTEM-CANON.md) · [코스 정책](../QUEST-COURSE-CANON.md#코스-정책) · [LLM 키 관리](../LLM-SECRET-CANON.md) · [운영 CMS](../OPERATOR-SECURITY-CANON.md)

참가자와 운영자가 자기 AI 호스트(ChatGPT, Claude 같은 앱)를 LocationQuest MCP에 연결하면, AI는 서버 도구가 돌려준 공개 장소·코스·규칙 값 안에서만 조합을 고르고, 서버가 정본 규칙으로 다시 계산해 통과한 것만 참가·초안으로 저장한다. 제한 시간이 시작되는 미션 수락, 사진 제출, 게시는 지금처럼 게임과 운영 화면에서만 한다. 모델 사용료는 각자의 AI 호스트 요금제나 키에서 나가고 LocationQuest 서버는 LLM을 부르지 않는다. 그래서 [퀘스트 생성 기획안](QUEST-GENERATION-REVIEW.md#10-사용자가-정할-것)의 결정 5(LLM 사용 여부와 공급자·월 호출 상한)는 "서버 LLM 없음, MCP 도구 호출 상한만 둔다"로 답할 수 있다.

이 문서는 기획안이다. [7절](#7-제안하는-prd정본-문구)의 문구는 2026-12-06 조정자 지시로 PRD LQ-02·LQ-07과 [참가자 AI 정본](../USER-LLM-CANON.md#권한과-도구)에 넣었다. [8절](#8-사용자가-정할-것)의 1번은 정해졌고 2~4번은 사용자 결정 대기다. [9절](#9-담당별-개발-방향)의 product 과제 P1~P4는 개인 코스 표시(4단계)를 빼고 끝냈고, 휴대폰에서 AI 대화부터 수락까지 하는 P5는 실제 AI 앱 시험(6단계)이 정해진 뒤 한다.

## 1. 출발점

**만들려는 구조.** 사용자의 AI를 MCP로 앱에 연결해, AI가 대화로 생성·설계를 안내하고 앱 서버가 결과를 검사해 반영한다. AI 없이 같은 것을 직접 만드는 길도 그대로 둔다. LocationQuest에서는 참가자가 퀘스트를 받는 일과 운영자가 코스·퀘스트를 만드는 일에 이 구조를 쓴다.

**이미 있는 것.** 읽기 전용 MCP가 구현·검증돼 있다(2026-12-04). [참가자 AI 정본](../USER-LLM-CANON.md#읽기-전용-mcp-실험) · [전수진단 후속 기록](../AUDIT-FOLLOWUP.md#보호된-mcp-시험)

| 항목 | 확인한 범위 |
| --- | --- |
| 도구 | `get_current_quest_brief` 하나. 연결한 본인의 진행 중 미션에서 공개 지시와 촬영 지점만 돌려준다. 인수로 사용자 ID·사진·위치·인증 값을 받지 않는다. |
| 권한 | 범위 `quest:read` 하나. 읽기와 다른 권한을 함께 담은 토큰은 403. 발급자와 외부 사용자 식별자가 참가자 DB에 등록된 연결만 받는다. |
| 거절 시험 | 다른 발급자의 같은 식별자, 연결하지 않은 내부 UUID, 연결 삭제 뒤의 유효 토큰, 만료·철회, 승인 코드 재사용, 다른 대상·범위를 거절했다. 로그인 연결을 바꾼 뒤 이전 쿠키와 중복 승인 응답도 막았다. [과제 104~106](../AUDIT-BACKLOG.md) · [A0975~A0979](../AUDIT-EXPANSION.md) |
| 실제 호스트 | ChatGPT 계정으로 로그인한 Codex CLI가 모델 API 키 없이 합성 미션을 한 번 읽었다. 호출 전후 게임 DB 쓰기 0건. 입력 38,185토큰(캐시 32,768), 출력 162토큰. 청구 내역은 확인하지 않았다. |
| 한도·장애 | 계정당 분당 20회(한 프로세스 값). 인가 서버가 멈추면 MCP는 503이고 게임 화면은 그대로 동작했다. |
| 남은 것 | 운영 인가 서버, 공개 HTTPS MCP 주소, 브라우저 AI 호스트에서의 실제 승인·철회와 청구 확인. |

**퀘스트 생성 기획안.** 장소 특징 표와 행동 양식을 규칙 조합기로 맞춰 미션 후보를 만들고, LLM은 쓰더라도 문구 변형과 운영자 요청 해석에만 둔다. 사용자 결정 6개가 남아 있다. [기획안](QUEST-GENERATION-REVIEW.md)

이 문서는 위 구현을 그대로 1단계로 두고 **읽기 전용 → 참가자 받기 → 운영자 작성** 순서로 넓힌다.

## 2. 비슷한 사례

2026-12-05에 공개 문서만 읽었다. 가입·로그인은 하지 않았다. 날짜는 문서에 적힌 날짜다.

| 사례 | 권한 위임 | AI 제안의 검증 | 비용 부담 | 남용·환각 차단 |
| --- | --- | --- | --- | --- |
| [MCP 권한 명세](https://modelcontextprotocol.io/specification/latest/basic/authorization)(2026-07-28판) | OAuth 2.1과 PKCE. 서버는 보호 리소스 메타데이터(RFC 9728)로 인가 서버를 알리고, 클라이언트는 `resource`로 대상 서버를 지정한다. 클라이언트 등록은 Client ID Metadata Document를 권하고 동적 등록은 하위 호환으로 남긴다. 처음에는 최소 범위를 주고, 더 필요한 동작에서 403 `insufficient_scope`와 필요한 `scope`를 돌려 단계적으로 늘린다. | 명세 범위 밖. 서버가 각 요청의 토큰과 권한을 검사한다. | — | 서버는 자기 앞으로 발급된 토큰만 받고 다른 토큰을 받거나 넘기지 않는다. [보안 사례](https://modelcontextprotocol.io/specification/2025-11-25/basic/security_best_practices)는 범위를 잘게 나누고 `*`·`all` 같은 범위를 금한다. |
| [MCP 도구 명세](https://modelcontextprotocol.io/specification/latest/server/tools)(2026-07-28판) | 도구 목록은 요청의 권한에 따라 달라도 된다. 승인한 범위가 허락하는 도구만 보여 줄 수 있다. | 서버는 모든 입력을 검사하고 접근을 통제하며 결과를 정리해야 한다(MUST). 입력 오류와 업무 규칙 위반은 `isError: true`인 도구 실행 오류로 돌려 모델이 고쳐 다시 부르게 한다. 여러 번의 호출을 잇는 값(예: 장바구니 ID)은 매번 권한을 다시 확인하고 수명을 정한다. | — | 서버는 호출 상한을 둬야 한다(MUST). 사람이 도구 호출을 거절할 수 있어야 하고(SHOULD), 클라이언트는 신뢰하지 않는 서버의 도구 표시를 믿지 않는다. |
| [MCP sampling](https://modelcontextprotocol.io/specification/2026-07-28/client/sampling) | 서버가 클라이언트의 모델에 생성을 요청해 서버 키 없이 LLM을 쓴다. | 사람이 요청과 응답을 보고 거절할 수 있게 하라고 권한다. | 클라이언트 쪽 모델 | 2026-07-28판에서 폐지 예정이 됐다(SEP-2577). 새 구현은 쓰지 말고 LLM 공급자 API를 직접 쓰라고 한다. |
| [MCP elicitation](https://modelcontextprotocol.io/specification/2025-11-25/client/elicitation)(2025-11-25판) | 서버가 사용자에게 정해진 형식의 입력을 직접 묻는다. 비밀번호·키·결제 정보는 폼으로 묻지 않고 URL 방식으로 브라우저에서 받는다. | 응답을 JSON 스키마로 검사할 수 있다. | — | 이동할 주소의 도메인을 보여 주고 동의를 받는다. |
| [ChatGPT 앱·Apps SDK](https://openai.com/index/introducing-apps-in-chatgpt/)(2025-10-06 발표, MCP 기반) | ChatGPT가 PKCE 승인 코드 흐름을 쓰고 CIMD를 우선, 동적 등록도 받는다. 도구마다 필요한 범위를 적어 동의 화면에 보인다. 토큰의 대상(`aud`/`resource`)·서명·발급자·만료를 서버가 확인한다. [인증](https://developers.openai.com/apps-sdk/build/auth) | "모든 도구 입력을 믿지 말라", 권한 확인과 파라미터 검증을 서버에서 하라고 한다. 도구에 `readOnlyHint`·`destructiveHint`·`openWorldHint`를 정확히 붙이고, 결과가 큰 쓰기는 확인을 받으라고 한다. [MCP 서버](https://developers.openai.com/apps-sdk/build/mcp-server) | 문서는 모델 사용료를 다루지 않는다. 비싼 동작에 호출 상한을 두라고 한다. | 표시가 실제 동작과 다르면 심사에서 거절된다는 개발자 보고가 있다(공식 문서가 아닌 [커뮤니티 글](https://community.openai.com/t/clarification-needed-on-rejection-feedback-tool-annotations-and-developer-name-mismatch/1379402)). |
| [Sign in with ChatGPT로 요금제 쓰기](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites)(도움말, 2026-12-05 기준 며칠 전 갱신) | 로그인 허락과 요금제 사용 허락이 따로다. 연결은 설정에서 끊는다. | — | Go·Plus·Pro·Business 사용자의 요청이 기존 요금제 한도에서 나간다. 앱은 자기 요금을 따로 받을 수 있다. | 사용자가 앱마다 주간 상한을 정한다. 상한에 닿으면 멈추고 다른 유료 경로로 넘어가지 않는다. 연결을 끊어도 이미 쓴 사용량은 되돌리지 않는다. |
| [Claude 사용자 지정 커넥터](https://claude.com/docs/connectors/custom/remote-mcp) | 원격 MCP 주소를 넣어 추가한다. Free(1개)부터 Enterprise까지. OAuth는 CIMD를 권하고 동적 등록·자체 클라이언트도 된다. Anthropic 인프라에서 443 포트로 접속한다. | 사용자가 도구 승인 요청을 보고, 도구별로 막을 수 있다. | 사용자가 자기 요금제의 Claude 대화에서 쓴다. 문서에 커넥터 요금은 없다. | 직접 추가한 커넥터는 검증되지 않은 서비스로 표시한다. 요청 범위를 확인하고 프롬프트 주입에 주의하라고 안내한다. |
| [AllTrails in ChatGPT](https://www.alltrails.com/press/introducing-alltrails-in-chatgpt)(2025-11-20) | ChatGPT 대화에서 "AllTrails"로 부른다. Free·Go·Plus·Pro. | AI가 확인된 길 50만 개 넘는 목록에서 찾아 상세·사진·평점을 보여 준다. 탐색과 길 안내는 AllTrails 앱에서 하라고 한다. | — | AI가 만든 경로를 그대로 믿은 등산객이 구조된 사례와 전문가 우려가 보도됐다([InsideHook, 2025-06-20](https://www.insidehook.com/?p=952084)). |
| [Roblox Studio MCP](https://create.roblox.com/docs/studio/mcp) · [외부 모델 공지](https://devforum.roblox.com/t/studio-mcp-server-updates-and-external-llm-support-for-assistant/4415631)(2026-02-21, 25 갱신) | Studio가 로컬 MCP 서버가 되어 Claude Code·Cursor 같은 클라이언트와 연결한다. Assistant는 사용자가 넣은 Anthropic·OpenAI·Gemini API 키로 외부 모델을 쓴다. | `save_place`는 저장만 하고 공개하지 않는다. 공개는 사람이 한다. | 키를 넣은 사용자(공지에 청구 조건은 없음) | "신뢰하는 클라이언트만 연결하라"고 안내한다. |
| [Halberd 서사 계획기](https://cs.uky.edu/~sgware/reading/papers/senanayake2026narrative.pdf)(AIIDE 2026) | — | 기호 계획기가 세계의 규칙을 지키고, LLM은 그 안에서 어떤 행동이 그럴듯한지만 고른다. LLM이 없는 사물·행동을 지어내는 문제를 규칙 모델로 막는다. | — | 계획기만 쓸 때보다 탐색 노드는 적고 시간은 더 걸렸다. 사람 평가에서 행동이 말이 된다는 평은 적었고 전체 선호에는 유의한 차이가 없었다. |

사례에서 가져올 원칙:

- **권한**은 MCP 표준 OAuth로 받고, 범위를 동작별로 나눠 필요할 때 늘린다. 모델 키·AI 계정 토큰은 받지 않는다(지금 정본과 같다).
- **AI는 서버가 가진 실제 목록에서 고른다.** 이름이나 숫자를 지어 보내도 서버는 ID로만 받고 다시 계산한다(AllTrails, Halberd).
- **되돌리기 어려운 동작은 사람의 화면에서 한다.** 시간이 시작되는 수락과 게시는 MCP 도구로 만들지 않는다(Roblox의 저장과 공개 분리).
- **쓰기 도구는 표시와 확인을 갖춘다.** 표시는 호스트의 확인 창을 돕지만 서버 검사를 대신하지 않는다(Apps SDK).
- **sampling은 쓰지 않는다.** 폐지 예정이고, 서버가 모델을 부르는 구조는 이 계획에 필요 없다.
- **비용**은 모델이 사용자 쪽, 서버 운영과 인가는 LocationQuest 쪽이다. 서버는 도구 호출 상한만 둔다.

## 3. 참가자: 내 AI로 퀘스트 받기

참가자가 AI 호스트에 "오늘 경안동 근처에서 1시간, 강가 산책"이라고 말하면, AI가 MCP로 코스·조건을 읽어 조합을 제안하고 서버가 규칙으로 검사한 뒤 게임 주소를 돌려준다. 미션 수락은 게임에서 한다.

1. 참가자가 AI 호스트에 LocationQuest MCP 주소를 추가하고, LocationQuest 로그인 화면에서 읽기 권한(`quest:read`)을 승인한다.
2. AI가 `find_courses`로 지역·시간·테마에 맞는 공개 코스를 읽고 두세 개를 제안한다. 서버가 돌려준 장소 수·거리·예상 시간·난이도를 그대로 말한다.
3. 참가자가 고르면 AI가 `check_plan`으로 남은 장소와 예상 시간을 서버에 다시 계산받는다. 쓰기는 없다.
4. 아직 참가하지 않은 코스면 `join_course`로 참가한다. 이 도구는 참가 권한(`quest:join`)이 필요하므로 처음 한 번 403과 함께 권한 추가 승인을 받는다. 미션은 발급하지 않는다.
5. AI가 돌려준 게임 주소를 열면 코스 화면의 미션 제안이 보인다. 참가자는 장소 가까이에서 `미션 수락`을 누르고, 그때 서버가 시작·마감을 고정한다.
6. 진행 중에는 기존 `get_current_quest_brief`로 지시를 다시 읽는다.

**수락을 MCP에 두지 않는 이유.** 제한 시간 안에 도착할 수 있는지는 휴대폰 브라우저의 위치로 확인한다. AI 호스트는 휴대폰 위치를 모르고, 좌표를 AI 대화로 보내면 [위치정보 정본](../PRIVACY-CANON.md)의 "좌표는 저장하지 않는다"와 첫 카메라 전 동의 절차를 우회한다. 그래서 MCP는 지역 이름만 받고 타이머를 시작하지 않는다.

| 도구 | 읽기·쓰기 | 입력 | 돌려주는 것 |
| --- | --- | --- | --- |
| `get_current_quest_brief` | 읽기(있음) | 없음 | 진행 중 미션의 장소·지시·촬영 지점 |
| `find_courses` | 읽기 | 지역 이름(동네 9곳·동 이름), 최대 분, 난이도, 제한 시간 없음 여부, 테마(물가·공원·다리·문화유산·도서관) | 누구나 참가하는 코스 10개까지: ID, 이름, 장소 수, 거리, 예상 시간, 난이도, 테마별 장소 수, 참가·완주 여부 |
| `get_course` | 읽기 | 코스 ID | 위 값, 본인이 찾은 장소와 남은 수, 지금 받을 미션의 장소 이름(게임 화면에도 수락 전에 보이는 것), 게임 주소 |
| `check_plan` | 읽기(계산만) | 코스 ID, 최대 분 | 통과 여부, 서버가 잰 남은 걷기·예상 시간, 각 미션의 제한 시간, 실패 사유 |
| `join_course` | 쓰기 `quest:join` | 코스 ID | 참가 결과(같은 요청은 같은 답), 게임 주소 |
| `create_personal_course` | 쓰기 `course:personal`(4단계, 결정 뒤) | `check_plan`이 돌려준 계획 서명 | 본인만 보는 코스 ID와 게임 주소. 계획 서명은 30분 동안만 쓰고 계정에 묶는다. |

참가하지 않은 코스의 장소 이름은 돌려주지 않는다. 코스 소개 화면에도 없는 정보라 화면과 AI가 같은 것만 보게 한다.

## 4. 운영자: 내 AI로 코스·퀘스트 초안 만들기

편집자가 AI 호스트에 운영 MCP를 연결하고 "노을 무렵 강가 다리 위주 40분 코스"를 요청하면, AI가 장소 특징과 행동 양식을 읽어 미션 명세를 짜고, 서버가 CMS와 같은 검사·미리보기를 돌려 통과한 명세만 초안으로 저장한다. 게시는 CMS 화면에서만 한다.

1. 편집자가 운영 MCP 주소(`/mcp/operator`, 참가자 MCP와 분리)를 추가하고 `cms:draft` 범위를 승인한다. 서버는 그 계정에 퀘스트 편집 역할이 지금 있는지 매 요청 확인한다.
2. AI가 `list_places`, `list_place_features`, `list_action_templates`로 후보를 읽는다.
3. AI가 장소·양식·대상 특징의 순서를 정해 `preview_draft`로 보낸다. 서버는 문구를 양식에서 만들고 걷는 시간·제한 시간을 계산해 미리보기와 해시를 돌려준다. 쓰기는 없다.
4. 통과한 명세를 `save_draft`로 저장한다. 출처는 `assist-mcp`, 접속한 클라이언트 이름과 함께 남는다. 돌려주는 것은 CMS 초안 주소다.
5. 편집자가 CMS 초안 화면에서 미리보기 해시와 쓴 특징·확인 상태를 보고, 게시자가 지금의 추가 인증 절차로 게시한다.

운영 CMS는 인증 앱 코드로 추가 인증한 뒤 30분 동안만 운영 요청을 받는데, MCP 토큰은 그 확인을 담지 못한다. 그래서 MCP 범위는 초안 저장까지이고 게시·발급 중지·사진 판정·권한 변경 도구는 만들지 않는다. [운영 CMS](../OPERATOR-SECURITY-CANON.md)

| 도구 | 읽기·쓰기 | 입력 | 돌려주는 것 |
| --- | --- | --- | --- |
| `list_places` | 읽기 | 지역, 장소 종류 | 공개 장소 ID·이름·종류·확인된 특징 수 |
| `list_place_features` | 읽기 | 장소 ID 목록 | 특징 종류·값·출처(자료 이름, 원본 번호, SHA-256 앞자리)·확인 상태 |
| `list_action_templates` | 읽기 | 없음 | 양식 판본·필요한 특징·문구 틀·판정 방법·난이도 |
| `preview_draft` | 읽기(계산만) | 지역, 순서대로 [장소 ID, 양식 ID, 특징 ID] | 서버가 만든 문구, 걷는 시간·제한 시간, 실패 사유, 미리보기 해시 |
| `save_draft` | 쓰기 `cms:draft` | 명세와 미리보기 해시 | 초안 ID와 CMS 주소. 게시하지 않는다. |

CMS의 [초안 만들기·편집 화면](../src/features/manage-quests/ui/DraftEditor.tsx)과 MCP는 같은 미션 명세를 만들고 같은 검사기와 미리보기를 지난다. AI 없이 직접 만드는 길이 그대로 기본이다. [기획안 7절](QUEST-GENERATION-REVIEW.md#7-직접-설계와-llm-보조-설계를-함께-두는-방식)

## 5. 서버 검사와 잘못된 답

**통과해야 하는 검사.** 참가자·운영자 도구 모두 같은 검사기를 쓴다.

1. **실제 장소만.** 장소·입구·미션 정의는 ID로만 받는다. 공개 판본, 검수한 입구, 발급할 수 있는 정의가 아니면 거절한다. 장소 이름 문자열로 찾지 않는다.
2. **확인한 특징만.** 테마와 대상은 장소 특징 표에서 확인 상태가 `확인`인 값만 쓴다. 특징 표가 생기기 전에는 장소 종류만 테마로 쓴다. [기획안 5절](QUEST-GENERATION-REVIEW.md#5-규칙으로-만드는-방법)
3. **거리와 시간은 서버가 잰다.** 도로면 걷는 길, 분당 63m. 제한 시간은 앞 장소에서 걷는 시간에 5분을 더해 분 단위로 올리고 10분보다 짧게 두지 않는다. 첫 장소는 500m로 센다. 예상 시간은 걷는 시간에 장소마다 2분, 5분 단위. 난이도는 45분·90분 경계. 제한 시간 없음은 정한 산길 코스만. AI가 보낸 숫자는 쓰지 않는다. [코스 정책](../QUEST-COURSE-CANON.md#코스-정책)
4. **코스 규칙.** 광주시 안, 뺄 시설(학교·어린이집 등) 제외, 정류장은 절반까지, 같은 장소 한 번, 같은 프로그램의 참여 이력으로 중복 차단, 실패한 미션은 다시 내지 않음.
5. **권한과 소유.** 토큰의 발급자·대상·만료·범위와 등록한 외부 계정 연결을 매 요청 확인한다. 도구 인수로 다른 참가자 ID를 받지 않는다. 운영 도구는 현재 역할을 함께 확인한다.
6. **호출 상한(제안 값).** 계정마다 읽기 도구 분당 20회(지금 값)를 여러 서버 인스턴스에서 함께 센다. `check_plan`·`preview_draft`는 시간당 60번, `join_course`는 미션 수락과 같은 시간당 200번을 함께 쓴다. 개인 코스는 하루 3개.
7. **문구.** 게임에 보이는 미션 문구는 승인한 양식에서 서버가 만든다. AI의 대화 문장은 저장하지 않는다.

**AI가 틀리거나 지어낸 답을 보냈을 때.**

| 경우 | 서버 동작 |
| --- | --- |
| 없는 장소·코스·특징 ID, 이름만 보냄 | 도구 실행 오류(`isError: true`)로 `UNKNOWN_PLACE`·`UNKNOWN_COURSE`·`UNVERIFIED_FEATURE`와 거절한 값을 돌려주고 아무것도 쓰지 않는다. 비슷한 이름을 골라 고쳐 주지 않는다. 다른 장소로 보낼 수 있어서다. |
| ID는 맞지만 규칙을 어김 | `RULE_FAILED`와 사유 코드, 서버가 잰 값(예: 예상 74분, 요청 60분)을 돌려준다. AI가 다른 조합으로 다시 물을 수 있다. |
| 대화에서 사실을 지어냄(없는 시설, 틀린 시간) | 서버에 닿지 않는다. 게임과 CMS 화면은 서버가 저장한 장소·문구·거리만 보여 주고, 참가자는 게임 화면을 보고 수락한다. |
| 같은 거절을 되풀이 | 호출 상한에 걸린다. 거절 종류별 횟수를 운영 화면의 현장 오류처럼 센다. 사용자 문장은 저장하지 않는다. |
| 도구 결과 속 글을 지시로 읽음(프롬프트 주입) | 도구 결과는 공개 자료의 이름·숫자와 코드만 담고 길이를 제한한다. 쓰기는 서버 검사와 권한을 지나야 하므로 결과 글로 권한을 얻지 못한다. |

## 6. 비용

| 항목 | 내는 쪽 | 근거 |
| --- | --- | --- |
| 대화와 도구 선택에 드는 모델 사용 | 참가자·운영자의 AI 호스트 요금제나 키 | LocationQuest는 모델 키를 받지 않는다. Codex 시험에서 사용량은 호스트가 보고했다. |
| MCP 서버 실행과 DB 읽기 | LocationQuest(Vercel·Neon) | 방문자 조회에 쓰는 30분 캐시를 공개 코스 읽기에 함께 쓴다. |
| 인가 서버 | LocationQuest | 지금 계정 DB로 직접 만들지, 외부 인증 서비스를 쓸지에 따라 다르다(8절). |
| 서버 쪽 LLM | 없음 | sampling을 쓰지 않고 서버가 모델을 부르지 않는다. |
| 운영자의 AI 요금제 | 회사 또는 운영자 | 8절 |

참가자의 요금제를 LocationQuest 화면 안에서 쓰는 방식(Sign in with ChatGPT의 요금제 사용)도 있다. 이 방식은 서버가 모델을 부르는 구조라 이 계획에 넣지 않았다.

## 7. 제안하는 PRD·정본 문구

2026-12-06에 조정자가 8절 1번을 정했다(인가 서버를 계정 DB로 직접 만든다). 아래 문구는 그 결정을 넣어 다듬은 것이고, 같은 날 조정자 지시로 PRD LQ-02·LQ-07과 [참가자 AI 정본](../USER-LLM-CANON.md#권한과-도구)에 넣었다. 넣을 때 참가자 MCP가 받는 권한 조합(`quest:read` 하나 또는 `quest:read quest:join`)과 운영 MCP 승인의 추가 인증 30분을 더했다. 개인 코스(4단계)와 실제 AI 앱 시험(6단계)은 사용자 결정 대기다.

**PRD LQ-02.** `참가자 AI는 로컬의 읽기 전용 MCP에서 시험한다.`부터 `운영 후보에서 보호 리소스 발견, 인가 서버와 철회, 조회 응답 범위를 검증한 뒤 연결을 연다.`까지를 아래로 바꾼다. 앞뒤 문장(`제안·발급·판정에는 외부 LLM 호출이 없다.`, `별도 승인 없이 외부 AI에 과제·계정 정보를 보내지 않는다.`)은 그대로 둔다.

> 참가자는 자기 AI 앱을 LocationQuest MCP에 연결해 누구나 참가하는 코스와 본인 진행을 읽고, 서버가 코스 정책으로 검사한 코스에 참가할 수 있다. 읽기와 참가는 각각 따로 승인한다. 인가 서버는 LocationQuest 계정 DB로 운영한다. 미션 수락과 사진 제출은 게임 화면에서 한다. 서버는 AI가 보낸 장소 이름·거리·시간을 쓰지 않고 공개 자료와 코스 정책으로 다시 계산해, 코스 카드와 같은 장소 수·거리·예상 시간·난이도를 돌려준다. 모델 키를 받지 않고 서버는 LLM을 부르지 않는다. 참가자는 내 기록에서 연결한 AI 앱과 승인한 권한을 보고 연결을 끊는다. 운영 후보에서 보호 리소스 발견, 인가 서버의 동의·PKCE·철회, 응답 범위를 검증한 뒤 연결을 연다. 참가자 AI가 본인만의 코스를 만드는 기능은 사용자 결정 대기다.

**PRD LQ-07에 더하는 문장.** 운영자 AI 요금(8절 4번)이 정해진 뒤 넣는다.

> 편집자는 자기 AI 앱으로 운영 MCP에서 코스 초안을 만들 수 있다. 초안은 CMS와 같은 검사와 미리보기를 지나고, 게시·발급 중지·사진 판정·권한 변경은 추가 인증을 거친 CMS 화면에서만 한다.

**[참가자 AI 정본](../USER-LLM-CANON.md)에 더할 절.** server가 2·3단계를 구현할 때 같은 변경에 넣는다.

| 절 | 내용 |
| --- | --- |
| 도구 | 3절의 표에서 `create_personal_course`를 뺀 다섯 도구. 입력과 돌려주는 값은 표 그대로다. 장소 수·거리·예상 시간·난이도·테마와 게임 주소는 [코스 사실](../src/entities/quest/course-facts.ts)이 계산한 값이다. |
| 권한 | `quest:read`(읽기 도구 넷), `quest:join`(`join_course`). 권한이 모자라면 403 `insufficient_scope`와 필요한 범위를 돌려주고 AI 앱이 추가 승인을 받는다. `course:personal`은 4단계가 정해질 때 더한다. |
| 잘못된 요청 | 5절의 표. `UNKNOWN_COURSE`·`UNKNOWN_PLACE`·`UNVERIFIED_FEATURE`·`RULE_FAILED`를 도구 실행 오류(`isError: true`)로 돌려주고 아무것도 쓰지 않는다. |
| 호출 상한 | 계정마다 읽기 도구 분당 20회를 여러 서버 인스턴스에서 함께 센다. `check_plan`은 시간당 60번, `join_course`는 미션 수락과 같은 시간당 200번을 함께 쓴다. |
| 수락을 게임에 두는 이유 | 3절의 문단. 제한 시간 안에 갈 수 있는지는 휴대폰의 위치로 확인하고, 좌표를 AI 대화로 보내지 않는다. |

[퀘스트 발급](../QUEST-SYSTEM-CANON.md#3-문구-생성저장과-llm-사용-범위)에는 `AI 연결로 들어온 참가도 같은 참가 함수를 지나고 미션은 게임에서 수락할 때 발급한다. 서버 LLM은 없다.`를, [운영 CMS](../OPERATOR-SECURITY-CANON.md)에는 5단계를 정할 때 `운영 MCP는 cms:draft로 초안 저장까지 하고 출처 assist-mcp와 클라이언트 이름을 남긴다.`를 더한다. [LLM 키 관리](../LLM-SECRET-CANON.md)는 바꿀 것이 없다.

## 8. 사용자가 정할 것

1. **인가 서버.** 정함(2026-12-06, 조정자): 지금 계정 DB로 직접 만든다. 외부 가입과 요금이 없다. server가 만든다.
2. **시험할 AI 호스트와 계정(사용자 결정 대기).** Claude는 주소로 커넥터를 추가해 시험할 수 있고, ChatGPT 앱 디렉터리에 올리려면 개발자 확인과 심사가 필요하다. 어느 쪽이든 시험 계정과 Vercel 보호 밖에서 열리는 MCP·인가 주소가 필요하다.
3. **개인 코스(4단계, 사용자 결정 대기).** 참가자 AI가 장소를 골라 본인만의 코스를 만들게 할지. 만들면 순위와 동네 도장에 넣을지.
4. **운영자 AI 요금(사용자 결정 대기).** 운영자가 쓰는 AI 호스트 요금제를 회사가 낼지.

## 9. 담당별 개발 방향

단계와 검증:

| 단계 | 범위 | 바뀌는 파일·정본 | 검증 |
| --- | --- | --- | --- |
| 1 읽기 전용 MCP 마무리 | 지금 구현을 운영 인가 서버에 연결, 호출 상한을 DB로 함께 셈 | `src/features/quest-mcp/server/*`, `src/app/mcp/route.ts`, `src/app/.well-known/oauth-protected-resource/mcp/route.ts`, `scripts/check-mcp-deployment.mjs` · [참가자 AI](../USER-LLM-CANON.md) | 기존 [MCP 검사](../verification/check_mcp_lab.py)와 운영 후보 검사, 두 인스턴스에서 상한 합산 |
| 2 참가자 읽기 | `find_courses`·`get_course`·`check_plan` | 새 읽기 저장소(`src/entities/quest/server/`), 코스 사실 계산 모듈, 도구 등록 · 참가자 AI | 공식 SDK의 Node MCP 클라이언트를 루프백으로 붙여 합성 토큰과 일회용 DB(코스 17개)에서 결과가 코스 카드와 같은지, 지어낸 ID 거절, 쓰기 0건 |
| 3 참가 | `join_course`, `quest:join`, 403 단계 상승 | 참가 API 함수 재사용 · 참가자 AI, PRD LQ-02 | MCP로 참가한 뒤 게임에 같은 코스와 제안이 보이는지, 같은 요청 반복, 발급 행 0건, 철회 토큰 거절 |
| 4 개인 코스(사용자 결정 대기) | 규칙 조합기로 만든 본인 전용 코스 | 조합기·비공개 프로그램 · 코스 정책, 퀘스트 발급 | 합성 계획 100개(지어낸 ID, 시간 초과, 정류장 과다 포함) 가운데 규칙을 지킨 것만 생기는지, 제한 시간이 공식과 같은지 |
| 5 운영 작성 | 운영 도구 5개, `cms:draft` | `src/features/manage-quests/server/{drafts,input,publication}.ts` 재사용 · 운영 CMS, PRD LQ-07 | MCP로 저장한 초안의 미리보기 해시가 폼으로 만든 같은 명세와 같은지, 게시 도구 없음, 편집 역할 없는 토큰 거절 |
| 6 실제 호스트 | Claude 커넥터, ChatGPT 개발자 모드 | 배포 설정 · 참가자 AI | 승인·철회·청구를 호스트에서 확인하고 서버 비용과 따로 기록 |

**server**

- S1. 인가 서버를 정하면(8절 1) PKCE S256, CIMD 또는 동적 등록, `resource` 대상 검사, 철회를 운영 후보 검사로 확인한다. 범위 `quest:read`·`quest:join`·`course:personal`·`cms:draft`를 나누고 부족하면 403 `insufficient_scope`와 필요한 범위를 돌려준다.
- S2. MCP 호출 상한을 계정·도구별로 DB에서 센다. 지금의 프로세스 안 분당 20회를 대체한다.
- S3. 참가자 읽기 도구 3개와 `check_plan`. 걷는 거리 격자와 제한 시간 공식을 코스 등록과 같은 코드로 쓴다. 도구 결과에 좌표·계정 ID를 넣지 않는다.
- S4. `join_course`는 지금 참가 API의 함수를 그대로 부르고 미션을 발급하지 않는다. 도구 표시는 `readOnlyHint: false`, `idempotentHint: true`.
- S5. 운영 MCP를 `/mcp/operator`로 나누고 현재 역할을 매 요청 확인한다. `save_draft`는 기존 초안 저장 함수를 쓴다.
- S6. 검사: Node MCP 클라이언트로 루프백 시험(합성 토큰, 일회용 DB). 지어낸 ID·규칙 위반 거절, 쓰기 0건(읽기 도구), 상한, 철회, 토큰·인가 코드 미노출.

**cms**

- C1. 장소 특징 표와 행동 양식 표를 만든다([기획안 5절](QUEST-GENERATION-REVIEW.md#5-규칙으로-만드는-방법)). 운영 도구의 자료다.
- C2. 미션 명세 검증기를 하나로 만들어 CMS 폼과 `preview_draft`가 함께 쓴다. 출처를 `manual`·`rule`·`assist-mcp`로 남긴다.
- C3. 코스 조합기(지역·시간 예산·난이도·테마·정류장 비율). 운영 초안과 4단계 개인 코스가 함께 쓴다.
- C4. CMS 초안 화면에 MCP로 만든 초안의 출처, 클라이언트 이름, 쓴 특징과 확인 상태를 보여 준다.

**product**

- P1. 7절을 다듬어 PRD LQ-02·LQ-07과 참가자 AI 정본에 넣었다(2026-12-06, 조정자 지시).
- P2. 코스 사실(장소 수·거리·예상 시간·난이도·테마) 계산을 화면과 MCP 도구가 함께 쓰는 [코스 사실](../src/entities/quest/course-facts.ts)로 옮겼다(2026-12-06).
- P3. 내 기록의 `AI 연결` 칸(연결한 앱, 허락한 일, 끊기)과 승인을 끝내는 연결 화면 `/account/connect`를 만들었다(2026-12-06). [연결 화면과 내 기록](../USER-LLM-CANON.md#연결-화면과-내-기록)
- P4. MCP가 돌려준 게임 주소로 열면 코스 화면이 바로 미션 제안을 보여 주는지 확인했다(2026-12-06). 게임 세션이 없는 브라우저에는 `로그인하고 이어 하기`를 더했다. 4단계가 열리면 개인 코스 표시(순위 제외 여부 포함)를 만든다.
- P5. 휴대폰에서 AI 대화 → 게임 주소 → 촬영 지점 근처 수락까지 시험하고 [휴대폰 점검](../FIELD-CHECK-GUIDE.md)에 항목을 더한다.

**graphics**

- 지금 단계에는 할 일이 없다. 개인 코스의 지도 그림이 필요해지면 product의 코스 지도 생성기([build_boards.mjs](../db/places/build_boards.mjs))를 쓴다.

## 출처

모두 2026-12-05에 읽었다.

- Model Context Protocol. [Authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization)(2026-07-28판) · [Tools](https://modelcontextprotocol.io/specification/latest/server/tools)(2026-07-28판) · [Security Best Practices](https://modelcontextprotocol.io/specification/2025-11-25/basic/security_best_practices) · [Sampling](https://modelcontextprotocol.io/specification/2026-07-28/client/sampling) · [Elicitation](https://modelcontextprotocol.io/specification/2025-11-25/client/elicitation).
- OpenAI. [Introducing apps in ChatGPT and the new Apps SDK](https://openai.com/index/introducing-apps-in-chatgpt/)(2025-10-06) · [Apps SDK: Build an MCP server](https://developers.openai.com/apps-sdk/build/mcp-server) · [Apps SDK: Authentication](https://developers.openai.com/apps-sdk/build/auth) · [Using your ChatGPT plan in other apps and sites](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites).
- OpenAI 개발자 커뮤니티. [Clarification needed on rejection feedback — tool annotations](https://community.openai.com/t/clarification-needed-on-rejection-feedback-tool-annotations-and-developer-name-mismatch/1379402). 개발자 개인 보고.
- Anthropic. [Add a connector that isn't in the directory](https://claude.com/docs/connectors/custom/remote-mcp).
- AllTrails. [Introducing AllTrails in ChatGPT](https://www.alltrails.com/press/introducing-alltrails-in-chatgpt)(2025-11-20). InsideHook. [Experts Raise Concerns Over AI-Generated Hiking Routes](https://www.insidehook.com/?p=952084)(2025-06-20).
- Roblox. [Connect to the Roblox Studio MCP server](https://create.roblox.com/docs/studio/mcp) · [Studio MCP Server Updates and External LLM Support for Assistant](https://devforum.roblox.com/t/studio-mcp-server-updates-and-external-llm-support-for-assistant/4415631)(2026-02-21, 2026-02-25 갱신).
- Senanayake, Ware, Birchmeier. [Narrative Planning Using LLMs as a Model of Action Believability](https://cs.uky.edu/~sgware/reading/papers/senanayake2026narrative.pdf). AIIDE 2026.
