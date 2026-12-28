# 참가자 AI 연결 안내

[안내](CANONICAL.md#문서-등급) · [PRD LQ-02](PRD.md#첫-시험-범위) · [참가자 AI 정본](USER-LLM-CANON.md#연결-안내) · [게임 안내 화면](src/app/account/ai/page.tsx)

첫 화면에서 `AI 연결`을 열어 주소를 복사하고 Claude나 ChatGPT에 추가하세요. AI 앱에서 공개 장소를 찾고 나만 보는 코스를 만듭니다. 처음 연결하면 브라우저에도 기록이 열립니다. [게임의 연결 안내](https://locationquest.rainmaker8492.workers.dev/connect)

## 연결 주소

```text
https://locationquest.rainmaker8492.workers.dev/mcp
```

끝에 `/` 없이 복사한다. 서버 설정 `LOCATIONQUEST_MCP_ORIGIN`을 바꾸면 연결 화면의 주소도 바뀐다.

## 연결하기 전에

- AI 앱에서 연결을 시작한 뒤 LocationQuest에서 `연결하기`를 누른다. 웹 회원가입이나 로그인을 거치지 않는다. 이미 있는 브라우저 기록은 그대로 연결한다. [연결 화면](USER-LLM-CANON.md#연결-화면과-내-기록)
- 대화는 참가자의 Claude·ChatGPT 요금제로 처리된다. LocationQuest는 모델 키를 받지 않고 장소와 코스 자료를 돌려준다. [PRD LQ-02](PRD.md#첫-시험-범위)
- 게임에 `AI 연결은 준비 중입니다.`가 뜨면 이 주소의 참가자 연결이 꺼진 상태다.

## Claude

1. claude.ai에서 `Customize` → `Connectors`(claude.ai/customize/connectors)를 연다.
2. `Add custom connector`를 누르고 연결 주소를 넣은 뒤 `Add`.
3. LocationQuest 연결 화면에서 허락할 일을 고르고 `연결하기`를 누른다. 연결 화면이 열리지 않으면 커넥터 목록에서 LocationQuest의 `Connect`를 누른다.
4. 대화창 왼쪽 아래 `+` → `Connectors`에서 LocationQuest를 켠다.

2026-12-07 아이폰의 Claude 실계정에서는 닉네임 로그인 방식으로 연결해 코스를 조회했다.

- 무료 요금제는 사용자 지정 커넥터를 1개까지 추가한다.
- Team·Enterprise는 조직 소유자(Owner·Primary Owner)가 `Organization settings` → `Connectors`에서 먼저 추가하고, 구성원은 `Customize` → `Connectors`에서 `Connect`를 누른다.
- 계정에 추가한 커넥터는 claude.ai, Claude Desktop, 휴대폰 앱에서 함께 쓴다.

[Claude 고객센터: Getting started with custom connectors using remote MCP](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp) (2026-12-06 읽음)

## ChatGPT

1. 컴퓨터 브라우저로 chatgpt.com의 `Plugins`를 연다. 휴대폰 앱에서는 사용자 지정 MCP 서버를 추가할 수 없다.
2. `+` → `Add custom MCP server`.
3. 이름에 LocationQuest, `Connection`에 연결 주소를 넣고 인증은 OAuth를 고른다.
4. `I understand and want to continue`를 고르고 `Create as a plugin`을 눌러 플러그인을 설치한다.
5. LocationQuest 연결 화면이 열리면 허락할 일을 고르고 `연결하기`.
6. 대화창에 `@`를 쓰고 LocationQuest를 고른다.

- Business 워크스페이스는 관리자·소유자만 사용자 지정 MCP 서버 플러그인을 만들고 게시한다. Enterprise·Edu는 관리자가 역할 권한(RBAC)으로 연결을 만들 사람을 정한다.
- Pro 요금제에서는 장소·코스 자료를 읽는다. 개인 코스 만들기는 쓰기를 허용한 Business·Enterprise·Edu에서 쓴다.
- 2026-12-06 OpenAI 안내의 Plugins 순서는 개발자 모드를 먼저 켜는 단계가 없다.

[OpenAI 고객센터: Connecting custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-developer-mode-and-full-mcp-connectors-in-chatgpt) · [OpenAI 개발자 문서: Add custom MCP server](https://developers.openai.com/api/docs/guides/custom-mcp-server) (2026-12-06 읽음. 예전 개발자 모드 문서 주소 `developers.openai.com/api/docs/guides/developer-mode`도 이 문서를 보여 준다.)

## AI가 하는 일과 게임에서만 하는 일

AI 앱에 “내 개인 코스 보여 줘”, “곤지암역 가까운 장소 찾아 줘”, “경안천 근처로 한 시간짜리 개인 코스 만들어 줘”처럼 요청한다. 개인 코스는 계정마다 하루 3개까지 만든다. 서버가 공개 자료에서 장소·거리·시간을 계산한다. 도구는 좌표를 받지 않고 참가자의 위치나 사진을 돌려주지 않는다.

### 전체 게임 시험의 연결 권한

아래 권한은 `LOCATIONQUEST_FULL_GAME=on`을 설정한 전체 게임 시험에서 쓴다. 시험에서는 기존 닉네임·SNS 계정으로 로그인해 연결한다. [첫 시험 범위](PRD.md#첫-시험-범위) · [권한과 도구](USER-LLM-CANON.md#권한과-도구)

| 허락하는 일(연결 화면의 문구) | 도구 | 비고 |
| --- | --- | --- |
| 읽기: 진행 중인 미션·공개 코스·내 진행 | `get_current_quest_brief`, `find_courses`, `get_course`, `check_plan`, `find_places` | 늘 포함. 원하는 시간 안에 코스가 끝나는지 계산한다. |
| 코스 참가 | `join_course` | 연결 화면에서 끌 수 있다. 참가만 하고 미션은 발급하지 않는다. |
| 나만 보는 코스 만들기 | `create_personal_course` | 연결 화면에서 끌 수 있다. 계정마다 하루 3개. 내 기록의 `내 코스`에 따로 보이고 순위·동네 도장·겨루기에 들어가지 않는다. |
| 미션 수락·사진 제출 | `accept_mission`, `submit_photo` | 연결 화면에서 끌 수 있다(2026-12-07 사용자 지시). AI 앱은 위치를 보내지 않으므로 받은 미션은 `위치 미확인 수락`으로 표시되고, AI 앱으로 낸 사진은 15m 자동 승인 없이 운영자가 심사한다. [AI 앱 수락·제출](USER-LLM-CANON.md#ai-앱-수락제출) |

장소 건너뛰기는 게임에서만 한다. 도구는 참가자의 위치와 사진을 돌려주지 않고, 도구 인수로 좌표를 받지 않는다. 서버는 AI가 보낸 장소 이름·거리·시간을 쓰지 않고 공개 자료로 다시 계산한다. [권한과 도구](USER-LLM-CANON.md#권한과-도구)

## 연결 끊기

- 게임의 `내 코스` → `AI 연결`에서 `끊기`를 누르면 그 앱은 다음 요청부터 내 기록을 읽지 못한다.
- 30일 동안 쓰지 않은 연결은 갱신 토큰이 끝나 목록에서 빠진다.
- Claude에서 커넥터도 지우려면 `Customize` → `Connectors`에서 LocationQuest의 `⋯` → `Remove`를 누른다.
- 끊은 뒤 AI 앱이 다시 연결을 청하면 LocationQuest 연결 화면이 열린다. `연결하기`를 누르기 전에는 기록을 읽지 못한다.

## 확인한 범위

- AI 앱의 메뉴와 요금제는 2026-12-06에 위 고객센터 문서에서 확인했다.
- 브라우저 시험에서는 MCP를 켠 화면과 끈 화면을 Playwright Chromium 390px·1280px에서 각각 열었다. [후속 기록](AUDIT-FOLLOWUP.md#ai-앱-연결-안내와-공개-주소의-검색공유-미리보기)에 있다.
- 2026-12-07 아이폰의 Claude 실계정으로 위 Claude 순서대로 연결해 11가지를 시험했고 10가지가 동작했다. 나머지 하나는 개인 코스의 최소 3곳 규칙에 걸렸다. ChatGPT 실계정으로는 연결하지 않았다. [PRD LQ-02](PRD.md#첫-시험-범위)
