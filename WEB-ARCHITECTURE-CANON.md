# Next.js·React 웹 구조 정본

[정본](CANONICAL.md#문서-등급) · [PRD LQ-05·LQ-06](PRD.md#첫-시험-범위)

**Next.js App Router와 TypeScript로 웹·API를 한 앱에 둔다. React는 약식 FSD의 네 계층을 쓴다.** 서버에서 퀘스트·접수·심사 상태를 읽고, 카메라·위치·타이머·업로드만 브라우저에서 처리하도록 설계한다. 첫 구현은 [시간 제한 퀘스트·사진 인증 구현 정본](TIMED-QUEST-EVIDENCE-CANON.md)을 따른다. 로컬·Cloudflare·Neon·GCP 배치는 [인프라·마이그레이션 정본](INFRASTRUCTURE-MIGRATION-CANON.md)에 있다.

코스 화면은 서버가 고른 수락 가능 과제 또는 이미 수령한 과제를 보여 준다. 참가자가 수락을 누르면 서버가 발급하고 미션 화면을 연다. 참가자 AI 앱은 [참가자 MCP](USER-LLM-CANON.md#권한과-도구)로 연결한다. 참가·개인 코스·미션 수락·사진 제출 도구도 게임 API와 같은 서버 함수로 게임 상태를 바꾼다. 로컬 시험 세션은 홈에서 종료한다. 서버는 같은 출처 요청에서만 세션 쿠키를 지운다.

링크는 눌렀을 때 다음 화면을 읽는다. 다음 미션으로 가는 대표 버튼만 미리 읽는다. [링크](src/shared/ui/Link.tsx)

페이지 배치·색·버튼·반응형 구현은 [시각 디자인 정본](VISUAL-DESIGN-CANON.md)을 따른다. 코스 홈·퀘스트·탐색 지도·사진 제출의 첫 화면과 그래픽 비교는 [모바일 웹과 게임 지도 제작 검토](research/WEB-GAME-SCREEN-REVIEW.md)에 있다.

## 익명 계정

사용자 지시(2026-12-07): "회원가입 - 닉네임 / 암호 / 암호재입력 -> 무조건 가입 / 소셜로그인은 후순위". 참가자는 `/signup`에서 닉네임·비밀번호·비밀번호 재입력 세 칸으로 가입하고 `/login`에서 로그인한다. 가입하지 않고 익명으로 시작하는 길도 남긴다. 근거는 `ProjectRoadRage/research/BENCHMARK_GEOJIMAP.md` §3.3의 거지맵 번들 분석이다. 거지맵은 익명 세션을 주고 닉네임과 비밀번호로 작성자를 확인한다. DC는 이름과 이메일을 파기하고 이메일 대신 보안 코드를 쓰기로 했다. [보안뉴스 보도](https://m.boannews.com/html/detail.html?idx=103310)

| 동작 | 저장과 판정 |
| --- | --- |
| 회원가입 | `/signup`의 닉네임·비밀번호·비밀번호 재입력. 거절은 닉네임 중복·형식, 비밀번호 8자 미만, 두 비밀번호 불일치뿐이고 각 칸 아래에 한 줄로 쓴다. 익명으로 하던 사람은 그 계정에 닉네임을 붙여 기록이 이어진다. 처음 온 사람은 계정과 닉네임을 한 트랜잭션에서 만들어 닉네임이 겹치면 계정이 남지 않는다. 가입하면 로그인된 채 `next` 화면(없으면 첫 화면)으로 간다. [가입](src/features/anonymous-account/web.server.ts) |
| 로그인 | `/login`의 닉네임·비밀번호. 저장된 값과 비교만 하므로 닉네임 2~20자, 비밀번호 1~100자를 받는다. 띄어쓰기가 든 시연 참가자 닉네임과 [시연 기록 스크립트](DEMO-SCRIPT.md#시연-기록-넣기와-지우기)의 `password`로 정한 비밀번호가 여기로 들어온다. 같은 화면의 `비밀번호를 잊었습니다`에서 복구코드로 새 비밀번호를 정한다. 이용 정지된 회원은 비밀번호가 맞으면 세션 없이 `이용이 정지된 계정입니다.`를 받는다([회원 관리](OPERATOR-SECURITY-CANON.md#회원-관리)). 참가자 화면 머리글은 가입 전에 `로그인 · 회원가입`, 가입 뒤에 닉네임과 `로그아웃`을 보여 준다. |
| 익명 입장 | 로그인하지 않은 사람이 참가하기를 누르면 회원가입·로그인을 먼저 보여 주고, 그 아래 `가입하지 않고 시작`을 누르면 서버가 계정과 세션을 만든다. 세션은 마지막으로 미션을 수락한 날부터 90일 동안 유지한다. |
| 닉네임 | 닉네임은 대소문자를 가리지 않고 한 사람만 쓴다. 비밀번호는 PBKDF2-SHA256(100,000번) 해시(`p1`)로 저장한다. 2026-12-20 전에 저장한 scrypt 해시(`s1`)도 확인한다. |
| 복구코드 | 서버가 만든 100비트 코드의 SHA-256만 저장한다. 가입은 막지 않고, 가입 뒤 이동한 화면 위에 한 번 띄운다(그 탭에서 닫을 때까지). 닫으면 다시 볼 수 없다. 코드로 비밀번호를 바꾸면 새 코드를 주고 기존 세션을 모두 끝낸다. |
| SNS 연동 | 로그인한 계정에서 시작한다. `accounts.sns_ids`에 `snsType:snsId` 값을 추가한다. 이미 다른 계정에 연동된 SNS는 거절한다. |
| 시도 제한 | 닉네임마다 5분에 10번 확인한다. 비교 전에 횟수를 먼저 센다. 운영자 계정의 상한은 [최고관리자 계정](OPERATOR-SECURITY-CANON.md#최고관리자-계정)에 있다. |
| 요청 상한 | 한도는 아래 [요청 상한](#요청-상한) 표다. 넘으면 `429 TOO_MANY_REQUESTS`다. 통신망 주소는 서버 키로 해시한 값만 저장하고 시간이 지난 값은 보관 정리(사진 접수, 미션 수락, 운영자 로그인, AI 앱 연결 뒤 한 시간에 한 번까지)가 지운다. IPv6는 앞 64비트로 센다. 접속 주소는 `x-forwarded-for`만 읽고, 없으면 `unknown` 한 칸에서 함께 센다. [상한](src/shared/server/request-limit.ts) · [같은 통신망의 상한](INFRASTRUCTURE-MIGRATION-CANON.md#같은-통신망의-상한) |
| 계정 지우기 | 닉네임, 로그인, 사진, 거리 기록을 지우고 순위에서 뺀다. 운영 권한이 있으면 거절한다. [저장 항목](PRIVACY-CANON.md#저장-항목) |
| 최고관리자·운영자 | 참가자 계정이 아니다. 별도 운영자 계정(아이디 `admin` 등)으로 관리자 사이트 `/admin/login`에서 아이디와 비밀번호로 로그인한다. 비밀번호가 없는 계정은 로그인할 수 없고, 첫 비밀번호는 DB 소유자의 비밀번호 명령으로만 정한다. 참가자 계정은 운영 역할을 받지 않는다. [최고관리자 계정](OPERATOR-SECURITY-CANON.md#최고관리자-계정) |

실제 상금을 지급하기 전에는 한 사람이 여러 익명 계정으로 받는 경우의 지급 조건을 정한다.

### 요청 상한

이름은 코드의 상한 이름이다.

| 이름 | 한도 | 세는 단위 | 쓰는 곳 |
| --- | --- | --- | --- |
| `join` | 시간당 3,000 | 통신망 | 계정 없이 오는 새 참가(가입하지 않고 시작, 초대 코드 참가, 처음 가입, 게임 멈춤 동안 AI 앱 연결 승인으로 만드는 계정) |
| `password` | 시간당 5,000 | 통신망 | 참가자 로그인·비밀번호 복구, 운영자 로그인 |
| `password_name` | 시간당 20 | 닉네임. 운영자는 아이디, 로그인한 적이 있는 브라우저면 그 브라우저 | 같은 이름에 대한 로그인·복구 |
| `operator_new` | 5분에 4 | 아이디 | 그 아이디로 로그인한 적이 없는 브라우저의 [운영자 로그인](OPERATOR-SECURITY-CANON.md#최고관리자-계정) |
| `nickname` | 시간당 60 | 계정 | 익명 계정의 회원가입·닉네임 등록 |
| `accept` | 시간당 200 | 계정 | 미션 수락, 장소 건너뛰기, 코스 참가(AI 앱·AI 채팅), AI 앱의 미션 수락 |
| `photo` | 시간당 600 | 계정 | 촬영 세션 만들기와 사진 파일 올리기 |
| `place` | 시간당 200 | 계정 | 장소 제보 |
| `check` | 시간당 2,000 | 통신망 | 휴대폰 점검 사진 시험 |
| `checks` | 시간당 3,000 | 모두 합쳐 | 휴대폰 점검 |
| `mcp_read` | 분당 20 | 계정(로그인하지 않은 AI 채팅은 통신망) | AI 앱의 도구 호출, AI 채팅의 도구 |
| `mcp_plan` | 시간당 60 | 계정(로그인하지 않은 AI 채팅은 통신망) | `check_plan`·`create_personal_course`·`submit_photo`, 운영 초안 미리 보기·저장, AI 채팅의 답 |
| `mcp_client` | 시간당 300 | 통신망 | AI 앱 등록 |
| `mcp_document` | 시간당 60 | 통신망 | 서버가 AI 앱의 정보 문서를 읽으러 나가는 횟수. 10분 안에 읽은 문서와 등록한 앱은 세지 않는다 |
| `mcp_documents` | 시간당 1,000 | 모두 합쳐 | 위와 같은 횟수 |
| `mcp_token` | 시간당 3,000 | AI 앱(없으면 통신망) | AI 연결 토큰 발급 |
| `mcp_unauthorized` | 시간당 3,000 | 통신망 | 토큰 없는 MCP 요청 |
| `failures` | 시간당 3,000 | 통신망. 서버 프로세스의 메모리에서 센다 | 화면 오류 보고(`POST /api/failures`) |

### 게임을 멈춘 동안의 API

`LOCATIONQUEST_FULL_GAME=on`이 아니면 [멈춤 스위치](src/shared/service.ts)를 처리 함수의 첫 줄에서 읽고 `404 NOT_FOUND`로 답한다. 로그인 확인, 요청 상한, DB, 외부 모델, 사진 변환보다 앞이다. [멈춘 API 시험](verification/check-paused-api.test.mjs)은 `src/app`의 모든 API를 닫는 것과 여는 것으로 나눈다. 어느 쪽에도 없는 새 API가 있으면 실패한다.

| 묶음 | 닫는 API(`/api` 아래) |
| --- | --- |
| 회원가입·참가자 로그인 | `session/signup`, `session/login`, `session/recover`, `session/nickname`, `session/start`, `session/callback` |
| 코스 참가·미션 | `programs/join`, `programs/[id]/join`, `runs/[runId]/quests`, `runs/[runId]/race`, `quests/[issueId]`와 그 아래 `expire`·`skip` |
| 사진 제출 | `quests/[issueId]` 아래 `capture-sessions`(열기·파일·버리기)와 `submissions` |
| 순위·점수 | `rankings`, `me/record`, `rewards/[awardId]/claim` |
| AI 채팅·휴대폰 점검 | `chat/answer`, `chat/tools`, `check` |

`me/next`와 `me/places`는 지도가 부르므로 열어 두고 참가자의 개인 코스와 빈 목록만 답한다. 지도가 방문을 알리는 `visits`와 운영자가 저장한 코스와 고친 행사·명소를 받는 `map/argos-course`·`map/tours`·`map/sights`도 연다. AI 앱 연결, 개인 코스, 장소 제보, 저장된 내 정보와 삭제, 운영자 API도 연다. 사진 미리보기의 작은 그림은 멈춘 동안 운영자에게만 만든다.

## 운영 후보의 참가자 로그인

로그아웃은 현재 웹 세션만 종료한다. 인가 응답을 뒤로 가기로 재전송해도 이후 로그인 세션은 그대로 유지한다. 인가 계정을 다른 참가자에게 연결할 때 옛 연결을 먼저 삭제하며 해당 연결에서 발급한 세션은 함께 종료한다. [추가 과제 A0976–A0978](AUDIT-EXPANSION.md)

OpenID Connect 연결은 HTTPS 게임 출처, 인가 서버, 클라이언트 자격이 설정됐을 때만 연다. 홈은 참가 등록된 프로그램의 공개 코스와 본인의 최근 미션, 받지 않은 보상을 보여 준다. 로그인하지 않고 미션·코스·장소 제보 주소를 열면 로그인한 뒤 그 주소로 돌아간다. 인가 서버에서 확인한 발급자와 사용자 식별자를 이미 등록한 내부 참가자에 대응한다. 이름·이메일은 계정 연결 키로 사용하지 않는다. 연결이 없는 계정은 기존 계정이나 역할을 얻지 않는다.

로그인 요청은 5분 동안 유효한 암호화된 HttpOnly 쿠키에 콜백 상태·PKCE·nonce를 보관한다. 서명과 값이 맞는 ID 토큰을 확인하면 게임 세션을 별도 발급한다. 브라우저에는 무작위 게임 세션 쿠키만 주고 DB에는 SHA-256 다이제스트와 만료만 기록한다. 홈에서 종료하거나 관리자가 계정 연결을 삭제하면 해당 서버 세션을 삭제한다. 연결을 다른 계정으로 옮길 때는 기존 연결과 세션을 먼저 삭제한다. 로컬 시험 로그인과 MCP 읽기 토큰은 각각의 기존 경로를 사용한다. [OpenID Connect 코드 교환](https://github.com/panva/openid-client/blob/main/docs/functions/authorizationCodeGrant.md)

## 약식 FSD와 의존성

운영 CMS 화면과 브라우저 BFF의 인증·권한 확인, 요청 범위와 비공개 응답은 [운영 CMS·계정·웹 보안 정본](OPERATOR-SECURITY-CANON.md)을 따른다. Next.js 진입점은 기능별 서버 모듈을 호출한다.

| 계층 | 책임 | 접근 범위 |
| --- | --- | --- |
| `src/app` | Next 페이지·레이아웃·Route Handler, 인증된 요청 진입, 화면 조립과 HTTP 결과 변환 | 명시된 기능·도메인·공통 진입점 |
| `src/features/<이름>` | 사용자 행동 단위. 미션 시작, 사진 촬영·제출, 심사 화면·서버 처리 | 자기 기능 내부, `entities`, `shared` |
| `src/entities/<이름>` | 퀘스트·증빙의 타입, 상태 규칙·저장소, 여러 기능에서 사용하는 도메인 UI | 자기 도메인과 `shared`. 도메인 간 조합은 기능에서 수행 |
| `src/shared` | 업무 독립 UI, DB 접속·트랜잭션, 인증 세션 읽기, 파일 저장, HTTP | `shared` 내부 |

SaaS 웹의 네 계층과 명시된 공개 진입점, Candidate의 App Router·서버용 저장소와 클라이언트 DB 차단 규칙을 참고했다. Next의 `app`이 화면을 조립하므로 별도 `pages`·`widgets` 계층은 두지 않는다. 기능끼리 직접 import하거나 경유해서 참조하는 코드와 순환 의존을 막는다. 사진 제출과 심사처럼 한 화면에 여러 기능이 필요하면 `app`에서 조립한다. 공개 진입점은 읽을 코드, UI, 서버 용도를 이름으로 구분한다. 범용 `index.ts`에 서버 저장소와 브라우저 훅을 같이 내보내지 않는다. [로컬 참고 원본](sass/SOURCES.md#약식-fsd와-웹-구조)

## 지도·게임 코드의 층

지도와 전투 코드(`game-map/src`, `game-mode/src`)는 아래 표에서 자기 층과 허용한 층만 부른다. 층과 다른 폴더에 있는 파일은 [층 목록](verification/map-structure/layers.mjs)에 이름으로 적는다.

| 층 | 있는 것 | 부르는 층 |
| --- | --- | --- |
| 공용 | 다시 쓰는 풀, 버퍼와 텍스처 해제, 좌표와 치수, 두 모드가 함께 쓰는 저장·언어·아이콘·소리 설정(`shared/`) | 공용 |
| 지도 자료 | 조각 번호와 받기, 물·땅·길·숲의 값 계산(`mapped/`) | 공용 |
| 지도 그림 | 조각 조립, 재질, 카메라, 원경, 2D 지도, 광고판(`world-real/`, `pixel-real/`, `illustration/`, `ads/`) | 공용, 지도 자료 |
| 게임 규칙 | 전차, 무기, 적, 호위전차, 효과, 소리(`game-mode/src`) | 공용 |
| 전투 연결 | 지도 위의 도로, 건물 파괴, 웨이브, 무장고, 전술 지도(`battle/`) | 공용, 지도 자료, 지도 그림, 게임 규칙 |
| 화면 | 시작 파일, 탐색 화면, 음악 플레이어, 지도 한 장을 여닫는 파일 | 치트를 뺀 모든 층 |
| 치트 | 상황 설정, 치트 판, 한 번에 다 돌리는 검사(`cheat/`) | 화면을 뺀 모든 층 |

- **상태의 주인.** 상태 하나는 모듈 하나만 바꾼다. 다른 모듈은 그 모듈이 낸 함수로 읽거나 시킨다. 여러 모듈이 함께 고치는 큰 객체를 돌려 쓰지 않는다. 파일만 나누고 그 객체를 넘기면 나눈 것으로 치지 않는다.
- **조립.** 나눈 모듈끼리 서로 부르지 않는다. 조립 파일 하나가 모듈을 만들고 필요한 함수만 건넨다. [건물 파괴의 조립](game-map/src/battle/ruins.js)이 떼어 내기, 무너질 차례, 무너진 기록, 바닥 파편을 이렇게 잇는다.
- **프레임마다 도는 코드.** 결과는 미리 만든 버퍼와 객체에 다시 채워 돌려준다. 전투 중에는 새 객체를 만들지 않는다. 함수의 인자도 `...args`로 모아 넘기지 않는다.
- **시험과 치트의 창구.** 모듈마다 읽는 함수와 시키는 함수를 하나의 창구로 낸다. 치트와 시험은 게임이 쓰는 함수를 그대로 부른다. 전투 코드는 치트를 모른다. 치트로 들어가는 자리는 `battle/index.js`에서 빌드 값 `__LQ_CHEAT__`로 감싼 한 줄이고, 값이 꺼진 빌드에서는 그 줄과 `cheat/` 폴더가 함께 빠진다. [헤비멕1 치트 빌드 조사](records/CHEAT-BUILD-SURVEY-20261224.md)
- **함수 길이.** 새 함수는 250줄까지 쓴다. 이미 더 긴 함수는 지금 줄 수를 [상한](verification/map-structure/known.json)으로 적었다. 상한은 줄이기만 한다.

이 경계는 헤비멕1의 코드에서 가져왔다. 헤비멕1의 게임 규칙은 화면·소리·저장 장치를 모르고, 입력과 시간을 받아 그릴 것과 일어난 일을 돌려준다. iOS, Mac, Android, 웹, Tauri는 같은 규칙 코드를 부르고 자기 화면과 소리를 맡는다. 우리 전투는 three.js 물체를 직접 움직이므로 그 경계를 층과 상태의 주인으로 옮겼다. 헤비멕1은 프레임마다 그릴 목록을 새로 만들지만 우리는 만들어 둔 풀과 버퍼를 다시 쓴다.

### 공용 지도와 두 모드

지도는 하나이고, 일반모드와 게임모드가 그 위에 자기 것을 얹는다. 두 모드는 하는 일이 다르므로 서로 부르지 않는다. 지도도 모드를 부르지 않는다. 나눈 근거는 [공용 지도와 두 모드 나누기](research/MAP-MODES-DESIGN-20261224.md)에 있다.

iOS의 Seoul Atlas와 Seoul Breach는 공용 웹 빌드에서 첫 화면과 자기 모드의 의존성 목록, 그 목록이 가리키는 파일과 필요한 공개 자료를 가져간다. 준비 단계에서 두 목록과 파일의 SHA-256을 기록한다. 앱 이름은 제품별 폴더에 넣을 때 붙인다. 네이티브 호스트는 문서 시작 시 모드를 전달하고, 첫 화면과 해당 모드의 주소를 허용한다. 모드 문서는 한 번만 쓰는 통행증을 확인한다. Atlas의 서울 자치구 목록은 탐색 안에서 열고, 탐색과 전투를 끝내면 서울 비행 화면으로 돌아간다. 웹과 기존 통합 앱은 첫 화면에서 모드를 고른다. [모드별 파일 선택](tauri/scripts/files.mjs) · [진입 규칙](game-map/src/shared/entry-pass.js)

웹의 `atlas.sass.studio`와 `breach.sass.studio`는 워커가 다른 모드와 관리·로그인 경로를 닫는다. [단독 도메인의 경로 차단](INFRASTRUCTURE-MIGRATION-CANON.md#단독-도메인의-경로-차단)

공용 웹 빌드는 Vite가 만든 모드별 파일 목록과 의존 파일의 SHA-256을 저장한다. 앱을 만들 때 목록과 파일의 해시를 대조한다. 내보낼 폴더를 비우거나 파일을 복사하기 전에 상위 경로의 심볼릭 링크를 확인하고, 공용 웹 빌드와 실제 경로가 겹치면 중단한다. [웹 빌드](tauri/scripts/site.mjs) · [앱에 넣을 파일](tauri/scripts/stage.mjs)

| 묶음 | 하는 일 | 있는 곳 | 부르는 묶음 |
| --- | --- | --- | --- |
| 공용 지도 | 조각 불러오기, 그리기, 카메라, 빛, 시각, 저장·언어·아이콘 | `mapped/`, `world-real/`, `pixel-real/`, `shared/` | 공용 지도 |
| 일반모드 | 구역과 장소 고르기, 관광코스, 걷는 길, 다음 장소 | `explore/`에 일마다 폴더 하나 | 공용 지도 |
| 게임모드 | 출발지와 경유지, 작전 경로, 투입, 전투, 결산 | `battle/`, `game-mode/src` | 공용 지도 |
| 홈과 기존 링크 | 서울 비행, 도시 선택, 설정 | `home.html`, `index.html` → `main.js` | 공용 지도·플랫폼·광고 |
| 둘러보기 진입 | 2D·3D, 장소, 코스, 행사 | `explore.html` → `explore-entry.js` | 둘러보기·공용 지도·플랫폼·광고 |
| 전투 진입 | 작전 선택, 투입, 복구, 결산 | `battle.html` → `battle-entry.js` | 전투·공용 지도·플랫폼·광고 |

- **지도가 내주는 자리.** 지도는 모드가 끼울 자리를 이름 붙은 함수로 내준다. 시작 파일이 모드의 모듈을 만들어 그 자리에 넣는다. 지도는 자리에 무엇이 들어왔는지 묻지 않는다. 게임모드는 [`battle/on-map/index.js`](game-map/src/battle/on-map/index.js)가 [지도 화면](game-map/src/world-real/map.js)의 `mode` 자리에 들어가고, 화면은 지도가 돌려준 `mode`로만 투입과 재출격을 부른다.
- **진입 조건.** 서버의 [지도 주소 분기](src/shared/server/map-entry.mjs)는 HTML만 고른다. 브라우저는 첫 화면의 선택을 받아 모드를 열고, 모드를 고르면 같은 탭에서 선택한 문서와 정확한 주소에 한 번 쓸 통행증을 전달한다. 뒤로·앞으로 가기나 공유된 전투 주소는 새 투입을 시작하지 않는다. 장소·코스 링크는 같은 도시에서 둘러보기를 고른 뒤 연다. [브라우저 진입](game-map/src/shared/entry-pass.js)
- **모드가 받는 것.** 모드의 모듈은 지도 객체를 통째로 받지 않고 쓸 함수만 받는다.
- **남은 의존.** 모드를 넘는 의존은 없다. `npm run check:fsd`가 새 의존을 막는다.

#### 지도 코드의 자리

지도 화면과 이어진 지도는 하는 일마다 파일 하나로 나뉜다. 고칠 곳은 아래 표에서 찾는다. `옛 이름`은 `map.js`와 `tile-world.js`에 모두 들어 있던 때(커밋 `ec1b98007`)의 함수 이름이다. 그 두 파일을 고친 브랜치를 합칠 때 같은 줄의 파일로 옮긴다.

**지도 화면.** [`world-real/map.js`](game-map/src/world-real/map.js)는 조립과 `prepare`, `snapshot`, `listBuildings`만 갖는다.

| 하는 일 | 옛 이름 | 지금 파일 | 지금 이름 |
| --- | --- | --- | --- |
| 다음 그림을 그릴지, 쉴지 | `dirty`, `suspended`, `closed`, `veiledAt`, `veil` | `world-real/map/gate.js` | `mark`, `suspend`, `close`, `veil`(첫 화면의 시각을 미루는 일은 `flight.js`의 `wait`) |
| 화면 갱신마다 한 바퀴 | `frame`, 남는 시간에 짓기 | `world-real/map/frames.js` | `frame`, `spareTime` |
| 땅 위의 그림 한 장, 화면 크기 | `draw`, `resize`, `applySize` | `world-real/map/picture.js` | `draw`, `resize` |
| 비추는 시각과 빛 | `named`, `easedReach`, `flow`, `relight`, `balanced`, `light` | `world-real/map/light.js` | `named`, `easedReach`, `flow`, `relight`, `set`, `move` |
| 첫 화면과 하강의 한 장, 내려앉을 자리 | `flightFocus`, `drawFlight`, `descend`, `startFlight`, `resumeFlight`, `clearOperationPreview` | `world-real/map/flight.js` | `focus`, `draw`, `descend`, `start`, `resume`, `dropAim` |
| 첫 화면이 떠 있는 동안 내려앉을 자리의 조각 준비 | `warmFlightTile`, `warmFlightPart`, `prepareFlightTile`, `beforeDescent`, `finishFlightUploads` | `world-real/map/flight-tiles.js` | `tile`, `part`, `place`, `landingView`, `uploads` |
| 첫 화면을 준비하고, 내려앉고, 다시 올라가기 | `prepareFlightEntry`, `leaveFlight`, `enterFlight` | `world-real/map/flight-entry.js` | `prepare`(본문은 `load`), `leave`, `enter` |
| 첫 그림 | `firstFrame`, `gatherLights` | `world-real/map/first-picture.js` | `firstPicture`, `gatherLights` |
| 고른 장소와 가까이 볼 구도 | `shifted`, `shot`, `modelAt`, `posts`, `walls`, `showAll` | `world-real/map/places.js` | `shot`, `leave`(옛 `showAll`) |
| 핀·표지·걷는 길 | `raised`, 핀 만들기 | `world-real/map/marks.js` | `raised`, `setPins`, `rest` |
| 장소와 동네로 카메라 옮기기 | `focus`, `reset`, `moveTo`, `restore`, `route`, `detailView` | `world-real/map/view.js` | 같은 이름 |
| 광고판 | `openAds` | `world-real/map/billboards.js` | `open` |
| 건물 편집기, 측정 도구 | `pick`, `draft`, `look`, `measured`, `labelSample` | `world-real/map/editor.js`, `bench.js`, `sample.js` | `buildingEditor`, `measuringHooks`, `measuredView` |

**지도에 얹는 전투.** 지도 화면에 있던 전투 코드는 `battle/on-map/`에 있다.

| 하는 일 | 옛 이름 | 지금 파일 | 지금 이름 |
| --- | --- | --- | --- |
| 전투 켜고 끄기, 재출격, 출발지 미리보기 | `setBattle`, `beginBattle`, `resortie`, `startPreview`, `mix` | `battle/on-map/index.js` | `setBattle`, `beginBattle`, `resortie`, `previewOperation`, `mix` |
| 만든 전투와 지금 켠 전투 | `battle`, `prepared`, `makeBattle` | `battle/on-map/session.js` | `now`, `prepared`, `make` |
| 투입 직전까지 준비 | `prepareBattle`, `stageBattle` | `battle/on-map/stage.js` | `prepare`, `to` |
| 전투를 만들고 첫 그림을 미리 그리기 | `warmBattle`, `warmBehindCover`, `warmStaged` | `battle/on-map/warm.js` | `load`(본문은 `build`), `behindCover`, `staged` |
| 첫 화면 준비에 함께 싣는 전투 | `prepareFlightEntry`의 전투 부분 | `battle/on-map/entry.js` | `battleRider` |
| 전투에서 탐색으로 돌아가기 | `returnView`, `stageExplore` | `battle/on-map/leave.js` | `view`, `stage` |
| 무장고 | `openArmory` | `battle/on-map/armory.js` | `open` |
| 전차를 내려놓을 자리 | `battleSite`, `previewPoint` | `battle/on-map/spots.js` | `site`, `point` |
| 유닛 모형 | `prepareBattleModels` | `battle/on-map/models.js` | `unitModels` |

**이어진 지도.** [`world-real/tile-world.js`](game-map/src/world-real/tile-world.js)에는 조각을 여닫고(`open`, `close`, `stream`), 받고(`loadEarly`, `requestTile`), 짓고(`prepare`, `nextTask`, `grow`), 붙이는(`arrive`, `join`) 일과 첫 화면(`fly`, `warmFlight`, `reserveFlightView`)이 남아 있다. 나머지는 아래 표의 파일이 맡는다.

| 하는 일 | 옛 이름 | 지금 파일 | 지금 이름 |
| --- | --- | --- | --- |
| 조각 파일 이름 조회, 층 전송과 취소, 고운 평면도용 자료 다시 읽기 | `requestNamed`, `requestLayers`, `finePlans`의 `draw`가 부르던 파일 요청 | [`world-real/tile-request.js`](game-map/src/world-real/tile-request.js) | `tileRequest`의 `requestLayers`·`requestFineLayers` |
| 눈의 자리와 시야 | `inView`, `closeEnough`, `pieceNear`, `watch` | `world-real/tile-sight.js` | `tileSight` |
| 묶음을 숨기고 보이기 | `shownParts` | `world-real/tile-shown.js` | `shownParts` |
| 달리는 동안 셰이더 엮기 | `weaveQueue` | `world-real/tile-weave.js` | `weaveQueue` |
| 고운 평면도 | `coarse`, `refine`, `refineNext`, `prepareBattlePlans`의 본문 | `world-real/tile-fine.js` | `finePlans` |
| 셰이더를 미리 그리기 | `rehearse`, `shaderKind`, `warmMeshes`, `compileTileScene`, `flightDrawables` | `world-real/tile-warm.js` | `tileWarmth`의 `warm`·`battle`·`rehearse`, 나머지는 같은 이름 |
| 편집기가 건물을 바꿔 그려 보기 | `redraw`, `dropGhost`, `onDrawn` | `world-real/tile-drafts.js` | `tileDrafts` |
| 건물을 이름과 자리로 찾기 | `buildingIn`, `buildings`, `tileOf`, `buildingAt`, `buildingPoint` | `world-real/tile-lookup.js` | `buildingLookup` |
| 자료에 다리·길·건물 기록 맞추기 | `prepare`의 첫 부분 | `world-real/tile-records.js` | `tileRecordSteps` |
| 부품 모형 받아 짓기 | `prepare`의 `wanted` 부분 | `world-real/tile-part-models.js` | `loadPartModels` |
| 벽·지붕·기초와 공공건물 | `prepare`의 `far` 세 번째, `shellMesh` | `world-real/tile-buildings.js` | `tileBuildingSteps` |
| 한옥·터미널·남산타워 같은 따로 만든 건물 | `prepare`의 `far` 여섯 번째 | `world-real/tile-own-models.js` | `tileOwnModelSteps` |
| 물과 물가 | `prepare`의 `far` 아홉 번째 | `world-real/tile-water.js` | `tileWaterSteps` |
| 나무 | `prepare`의 `far` 열 번째 | `world-real/tile-woods.js` | `tileWoodSteps` |
| 정류장·공공시설·공원의 이름판과 물건 | `prepare`의 `near` 첫 번째 | `world-real/tile-signs.js` | `tileSignSteps` |
| 차, 사람, 가까운 풀 | `prepare`의 `near` 끝의 둘 | `world-real/tile-lively.js` | `tileTrafficSteps`, `tileCrowdSteps` |
| 외벽 장식·가게·거리 물건을 칸으로 나눠 짓기 | `pieceTasks` | `world-real/tile-pieces.js` | `tilePieces` |

건물 편집기(`editor=1`)가 건물을 바꿔 그리는 동안 옛 조각은 그대로 서 있다. 새 조각은 화면 밖에서 다 짓고 다 올린 뒤 한 장에서 옛 조각과 바꾼다. 짓는 동안 온 바꾸기는 마지막 하나를 이어서 짓는다. 새 조각은 지도의 16칸(터치 기기 11칸)과 따로 둔 여벌 자리에 짓고, 세울 때 옛 조각의 자리와 맞바꾼다. 여벌 자리는 편집기에서 처음 바꿀 때 만들며 플레이 중에는 없다. 그리지 못하면 지도가 편집기에 빈 결과를 보내고, 관리자 화면은 "지도에 그리지 못했습니다"라고 알린다.

#### 읽기 창구

치트는 전투의 안쪽을 [`battle/probe.js`](game-map/src/battle/probe.js)로 읽는다. 전투는 이 파일을 부르지 않으므로 치트를 뺀 빌드에는 들어가지 않는다. 건물을 무너뜨리거나 적을 세우고 장면·렌더러를 세는 검사는 물체가 있어야 하므로 치트 빌드의 디버그 주소에서만 생기는 `window.__battle`을 쓴다. 이 손잡이는 [`cheat/inspect.js`](game-map/src/cheat/inspect.js)가 걸고 운영 빌드에는 없다.

| 함수 | 돌려주는 것 |
| --- | --- |
| `catalog()` | 무기, 부포, 자리, 지정 타격, 알림의 이름 |
| `state()` | 전투 시각, 웨이브 번호, 무너진 건물 수, 전차의 자리, 부포와 주포, 포드 게이지, 지정 타격, 호위전차, 살아 있는 적, 소리마다 재생한 수 |
| `watch(이름, 함수)` | `shot`, `hit`, `damage`, `kill`, `collapse`, `tick`이 일어날 때마다 함수를 부른다. 돌려받은 함수를 부르면 그만 듣는다 |
| `close()` | 게임의 함수를 처음대로 되돌린다 |

- `state()`는 값을 베껴서 준다. 전투의 물체는 건네지 않으므로 받은 값을 고쳐도 전투는 그대로다.
- `state()`는 부를 때마다 새 목록을 만든다. 프레임마다 볼 값은 `watch`로 듣는다.
- 알림은 게임의 함수가 끝난 뒤에 간다. 알림 객체는 다음 알림이 다시 쓰므로 부른 동안에만 읽는다.
- 피해와 격파에는 무기 이름이 없어 창구가 바로 앞의 명중에서 읽는다. 한 걸음이 끝나면 지운다.

[검사](game-map/src/battle-probe.test.js)

## 파일 구조

```text
src/
  app/                    # 페이지·레이아웃·Route Handler. admin/ 운영 화면, api/ HTTP, mcp/ 참가자·운영 MCP
  features/<행동>/
    ui/                   # 브라우저 컴포넌트
    server/               # 기능의 서버 처리. 일반 Node 실행기도 쓰는 코드는 Next 전용 import 없이 둔다
    index.ts              # UI 공개 진입점
    web.server.ts         # Next 서버용 진입점
  entities/<도메인>/
    contract.ts           # 상태·요청/응답 타입과 공개 DTO
    server/               # 조회·잠금·갱신 저장소
    web.server.ts         # 페이지·GET용 권한 검사 조회
  shared/
    server/               # 인증 세션, PostgreSQL, 사진 저장소, 요청 상한
    http/                 # 상태 코드와 안전한 오류 응답
    ui/                   # 버튼, 링크, 소리, 상태 알림
db/migrations/            # 번호가 붙은 SQL
scripts/                  # 운영 명령. 사진 검사 실행기는 별도 DB 역할을 쓴다
```

기능·도메인 폴더마다 진입 파일 첫 줄에 담당 정본 링크가 있다. 폴더 목록과 요구별 연결은 [문서 관계도](CANONICAL.md#prd-요구별-정본코드검사)에 있다.

소규모 코드는 한 파일에 유지하고, 역할이 생긴 파일부터 만든다. `*.tsx` UI와 공개 DTO·스키마에 DB 연결, 파일 토큰, 원본 위치를 포함하지 않는다. `web.server.ts`와 Next 전용 인증·서버 모듈에 `import 'server-only'`를 둔다. 페이지와 Route Handler는 이 진입점을 사용한다. 일반 Node 실행기가 사용하는 백그라운드 검사 모듈은 Next 전용 import 없이 동작하게 두고, 의존성 검사에서 클라이언트의 `server/` 및 `*.server.ts` 참조를 차단한다. 파일 이름만으로 브라우저 의존이 차단되지는 않는다. [Next.js 서버·클라이언트 구성](https://nextjs.org/docs/app/getting-started/server-and-client-components) · [Next.js 데이터 보안](https://nextjs.org/docs/app/guides/data-security)

## 탐색 지도

웹 홈과 코스 화면의 **지도** 링크는 첫 화면을 연다. 도시를 확인하고 `둘러보기`를 누르면 브라우저 렌더러가 지도를 연다. Next.js 프로덕션 빌드는 지도 번들을 같은 서비스의 `/game-map/`에 함께 배치한다. 지도 번들은 2D·3D 조립과 조작을 맡고, Next.js는 링크와 정적 파일 제공을 맡는다. 코스·촬영 인증 API와 분리하며 지도만 열어 볼 때 인증, DB, LLM이 필요하지 않다. 게임 서버가 답하면 다녀온 장소, 하던 코스의 남은 촬영 지점과 다음 미션 버튼을 더한다. 다녀온 장소는 [`GET /api/me/places`](src/app/api/me/places/route.ts)가 장소마다 한 줄(`name`, `latitude`, `longitude`, 가장 최근에 끝낸 미션의 이름과 입구)로 준다. 한 장소의 미션이 둘이거나 장소를 고쳐 코스 새 판본에서 다시 끝내도 한 번이다. 다녀온 횟수와 날짜는 쓰는 곳이 없어 주지 않는다. 장면 출처와 미터 좌표 형식은 [지형 정본](design/TERRAIN-DATA-CANON.md)에 있다.

로컬 지도 후보를 검증할 때는 빌드 뒤 합성 서버를 별도 포트에서 띄운다. 정적 HTML이 지정한 스크립트와 스타일, 정적 모듈이 참조하는 청크도 같은 주소에서 파일 형식과 바이트를 대조한다. 오래된 서버를 같은 포트에서 열면 HTML은 보이면서 재빌드로 바뀐 파일을 404로 반환할 수 있다. Safari에서 각 모드의 실제 지도와 조작을 확인한다. [시각 검사 기록](evidence/verification.md)

## Next.js 요청과 저장 코드

Route Handler는 Node 런타임에서 동작한다. 인증 세션에서 사용자 ID를 얻고, 쓰기 요청의 허용 Origin과 경로·본문·요청 키를 검증한다. 기능 서버 코드는 리소스 소유권과 역할을 확인한 뒤 트랜잭션을 시작하거나 비공개 파일을 요청한다. 저장소는 SQL·제약·잠금을 담당한다. 응답에는 화면이 쓰는 DTO와 정해진 사유만 포함한다. 요청이 없는 렌더에서는 발급·접수 같은 쓰기를 실행하지 않는다. 비공개 페이지와 API의 응답을 공유 캐시에 넣지 않는다. [Next.js Route Handler](https://nextjs.org/docs/app/api-reference/file-conventions/route) · [Next.js 데이터 보안](https://nextjs.org/docs/app/guides/data-security)

사진 제출의 [Route Handler](src/app/api/quests/[issueId]/submissions/route.ts)가 이 경계를 따른다. `requireWriteOrigin`과 `requireActor`가 출처와 세션을 확인하고, `readBoundedBody`가 본문 크기를 제한하며, `requireUuid`·`requestKey`가 ID와 요청 키를 검사한다. 기능의 `finalizePhoto`가 참가자 소유권, 촬영 세션, 마감 판정과 DB 적재를 맡는다. `json`과 `errorResponse`는 계약의 상태 코드와 `Cache-Control: private, no-store`를 적용한다. 예외의 상세는 서버 로그에 필요한 식별자와 오류 종류만 남긴다. 브라우저는 상세 SQL, 비공개 객체 키 또는 인증 토큰을 받지 않는다. [HTTP 공통](src/shared/http/response.ts) · [인증](src/shared/server/auth.ts)

## React 화면과 상태

- **서버 컴포넌트**는 첫 상태를 서버 조회 함수에서 바로 읽는다. 내부 API에 자기 요청을 보내지 않는다. 권한 확인한 DTO를 브라우저 컴포넌트에 넘긴다.
- **클라이언트 컴포넌트**는 `QuestOfferPanel`, `QuestTimer`, `CaptureAndSubmit`, `ReviewForm`처럼 브라우저 이벤트가 필요한 곳에 둔다. 촬영·업로드·접수 진행은 화면 모델에서 다루고 최종 상태는 API를 다시 읽어 표시한다. 타이머는 서버 시각과 마감을 받아 브라우저에서 계산한다. 초가 바뀔 때마다 API를 부르거나 위치·남은 시간을 전송하지 않는다. 화면 복귀·재연결 시 남은 시간이 있으면 상태를 읽는다. 표시가 0이면 만료 확인 POST를 한 번 보낸다. DB 시각과 저장된 상태로 만료 전이 여부를 결정한다.
- **사진 처리**는 권한 요청, 직접 촬영, 미리보기, 서버로 업로드, 제출 확정을 단계별로 표시한다. 촬영 화면을 닫거나 재진입할 때 카메라 스트림과 이미지 미리보기 URL을 해제한다. 새로고침 뒤 기존 발급과 접수 상태를 다시 읽고, 사진·좌표는 브라우저 영구 저장소에 남기지 않는다.
- **심사**는 지정 조건, 파일 처리 상태, 권한이 있는 사진 미리보기를 표시한다. 촬영 지점까지 거리와 위치 정확도(서버가 저장한 값)를 함께 보여 준다. 거리와 정확도를 더하고 빼서 나누는 위치 분류는 하지 않는다([판정 기준](QUEST-SYSTEM-CANON.md#4-사진위치마감-판정)). 판정 요청에는 읽어 온 발급 버전과 심사 사유를 담는다. 이미 다른 운영자가 판단을 저장했다면 최신 상태를 불러온다.

## 검색과 공유 미리보기

첫 화면과 누구나 참가하는 코스만 검색에 내놓는다. 참가자 개인 화면과 참가자 이름이 보이는 화면은 내놓지 않는다. 운영 주소 `https://locationquest.rainmaker8492.workers.dev`은 2026-12-06부터 로그인 없이 열린다. 같은 날 운영 주소에서 사이트맵의 18개 주소가 모두 200이고 아래 표의 제목·설명·정규 주소·그림·구조화 데이터를 돌려주는 것을 브라우저·Googlebot·카카오톡·Slack의 User-Agent로 읽어 확인했다. [확인 기록](AUDIT-FOLLOWUP.md#ai-앱-연결-안내와-공개-주소의-검색공유-미리보기) · [PRD LQ-05](PRD.md#첫-시험-범위)

| 화면 | 검색 | 공유 미리보기 |
| --- | --- | --- |
| 첫 화면 `/`, 방문자 첫 화면 | 색인한다. 제목 `LocationQuest · 경기도 광주시 장소 찾기 게임`, 게임 설명, `WebSite` 구조화 데이터. 정규 주소는 `/`다. 방문자에게 미리 만든 화면도 같은 값을 쓴다. | 아래 언어별 카드 |
| 코스 `/runs/<코스>` | 누구나 참가하는 코스만 색인한다. 정규 주소에서 `with`·`retry`를 뺀다. 겨루기 주소(`with`)는 보낸 사람의 이름이 보여 색인하지 않는다. 참가 전 화면에 `TouristTrip` 구조화 데이터로 이름, 설명, 장소 수, 그림을 넣는다. | 코스 지도와 번호, 코스 이름, 장소 수를 그린 1200×630 그림 `/share/<지도>.jpg`. 설명은 장소 수와 코스 카드의 거리·예상 시간·난이도, 제한 시간이 없으면 그 사실이다. |
| 순위 | 참가자 이름이 보여 robots.txt에서 막고 noindex를 붙인다. | 본 웹 영어 카드 |
| 내 기록, 저장된 내 정보, 미션, 휴대폰 점검, 장소 제보 | noindex. 세션이 없으면 개인 정보가 없으므로 크롤러가 noindex를 읽게 robots.txt에서 막지 않는다. | 본 웹 영어 카드 |
| 운영 화면, API, MCP | robots.txt에서 막고 운영 화면에 noindex·nofollow | 없음 |

첫 화면의 카드는 도메인과 언어마다 하나씩 12장(`/share/cards/{main,atlas,breach}-{en,ko,ja,de}.png`, 1200×630)이다. 언어는 `?lang=en|ko|ja|de`, 없으면 `Accept-Language`의 q 순서, 그것도 없으면 영어다. `?lang`은 미리보기 글과 그림만 바꾸고 게임의 표시 언어는 바꾸지 않는다. `og:url`에는 적힌 `lang`을 남긴다. 워커는 지도 화면 HTML에 설명, Open Graph, Twitter 태그를 넣고 `Vary: Accept-Language`를 보낸다. 앱에 담는 원본 HTML에는 넣지 않는다. 전체 코스를 켠 Next.js 첫 화면도 같은 값을 쓴다. 되돌림용 Vercel 배포의 지도 첫 화면에는 태그가 없다. 코스 밖의 다른 화면은 본 웹의 영어 카드를 쓴다. [언어와 글](src/shared/server/share-card.mjs) · [그림 생성](scripts/app-icon/cards.mjs) · [시험](src/shared/server/share-card.test.mjs)

[`/sitemap.xml`](src/app/sitemap.ts)은 첫 화면, 멈추지 않은 게임에서 누구나 참가하는 코스, 사업자 정보가 있으면 처리방침과 위치 약관을 싣는다. 주소와 [`/robots.txt`](src/app/robots.ts)의 사이트맵 줄은 `LOCATIONQUEST_WEB_ORIGIN`으로 만들고, 값이 없으면 사이트맵을 비운다. robots.txt는 [자치구 화면](#자치구-화면)의 사이트맵도 함께 적는다. 게임을 멈춘 동안 코스 화면은 noindex라 사이트맵에 싣지 않는다. 코스 목록은 방문자 조회의 30분 캐시를 함께 쓴다. 코스 그림은 [공유 그림 생성](db/places/build_share.mjs)이 코스 지도 그림과 촬영 지점 위치에서 만든다. 구조화 데이터에는 화면에 보이는 사실만 넣는다. 장소 이름은 참가하기 전 화면에 없으므로 넣지 않는다. [검사](verification/check-search-meta.mjs)

## 자치구 화면

기존 통합 앱은 공개용으로 만든 네 언어의 목록 4장, 자치구별 100장과 `/seoul-events/map.json`을 한 벌로 넣는다. 같은 자료로 맥·윈도·아이폰·아이패드에서 자치구 화면과 지도 핀을 연다. Seoul Atlas는 같은 행사 자료와 원문 주소 목록을 설치판에 넣고 탐색 화면에서 자치구 목록을 연다. 앱 창은 묶음 안의 도시 지도와 자치구 주소만 연다. 자료를 수집한 맥의 원본과 운영자 편집 화면은 포함하지 않는다. 묶는 자료는 [`npm run districts:pull`](scripts/pull-seoul-directory.mjs)이 운영 주소에서 받은 공개 파일이며 `~/Library/Application Support/LocationQuest/districts-public`에 둔다. 받을 때와 묶을 때 [손으로 옮긴 표](SOURCE-PIPELINE-CANON.md#자치구-소식-번역)로 남은 한국어를 바꾼다. 영어·일본어·독일어의 행사 이름·행사 장소·명소 이름·여는 시간·쉬는 날에 한글이 하나라도 남으면 받기와 묶기를 멈춘다. 길 주소는 원천 그대로 둔다.

서울 25개 구의 행사와 가 볼 곳을 한국어·영어·일본어·독일어로 보인다. 외국인 관광객과 포트폴리오를 보는 사람이 첫 독자다(2026-12-26 사용자 지시). 자료는 [자치구 소식 받기](SOURCE-PIPELINE-CANON.md#자치구-소식-받기)가 만든다.

| 주소 | 화면 |
| --- | --- |
| `/en/seoul` (`ko`·`ja`·`de`도 같다) | 25개 구와 서울의 축제. 포트폴리오로 보여 줄 첫 화면이다. `/seoul`은 브라우저 언어의 이 화면으로 보낸다. |
| `/en/seoul/jongno` | 구 하나의 지금 열리는 행사, 곧 열리는 행사, 취소되거나 미뤄진 행사, [가까운 구의 행사와 해마다 열리는 축제](SOURCE-PIPELINE-CANON.md#가까운-구와-해마다-열리는-축제), 가 볼 곳과 [여는 시간](SOURCE-PIPELINE-CANON.md#박물관과-전통시장-궁의-여는-시간) |
| `/seoul-events/map.json` | 지도가 읽는 네 언어 행사와 가 볼 곳. 자리를 아는 것만 싣는다 |
| `/seoul-events/reader-directory.json` | 앱의 자치구 색인. 항목 ID로 자치구를 찾고 공개 구 화면에서 지도 좌표가 없는 행사와 가 볼 곳을 가져온다 |
| `/seoul-events/reader-index.json` | 앱의 원문 주소 목록. 공개 항목 주소마다 원문 주소를 싣고, 원문이 없으면 비운다 |
| `/seoul-events/health.json` | 마지막 수집·화면·점검·백업이 온전한지. 깃허브 감시가 읽는다 |
| `/seoul-events/sitemap.xml` | 위 화면 104장의 주소와 언어 짝 |

- **미리 만든다.** 화면은 [맥에서 하루 한 번 만든 HTML](src/features/manage-sources/districts/pages.mjs)이고 R2 버킷 `locationquest-maps`의 `districts/`에 있다. [워커](cloudflare/districts.mjs)가 그대로 답하며 앱 서버와 DB를 깨우지 않는다. 한 장을 열면 워커 요청 1회와 R2 읽기 1회다.
- **스크립트 없이 읽힌다.** 글과 링크가 모두 HTML에 있다. 스크립트는 한국 날짜로 끝난 행사를 숨기고 시작한 행사를 `지금 열림`으로 옮기며, 고른 언어를 지도에 이어 준다.
- **검색.** 화면마다 제목, 설명, 정규 주소, 네 언어와 `x-default`(영어)의 짝이 있다. 구 화면의 구조화 데이터는 여는 자리를 아는 행사의 `Event`(기간, 자리, 읽은 요금, 취소·연기·날짜 바뀜)와 가 볼 곳의 `TouristAttraction`(좌표, 무료인지. 짐 맡기는 곳은 `Place`)이다. 첫 화면에는 25개 구의 주소가 있다. 설명 글은 0건을 적지 않는다. [검색 정보 검사](src/features/manage-sources/districts/search.mjs)가 104장과 사이트맵을 화면의 글과 대조한다. 하루 작업은 올리기 전에 이 검사를 하고, 틀린 곳을 운영 화면의 문제 목록에 적는다. 만든 폴더는 `node src/features/manage-sources/districts/search.mjs <폴더>`로 본다.
- **기간.** 한 해 넘게 이어지는 상설 전시와 해설은 끝나는 날만 적는다.
- **수집.** 수집일은 발행 검사와 운영 기록에서 쓴다.
- **모양.** [서비스 화면](design/UI-CANON.md#서비스-화면)의 색과 규칙을 쓴다. 카드 상자와 그림을 넣지 않는다.

### 행사와 명소의 원문

지도와 자치구 목록은 같은 [원문 안내 화면](design/UI-CANON.md#원문-안내-화면)을 연다. 공개 항목 주소는 `/{언어}/seoul/{구}#{항목 ID}`다. 서울 전체와 가까운 구의 목록에서도 항목이 속한 자치구 주소를 공유한다. 해마다 열리는 축제는 마지막으로 확인한 날짜를 쓴다. 웹에서 주소를 열면 해당 항목을 찾아 원문 안내를 연다. 만료된 행사는 공개 목록의 기간 규칙을 따른다.

웹 모듈은 제목·장소·일정·공개 안내를 그리고 공유 주소를 만든다. 원문을 요청하면 웹에서는 새 탭으로 열린다. [관광 자료의 원문 주소](SOURCE-PIPELINE-CANON.md#관광-자료의-원문-주소)에서 발행할 주소를 고른다. 맥·아이폰·아이패드는 게임과 분리한 브라우저에서 HTTPS 원문을 열고 외부 브라우저로 넘기는 단추를 둔다. 앱은 내장 브라우저에 게임 데이터, 앱 명령, 앱 쿠키를 연결하지 않는다. 내장 브라우저에서 원문을 열 수 없을 때는 항목 정보로 돌아와 외부 브라우저를 열 수 있다.

행사의 원문 주소는 구 화면과 지도에 같은 규칙으로 싣는다. 고른 언어의 주소를 우선 쓴다. 일본어와 독일어에 전용 주소가 없으면 영어 주소를 쓴다. 쓸 주소가 없으면 기본 주소로 연다. 기존 지도 파일과 구판 앱이 읽는 기본 주소는 그대로 둔다. 운영자가 지도 원문을 고치거나 비우면 지도에서 그 변경을 적용한다.

공유에는 공개 항목 주소를 쓴다. 기기의 공유 화면에서 설치된 앱을 고르거나 주소를 복사한다. LINE 공유 주소를 지원하는 웹과 앱에서는 LINE 화면도 열 수 있다. [지도에 쓰는 자료](#자치구-화면)

## 구현 검사

`npm run check:fsd`는 TypeScript 소스에서 정적·동적 import와 재수출을 읽고 약식 FSD와 클라이언트 의존성을 확인한다. `npm run build`는 Next 번들과 타입을 검사한다. 로컬 검사의 접속은 루프백, 임시 PostgreSQL, 시험 계정으로 제한한다. 현행 시험 코스는 합성 자료다. 같은 명령이 iOS·Android·데스크톱 파일이 [제 폴더](AGENTS.md#플랫폼-폴더)에 있는지도 본다.

`npm run check:fsd`는 지도·게임 코드도 읽는다. [층](#지도게임-코드의-층)을 거스르는 import, 순환 의존, 상한보다 길어진 함수가 새로 생기면 실패한다. 이미 있던 것은 목록에 적혀 있고, 고치면 목록에서도 지워야 통과한다. 함수를 줄인 뒤에는 `node verification/map-structure/check.mjs --tighten`으로 상한을 내린다.

`npm run check:names`는 지도·게임·검사 코드의 .js와 .mjs에서 정하지도 가져오지도 않은 이름과, 저쪽 파일이 내보내지 않은 이름을 가져온 곳을 찾는다. 형 검사(`npx tsc`)는 이 파일들의 본문을 보지 않는다. 브라우저의 창에 같은 이름이 있는 `close`, `top` 같은 말도 잡으므로 창의 것을 쓰려면 `window.`을 붙인다. 검사가 연 페이지 안에서 도는 함수처럼 이름을 다른 곳에서 받으면 파일 머리에 `/* global 이름 */`으로 적는다. 모의 주행(`verification/drive/world.mjs`)이 글로 잘라 돌리는 게임 코드는 건네받은 이름만 쓰는지 따로 본다.

제품 import 그래프에서 상향 import·기능 간 직접 참조·순환·클라이언트의 DB와 서버 접근을 검사한다. Next 빌드로 서버·클라이언트 경계를 확인하고, 로컬 웹의 시작→촬영→접수→심사→조회 흐름을 DB와 함께 검사한다. 모바일 카메라·위치 권한은 [로컬 HTTPS 시험 방법](INFRASTRUCTURE-MIGRATION-CANON.md#1-환경별-구성과-검증-범위)에 따라 실기기에서 확인한다. 로컬 제품 동선으로 코스 시작, 조회와 타이머, 카메라 미리보기·JPEG 제출·접수 상태를 시험했다. 이미지 검사는 한 번에 네 작업까지 처리하는 별도 실행기가 맡는다. 운영 계정과 휴대폰 동선은 별도 검증이 필요하다. [후속 실행 기록](AUDIT-FOLLOWUP.md)
