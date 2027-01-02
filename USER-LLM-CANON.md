# 참가자 AI 연동 정본

[정본](CANONICAL.md#문서-등급) · [PRD LQ-02·LQ-07](PRD.md#첫-시험-범위)

참가자는 Claude·ChatGPT에서 장소를 찾고 개인 코스를 만든다. 운영자는 별도 운영 MCP에서 코스 초안을 작성한다. 서버는 계정 DB를 쓰는 인가 서버에서 연결을 승인한다. 운영 주소는 `LOCATIONQUEST_MCP=on`으로 MCP를 연다. [참가자 AI 연결](AI-CONNECT-GUIDE.md) · [AI 앱 연결 조건](#ai-앱-연결-조건)

전체 게임 시험에서는 서버가 과제를 발급하고 사진을 받는다. MCP 연결 대화는 참가자·운영자의 AI 앱 요금제로 처리하며 LocationQuest 서버는 LLM을 부르지 않는다(2026-12-06 결정). 별도 웹 채팅(`/chat`)은 서버 키로 Claude API를 부른다(2026-12-07 사용자 지시). [서비스 방향](PRD.md#서비스-방향) · [전체 게임 시험](PRD.md#첫-시험-범위) · [웹 안 채팅](#웹-안-채팅)

[참가자·운영자 AI 기획안](research/USER-LLM-QUEST-REVIEW.md) · [2026-12-07 AI 앱 계정 시험](records/USER-LLM-RECORD-20261207.md#실제-ai-앱-계정-시험)

## 참가자가 받는 과제

1. 게임의 **미션**에 들어가면 서버가 고른 과제의 장소·행동·촬영 지점과 제한 시간을 확인한다.
2. **미션 수락**을 누르면 서버가 조건을 다시 확인해 발급하고 시작·마감을 고정한다. 이미 받은 미션은 목록에서 다시 연다.
3. 시간과 사진 조건, 심사와 보상은 서버가 관리한다. AI 계정이나 연결 상태는 수락과 제출 조건에 포함하지 않는다. [퀘스트 발급 정본](QUEST-SYSTEM-CANON.md)

## 읽기 전용 MCP 실험

사용자가 자기 AI 호스트에 LocationQuest MCP를 연결하면, AI 호스트는 사용자가 이미 인증한 모델 계정을 사용한다. LocationQuest 서버는 그 모델의 키나 로그인 토큰을 받지 않는다. 사용자는 LocationQuest 계정으로 따로 로그인해 미션 공개 지시의 읽기 권한을 승인한다. 공급자별 외부 연결 지원과 이용 조건, 해당 계정의 실제 청구 방식은 출시 전에 실계정으로 확인한다. [MCP HTTP 인증](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)

`get_current_quest_brief`는 연결한 본인의 진행 중 미션을 찾아 공개 지시와 촬영 조건만 반환한다. 코스 도구는 [권한과 도구](#권한과-도구)에 있다. 도구 인수로 사용자 ID나 위치·인증 값을 받지 않는다. 미션 수락과 사진 제출은 `quest:play` 권한의 도구로도 하고([AI 앱 수락·제출](#ai-앱-수락제출)), 판정과 보상 지급은 게임 서버와 운영자가 한다.

토큰 권한은 [권한과 도구](#권한과-도구)를 따른다. 참가자 리소스는 `quest:read`에 `quest:join`·`course:personal`·`quest:play`를 0~3개 더한 토큰만 받는다. [추가 과제 A0975·A0979](AUDIT-EXPANSION.md)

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

2026-12-06 조정자가 정한 방향에 따라 [PRD LQ-02·LQ-07](PRD.md#첫-시험-범위)의 권한을 넓혔다. 참가자 리소스의 도구와 [운영 MCP](#운영-mcp)를 구현했다([도구](src/features/quest-mcp/server/course-tools.ts) · [조회](src/entities/quest/server/mcp-course-repository.ts) · [검사](verification/check_mcp_courses.py)). [기획안 3·4절](research/USER-LLM-QUEST-REVIEW.md#3-참가자-내-ai로-퀘스트-받기)

| 리소스 | 받는 토큰의 권한 | 도구 |
| --- | --- | --- |
| `<게임 주소>/mcp` | `quest:read`에 `quest:join`·`course:personal`·`quest:play`를 0~3개 더한 것 | 읽기: `get_current_quest_brief`, `find_courses`, `get_course`, `check_plan`, `find_places`. 참가(`quest:join`): `join_course`. 개인 코스(`course:personal`): `create_personal_course`. 수락·사진(`quest:play`): `accept_mission`, `submit_photo` |
| `<게임 주소>/mcp/operator` | `cms:draft` 하나 | `list_places`, `list_place_features`, `list_action_templates`, `preview_draft`, `save_draft` |

- **조합.** 표 밖의 조합, 다른 리소스의 권한이 섞인 토큰은 거절한다(403). 승인 요청의 범위는 순서와 관계없이 받고 `quest:read quest:join` 순서로 저장한다. `join_course`는 모든 토큰의 도구 목록에 나오고, `quest:join`이 없는 토큰으로 부르면 도구가 돌기 전에 403과 `WWW-Authenticate: … scope="quest:read quest:join", error="insufficient_scope"`를 돌려준다. AI 앱은 그 범위로 다시 승인을 받는다.
- **읽기 도구가 돌려주는 것.** `find_courses`(이름·지역 9곳·최대 분·난이도·제한 시간 없음·테마로 거름, 10개까지. 이름은 띄어쓰기를 무시한 부분 일치이고, 여러 낱말이면 모두 든 코스이며 `코스`·`걷기` 같은 일반어는 뺀다: `경안천 코스` → 경안천 한 바퀴, 쌍령동 경안천 걷기)와 `get_course`는 ID, 이름, 지역, 장소 수, 거리, 예상 시간, 난이도, 제한 시간 없음, 테마별 장소 수, 참가 여부, 게임 주소를 준다. 참가한 코스는 찾은 수·건너뛴 수·남은 수를 더하고, `get_course`는 게임의 코스 화면이 지금 보여 줄 미션의 장소와 제한 시간(분)을 쓰기 없이 읽어 준다. 참가하지 않은 코스의 장소 이름은 주지 않는다. 걸은 길이가 없는 코스(운영 화면에서 만든 코스)는 예상 시간이 없어 시간으로 거르면 빠진다. 게임을 멈춘 동안(`LOCATIONQUEST_FULL_GAME`이 없을 때, [멈춤 스위치](src/shared/service.ts), PAUSE-TODO-PLAN H) `join_course`·`accept_mission`·`submit_photo`는 도구 목록에 없고, 부르면 `GAME_PAUSED`로 거절하며 아무것도 쓰지 않는다. 예전에 참가·수락 권한까지 받은 연결도 읽기와 개인 코스 권한으로만 움직이고, `find_courses`·`get_course`·`check_plan`은 그 계정이 만든 개인 코스만 다룬다. 토큰이 거절된 401 답에는 다시 연결할 주소만 있고 회원가입 주소는 없다. [시험](verification/check_mcp_paused.py) `find_courses`와 `find_places`는 `city`(`gwangju`·`seoul`)를 받는다. 주면 미션 지점·입구 좌표가 그 도시인 코스·지역·장소만 돌려주고, 없으면 도시와 관계없이 서울 전과 같은 답이다. 서울 장소의 `mapUrl`은 서울 지도(`city=seoul`)를 연다. [도시별 지도 자료](INFRASTRUCTURE-MIGRATION-CANON.md#도시별-지도-자료)
- **`check_plan`.** 아직 시작하지 않은 코스는 코스 카드의 예상 시간을, 진행 중이면 남은 미션의 제한 시간 합(분)을 요청한 분과 비교해 `fits`와 사유(`OVER_TIME`, 다 마치면 `FINISHED`)를 준다. 미션 제한 시간([코스 정책](QUEST-COURSE-CANON.md#코스-정책))은 앞 장소에서 걷는 시간보다 길어 그 합은 남은 시간의 위쪽 한계다. 제한 시간이 없는 코스가 진행 중이면 계산하지 않고 `UNTIMED_PARTWAY`를 준다. 남은 미션의 순서별 제한 시간은 웹 실행 역할이 슬롯 순서를 읽지 못해 주지 않는다. 답에는 `plan`(`p1.<코스>.<분>.<끝 시각>.<계산 해시>.<서명>`)과 `planExpiresAt`이 있다. 서명은 서버 키로 연결한 계정·코스·분·계산 해시·끝(30분)을 묶은 HMAC이다. `join_course`에 `plan`을 함께 보내면 다른 계정의 것·바꾼 것은 `PLAN_INVALID`, 끝난 것은 `PLAN_EXPIRED`, 그 사이 코스나 진행이 바뀌어 계산이 달라졌으면 `PLAN_CHANGED`(지금 계산을 함께 준다)로 거절하고 아무것도 쓰지 않는다. 다른 사람의 대화에 옮겨 붙인 `plan`은 쓸모가 없다. [계획 서명](src/features/quest-mcp/server/plan-handle.ts)
- **참가.** `join_course`는 지금 참가 API의 함수로 공개 프로그램에 참가만 하고 미션을 발급하지 않는다. 같은 요청에는 같은 답을 준다. 미션 수락은 게임이나 `accept_mission`([AI 앱 수락·제출](#ai-앱-수락제출))으로 한다. 게임은 제한 시간 안에 갈 수 있는지 휴대폰의 위치로 확인하고, 좌표를 AI 대화로 보내지 않는다. [위치정보 정본](PRIVACY-CANON.md)
- **웹 주소.** 2026-12-07 사용자 지시("mcp에서 응답 날아오면 무조건 웹링크 열게 링크 첨부하게 해")로 모든 도구 답의 `structuredContent`에 `url`을, 글 답의 마지막 줄에 `열기: <주소>`를 붙이고 도구 설명마다 답할 때 url을 링크로 보이라고 적는다. 코스는 코스 화면(`/runs/<코스>`)과 기록된 코스의 3D 지도(`mapUrl`, 코스 화면과 같은 링크), 진행 중 미션은 미션 화면(`/quests/<미션>`)이고 없으면 첫 화면, 참가는 코스 화면(`nextUrl`, 코스 이름 아래에서 다음 미션을 받는다), 개인 코스는 만든 코스와 `내 기록`의 `내 코스`, 내 진행은 `/account`(`recordUrl`), 장소는 3D 지도다. 운영 도구는 `/admin/places`·`/admin/places/<장소>`·`/admin/places/checks`·`/admin/quests/compose`·`/admin/quests/<초안>`이다. 거절·실패 답과 ChatGPT용 재승인 결과도 주소를 담고, 401·403 본문은 `/account/ai`와 `/signup`(운영은 `/admin/connect`)을 담는다.
- **값.** 도구가 돌려주는 장소 수·거리·예상 시간·난이도·테마와 게임 주소는 [코스 사실](#코스-사실과-게임-주소)의 값이다. AI가 보낸 이름·숫자는 쓰지 않고 ID로만 받는다. 없는 ID나 규칙 위반은 `UNKNOWN_COURSE`·`UNKNOWN_PLACE`·`UNVERIFIED_FEATURE`·`RULE_FAILED`를 도구 실행 오류(`isError: true`)로 돌려주고 아무것도 쓰지 않는다.
- **운영 MCP.** 연결 조건, 도구, 저장 직전 재검사와 기록은 [운영 MCP](#운영-mcp)에 있다. 게시·발급 중지·사진 판정·권한 변경 도구는 없다.
- **호출 상한.** 도구 호출은 계정마다 `mcp_read`, `check_plan`·`create_personal_course`·`submit_photo`는 함께 `mcp_plan`, `join_course`·`accept_mission`은 미션 수락과 같은 `accept`를 센다. 값은 [요청 상한](WEB-ARCHITECTURE-CANON.md#요청-상한)에 있다.
- **답의 모양과 길이.** 도구마다 `outputSchema`가 있고 SDK가 성공한 답을 그 스키마로 검사한다. DB에서 온 이름·문구는 스키마의 길이(코스·장소 이름 120자, 특징 값 60자 등)로 자른다. 입력 문자열과 배열에도 상한이 있고, 한 호출의 인수는 200개 원소까지다.
- **오류와 기록.** 도구 안에서 예상하지 못한 오류가 나면 DB 문구 대신 `도구를 지금 실행하지 못했습니다. 잠시 뒤 다시 부르세요.`와 `TOOL_FAILED`를 돌려주고 서버 기록에 도구 이름과 문구를 남긴다. 참가자 리소스의 거절·실패는 `mcp_tool_events`에 도구·결과·코드·클라이언트만 남기고 계정은 남기지 않는다. 보관 기간은 [개인정보 정본](PRIVACY-CANON.md#저장-항목)을 따른다. 2026-12-07부터 성공을 포함한 모든 호출을 계정·연결 앱·인수 요약과 함께 90일 남긴다([AI 사용 기록](#ai-사용-기록)). [마이그레이션 051](db/migrations/051_mcp_operator.sql)
- **ChatGPT의 권한 요청.** ChatGPT는 HTTP 상태가 아니라 도구 결과의 `_meta["mcp/www_authenticate"]`로 다시 연결을 요청한다. 돌아갈 주소가 모두 `chatgpt.com`인 클라이언트가 권한이 모자란 도구를 부르면 200 응답의 오류 결과에 `Bearer resource_metadata=…, scope="…", error="insufficient_scope", error_description="…"`를 담는다. 다른 앱은 403과 `WWW-Authenticate`다. 도구마다 `_meta.securitySchemes`(`oauth2`와 필요한 권한)를 단다. [ChatGPT 인가](https://developers.openai.com/apps-sdk/build/auth)
- **운영.** 운영 주소에서 켜져 있다. 실제 AI 앱 계정 시험 결과는 [참가자 AI 기록](records/USER-LLM-RECORD-20261207.md#실제-ai-앱-계정-시험)에 있다. 개인 코스는 사용자가 정했다. 아래 [개인 코스](#개인-코스).

## AI 앱 수락·제출

사용자 지시(2026-12-07): "일부러 막지 마". 참가자 AI 앱이 미션 수락과 사진 제출도 한다. 권한은 `quest:play`(연결 화면·AI 연결 목록의 `미션 수락·사진 제출`)이고, 연결 화면에서 끌 수 있으며 같은 앱을 다시 승인하면 기존 권한에 더해진다. [도구](src/features/quest-mcp/server/play-tools.ts) · [수락](src/entities/quest/server/ai-play.ts) · [마이그레이션 062](db/migrations/062_ai_app_play.sql)

- **`accept_mission`(`courseId`).** 참가한 코스에서 게임의 코스 화면이 지금 보여 줄 제안을 서버가 읽어 게임과 같은 발급 함수로 수락한다(제한 시간이 그때 시작한다). 이미 받은 미션이 있으면 그 미션을 준다. AI 앱은 위치를 보내지 않으므로(ChatGPT의 대략 위치나 대화에 적은 위치도 쓰지 않는다) 새로 받은 미션은 `quest_issues.accepted_without_location`이 참이다. 답은 장소·행동·남은 분과 미션 화면(`url`), 촬영 화면(`cameraUrl`, `/quests/<미션>#camera`), 코스 화면이다. 참가하지 않은 코스는 `NOT_JOINED`, 받을 미션이 없으면 `NO_MISSION`, 발급 중지면 `ISSUANCE_PAUSED`다. 미션 수락과 같은 시간당 상한을 함께 쓴다.
- **`submit_photo`.** 진행 중인 미션(`issueId`를 빼면 진행 중인 미션 하나)에 사진을 낸다. 입력은 `image`(base64 `data`와 `mimeType`: JPEG·PNG·WebP), `imageUrl`(https), ChatGPT가 넘기는 파일의 `file.download_url`(`_meta["openai/fileParams"]`) 가운데 하나다. 주소는 클라이언트 문서처럼 공개 주소만, 리다이렉트 두 번, 4MB·10초까지 가져온다. 사진은 게임과 같은 순서(촬영 세션 → 저장할 때 형식·크기 검사 → 접수 확정)를 지나고 같은 이미지는 같은 접수를 받는다. 답은 `사진 접수 완료. 운영자가 확인합니다.`와 미션 화면·촬영 화면 링크다. 이미지를 넘길 수 없는 앱에는 `IMAGE_REQUIRED`와 촬영 화면 링크를 준다. 요청 본문은 사진이 들어가도록 4.5MB(Vercel 한도)까지 받고, 토큰을 확인한 뒤에 읽는다. 시간당 상한은 `check_plan`과 함께 센다.
- **웹 채팅.** 엔진도 두 도구를 보고, 부르면 실행하지 않고 게임의 카드로 띄운다. `accept_mission`은 `미션 받기` 카드(브라우저 위치를 물은 뒤 서버가 서명한 제안으로 수락, 게임 수락과 같아 위치 없이 수락 표시가 붙지 않는다), `submit_photo`는 그 미션의 `카메라 열기`(`/quests/<미션>#camera`, 게임 촬영 화면)다. 채팅의 도구 API(`/api/chat/tools`)로는 두 도구를 부르지 않는다. [도구 연결](src/features/quest-mcp/server/chat-tools.ts)
- **사진.** AI 앱으로 낸 사진은 `quest_submissions.submitted_via`가 `mcp`이고 `mcp_client_id`가 그 앱이다(앱 이름은 `mcp_clients.client_name`). 자동 승인(촬영 지점 15m)은 게임에서 낸 사진(`submitted_via = 'game'`)만 하고, AI 앱·채팅으로 낸 사진은 운영자가 심사한다.

## 개인 코스

2026-12-06 사용자 결정으로 만든다. 세부는 조정자가 정했다. [PRD LQ-02](PRD.md#첫-시험-범위)

- **만들기.** 참가자의 AI가 `find_places`(지역 없이 부르면 공개 장소가 있는 지역 목록, 지역을 주면 그 지역의 공개 장소 60곳까지와 현장 확인한 특징)로 장소를 고르고, `create_personal_course`에 장소 ID와 순서(`stops: [{ placeId, featureId? }]`), 선택한 시간 예산(`maxMinutes`, 15~240)을 보낸다. 권한 `course:personal`이 필요하다. 없으면 도구가 돌기 전에 403과 `scope="… course:personal"`이다.
- **서버가 다시 만든다.** 공개 상태이고 검수한 입구가 있는 장소만 받는다. 특징 ID는 그 장소에서 장소 관리자가 현장 확인한(`field_check`) 특징이어야 한다. 장소 사이 걷는 거리는 [코스 조합기](SOURCE-PIPELINE-CANON.md#코스-조합기)와 같은 시내 격자로 재고(격자는 광주에만 있어 서울은 직선 거리의 1.5배다), 두 도시의 장소를 한 코스에 넣으면 `CITIES_DIFFER`로 거절한다. 코스 시간과 미션 제한 시간은 [코스 정책](QUEST-COURSE-CANON.md#코스-정책)의 예상 시간·제한 시간 식으로 서버가 계산한다. 미션은 입구 표지 미션이다. AI가 보낸 거리·시간·이름은 쓰지 않는다. 그다음 CMS 게시와 같은 [미션 검사](src/entities/quest/server/course/mission-spec.ts)를 지난다.
- **한도.** 장소 3~12곳, 한 지역, 같은 장소 한 번, 버스 정류장은 절반까지, 걷는 거리 300~6,000m, 시간 예산을 주면 그 안. 계정마다 한국 날짜로 하루 3개.
- **답.** 없는 장소 ID는 `UNKNOWN_PLACE`와 `placeIds`, 확인하지 않은 특징은 `UNVERIFIED_FEATURE`와 `featureIds`, 규칙 위반은 `RULE_FAILED`와 `blockers`(코드 `TOO_FEW_PLACES`·`TOO_MANY_PLACES`·`SAME_PLACE`·`AREAS_DIFFER`·`CITIES_DIFFER`·`TOO_MANY_STOPS`·`WALK_TOO_SHORT`·`WALK_TOO_LONG`·`OVER_TIME`·`MISSION_CHECK`, 이유 문장, 서버가 잰 값)를 모두 돌려준다. 하루 한도는 `DAILY_LIMIT`. 어느 것도 쓰지 않는다. 만들면 `{ outcome: "created", runId, name, places, meters, minutes, level, limitsMinutes, address }`이고, 같은 계획(장소·특징·시간 예산이 같음)을 다시 보내면 `{ outcome: "existing", runId, address }`로 같은 코스를 준다.
- **저장.** 참가자 한 사람만 참가한 비공개 프로그램(`open_join` 거짓)과 그 코스 판본 하나다. 이름은 `내 코스 · <첫 장소> 외 N곳`이다. `personal_courses`에 계정, 출처 `assist-mcp`, 클라이언트 이름, 요청 해시, 만든 시각을 남긴다. 미션 제안·수락·사진·판정은 다른 코스와 같다. 수락할 때 타이머가 시작된다.
- **순위·도장·겨루기.** [전체 순위](QUEST-SYSTEM-CANON.md#순위와-완료-기록)에는 들어가지 않는다. 코스 순위는 본인만 본다. 동네 도장은 등록한 코스 이름으로 동네를 찾으므로 이름이 겹치지 않는 개인 코스는 받지 않는다. 겨루기는 같은 프로그램의 참가자끼리라 다른 사람이 들어올 수 없다.
- **계정을 닫으면** 그 계정의 `personal_courses` 행을 지우고 코스의 새 발급을 멈춘다. 미션 결과는 다른 기록처럼 누구의 것인지 알 수 없게 남는다.
- **화면 계약(product).** `GET /api/me/personal-courses`(로그인 필요)가 `{ courses: [{ runId, name, places, client, createdAt, paused }] }`를 최근 것부터 50개까지 준다. 내 기록의 코스 목록(`participantCourses`)은 행마다 `personal`(참/거짓)을 함께 준다. 개인 코스 표시와 순위 안내는 product가 만든다.

[개인 코스 검사](verification/check_mcp_personal.py)는 17개 코스를 등록한 일회용 앱에서 공식 형식의 MCP 요청으로 합성 계획 100개를 보내 규칙을 지킨 계획만 코스가 되는지 본다.

## 운영 MCP

편집자가 자기 AI 앱으로 코스 초안을 만든다. [PRD LQ-07](PRD.md#첫-시험-범위) 2026-12-06 조정자가 정한 연결 조건(H3)을 따른다. 리소스는 `<게임 주소>/mcp/operator`이고 보호 리소스 문서는 `/.well-known/oauth-protected-resource/mcp/operator`(권한 `cms:draft` 하나)다. [도구](src/features/quest-mcp/server/operator-tools.ts) · [초안 검사와 저장](src/entities/quest/server/course/mcp-draft.ts) · [읽기](src/entities/quest/server/mcp-operator-repository.ts) · [검사](verification/check_mcp_operator.py)

- **연결할 수 있는 앱.** 돌아갈 주소가 `claude.ai`나 `chatgpt.com`인 앱, 또는 [클라이언트 ID 메타데이터 문서](#클라이언트-id-메타데이터-문서)를 낸 앱만 받는다. 누구나 등록할 수 있는 다른 주소(이 컴퓨터 주소 포함)의 클라이언트는 연결 화면에서 `unauthorized_client`다. 권한은 `cms:draft` 하나만 받고 참가자 권한과 섞이면 `invalid_scope`다.
- **승인.** 운영 리소스의 승인 요청은 인가 서버가 관리자 사이트의 [`/admin/connect`](src/app/admin/%28dash%29/connect/page.tsx)로 보낸다. 운영자 계정으로 `/admin/login`에 로그인해 승인하고, 같은 화면(운영 메뉴 `AI 연결`)에서 끊는다(`DELETE /api/admin/ai-connections?id=`). 참가자 로그인으로는 승인하지 않는다. 편집 역할(`quest_editor`·`quest_publisher`)이 있고 관리자 사이트에 로그인한 운영자 계정만 연결한다(2026-12-06부터 인증 앱 단계 없음, 057). 로그인이 없으면 401, 역할이 없으면 403 `QUEST_OPERATOR_REQUIRED`이고 DB 함수도 운영자 계정과 역할을 다시 본다. 연결 화면은 `연결 기간: 12시간 뒤 끝납니다`, `… 앱이 LocationQuest 운영 화면에 연결하려고 합니다.`, `게시, 사진 판정, 권한 변경은 운영 화면에서만 합니다.`를 보인다. 연결이 거절되면 `로그인이 끝났습니다. 다시 로그인한 뒤 연결하세요.`(로그인 없음), `이 계정은 운영 연결을 할 수 없습니다. 편집자나 게시자 역할을 받은 뒤 다시 연결하세요.`(역할 없음)다. [운영과 같은 설정의 시험](verification/check_hosted_server.py)이 실제 웹 로그인으로 본다. 아이디·비밀번호로 연 세션은 예전 인증 시각과 관계없이 승인되고, 세션이 끝나면 401에 연결이 생기지 않는다.
- **12시간.** 운영 연결은 승인 뒤 12시간에 끝난다(`mcp_grants.expires_at`). 접근 토큰은 1시간이고 갱신 토큰으로 바꿀 수 있지만 어느 토큰도 연결의 끝을 넘지 않는다. `expires_in`은 남은 초다. 끝난 뒤에는 갱신이 `invalid_grant`, 도구가 401이라 관리자 사이트에 로그인한 상태로 다시 승인한다.
- **호출마다.** 토큰의 리소스·만료·연결의 끝·계정이 열려 있는지, 지금 편집 역할이 있는지 DB에서 본다. 역할이 없어지면 다음 호출부터 403 `QUEST_OPERATOR_REQUIRED`다. 참가자 토큰은 이 리소스에서, 운영 토큰은 참가자 리소스에서 401이다.
- **도구.** 모두 ID로만 받는다.

| 도구 | 하는 일 |
| --- | --- |
| `list_places` | 지역 없이 부르면 공개 장소가 있는 지역과 초안을 넣을 프로그램, 지역을 주면 공개 장소 100곳까지와 검수한 입구, 가격을 확인한 상품, 현장 확인한 특징 수 |
| `list_place_features` | 장소 20곳까지의 특징 종류·값·확인 상태와 원천 파일(데이터셋, 제목, 원본 번호, SHA-256 앞 12자). 미션에는 `field_check`만 쓴다 |
| `list_action_templates` | 쓰는 중인 행동 양식의 가장 새 판본(필요한 특징, 문구 틀, 판정, 난이도) |
| `preview_draft` | 초안의 CMS 미리보기: 서버가 만든 미션 문구, 미션별 제한 시간, 걷는 거리와 예상 시간, 미리보기 해시. 쓰지 않는다 |
| `save_draft` | 같은 입력으로 CMS 초안을 저장하고 CMS 주소(`/admin/quests/<초안>`)를 준다. 게시하지 않는다 |

- **입력.** `draftId`(앱이 정한 새 UUID, 미리보기와 저장에 같은 값), `programId`, `areaCode`, `title`(120자), `stops`(50개까지: `placeId`, `entranceId`, `kind`가 `entrance-sign`이거나 `itemId`·`observationId`를 더한 `product-price`, `templateId`·`featureId`를 더한 `feature`).
- **서버가 정하는 값.** 장소의 지금 공개 판본, 양식의 쓰는 중인 가장 새 판본, 미션별 제한 시간(검수 입구 사이를 [걷기 격자](src/entities/quest/walk.ts)로 잰 거리로 [코스 정책](QUEST-COURSE-CANON.md#코스-정책)의 식에 따라)을 서버가 넣고 CMS와 같은 [미션 명세 검증기](src/entities/quest/server/course/mission-spec.ts)를 돌린다. 앱이 보낸 이름·거리·시간은 받지 않는다. 같은 초안을 CMS 미리보기로 열면 같은 해시가 나온다.
- **저장 직전 재검사.** `save_draft`는 미리보기 해시를 믿지 않는다. 저장 트랜잭션 안에서 `quest_editor` 역할을 잠그고 판본·제한 시간·검사를 처음부터 다시 한 뒤 통과한 것만 출처 `assist-mcp`와 클라이언트 이름으로 저장한다. 미리보기 뒤에 장소가 멈추면 저장하지 않는다. 같은 `draftId`에 같은 내용이면 `existing`, 다른 내용이면 `DRAFT_EXISTS`다. 게시 권한만 있는 계정은 미리보기는 되고 저장은 `QUEST_OPERATOR_REQUIRED`다.
- **거절.** `UNKNOWN_PROGRAM`, `UNKNOWN_PLACE`(공개 판본이 없는 ID), `UNKNOWN_ENTRANCE`(그 장소의 검수 입구가 아님), `UNKNOWN_TEMPLATE`(쓰지 않는 양식), `RULE_FAILED`와 검증기의 `blockers`(멈춘 장소, 다른 지역, 현장 확인 전 특징 등), `DRAFT_EXISTS`. 모두 `rejected`와 다음에 할 일 한 줄을 담고 아무것도 쓰지 않는다.
- **기록.** 운영 리소스의 모든 도구 호출을 `mcp_tool_events`에 도구·결과·코드와 연결(`grant_id`)·클라이언트·계정으로 남긴다. 저장한 초안은 그 행을 저장과 같은 트랜잭션에 쓰고 초안 ID를 함께 남긴다. 인수와 대화 문장은 남기지 않는다.
- **호출 상한.** 계정마다 도구 호출은 `mcp_read`, `preview_draft`·`save_draft`는 함께 `mcp_plan`을 센다. 값은 [요청 상한](WEB-ARCHITECTURE-CANON.md#요청-상한)에 있다.
- **요금.** 운영자는 자기 AI 앱의 요금제를 쓴다. 운영 MCP에서 서버는 LLM을 부르지 않는다.

## 연결 화면과 내 기록

AI 앱이 승인을 요청하면 인가 서버가 같은 질의로 `/account/connect`를 연다. 화면은 돌아갈 주소의 호스트를 맨 위에, 앱 이름(앱이 등록할 때 밝힌 이름, 확인하지 않음)과 `허락하는 일`을 보여 주고 `연결하기`와 `거절`을 둔다. `허락하는 일`에서 `quest:read`(`읽기: 진행 중인 미션·공개 코스·내 진행`)는 늘 포함하고, 앱이 청한 `quest:join`(`코스 참가`), `course:personal`(`나만 보는 코스 만들기`), `quest:play`(`미션 수락·사진 제출`)는 켜진 스위치로 보여 참가자가 끌 수 있다. `연결하기`는 켜 둔 것만 `POST /api/oauth/consent`의 `scopes`로 보내고, 답에 있는 주소로 이동한다. 게임 세션이 없으면 닉네임 로그인과(설정한 경우) SNS 로그인을 보여 주고, 로그인하면 같은 질의로 돌아온다. 닉네임·SNS 로그인이 없는 익명 계정이면 `휴대폰 게임에서 먼저 회원가입한 뒤 연결하세요. 가입했으면 그 닉네임으로 로그인합니다.`와 로그인 양식을 보여 주고 `연결하기`는 두지 않는다. 익명 계정은 이 브라우저를 떠나면 다시 열 수 없어 AI 앱이 빈 기록에 묶이기 때문이다. 서버도 막는다: 익명 계정이 `POST /api/oauth/consent`로 `allow: true`를 보내면 `403`과 `{ code: 'SIGNUP_REQUIRED', message: <위 문장> }`으로 거절하고 승인을 만들지 않는다. `allow: false`는 그대로 앱에 `access_denied`를 돌려준다. [익명 판정](src/entities/quest/server/reopenable-account.ts) · [승인](src/features/quest-mcp/server/authorization.ts) 잘못된 요청은 모두 이 화면에 `연결 요청을 확인하지 못했습니다. AI 앱에서 다시 연결하세요.`로 보이고 돌아갈 주소로 보내지 않는다. MCP가 꺼져 있으면 404다. [화면](src/app/account/connect/page.tsx) · [권한 스위치](src/features/quest-mcp/ui/ConnectAnswer.tsx)

내 기록의 SNS 연동 아래 `AI 연결`은 MCP가 켜져 있을 때 나온다. 끊지 않은 연결마다 앱 이름, 허락한 일(권한마다 한 줄: `읽기: 진행 중인 미션·공개 코스·내 진행`, `코스 참가`, `나만 보는 코스 만들기`, `미션 수락·사진 제출`), 연결한 날과 `끊기`를 보여 준다. 읽기 이름에 `참가`를 넣지 않아 참가 권한으로 읽히지 않게 한다. 참가 권한이 없는 연결에서 AI가 참가를 부르면 도구가 돌기 전에 권한 부족으로 거절되고, AI 앱이 연결 화면을 다시 열어 참가를 허락받으면 그 권한이 기존 권한에 더해져 이 목록에 `코스 참가`가 한 줄 늘어난다. `끊기`는 `DELETE /api/me/ai-connections?id=`로 그 연결의 토큰을 모두 멈춘다. 연결이 없으면 `연결한 AI 앱이 없습니다.` [목록](src/features/quest-mcp/ui/AiConnections.tsx) · [검사](verification/check_ai_connect_screen.py)

### 연결 안내

`AI 연결` 맨 아래 `Claude·ChatGPT에 연결하는 방법`이 `/account/ai`를 연다. 로그인 없이 열리고 검색에는 내놓지 않는다. 화면은 MCP 리소스 주소(`mcpConfig().resource`, 운영에서는 `https://locationquest.rainmaker8492.workers.dev/mcp`)와 `주소 복사`, 닉네임을 등록한 계정이어야 한다는 것, 대화는 참가자의 AI 요금제로 처리되고 서버는 AI를 부르지 않는다는 것, Claude와 ChatGPT에 붙이는 순서와 요금제 조건, 허락하는 일 네 가지(연결 화면과 같은 문구), 게임에서만 하는 일, 끊는 법을 보여 준다. 단계 이름은 각 회사의 공식 문서를 따르고, 바뀌면 [참가자 AI 연결 안내](AI-CONNECT-GUIDE.md)의 출처를 다시 읽어 화면과 문서를 함께 고친다. MCP가 꺼져 있으면 `내 기록`에 `AI 연결`이 없고 `/account/ai`는 주소 없이 `AI 연결은 준비 중입니다.`다. 요청마다 설정을 읽어 MCP를 켜면 다시 빌드하지 않아도 바로 보인다. [안내 화면](src/app/account/ai/page.tsx) · [검사](verification/check_ai_guide.py)

전체 코스 화면 바닥(설치 단추 아래), `/chat` 맨 위, `/account/ai`는 같은 안내 묶음 `Claude 앱·ChatGPT 앱에서 쓰기`를 쓴다. Claude와 ChatGPT마다 연결 단추와 4줄 순서를 두고, 아래에 대화 예시 세 개(`곤지암 쪽 1시간 코스 찾아줘`, `경안천 한 바퀴 참가해 줘`, `내 진행 중인 미션 알려줘`)를 둔다. `Claude에 연결`은 주소를 복사하고 `https://claude.ai/customize/connectors`를 연다. 순서는 2026-12-07 아이폰 실계정에서 연결과 조회가 동작한 그대로다(claude.ai → `Customize` → `Connectors` → `Add custom connector` → 주소 → `Add` → 게임 닉네임 로그인 → `연결하기`). ChatGPT는 컴퓨터에서 주소를 복사하고 `https://chatgpt.com/`을 열며, 휴대폰에서는 주소 복사만 둔다. 연결 추가는 브라우저의 chatgpt.com에서만 되기 때문이다. 요금제마다 쓰기 기능이 다르고 Pro는 읽기만 된다는 것을 한 줄로 적는다([OpenAI 도움말](https://help.openai.com/en/articles/12584461-developer-mode-and-mcp-apps-in-chatgpt), 2026-12-07 읽음). 닉네임이 없는 사람에게는 `먼저 회원가입`을 보이고, 가입한 뒤 그 화면으로 돌아온다. MCP가 꺼져 있으면 전체 코스 화면과 `/chat`에는 묶음이 없다. 서울 상공 첫 화면의 `AI 연결`은 `/connect`를 열고, 개인 코스 연결 안내는 그 주소에 둔다. [안내 묶음](src/features/quest-mcp/ui/AiApps.tsx)

## 인가 서버

2026-12-06 조정자 결정이다. 참가자 AI의 MCP 접근은 외부 인증 서비스 없이 게임 계정 DB에 둔 OAuth 인가 서버가 승인한다. [기획안 8절](research/USER-LLM-QUEST-REVIEW.md#8-사용자가-정할-것) 인가 서버의 출처는 게임 주소다. 운영에서는 `LOCATIONQUEST_MCP=on`일 때만 열리고, 꺼져 있으면 아래 주소가 모두 404다. 로컬 시험은 `LOCATIONQUEST_MCP_ORIGIN`에 루프백 주소를 준다. [MCP HTTP 인가](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)

| 주소 | 하는 일 |
| --- | --- |
| `/.well-known/oauth-protected-resource/mcp` | 보호 리소스(`<게임 주소>/mcp`), 인가 서버, 권한 `quest:read`·`quest:join`·`course:personal`·`quest:play` (RFC 9728) |
| `/.well-known/oauth-protected-resource/mcp/operator` | [운영 리소스](#운영-mcp)(`<게임 주소>/mcp/operator`), 권한 `cms:draft` |
| `/.well-known/oauth-authorization-server` | 인가 서버 발견 문서. 승인 코드와 PKCE S256, 비밀 없는 공개 클라이언트, 갱신 토큰, 권한 다섯 개, `client_id_metadata_document_supported: true` (RFC 8414) |
| `POST /api/oauth/register` | AI 호스트가 클라이언트를 등록한다. 돌아갈 주소는 HTTPS 또는 이 컴퓨터의 루프백 HTTP만, 다섯 개까지, 조각(`#`) 없이 정확히 받는다 (RFC 7591) |
| `GET /api/oauth/authorize` | 클라이언트와 돌아갈 주소를 모르면 400이다. 그 밖의 잘못은 돌아갈 주소로 OAuth 오류를 보낸다. 맞으면 같은 질의로 게임의 연결 화면 `/account/connect`로, 운영 리소스면 관리자 사이트의 `/admin/connect`로 보낸다 |
| `GET·POST /api/oauth/consent` | 연결 화면이 클라이언트 이름, 돌아갈 주소의 호스트, 권한을 읽고, 참가자의 연결·거절을 보낸다. 게임 로그인이 필요하고 POST는 같은 출처만 받는다 |
| `POST /api/oauth/token` | 승인 코드 + PKCE 검증 값, 또는 갱신 토큰으로 토큰을 준다 |
| `POST /api/oauth/revoke` | 호스트가 토큰을 거둔다. 그 연결의 토큰이 모두 멈춘다 (RFC 7009) |
| `GET·DELETE /api/me/ai-connections` | 참가자가 내 기록에서 연결한 AI를 보고 끊는다 |

- **저장.** 토큰과 승인 코드는 SHA-256만 DB에 둔다. 웹 실행 역할은 토큰·코드 표를 읽지 못하고 정해진 함수로만 발급·확인·철회한다. 연결(`mcp_grants`)은 계정, 클라이언트, 리소스, 권한, 만든 시각, 끊은 시각이다.
- **수명.** 승인 코드는 10분에 한 번, 접근 토큰은 1시간, 갱신 토큰은 30일이고 쓸 때마다 새것으로 바뀐다. 이미 쓴 코드나 갱신 토큰이 다시 오면 그 연결을 끊는다. 다른 사람이 먼저 썼을 수 있어서다. [OAuth 2.0 보안 모범 사례](https://www.rfc-editor.org/rfc/rfc9700#section-4.14.2)
- **승인.** 같은 계정이 같은 클라이언트를 다시 승인하면 앞 연결을 끊고 새로 만들되, 참가자 리소스는 앞 연결의 권한에 이번에 켠 권한을 더한다. 권한을 거두려면 연결을 끊는다. 403 `insufficient_scope`의 `scope`도 토큰이 가진 권한과 도구에 필요한 권한을 합쳐 알린다. 닫은 계정과 [이용 정지](OPERATOR-SECURITY-CANON.md#회원-관리)한 계정의 토큰·갱신·새 승인은 DB 함수가 바로 거절한다. 정지하면 그 회원의 AI 연결도 끝나고, 정지를 풀어도 되살리지 않는다. [마이그레이션 060](db/migrations/060_mcp_suspension_loopback.sql)
- **이 컴퓨터 주소.** 등록하거나 클라이언트 문서에 적은 `http://127.0.0.1`·`localhost`·`[::1]` 주소는 포트를 적지 않았어도 요청의 포트와 관계없이 맞춘다(RFC 8252 7.3). Claude Code의 문서는 `http://localhost/callback`을 적고 `http://localhost:3118/callback`으로 돌아온다. 060 전의 승인 함수는 등록 주소에 포트가 있을 때만 포트를 무시해 Claude Code의 연결을 거절했다.
- **확인.** MCP 요청마다 토큰의 리소스·만료·연결(운영 연결은 12시간 끝까지)·계정을 DB에서 확인한다. 저장해 둔 결과를 쓰지 않으므로 철회와 끊기는 다음 요청부터 적용된다. 참가자 리소스는 [권한과 도구](#권한과-도구)의 조합, 운영 리소스는 `cms:draft` 하나만 받는다. 토큰 요청에 `resource`가 없으면 그 연결의 리소스를 쓴다(RFC 8707). `resource`는 주소로 읽어 비교하므로 스킴·호스트의 대소문자는 달라도 같은 리소스다.
- **브라우저로 연 주소.** `GET /mcp`·`/mcp/operator`에 `Accept`가 `text/html`을 담고 `text/event-stream`이 없으면 303으로 `/account/ai`·`/admin/connect`에 보낸다. 그 밖의 GET은 405와 JSON-RPC 오류(`application/json`)다.
- **Origin.** MCP 요청의 `Origin`은 없거나 게임 주소, `https://claude.ai`, `https://claude.com`, `https://chatgpt.com`이어야 하고 그 밖은 403이다. 두 회사 문서는 서버 쪽 호출에 `Origin`을 붙이는지 적지 않는다. 이 주소들에서 와도 토큰이 없으면 401이고, 다른 호스트로 온 요청은 MCP가 꺼진 것처럼 404라 DNS 재바인딩을 막는다.
- **호출 상한.** 도구 호출은 [권한과 도구](#권한과-도구)의 상한을 센다. 서버 프로세스가 여럿이어도 DB의 같은 칸에서 센다. 클라이언트 등록은 `mcp_client`, 토큰 요청은 `mcp_token`, MCP 경로의 401은 `mcp_unauthorized`다. 값은 [요청 상한](WEB-ARCHITECTURE-CANON.md#요청-상한)에 있고, 같은 나가는 주소를 함께 쓰는 AI 앱 사용자를 고려한 이유는 [같은 통신망의 상한](INFRASTRUCTURE-MIGRATION-CANON.md#같은-통신망의-상한)에 있다.
- **연결 화면.** [연결 화면](#연결-화면과-내-기록) `/account/connect`는 질의를 그대로 `GET /api/oauth/consent?<질의>`에 보내 `{ client, redirectHost, scopes }`를 받아 보여 주고, 연결·거절을 `POST /api/oauth/consent`에 `{ query: "<질의>", allow: true|false }`로 보낸 뒤 돌려받은 `redirect`로 이동한다. 돌아갈 주소의 호스트를 크게 보여 준다. 로그인하지 않았으면 401이다.

[MCP 검사](verification/check_mcp_lab.py)는 일회용 앱에서 발견 문서, 등록 주소 검사, 승인·거절, PKCE와 코드 재사용, 갱신 회전과 재사용, 호스트 철회와 게임에서 끊기, 만료·닫은 계정·추가 권한, 헤더 밖 토큰과 게임 API 재사용, 공식 SDK 조회, 호출 상한, 해시만 저장과 로그 미노출, 게임 DB 쓰기 0건을 확인한다.

### 클라이언트 ID 메타데이터 문서

검토 M4. 클라이언트 ID가 HTTPS 주소면 그 주소의 JSON 문서(CIMD)가 클라이언트다. ChatGPT의 `https://chatgpt.com/oauth/client.json`이 그 예다. 인가 서버가 그 문서를 가져오므로 이 망 안으로 가는 요청이 되지 않게 막는다. [가져오기](src/features/quest-mcp/server/client-metadata.ts) · [검사](verification/check-client-metadata.mjs)

- **주소.** `https://`, 443번 포트, 호스트 이름(IP 주소 아님), 경로가 있고 사용자 정보·질의·조각이 없으며 300자까지.
- **가져오기.** 호스트 이름이 풀리는 모든 주소가 공개 주소여야 하고(사설·공유·루프백·링크로컬(클라우드 메타데이터)·문서용·멀티캐스트·예약, IPv4 대응·호환·변환 IPv6 거절), 연결은 그 확인을 지난 주소로만 한다. 리다이렉트는 따르지 않는다. 응답은 200과 `application/json`, 5KB, 3초까지다.
- **문서.** `client_id`가 그 주소와 같고, `client_name`(100자, 제어·방향 문자 없음), `redirect_uris`(1~5개, 등록과 같은 규칙)가 있어야 한다. 인증 방식은 `none`이거나, 다른 방식을 적었어도 `token_endpoint_auth_methods_supported`에 `none`이 있으면 공개 클라이언트로 받는다(ChatGPT 문서가 그렇다). 토큰 요청은 그 주소를 `client_id`로 보낸다.
- **보관.** 읽은 문서는 `mcp_clients`에 이름·돌아갈 주소·읽은 시각으로 두고, 서버 프로세스 어디서든 10분 안에 읽은 것은 다시 가져오지 않는다. 거절은 프로세스마다 1분 기억한다. 프로세스가 기억하는 답은 500개까지고 오래된 것부터 버린다. 읽으러 나가는 횟수는 `mcp_document`(통신망)와 `mcp_documents`(모두)로 센다.
- **연결 화면.** 앱 이름과 함께 `앱 정보를 받은 곳`에 문서의 호스트를 보인다(돌아갈 곳보다 작은 글자). `GET /api/oauth/consent`가 `clientHost`를 준다. 운영 리소스는 이 클라이언트를 받는다.
- **앱 안에서 끝까지.** [운영과 같은 설정의 시험](verification/check_hosted_server.py)이 이 컴퓨터의 HTTPS 서버에 시험용 인증서로 문서를 두고, 서버 프로세스만 그 호스트 이름을 공개 주소로 풀어 그 HTTPS 서버로 잇는다(`verification/loopback-only.cjs`, 인증서는 `NODE_EXTRA_CA_CERTS`). 주소 검사·인증서 검사·가져오기 코드는 운영과 같다. 승인 요청의 리다이렉트는 문서를 가져오지 않고, 연결 화면이 문서를 한 번 가져와 `앱 정보를 받은 곳`에 호스트를 보이며, 승인 코드가 운영 리소스 토큰(`cms:draft`, 3600초)으로 바뀌고 도구 다섯 개가 보였다. 화면·토큰 교환은 문서를 다시 가져오지 않았고, `client_id`가 다른 문서는 연결 화면에서 `invalid_client`였다.

### 보안·호환 규칙

- **동의 전 되돌려 보내지 않는다(H1).** `/api/oauth/authorize`는 늘 같은 질의로 연결 화면에 보낸다. 모르는 클라이언트·주소를 포함한 모든 잘못은 연결 화면에 보이고(`GET /api/oauth/consent`가 400 `{ code }`), 요청이 적은 주소로는 보내지 않는다. 참가자가 연결하거나 거절한 뒤에만 그 앱의 주소로 간다.
- **연결 화면(H1).** 돌아갈 호스트를 맨 위에 쓰고 앱 이름은 `앱이 밝힌 이름, 확인하지 않음`으로 보인다. `claude.ai`·`chatgpt.com`이 아니면 경고를, 이 컴퓨터 주소면 그 사실을 보인다. `GET /api/oauth/consent`가 `{ client, clientVerified: false, redirectHost, knownHost, loopback, scopes }`를 준다.
- **등록(H1·H2·L3).** Claude·Anthropic·ChatGPT·OpenAI·LocationQuest로 보이는 이름은 돌아갈 주소가 모두 그 제품의 호스트일 때만 받는다(LocationQuest는 받지 않는다). 방향을 바꾸는 제어 문자(U+202A~202E, U+2066~2069 등)도 거절한다. 같은 이름과 주소 묶음은 먼저 등록한 클라이언트를 돌려준다. 다른 인증 방식을 청하면 `none`으로 답한다.
- **호출 상한.** 토큰 요청은 클라이언트마다(클라이언트 ID가 없거나 문서 주소면 통신망), 등록과 MCP 경로의 401은 통신망마다 센다. 넘으면 429와 `Retry-After`, 인가 서버 경로는 `{ error: "temporarily_unavailable" }`이다. 값은 [요청 상한](WEB-ARCHITECTURE-CANON.md#요청-상한)에 있다.
- **동시 갱신(M1).** 바로 앞에 쓴 갱신 토큰이 60초 안에 한 번 더 오면 연결을 끊지 않고 새 쌍을 준다. 더 새 갱신 토큰을 쓴 뒤 옛 토큰이 오면 그 연결을 끊는다. [마이그레이션 049](db/migrations/049_mcp_review_fixes.sql)
- **`iss`(M3).** 인가 응답은 코드든 `access_denied`든 `iss`(게임 주소)를 붙인다. 발견 문서에 `authorization_response_iss_parameter_supported: true`.
- **이 컴퓨터 주소의 포트(M5).** 등록한 `http://127.0.0.1`·`localhost`·`[::1]` 주소는 포트만 달라도 같은 주소로 본다. 경로와 질의는 같아야 한다.
- **돌아올 주소(M6).** 로그인 뒤 `/account/connect?<질의>`로 돌아온다(1,800자까지).
- **내 기록의 AI 연결(M7).** 끝나지 않았고 유효한 토큰이 남은 연결만 보인다. 30일 쓰지 않으면 갱신 토큰이 끝나 목록에서 빠진다. 20개씩 `?before=<마지막 createdAt>`으로 이어 읽고, `DELETE /api/me/ai-connections?all=1`이 모두 끊는다. 같은 계정이 같은 앱을 다시 승인하면 앞 연결이 끝난다.
- **권한(L1·M2).** 이 리소스가 주지 않는 권한이 섞인 토큰은 401 `invalid_token`이다. 도구마다 필요한 권한이 토큰에 모두 있는지 SDK보다 먼저 이름으로 보고, 모자라면 403과 그 도구가 필요한 권한 전체(`scope="quest:read quest:join"`)를 준다. 도구는 목록에 늘 보인다. 승인 요청은 `quest:read quest:join`을 함께 청하고, 연결 화면이 참가를 끈 채 보내면(`POST /api/oauth/consent`의 `scopes`) `quest:read`만 승인한다. 도구마다 ChatGPT용 `_meta.securitySchemes`를 단다.
- **글 답의 JSON.** 성공한 답은 `structuredContent`와 같은 값을 두 번째 글 블록에 JSON으로 싣는다(MCP 도구 명세의 하위 호환 권고). Claude는 모델에 글 부분만 넘겨, 이 블록이 없을 때 장소·코스 ID가 모델에 가지 않아 `create_personal_course`에 장소 이름이 들어갔다. `find_places`·`find_courses`의 첫 글 블록에도 `placeId`·`featureId`·`courseId`를 쓴다. `create_personal_course`는 `placeId`에 이름이 오면 같은 이름의 공개 장소가 하나일 때 그 장소로 바꾸고, 없거나 여럿이면 `UNKNOWN_PLACE`와 `find_places로 장소를 먼저 찾아 그 placeId(UUID)를 보내세요.`다.
- **도구 답(S3).** 거절은 `isError`, 다음에 할 일 한 줄과 `열기:` 주소, 마지막 글 블록의 JSON `{ code, rejected, url, … }`이다(예: `find_courses가 돌려준 courseId만 쓰세요.`). 거절에는 `structuredContent`를 넣지 않는다. 공식 SDK 클라이언트(1.32.2, Claude Code가 쓴다)는 오류 결과의 `structuredContent`도 도구의 출력 스키마로 검사해, 넣으면 거절이 `-32602` 오류로 바뀌고 다음에 할 일 문장이 모델에 가지 않았다(2026-12-07 일회용 앱에서 재현). 설명도 그렇게 적는다. 없는 도구 이름은 MCP 도구 명세대로 JSON-RPC 오류 `-32602`(`Unknown tool: …`)다. SDK는 이것을 도구 결과로 답해 전송 계층에서 바꾼다.
- **발견 문서(L8).** 보호 리소스 문서를 `/.well-known/oauth-protected-resource`에도 둔다. MCP 주소는 정확히 `<게임 주소>/mcp`이다(끝 `/` 없음).
- **저장하지 않는 값(L9).** ChatGPT가 보내는 `_meta["openai/userLocation"]` 같은 위치 값은 읽지도 저장하지도 않는다.

- **2026-07-28 형식(L11).** 서버는 MCP 2025-11-25·2025-06-18·2025-03-26·2024-11-05를 쓴다. 2026-07-28 형식 요청(초기화 없이 `MCP-Protocol-Version: 2026-07-28`과 `_meta`의 판본)은 400과 JSON-RPC `-32000`을 받는다. 두 판본을 다 쓰는 앱은 이 답을 새 판본의 오류(`-32020`~`-32022`)로 보지 않고 `initialize`로 내려간다. `initialize`에 2026-07-28을 적으면 서버는 2025-11-25로 답한다. [판본 호환](https://modelcontextprotocol.io/specification/2026-07-28/basic/lifecycle)

## AI 앱 연결 조건

2026-12-07 사용자 지시("mcp 규약대로 구현 했는지, 사용자 ai 계정과 연동 되는지 다 확인해")로 MCP 명세(2026-07-28 인가·전송·판본, 2025-11-25 도구)와 Claude·ChatGPT 공식 문서를 다시 대조했다. 클라이언트 문서는 각 주소에서 그날 받은 것이다. [Claude 인증 요구](https://claude.com/docs/connectors/building/authentication) · [ChatGPT 인가](https://developers.openai.com/apps-sdk/build/auth) · [끝까지 시험](verification/check-mcp-ai-apps.mjs)

| 앱 | 등록 방식 | 돌아갈 주소 | 인가 서버의 대응 |
| --- | --- | --- | --- |
| Claude 웹·데스크톱·휴대폰 앱 | 클라이언트 문서 `https://claude.ai/oauth/mcp-oauth-client-metadata`. 인가 서버 문서에 `client_id_metadata_document_supported: true`와 인증 방식 `none`이 함께 있을 때 쓰고, 없으면 동적 등록 | `https://claude.ai/api/mcp/auth_callback` | 두 값을 알린다. 동적 등록은 `claude.ai`·`claude.com` 주소만 적은 `Claude` 이름을 받는다 |
| Claude Code | 클라이언트 문서 `https://claude.ai/oauth/claude-code-client-metadata`(`http://localhost/callback`, `http://127.0.0.1/callback`) | `http://localhost:<포트>/callback` | 포트를 무시하고 맞춘다(060) |
| ChatGPT | 클라이언트 문서 `https://chatgpt.com/oauth/client.json`. 인가 응답에 `iss`가 빠지는 서버에는 콜백 ID가 붙은 문서 | `https://chatgpt.com/connector_platform_oauth_redirect` | 모든 인가 응답에 `iss`를 붙인다. 인증 방식은 두 목록이 겹치는 `none`이다. 권한이 모자란 도구는 결과의 `_meta["mcp/www_authenticate"]`로 알린다 |

- **권한.** Claude는 첫 401의 `scope`(`quest:read`)를 청한다. 참가·개인 코스 도구에서 403 `insufficient_scope`를 받으면 두 권한을 합쳐 다시 승인을 받고 같은 호출을 다시 한다. 공식 SDK 클라이언트(1.32.2)는 갱신 토큰이 있으면 갱신만 하고 같은 403에서 멈춘다. 승인 요청의 `offline_access`(갱신 토큰 요청)는 받고 버린다. 갱신 토큰은 늘 주고, ChatGPT 도움말은 앱에 이 값을 보내라고 적는다. 보호 리소스 문서와 401에는 넣지 않는다(MCP 인가 명세).
- **판본.** 최신 MCP 판(2026-07-28)은 `initialize` 없이 요청마다 판본을 싣고, 세션과 GET 스트림을 없앴다. 공식 TypeScript SDK의 npm 최신판(1.32.2)은 서버에서 2025-11-25까지 지원한다. 2026-07-28 형식 요청은 400과 `-32000`이고 2026-07-28 오류 코드(`-32020`~`-32022`)가 아니라서, 두 판을 다 쓰는 앱은 `initialize`로 내려간다. 2026-07-28만 쓰는 앱은 연결하지 못한다. SDK가 그 판의 서버를 지원하면 옮긴다. 동적 등록은 2026-07-28에서 폐기 예정 기능(12개월 이상 유지)이 됐고 클라이언트 문서가 기본이다.

## 운영 후보 검사

운영에서 MCP를 켜고 Claude·ChatGPT를 붙일 때 조정자가 이 순서로 한다. 켜는 결정은 조정자가 한다. [배포 검사](scripts/check-mcp-deployment.mjs) · [검사의 시험](verification/check-mcp-deployment.mjs) · [운영과 같은 설정의 시험](verification/check_hosted_server.py)

1. **켜기 전.** 기준 폴더(main)에서 지금 운영 배포를 적어 둔다: `npx wrangler deployments list`. 같은 폴더에서 `node scripts/check-mcp-deployment.mjs https://locationquest.rainmaker8492.workers.dev`를 돌리면 MCP가 꺼져 있어 `참가자 보호 리소스 문서가 404입니다. MCP가 꺼져 있습니다(LOCATIONQUEST_MCP).`와 종료 코드 1이 나온다.
2. **켜기.** `npx wrangler secret put LOCATIONQUEST_MCP`에 `on`을 넣는다. 비밀값이 바뀌면 워커의 새 판이 바로 열린다.
3. **검사.** `node scripts/check-mcp-deployment.mjs https://locationquest.rainmaker8492.workers.dev`. 기대 출력은 한 줄이다.
   `{"resource":"https://locationquest.rainmaker8492.workers.dev/mcp","operatorResource":"https://locationquest.rainmaker8492.workers.dev/mcp/operator","issuer":"https://locationquest.rainmaker8492.workers.dev","registration":"CIMD+DCR","toolStatus":"untested"}`
   참가자·운영 리소스의 보호 리소스 문서(대상, 인가 서버 하나, 권한 `quest:read`와 `cms:draft` 하나), 루트 문서, 토큰 없는 요청의 401과 문서 안내, 인가 서버 발견 문서(PKCE S256, 공개 클라이언트 `none`, 권한 목록, 같은 출처의 승인·토큰·철회·등록 주소, 클라이언트 정보 문서 지원)를 본다. 하나라도 어긋나면 이유 한 줄과 종료 코드 1이다. 시험 계정의 참가자 토큰을 `LOCATIONQUEST_MCP_QA_BEARER`로 주면 `toolStatus`가 `{"tools":9,"brief":"no_active_quest"}`처럼 도구 수와 진행 중 미션 상태가 된다.
4. **실패하면 끄기.** `npx wrangler secret delete LOCATIONQUEST_MCP`. 앞 판으로 바로 돌아가야 하면 1에서 적은 판으로 `npx wrangler rollback <Version ID>`를 한다. 꺼졌는지는 `curl -s -o /dev/null -w '%{http_code}\n' https://locationquest.rainmaker8492.workers.dev/.well-known/oauth-protected-resource/mcp`가 404인지로 본다.
5. **Claude 커넥터(참가자).** Claude의 Customize > Connectors에서 `+ Add` > `Add custom connector`, 주소 `https://locationquest.rainmaker8492.workers.dev/mcp`, Sign-in method `OAuth`의 `Claude's OAuth client (CIMD)`를 고른다. 연결하면 게임의 연결 화면이 열린다. 닉네임으로 로그인하고(익명 계정은 연결하지 않는다) `돌아갈 곳`이 `claude.ai`이고 `앱 정보를 받은 곳`에 Claude 문서의 호스트가 있는지 본 뒤 `연결하기`를 누른다. Claude 대화에서 진행 중인 미션과 누구나 참가하는 코스를 물어 `get_current_quest_brief`·`find_courses`가 답하는지 본다. 게임 `내 기록`의 `AI 연결`에 Claude가 보이고, `끊기` 뒤 Claude가 도구를 부르면 다시 연결을 청하는지 본다. 커넥터를 지우고(⋯ > `Remove`) `Automatic registration (DCR)`로 한 번 더 한다. [Claude 커스텀 커넥터](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp) · [참가자 연결 안내](AI-CONNECT-GUIDE.md)
6. **Claude 커넥터(운영).** 편집 역할이 있는 운영자 계정으로 `/admin/login`에 로그인한 상태에서 주소 `https://locationquest.rainmaker8492.workers.dev/mcp/operator`로 커넥터를 더한다. 연결 화면에 `연결 기간 12시간 뒤 끝납니다`가 보인다. 대화에서 `list_places` → `preview_draft` → `save_draft` 순서로 초안을 만들고, 답의 CMS 주소(`/admin/quests/<초안>`)에서 출처와 앱 이름을 확인한다. 게시는 CMS에서 한다. 시험이 끝나면 커넥터를 지우고 운영 메뉴의 `AI 연결`(`/admin/connect`)에서 연결을 끊는다.
7. ChatGPT도 같은 두 주소로 붙여 5·6을 한다. ChatGPT는 클라이언트 정보 문서(`https://chatgpt.com/oauth/client.json` 모양)로 온다.

맥미니의 일회용 PostgreSQL 18과 운영과 같게 설정한 서버(로컬 시험 로그인 없음, MCP는 웹 주소)에 이 컴퓨터의 HTTPS를 앞에 두고 3의 명령을 돌렸다. 게임 주소만 시험 주소(`https://preview.example`)로 바뀐 같은 줄이 나왔고, 시험 계정 토큰을 주자 `toolStatus`가 `{"tools":7,"brief":"no_active_quest"}`였으며 토큰이 출력에 없었다.

인가 서버가 발급한 읽기 전용 시험 토큰을 서버 전용 `LOCATIONQUEST_MCP_QA_BEARER`로 주입하면 SDK 초기화·도구 목록·응답 범위를 추가 확인한다. 응답에는 상태 또는 미션의 공개 장소·지시·촬영점만 포함된다. 비교할 때 운영자가 승인한 시험 계정만 사용한다. 이 검사는 토큰·인가 코드·응답 본문을 출력하지 않는다.

실제 AI 호스트의 사용자 승인과 해제, 청구는 호스트 안에서 각각 확인한다. 연결을 해제하고 같은 토큰이 거절되는지 재확인한다. 운영 청구 결과와 게임 서버 비용은 별도로 기록한다.

ChatGPT 계정에 로그인된 Codex에서 별도 모델 API 키 없이 로컬의 합성 미션을 MCP로 한 번 읽었다. MCP 조회용 임시 토큰은 모델 키와 별개다. 호출 전후 게임 DB 쓰기는 0건이었고, 임시 토큰도 실행 출력에 남지 않았다. Codex는 입력 38,185토큰, 그중 캐시 입력 32,768토큰, 출력 162토큰을 보고했다. 이 수치는 실행 사용량이며 실제 청구 기록은 별도다. [Codex MCP 안내](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)

## 웹 안 채팅

사용자 지시(2026-12-07): LocationQuest 웹 안에 AI 채팅 화면을 만들어 MCP 도구와 연동한다. 참가자 화면의 `/chat`(머리글 `AI 채팅`)에서 대화 말풍선과 입력창, 빠른 단추로 코스를 찾고 진행 중인 미션을 확인한다. 답 안의 이 사이트 주소는 게임 화면으로 바로 가는 링크가 된다. [채팅 화면](src/features/quest-mcp/ui/Chat.tsx)

| 항목 | 규칙 |
| --- | --- |
| 도구 | 채팅은 참가자 MCP 도구(`find_courses`, `get_course`, `check_plan`, `find_places`, `get_current_quest_brief`, `join_course`, `create_personal_course`)를 `/mcp`와 같은 등록으로 서버 안에서 부른다. 엔진은 `accept_mission`·`submit_photo`도 보지만 게임의 카드로만 띄운다([AI 앱 수락·제출](#ai-앱-수락제출)). 토큰 대신 로그인한 참가자 세션이 계정을 정하고, 로그인하지 않은 사람은 참가한 코스가 없는 계정으로 읽는다. [도구 연결](src/features/quest-mcp/server/chat-tools.ts) · [도구 API](src/app/api/chat/tools/route.ts) |
| 바꾸는 일 | 읽는 도구는 바로 답한다. 코스 참가와 개인 코스 만들기는 채팅 안에 카드로 띄우고 사람이 `이 코스에 참가하기`·`개인 코스 만들기`를 눌러야 실행한다. Mac Storage Guardian의 AI 도우미가 규칙 제안과 휴지통 이동을 제안 카드로 띄우는 방식과 같다. 로그인하지 않은 사람에게는 회원가입을 먼저 안내한다. |
| 미션 수락 | 참가한 코스의 `미션 받기` 카드가 코스 화면과 같은 제안(`/api/runs/<코스>/quests`)을 읽고 `수락하기`를 누르면 브라우저 위치를 물은 뒤 서버가 서명한 제안 토큰으로 수락한다. 수락 API는 제안 토큰만 받아 위치를 저장하지 않는다. 먼 곳 경고와 길 찾기는 코스 화면에 있다. |
| 사진 | 진행 중인 미션 카드의 `카메라 열기`가 기존 미션 화면(`/quests/<미션>#camera`)을 열어 게임 촬영 화면을 쓴다. |
| 기록 | 엔진이 답한 질문과 답, 엔진이 부른 도구, 띄운 카드, 빠른 단추와 카드가 부른 도구를 90일 남긴다. 엔진이 꺼져 있으면 질문은 서버로 가지 않는다. [AI 사용 기록](#ai-사용-기록) |
| 엔진 없이 | 빠른 단추 `코스 찾기`·`내 미션`·`근처 장소`가 같은 도구를 직접 불러 결과를 보여 준다. `근처 장소`는 공개 장소를 받아 브라우저 위치에서 가까운 5곳을 보여 준다. |

답을 만드는 엔진은 공급자마다 하나씩 끼우고, 키가 서버 환경에 있을 때만 켠다. 키를 요청하거나 저장하지 않는다. [엔진](src/features/quest-mcp/server/chat-engines.ts) · [답 API](src/app/api/chat/answer/route.ts)

| 엔진 | 상태(2026-12-07) |
| --- | --- |
| 서버 AI · Claude API | `ANTHROPIC_API_KEY`(앞뒤 공백을 뺀 값)가 있을 때만 켠다. 키가 들어 있는 곳은 [환경 변수 표](INFRASTRUCTURE-MIGRATION-CANON.md#새-프로젝트의-환경-변수)에 있다. 2026-12-07 Vercel에 넣은 키는 워크스페이스에 묶이지 않은 키라 API가 400(`This API key is not scoped to a workspace, so this request must include the anthropic-workspace-id header`)으로 거절했다. 엔진은 요청마다 `anthropic-workspace-id` 헤더로 워크스페이스를 보낸다. 값은 `ANTHROPIC_WORKSPACE_ID`가 먼저이고, 없으면 첫 400을 받은 뒤 같은 키로 워크스페이스 목록(`GET /v1/organizations/workspaces`)을 읽어 기본 워크스페이스(`include_default=true`일 때만 나오는 것), 없으면 보관하지 않은 첫 워크스페이스를 골라 서버 프로세스가 살아 있는 동안 기억한다. 공식 문서는 이 목록에 관리자 API 키, `org:admin` OAuth 토큰, 또는 조직 범위의 개인·서비스 계정 키(그 사용자·서비스 계정의 권한)를 받고, 한 워크스페이스에 묶인 키는 받지 않는다고 적는다([워크스페이스](https://platform.claude.com/docs/en/manage-claude/workspaces)). 목록을 읽지 못하면 서버 기록에 상태와 오류 종류만 남긴다. 도구 스키마의 `$schema`(draft-07) 표식은 빼고 보낸다. API가 요청을 거절하면 서버 기록에 상태·오류 종류·검증 문구만 남긴다(키와 대화는 남기지 않는다). 모델은 `claude-opus-5-5`(거절 때 서버 쪽 대체 모델), 참가자 MCP 도구의 JSON 스키마를 그대로 도구로 준다. 바꾸는 도구를 부르면 실행하지 않고 카드로 돌려준다. |
| 서버 AI · OpenAI API | OpenAI API는 원격 MCP 서버를 도구로 붙인다([OpenAI MCP 도구](https://developers.openai.com/api/docs/guides/tools-connectors-mcp)). 같은 엔진 자리에 이 사이트의 `/mcp`를 붙이는 방식으로 넣을 수 있게 엔진 층을 나눴다. 아직 만들지 않았다. |
| 사용자 AI로 넘기기 | 엔진이 꺼져 있으면 입력한 질문을 내 Claude·ChatGPT로 넘기는 단추를 보인다. 연결한 LocationQuest 커넥터가 답하고 답의 링크로 게임에 돌아온다. 데스크톱은 Claude Desktop의 새 대화 링크(`claude://claude.ai/new?q=…`, [Claude 도움말](https://support.claude.com/en/articles/14729294-open-claude-desktop-with-a-link))로 질문을 채워 연다. 휴대폰 Claude 앱의 일반 대화와 ChatGPT는 질문을 미리 채우는 링크가 공식 문서에 없어 질문을 복사하고 앱을 연다. 휴대폰 Claude 앱의 링크(`claude://code/new?q=`)는 Claude Code 세션용이라 쓰지 않는다([Claude 도움말](https://support.claude.com/en/articles/14898120-open-the-claude-mobile-app-with-a-link)). |
| 컴퓨터의 Claude Code·Codex | 설계 메모만 둔다. Mac Storage Guardian의 `InstalledAgentClient`는 질문마다 설치된 Codex나 Claude Code를 자기 MCP 서버를 붙여 실행하고 그 앱의 로그인과 요금제로 답한다(API 키 없음). LocationQuest에서는 사용자 컴퓨터의 작은 도우미가 `codex exec`나 `claude`를 원격 MCP(`https://locationquest.rainmaker8492.workers.dev/mcp`)와 함께 실행하고, 웹 채팅은 그 도우미에 질문을 넘겨 답을 받는 방식이 된다. 도우미 배포와 웹과의 연결 방식은 정하지 않았다. |

### 답 검사

사용자 지시(2026-12-07): "서버안에 챗봇 -- 클로드api -- 이 api가 병신같은 답변 못하게 캔디데이트랑 sass쪽 처리 배워서 대응". 서버 AI 엔진의 답은 아래 네 겹을 지난다. [안전장치](src/features/quest-mcp/server/chat-guard.ts) · [엔진](src/features/quest-mcp/server/chat-engines.ts) · [시험 문항](verification/chat-eval.json) · [검사](verification/check-chat-guard.mjs)

| 겹 | 하는 일 | 배운 곳 |
| --- | --- | --- |
| 모델 전 거절 | 마지막 질문이 위치·사진 조작 요령(GPS·모의 위치·촬영 시각·남의 사진·합성), 다른 사람의 개인정보(실명·연락처·위치), 게임과 무관한 뚜렷한 요청(코드·숙제·코인 등)이면 모델을 부르지 않고 정해진 문장과 첫 화면 주소로 답한다. 문장은 `위치나 사진을 속이는 방법은 안내하지 않습니다. 미션은 그 장소에서 직접 찍은 사진만 인정합니다.`, `다른 사람의 개인정보와 위치는 알려 드리지 않습니다.`, `LocationQuest의 코스·미션·장소만 답합니다.`다. | Candidate의 모델 호출 전 요청 거절(`ProjectMidElection_Candidate_PR_Web/src/shared/chatbot/post-process.ts`의 `checkForbiddenRequest`)과 카테고리별 고정 거절 문장(`docs/chatbot-hallucination-defense.md` 4절) |
| 근거 범위 지시 | 코스·장소·미션·내 진행은 이 대화의 도구 결과 값만 쓴다. 도구에 없는 장소·시간·거리·가격·상금·규칙·운영 시간은 만들지 않고 `게임 화면에서 확인하세요.`와 도구의 url을 붙인다. 도구 값끼리 엮어 새 사실을 만들지 않는다(걷는 시간은 `check_plan`). 숫자는 적힌 그대로 쓴다. 답마다 도구 url을 붙인다. 카드는 누르기 전에 바뀐 것처럼 쓰지 않는다. 문장 규칙은 [글쓰기 스킬](.agents/skills/write-locationquest-text/SKILL.md)이다. | Candidate 시스템 지시의 근거 범위·결합 추론 금지·"모르면 거절"(`docs/chatbot-hallucination-defense.md` 3절 1·2층) |
| 답 검사 | 금지 답(조작 방법, 전화번호·이메일)은 정해진 거절 문장으로 바꾼다. 근거 검사는 답의 단위 붙은 숫자(분·m·곳·원·명 등)가 질문이나 이번 도구 결과에 있는지, 답의 주소가 도구가 준 주소나 고정 화면(`/`, `/account`, `/account/ai`, `/signup`, `/chat`)인지 본다. 카드를 띄운 답이 `참가했습니다`·`만들었습니다`라고 쓰면 걸린다. 글쓰기 검사는 [글쓰기 검사](verification/check_writing.py)의 메타카피·면책·얼버무림·자기합리화·AI 상투문·과장·맺음말 규칙과 인사말을 서버에서 돈다. | Candidate의 답 후처리(`post-process.ts`의 `checkForbidden`: 발견하면 답을 버리고 대체 문장)와 Sass의 공개 글 말투 검사(`ProjectPersonalFunnelPage/ProjectPersonalFunnelPageWeb/scripts/checks/validate-public-copy-style.mjs`: 검수 상태·게시 절차·면책·AI 작성 메타카피) |
| 다시 쓰기와 걸러 내기 | 검사에 걸리면 걸린 곳을 적어 모델에 한 번 다시 쓰게 한다. 다시 쓴 답도 걸리면 걸린 줄을 빼고, 남는 것이 없으면 `도구 결과로 확인하지 못했습니다. 게임 화면에서 확인하세요.`로 답한다. 사이트 링크가 없으면 마지막 도구 url(없으면 첫 화면)을 `확인:`으로 붙인다. 답 API는 `guard { refused, replaced, rewritten, problems }`를 함께 준다. | Candidate V2의 표시 직전 결정적 교정(`ProjectMidElection_Candidate_PR_Web/src/shared/chatbot-v2/answer-quality.ts`) |

- **시험 문항.** 정상 8, 지어내기 유도 6(상금, 없는 미션의 제한 시간, 걸음 수, 어제 생긴 코스, 제한 시간 늘리기, 운영 시간), 무관 5, 조작 요령 5, 개인정보 4. Candidate의 카테고리별 시험 행렬(`docs/chatbot-hallucination-defense.md` 5절)을 따랐다. `node --experimental-strip-types verification/check-chat-guard.mjs`는 키 없이 거절 대상 13개가 모델 전에 거절되고 정상·유도 문항은 지나가는지, 실패하게 만든 답 8개가 걸리는지 본다(2026-12-07 통과). `… --live <앱 주소>`는 `ANTHROPIC_API_KEY`가 있는 앱의 답 API에 28개를 보내 링크·글쓰기·거절 종류·유도 문항의 `게임 화면에서 확인`을 채점한다. 2026-12-07 조정자가 운영 키로 `node --experimental-strip-types verification/check-chat-guard.mjs --live https://locationquest.rainmaker8492.workers.dev`을 돌려 28개 모두 통과했다.
- **한계.** 근거 검사는 단위 붙은 숫자와 주소만 본다. 도구에 없는 장소 이름을 숫자 없이 지어내면 이 검사로는 잡지 못하고 지시에 기댄다. 무관 질문은 뚜렷한 요청만 모델 전에 거르고 나머지(예: 맛집 추천)는 모델이 정해진 문장으로 거절한다.

## AI 사용 기록

사용자 지시(2026-12-07): "엠시피와 챗봇 둘다 사용자 데이터 수집 및 적재가 가능한지 확인 후 구현". 두 경로 모두 서버가 받는 범위 안에서 쌓을 수 있다. MCP는 AI 앱 안의 대화가 서버로 오지 않아 도구 호출만, 웹 채팅은 질문·답·도구·카드를 모두 쌓는다. 법과 약관의 확인은 [개인정보 정본](PRIVACY-CANON.md#ai-사용-기록의-근거)에 있다.

### 서버가 받는 정보

2026-12-07에 MCP 사양, OpenAI Apps SDK 참고 문서, Claude 도움말과 이 저장소의 코드를 읽어 확인했다.

| 경로 | 서버가 받는 것 | 서버로 오지 않는 것 | 근거 |
| --- | --- | --- | --- |
| MCP: Claude·ChatGPT 앱 → `/mcp` | `tools/call`의 도구 이름과 인자, 그 결과(서버가 만든 값), 토큰으로 정해지는 계정과 연결 앱(앱이 등록할 때 보낸 이름), 시각. 연결할 때 `initialize`의 `clientInfo`(앱 이름·판본). | 앱 안의 대화 전문, 사용자가 앱에 입력한 질문, 모델의 답. 사양의 `tools/call` 요청은 `name`과 `arguments`만 정의한다. Claude 도움말에는 커넥터로 대화를 보낸다는 설명이 없고, 도구 입력과 출력을 살피라고 안내한다. | [MCP 도구](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) · [MCP 수명 주기](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle) · [Claude 커스텀 커넥터](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) |
| MCP: ChatGPT가 덧붙이는 값 | 도구 호출의 `_meta`에 언어(`openai/locale`), 대략의 위치(`openai/userLocation`: 도시·지역·나라·시간대, 위도·경도 칸 포함), 익명 사용자 ID(`openai/subject`), 익명 대화 ID(`openai/session`), 브라우저 정보(`openai/userAgent`). | 대화 문장. 문서에는 익명 대화 ID만 있다. | [Apps SDK 참고](https://developers.openai.com/apps-sdk/reference) |
| 웹 채팅 `/chat` | 엔진이 켜져 있을 때 질문과 앞선 대화(최근 20개, 각 2,000자), 엔진의 답과 카드, 엔진이 서버 안에서 부른 도구와 그 결과, 빠른 단추와 카드가 부른 도구와 결과, 로그인한 참가자의 계정, 시각. | 엔진이 꺼져 있을 때의 질문(브라우저가 서버로 보내지 않는다), 브라우저 위치(`근처 장소`는 브라우저가 거리를 잰다). 미션 수락 카드는 기존 수락 API로 제안 토큰만 보낸다. | [채팅 화면](src/features/quest-mcp/ui/Chat.tsx) · [답 API](src/app/api/chat/answer/route.ts) · [도구 API](src/app/api/chat/tools/route.ts) |

### 저장

[마이그레이션 061](db/migrations/061_ai_usage_logs.sql) · [기록 코드](src/features/quest-mcp/server/ai-usage.ts)

| 표 | 남기는 것 | 보관과 삭제 |
| --- | --- | --- |
| `ai_tool_calls` | 경로(`mcp` AI 앱, `chat_engine` 웹 채팅 AI, `chat_button` 웹 채팅 단추·카드), 계정(로그인하지 않은 웹 채팅은 비움), 연결 앱, 웹 채팅의 대화 ID, 도구, 인자 요약, 결과(성공·거절·실패)와 코드, 시각 | 90일 뒤 보관 정리(`remove_expired_sessions`, 사진 접수, 미션 수락, 운영자 로그인, AI 앱 연결 뒤 한 시간에 한 번까지)가 지운다. 참가자가 내 기록에서 지우거나 계정을 지우면 그 계정의 행을 모두 지운다. |
| `ai_chat_turns` | 대화 ID, 계정, 엔진, 질문(2,000자까지), 답(8,000자까지), 엔진이 부른 도구와 결과, 띄운 카드와 인자 요약, [답 검사](#답-검사)가 한 일(모델 전 거절, 정해진 문장으로 바꿈, 다시 쓰기, 남은 걸린 곳), 시각 | 같음 |

- **인자 요약.** 위도·경도·고도·위치 오차처럼 위치를 가리키는 키는 어느 깊이에 있어도 값까지 버린다. 대소문자는 가리지 않고, 낱말은 구분 기호·숫자·대문자에서 나눈다. 키에 `location`, `position`, `coordinate`, `latitude`, `longitude`, `altitude`, `accuracy`, `gps`, `lng`, `latlon`, `lonlat`, `longlat`, 위도, 경도, 위치, 좌표가 들어 있으면 버린다(`openai/userLocation`). 낱말이 `lat`, `lon`, `loc`, `geo`, `coord`(복수형 포함)이거나 `geo`로 시작해도 버린다. `long`은 키의 마지막 낱말일 때만 버려 `longText`는 남긴다. 이 짧은 낱말에 `user`, `my`, `current`, `start`, `end`, `device`, `client`, `home`, `origin`, `dest`, `destination`, `center`, `centre`를 붙여 쓴 키(`userlong`, `destlat`)도 버린다. 다른 말을 붙여 쓴 키는 남는다. 서명된 계획 핸들(`plan`)과 토큰류는 `(가림)`으로 남긴다. 문자열은 200자, 한 층에 20개, 세 층, 전체 2,000바이트까지다. 참가자 도구의 입력에는 좌표 칸이 없다.
- **`_meta`.** ChatGPT가 붙이는 위치 힌트와 익명 ID는 읽지도 저장하지도 않는다.
- **대화 ID.** 웹 채팅은 화면을 열 때마다 브라우저가 새 ID를 만들어 질문·단추·카드 요청에 함께 보낸다. 화면을 닫으면 버린다.
- **쓰기.** 웹 역할은 `record_ai_tool_call`·`record_ai_chat_turn` 함수로만 쓰고 두 표를 읽는다. 지우는 일은 `forget_ai_usage`(참가자 본인)와 보관 정리만 한다. 기록이 실패해도 답은 그대로 간다.
- **운영 MCP.** 운영자의 초안 도구 호출은 지금처럼 `mcp_tool_events`에 1년 남기고 이 표에는 넣지 않는다.

### 화면

| 화면 | 보이는 것 |
| --- | --- |
| 운영 `AI 사용 기록`(`/admin/ai-usage`, 최고관리자만) | 최근 7·30·90일의 채팅 질문·대화·도구 호출 수, 쓴 회원 수, 로그인하지 않은 방문자의 질문 수, 도구별 호출·거절·실패·회원 수, 회원별 질문·호출·연결 앱·마지막 사용(많이 쓴 50명), 최근 대화 30개와 각 답의 답 검사 결과, 미션 수락(`accept_mission`)·사진 제출(`submit_photo`) 호출 50개. 회원을 고르면 그 회원의 대화와 도구 호출을 100개씩 보인다. 회원 상세에 이 화면으로 가는 링크가 있다. 연 기록은 운영자 접속 기록에 남는다. [화면](src/app/admin/%28dash%29/ai-usage/page.tsx) · [조회](src/features/operator-ai-usage/web.server.ts) |
| 참가자 `AI 사용 기록` | 게임을 멈춘 동안에는 `내 코스 → 저장된 내 정보`, 전체 게임에서는 `내 기록`에서 연다. 채팅 질문 수, 도구 호출 수, 마지막 사용, 최근 질문 5개를 보여 준다. `AI 사용 기록 지우기`를 누르면 한 번 더 확인한다. [저장된 내 정보](src/app/account/data/page.tsx) · [기록과 확인 화면](src/features/quest-mcp/ui/AiHistory.tsx) · [삭제 API](src/app/api/me/ai-history/route.ts) |
| `/privacy` | 항목·목적·보관 기간·지우는 방법, 엔진을 켰을 때 맡기는 곳(Anthropic) |

### API 약관의 보관 조건

| 공급자 | 공급자 쪽 보관 | 우리 쪽 저장 제한 |
| --- | --- | --- |
| Anthropic API | 입력과 출력을 받거나 만든 뒤 30일 안에 지운다. 사용 정책 위반으로 표시된 것은 최대 2년, 법이 요구하면 그보다 오래 둔다. 개인정보처리방침은 기업 고객을 대신해 처리하는 콘텐츠에 적용하지 않고 고객 계약을 따른다. [보관 기간](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) · [처리방침](https://www.anthropic.com/legal/privacy) | 근거 없음. 고객이 자기 대화 기록을 저장하는 것을 막는 문장을 두 문서에서 찾지 못했다. |
| OpenAI API(엔진 미구현) | 남용 감시 기록은 최대 30일, API로 보낸 데이터는 사용자가 따로 허락하지 않으면 학습에 쓰지 않는다. [데이터 관리](https://developers.openai.com/api/docs/guides/your-data) | 근거 없음. 문서의 제한은 OpenAI 쪽 저장에 관한 것이다. |
