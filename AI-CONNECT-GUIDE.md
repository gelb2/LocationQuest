# 참가자 AI 연결 안내

[안내](CANONICAL.md#문서-등급) · [PRD LQ-02](PRD.md#첫-시험-범위) · [참가자 AI 정본](USER-LLM-CANON.md#연결-안내) · [게임 안내 화면](src/app/account/ai/page.tsx)

참가자가 자기 Claude나 ChatGPT에 LocationQuest를 붙이는 방법이다. 게임에서는 `내 기록` → `AI 연결` → `Claude·ChatGPT에 연결하는 방법`(`/account/ai`)에 같은 내용이 나오고, 첫 화면 바닥과 `AI 채팅`(`/chat`) 맨 위의 `Claude 앱·ChatGPT 앱에서 쓰기`에 같은 연결 단추와 순서가 있다. 참가자 AI 연결(`/mcp`)이 꺼져 있는 동안 `내 기록`에는 `AI 연결`이 없고, `/account/ai`는 `AI 연결은 준비 중입니다.`만 보여 준다. 2026-12-07 사용자 지시로 운영에서 켰다.

## 연결 주소

```text
https://locationquest.rainmaker8492.workers.dev/mcp
```

끝에 `/`를 붙이지 않는다. 게임 화면의 주소는 서버가 MCP 리소스로 알리는 값(`LOCATIONQUEST_MCP_ORIGIN` 또는 웹 주소 뒤 `/mcp`)이라 운영에서는 위 주소와 같다.

## 연결하기 전에

- 게임에 회원가입(`/signup`, 닉네임과 비밀번호)한 계정이어야 한다. AI 앱이 연 연결 화면에서 그 닉네임으로 로그인한다. 닉네임·SNS 로그인이 없는 익명 계정은 연결 화면에 `연결하기`가 없다. 익명 계정은 그 브라우저를 떠나면 다시 열 수 없어서다. [연결 화면](USER-LLM-CANON.md#연결-화면과-내-기록)
- 대화는 참가자의 Claude·ChatGPT 요금제로 처리된다. AI 앱 연결에서 LocationQuest 서버는 AI를 부르지 않고 모델 키도 받지 않는다(게임 웹의 `AI 채팅`은 서버의 Claude로 답하는 별도 기능이다). 도구 호출에 코스·미션 자료만 돌려준다. [PRD LQ-02](PRD.md#첫-시험-범위)

## Claude

1. claude.ai에서 `Customize` → `Connectors`(claude.ai/customize/connectors)를 연다.
2. `Add custom connector`를 누르고 연결 주소를 넣은 뒤 `Add`.
3. LocationQuest 연결 화면이 열리면 게임 닉네임으로 로그인하고, 허락할 일을 고른 뒤 `연결하기`. 열리지 않으면 커넥터 목록에서 LocationQuest의 `Connect`.
4. 대화창 왼쪽 아래 `+` → `Connectors`에서 LocationQuest를 켠다.

2026-12-07 아이폰의 Claude 실계정에서 이 순서로 연결하고 코스를 조회했다.

- 무료 요금제는 사용자 지정 커넥터를 1개까지 추가한다.
- Team·Enterprise는 조직 소유자(Owner·Primary Owner)가 `Organization settings` → `Connectors`에서 먼저 추가하고, 구성원은 `Customize` → `Connectors`에서 `Connect`를 누른다.
- 계정에 추가한 커넥터는 claude.ai, Claude Desktop, 휴대폰 앱에서 함께 쓴다.

[Claude 고객센터: Getting started with custom connectors using remote MCP](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp) (2026-12-06 읽음)

## ChatGPT

1. 컴퓨터 브라우저로 chatgpt.com의 `Plugins`를 연다. 휴대폰 앱에서는 사용자 지정 MCP 서버를 추가할 수 없다.
2. `+` → `Add custom MCP server`.
3. 이름에 LocationQuest, `Connection`에 연결 주소를 넣고 인증은 OAuth를 고른다.
4. 위험 안내를 읽고 `I understand and want to continue`를 고른 뒤 `Create as a plugin`. 만든 플러그인을 설치한다.
5. LocationQuest 연결 화면이 열리면 허락할 일을 고르고 `연결하기`.
6. 대화창에 `@`를 쓰고 LocationQuest를 고른다.

- Business 워크스페이스는 관리자·소유자만 사용자 지정 MCP 서버 플러그인을 만들고 게시한다. Enterprise·Edu는 관리자가 역할 권한(RBAC)으로 연결을 만들 사람을 정한다.
- Pro 요금제는 읽기·가져오기(read/fetch) 도구만 쓴다. LocationQuest의 `join_course`와 `create_personal_course`는 쓰기 도구라 Pro에서는 코스 참가와 개인 코스 만들기를 쓸 수 없다. 전체 MCP는 Business·Enterprise·Edu에만 있다.
- OpenAI 안내는 지금의 Plugins 화면에서 개발자 모드를 먼저 켤 필요가 없다고 적는다. Plus와 무료 요금제는 안내에 나오지 않는다.
- 쓰기 도구는 실행 전에 확인을 물을 수 있다.

[OpenAI 고객센터: Connecting custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-developer-mode-and-full-mcp-connectors-in-chatgpt) · [OpenAI 개발자 문서: Add custom MCP server](https://developers.openai.com/api/docs/guides/custom-mcp-server) (2026-12-06 읽음. 예전 개발자 모드 문서 주소 `developers.openai.com/api/docs/guides/developer-mode`도 이 문서를 보여 준다.)

## AI가 하는 일과 게임에서만 하는 일

| 허락하는 일(연결 화면의 문구) | 도구 | 비고 |
| --- | --- | --- |
| 읽기: 진행 중인 미션·공개 코스·내 진행 | `get_current_quest_brief`, `find_courses`, `get_course`, `check_plan`, `find_places` | 늘 포함. 원하는 시간 안에 코스가 끝나는지 계산한다. |
| 코스 참가 | `join_course` | 연결 화면에서 끌 수 있다. 참가만 하고 미션은 발급하지 않는다. |
| 나만 보는 코스 만들기 | `create_personal_course` | 연결 화면에서 끌 수 있다. 계정마다 하루 3개. 내 기록의 `내 코스`에 따로 보이고 순위·동네 도장·겨루기에 들어가지 않는다. |
| 미션 수락·사진 제출 | `accept_mission`, `submit_photo` | 연결 화면에서 끌 수 있다(2026-12-07 사용자 지시). AI 앱은 위치를 보내지 않으므로 받은 미션은 `위치 미확인 수락`으로 표시되고, AI 앱으로 낸 사진은 15m 자동 승인 없이 운영자가 심사한다. [AI 앱 수락·제출](USER-LLM-CANON.md#ai-앱-수락제출) |

장소 건너뛰기는 게임에서만 한다. 도구는 참가자의 위치와 사진을 돌려주지 않고, 도구 인수로 좌표를 받지 않는다. 서버는 AI가 보낸 장소 이름·거리·시간을 쓰지 않고 공개 자료로 다시 계산한다. [권한과 도구](USER-LLM-CANON.md#권한과-도구)

## 연결 끊기

- 게임의 `내 기록` → `AI 연결`에서 `끊기`를 누르면 그 연결의 토큰이 모두 멈추고, AI 앱은 다음 요청부터 기록을 읽지 못한다.
- 30일 동안 쓰지 않은 연결은 갱신 토큰이 끝나 목록에서 빠진다.
- AI 앱에 남은 커넥터는 그 앱에서 지운다. Claude는 `Customize` → `Connectors`에서 커넥터의 `⋯` 메뉴 → `Remove`. OpenAI 안내에는 플러그인을 지우는 순서가 없다.
- 끊은 뒤 AI 앱이 다시 연결을 청하면 LocationQuest 연결 화면이 열린다. `연결하기`를 누르기 전에는 기록을 읽지 못한다.

## 확인한 범위

- 단계 이름과 요금제 조건은 위 공식 문서에서 2026-12-06에 읽었다. 조정자가 전한 `설정 > 커넥터`는 Claude 문서에서 `Customize > Connectors`였고, ChatGPT의 개발자 모드는 지금 문서에서 필요하지 않다고 적혀 있어 문서 쪽을 따랐다.
- 게임 안내 화면은 일회용 앱에서 MCP를 켠 경우와 끈 경우를 Playwright 내장 Chromium 390px·1280px로 열어 확인했다. 기록은 [후속 기록](AUDIT-FOLLOWUP.md#ai-앱-연결-안내와-공개-주소의-검색공유-미리보기)에 있다.
- 2026-12-07 아이폰의 Claude 실계정으로 위 Claude 순서대로 연결해 11가지를 시험했고 10가지가 동작했다. 나머지 하나는 개인 코스의 최소 3곳 규칙에 걸렸다. ChatGPT 실계정으로는 연결하지 않았다. [PRD LQ-02](PRD.md#첫-시험-범위)
