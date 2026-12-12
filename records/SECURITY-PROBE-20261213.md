# 백엔드 보안 시험 기록

[기록](../CANONICAL.md#문서-등급) · 2026-12-13 · [LocationQuest PRD](../PRD.md) · [접근 암호 규칙](../OPERATOR-SECURITY-CANON.md#사이트-접근-암호) · [Cloudflare R2 지도 저장소](../INFRASTRUCTURE-MIGRATION-CANON.md#cloudflare-r2-지도-저장소)

서울 지도 파일을 R2에서 가져오는 경로가 브라우저의 쿠키와 `Authorization` 헤더를 모두 지도 저장소 주소로 보냈고, 쓰기 요청도 그대로 넘겼다. 두 문제와 접근 암호의 전체 시도 상한 부재를 고쳤다. 접근 암호 관문 우회, MCP 권한, 관리자 API의 역할·출처 확인에서는 뚫리는 요청을 찾지 못했다.

## 시험 환경

`next build`(지도 저장소 주소를 로컬 가짜 저장소 `http://127.0.0.1:43919`로 넣은 빌드)와 `next start`, 일회용 PostgreSQL 18, 마이그레이션 전부와 시험용 코스를 썼다. 가짜 저장소는 받은 요청의 방법·경로·헤더·본문을 기록했다. 운영 사이트, 운영 DB, r2.dev 공개 주소에는 요청을 보내지 않았다. 사진 주소 시험에서 `nip.io`·`localtest.me` 이름을 풀려고 공개 DNS 조회가 나갔다.

## 찾은 문제와 고친 것

| 번호 | 재현 요청 | 영향 | 고친 것 |
| --- | --- | --- | --- |
| 1 | 접근 쿠키와 `__Host-lq-session`·`__Host-lq-admin` 쿠키, `Authorization: Bearer …`, `Origin`, `X-Forwarded-For`를 붙여 `GET /game-map/cities/seoul/x.json` | 가짜 저장소가 쿠키 전부와 `Authorization`·`Origin`·`X-Forwarded-For`를 그대로 받았다. 프록시가 브라우저 요청의 헤더를 지정 없이 저장소로 넘겼다. | 저장소에는 `accept`·`accept-encoding`·`if-modified-since`·`if-none-match`·`range`·`user-agent`만 보낸다. 보낼 헤더가 하나도 없으면 Next.js 16.5.0이 헤더를 모두 넘겨서(`Accept` 없는 요청으로 재현) `accept`는 늘 넣는다. 고친 뒤 `Accept`가 있는 요청과 없는 요청 모두에서 저장소가 받은 헤더에 쿠키·`Authorization`·`Origin`·`X-Forwarded-For`가 없었다. [ddd5d1c9](https://github.com/gelb2/LocationQuest/commit/ddd5d1c9) · [요청 헤더](../src/shared/server/map-store/request.ts) |
| 2 | 접근 쿠키를 붙여 `POST`·`PUT`·`DELETE`·`PATCH`·`OPTIONS /game-map/cities/seoul/x.json`, 본문 `{"a":1}`, `Origin: http://evil.example` | 다섯 방법 모두 본문과 함께 저장소로 넘어갔고, 응답에 `Vercel-CDN-Cache-Control: max-age=60`이 붙었다. | GET·HEAD가 아니면 저장소로 보내지 않고 `405`, `Allow: GET, HEAD`, 캐시 금지로 답한다. 고친 뒤 다섯 방법 모두 405였고 저장소 기록에는 GET·HEAD만 남았다. [ddd5d1c9](https://github.com/gelb2/LocationQuest/commit/ddd5d1c9) |
| 3 | 서로 다른 접속 주소 해시 6개로 각 5번씩 틀린 뒤 7번째 주소로 시도(DB 함수 직접 호출) | 063에서는 30번 틀린 뒤에도 7번째 주소가 암호 해시를 받아 확인을 계속했다. 접속 주소를 바꾸면 시도 수에 상한이 없었다. | 모든 주소를 합쳐 최근 10분 실패가 30번이면, 그 가운데 가장 이른 실패가 10분을 넘길 때까지 어느 주소의 암호도 확인하지 않고 429로 답한다. 이미 받은 쿠키는 그대로 쓴다. 고친 뒤 7번째 주소의 `retry_after`는 590~600초였고, 실패를 11분 전으로 옮기자 다시 확인했다. 063만 적용한 DB에서는 같은 시험이 실패했다. [ddd5d1c9](https://github.com/gelb2/LocationQuest/commit/ddd5d1c9) · [마이그레이션 064](../db/migrations/064_access_gate_ceiling.sql) |

회귀 시험: 1·2는 [지도 저장소 요청 시험](../verification/check-map-store-request.test.mjs), 3은 [PostgreSQL 시험](../verification/check-postgres.py)의 접근 암호 절이다. 관문 우회 요청 28개와 미들웨어 우회 헤더·방법 시험은 [관문 우회 시험](../verification/check_security_probe.py)으로 전체 웹 시험에서 매번 돈다. 그동안 어떤 시험도 돌리지 않던 [암호와 쿠키 단위 시험](../verification/check-site-access.test.mjs)도 같은 곳에서 돈다.

## 문제가 없던 항목

### 접근 암호 관문

- 경로 우회: `/API/rankings`, `/%61pi/rankings`, `//api/rankings`, `/api//rankings`, `/api/rankings;x`, `/_next/static/../../api/rankings`, `/_next/static/%2e%2e/%2e%2e/api/rankings`, `/.well-known/../api/rankings`, `/api/health/../rankings`, `/api/access%2f..%2frankings`, `/mcp/../api/rankings`, `/favicon.ico/../api/rankings`, 같은 방식의 `/admin`·`/game-map/index.html`·서울 지도 파일·`/_next/image`·`/_next/data` 요청이 모두 401, 입력 화면 이동 307, 404, 슬래시 정리 308 가운데 하나였다. 200은 없었다.
- 방법: HEAD는 페이지에서 307, API에서 401이었다. OPTIONS·PUT·PATCH·DELETE·POST는 401이었다. TRACE는 Next.js가 프록시에 넘길 요청을 만들지 못해 500으로 답했다(프록시 코드는 돌지 않았다).
- `x-middleware-subrequest` 우회 헤더(`middleware`·`proxy`·`src/proxy`·`src/middleware` 다섯 번 반복)는 모두 401이었다.
- 쿠키 위조: 서명 한 글자 변경, 판본 +1, 만료 +1, 서명 없음, 다른 키로 서명, 만료된 정상 서명, 판본 0, 아직 없는 판본 2의 정상 서명, 쿠키 이름 대소문자 변경, `__Host-` 접두어 없음이 모두 401이었다. 같은 이름의 쿠키가 둘이면 뒤의 값을 읽었다.
- 재사용·만료: 최고관리자가 암호를 바꾼 뒤 이전 쿠키로 연 운영 설정 화면은 입력 화면으로 갔다. 쿠키 만료는 30일이고 서명 안에 있다.
- 시도 제한: 다섯 번 틀리면 여섯 번째와 맞는 암호가 모두 429, `Retry-After: 900`이었다. 로컬에서 `X-Forwarded-For`·`X-Vercel-Forwarded-For`를 바꿔도 같은 잠금에 걸렸다(운영은 Vercel이 붙인 헤더만 읽는다).
- 입력값: 배열·객체·4096바이트 초과·33자 이상은 400 또는 413이었다. `Origin` 없음, `null`, 다른 호스트, 끝 슬래시, `Sec-Fetch-Site: cross-site`는 403이었다.
- 복귀 주소: `next`에 `//evil.example`, `/\evil.example`, `https://evil.example`, `/%2F%2Fevil.example`, `/%09/evil.example`, `/%5Cevil.example`, `/./%2F/evil`, `/%2e%2e/%2fevil`을 넣으면 화면이 `/`로 바꿨다. 남은 값은 모두 같은 사이트의 경로였다.
- `Host: evil.example`, `X-Forwarded-Host: evil.example`을 붙여도 입력 화면 이동은 상대 주소 `/access?next=…`였다.
- 노출: 시험 암호 두 개(처음 값과 바꾼 값)가 서버 로그, 접근 기록 행, 클라이언트 번들(`.next/static`)에 없었다. 지도 저장소 주소는 서버 미들웨어 묶음에만 있었다.
- 캐시: 접근 쿠키를 붙인 페이지·API·지도·이미지 응답은 모두 `Cache-Control`과 `Vercel-CDN-Cache-Control`이 `private, no-store`였다. 이름에 해시가 붙은 `/_next/static` 파일만 공개 1년 캐시다.
- 방문자 첫 화면 표시 헤더 `x-lq-visitor-home`을 요청에 넣어도 프록시가 지웠고 `/visitor/…` 직접 요청은 404였다.

### R2 재작성 경로

- 경로 탐색: `seoul/../gwangju/x.json`, `%2e%2e`, `..%2f`, `.%2e`, `%3F`, `@`, `%40`, `%5c`, `...`, `seoulx`, 대문자 `Seoul`은 저장소로 가지 않고 404 또는 401이었다. `//`, 끝 슬래시, `\`, `x/..`는 308로 정리된 주소를 받았다. `./x.json`과 `?y=1`, `#frag`는 `/game-map/cities/seoul/x.json`으로만 갔다. 다른 도시나 다른 버킷 키로 가는 요청은 없었다.
- 접근 쿠키 없는 서울 지도 요청은 저장소에 닿기 전에 401이었다.

### MCP

- 자원 묶기: 운영 자원(`/mcp/operator`) 토큰을 `/mcp`에, 참가자 토큰을 `/mcp/operator`에, `quest:read cms:draft`를 섞은 토큰을 `/mcp`에 보내면 모두 401 `INVALID_TOKEN`이었다.
- 다른 계정 자원: 계정 B의 토큰으로 계정 A의 미션 ID를 `submit_photo`에 넣으면 `UNKNOWN_MISSION`이었다. 코스 목록은 공개 참가 코스와 본인이 참가한 코스만 돌려준다.
- 사진 주소 서버 요청: `localhost`, `127.0.0.1.nip.io`, `localtest.me`, `10.0.0.1.nip.io`, `169.254.169.254.nip.io`, `http://`, `[::1]`, `[::ffff:127.0.0.1]`, `0x7f000001`, `2130706433`, `127.1`, `file://`, 8443 포트, 사용자 정보가 있는 주소가 모두 `IMAGE_UNREACHABLE`이었다.
- 입력: 형식에 맞지 않는 지역 코드와 UUID는 SDK의 입력 오류(-32602)였고, `kind`의 SQL 문자열은 빈 결과였다. 이름 120자 30곳은 `UNKNOWN_PLACE`였다. 모르는 도구는 -32602 `Unknown tool`이었다. 인증 없는 5MB 본문은 본문을 읽기 전에 401이었다.
- OAuth: 틀린 코드와 갱신 토큰은 `invalid_grant`, 같은 필드 두 번은 거절, JSON 본문과 4096바이트 초과 양식은 `invalid_request`였다. `javascript:` 되돌림 주소와 다른 호스트를 쓰는 `Claude` 이름 등록은 거절, 큰 등록 본문은 413이었다. 인가 요청의 잘못된 클라이언트는 연결 화면으로만 보냈다. 오류 응답에 스택이나 DB 메시지가 없었다.

### 관리자 API

- 역할: 역할 없는 로컬 세션으로 관리자 API 44개 요청이 모두 403이었다.
- 출처: 모든 역할을 준 세션으로 쓰기 요청 34개를 `Origin: http://evil.example`, `Origin` 없음, `Sec-Fetch-Site: same-site`로 보내면 모두 403 `ORIGIN_DENIED`였다. 같은 출처에서는 입력 검사(400·404)까지 갔다.

## 운영 반영

마이그레이션 064는 운영 DB에 적용해야 접근 암호 전체 상한이 켜진다. 함수 인자와 결과가 063과 같아 이전 코드와 함께 돈다.

## 2차 점검

게임 멈춤 동안 AI 앱 연결 승인 주소가 계정·세션·연결 승인을 호출마다 하나씩 만들었고 호출 수 상한이 없었다. 다른 계정 생성 경로와 같은 통신망별 상한을 붙였다. 새 화면과 게임 지도의 XSS, 관리자 로그인, 의존성에서는 뚫리는 요청을 찾지 못했다.

같은 방식(로컬 `next start`, 일회용 PostgreSQL, Playwright Chromium)으로 시험했다. 게임 멈춤 상태(`LOCATIONQUEST_FULL_GAME` 없음)와 전체 게임 상태를 각각 띄웠다.

### 찾은 문제와 고친 것

| 재현 요청 | 영향 | 고친 것 |
| --- | --- | --- |
| 접근 쿠키 없이 클라이언트를 하나 등록하고, 같은 인가 요청으로 `POST /api/oauth/consent`(`allow: true`, `Origin`을 사이트 주소로 지정)를 30번 보냄 | 0.3초에 계정 30개, 참가자 세션 30개, 연결 승인 30개, 인가 코드 30개가 생겼다. 이 주소는 접근 암호 밖이고 상한이 없었다. | 계정을 만들기 전에 다른 계정 생성 경로(가입 없이 시작, 초대 코드 참가, 처음 가입)와 같은 `join` 상한(통신망마다 시간당 3,000)을 센다. 고친 뒤 같은 통신망에서 다섯 번 부르면 5로 세었고, 한도를 채운 통신망의 다음 호출은 429 `TOO_MANY_REQUESTS`였으며 계정 수가 그대로였다. [승인 주소](../src/app/api/oauth/consent/route.ts) · [회귀 시험](../verification/check_service_screens.py) · [요청 상한](../WEB-ARCHITECTURE-CANON.md#익명-계정) |

### 문제가 없던 항목

- XSS: 장소 이름에 `<img src=x onerror=…><svg onload=…>"'></script><script>…</script>javascript:…`, 코스(프로그램) 이름에 `<img src=x onerror=…>`, 닉네임에 `"><svg onload=…>`를 DB에 직접 넣고 첫 화면, 코스, 미션, 내 기록, 순위, 장소 제보 검색(검색어에도 같은 문자열), 채팅, 게임 지도(`run=`·`name=`), 접근 암호 화면(`next=`)을 열었다. 실행된 스크립트와 대화상자가 0이었고 만들어진 요소도 0이었다. 문자열은 글자로 보였다. 장소 이름이 들어가는 구조화 데이터(JSON-LD)는 `<`를 `<`로 바꿔 `</script>`가 닫히지 않았다.
- CSP: 위 페이지마다 `<img onerror>`와 `javascript:` 링크를 문서에 직접 넣고 눌렀다. 참가자 화면(nonce·`strict-dynamic`)과 게임 지도(`script-src 'self'`) 모두 실행되지 않았고 브라우저가 `script-src-attr`·`script-src-elem` 위반을 보고했다.
- 광고 소재 SVG: `onload`와 `<script>`가 든 SVG를 `/game-map/ads/`에 두고 주소로 직접 열면 지도 CSP가 둘 다 막았다. 지도 코드와 같은 방식(`new Image()`)으로 읽으면 그림만 읽혔고 스크립트는 돌지 않았다. 저장소의 `public/` 아래 SVG는 도로 조각 350개(경로 숫자만)와 지도 파일뿐이고 `<script>`가 없었다.
- 화면 코드: `src`와 `game-map/src`에 `innerHTML`·`insertAdjacentHTML`·`outerHTML`·`DOMParser`가 없었다. 게임 지도의 글자는 `textContent`로 넣는다. 데이터에서 오는 링크는 `http(s)`만 링크로 만든다(채팅 답의 주소).
- 관리자 로그인: 로그인마다 새 무작위 토큰이었고, 공격자가 정한 쿠키 값은 401이었다(세션 고정 없음). 로그아웃한 세션의 재사용은 401이었고 같은 계정의 다른 세션은 그대로 열렸다. 다른 사이트 출처의 로그아웃은 403이었다. 비밀번호 명령으로 비밀번호를 바꾸자 다른 세션이 401이 됐고, 이전 비밀번호는 401, 새 비밀번호는 200이었다.
- 무차별 대입: 통신망 12곳에서 틀린 비밀번호를 보내면 11번째부터 429였고 그 뒤 맞는 비밀번호도 429였다. 5분 창이 지난 뒤에는 아이디별 시간당 20번 상한에서 다시 429였다. 아이디의 대소문자·공백을 바꿔도 같은 상한에 걸렸다. 인증 앱 코드는 틀린 코드 8번 가운데 5번까지만 셌다.
- AI 앱 연결 CSRF: 승인 요청에 다른 사이트 `Origin`, `Sec-Fetch-Site: cross-site`, `Origin` 없음, `text/plain` 본문을 쓰면 모두 403이었다. 그래서 다른 사이트의 페이지는 사용자 몰래 연결을 만들지 못했다.
- 의존성: `npm audit`가 루트(작업공간 포함 357개)와 `game-map` 잠금 파일 모두 알려진 취약점 0건이었다(2026-12-13).
