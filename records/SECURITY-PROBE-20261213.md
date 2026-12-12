# 백엔드 보안 시험 기록

[기록](../CANONICAL.md#문서-등급) · 2026-12-13 · [LocationQuest PRD](../PRD.md) · [접근 암호 규칙](../OPERATOR-SECURITY-CANON.md#사이트-접근-암호) · [Cloudflare R2 지도 저장소](../INFRASTRUCTURE-MIGRATION-CANON.md#cloudflare-r2-지도-저장소)

서울 지도 파일을 R2에서 가져오는 경로가 브라우저의 쿠키와 `Authorization` 헤더를 모두 지도 저장소 주소로 보냈고, 쓰기 요청도 그대로 넘겼다. 두 문제와 접근 암호의 전체 시도 상한 부재를 고쳤다. 접근 암호 관문 우회, MCP 권한, 관리자 API의 역할·출처 확인에서는 뚫리는 요청을 찾지 못했다.

## 시험 환경

`next build`(지도 저장소 주소를 로컬 가짜 저장소 `http://127.0.0.1:43919`로 넣은 빌드)와 `next start`, 일회용 PostgreSQL 18, 마이그레이션 전부와 시험용 코스를 썼다. 가짜 저장소는 받은 요청의 방법·경로·헤더·본문을 기록했다. 운영 사이트, 운영 DB, r2.dev 공개 주소에는 요청을 보내지 않았다. 사진 주소 시험에서 `nip.io`·`localtest.me` 이름을 풀려고 공개 DNS 조회가 나갔다.

## 찾은 문제와 고친 것

| 번호 | 재현 요청 | 영향 | 고친 것 |
| --- | --- | --- | --- |
| 1 | 접근 쿠키와 `__Host-lq-session`·`__Host-lq-admin` 쿠키, `Authorization: Bearer …`, `Origin`, `X-Forwarded-For`를 붙여 `GET /game-map/cities/seoul/x.json` | 가짜 저장소가 쿠키 전부와 `Authorization`·`Origin`·`X-Forwarded-For`를 그대로 받았다. 운영에서는 서울 지도 조각 요청마다 운영자·참가자 세션 토큰과 접근 쿠키가 Cloudflare r2.dev 주소로 간다. | 저장소에는 `accept`·`accept-encoding`·`if-modified-since`·`if-none-match`·`range`·`user-agent`만 보낸다. 고친 뒤 같은 요청에서 저장소가 받은 헤더에 쿠키·`Authorization`·`Origin`·`X-Forwarded-For`가 없었다. [ddd5d1c9](https://github.com/gelb2/LocationQuest/commit/ddd5d1c9) · [요청 헤더](../src/shared/server/map-store/request.ts) |
| 2 | 접근 쿠키를 붙여 `POST`·`PUT`·`DELETE`·`PATCH`·`OPTIONS /game-map/cities/seoul/x.json`, 본문 `{"a":1}`, `Origin: http://evil.example` | 다섯 방법 모두 본문과 함께 저장소로 넘어갔고, 응답에 `Vercel-CDN-Cache-Control: max-age=60`이 붙었다. | GET·HEAD가 아니면 저장소로 보내지 않고 `405`, `Allow: GET, HEAD`, 캐시 금지로 답한다. 고친 뒤 다섯 방법 모두 405였고 저장소 기록에는 GET·HEAD만 남았다. [ddd5d1c9](https://github.com/gelb2/LocationQuest/commit/ddd5d1c9) |
| 3 | 서로 다른 접속 주소 해시 6개로 각 5번씩 틀린 뒤 7번째 주소로 시도(DB 함수 직접 호출) | 063에서는 7번째 주소도 암호 해시를 받아 확인을 계속했다. 주소마다 10분에 5번 한도라서, IPv6 앞 64비트를 바꿔 가며 보내면 시도 수에 상한이 없다. 접근 암호는 4자부터 받는다. | 모든 주소를 합쳐 최근 10분 실패가 30번이면, 그 가운데 가장 이른 실패가 10분을 넘길 때까지 어느 주소의 암호도 확인하지 않고 429로 답한다. 이미 받은 쿠키는 그대로 쓴다. 고친 뒤 7번째 주소의 `retry_after`는 590~600초였고, 실패를 11분 전으로 옮기자 다시 확인했다. 063만 적용한 DB에서는 같은 시험이 실패했다. [ddd5d1c9](https://github.com/gelb2/LocationQuest/commit/ddd5d1c9) · [마이그레이션 064](../db/migrations/064_access_gate_ceiling.sql) |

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
- 가짜 저장소가 보낸 `Set-Cookie: store=1`은 응답에 그대로 실렸다. 프록시는 다른 주소의 응답 헤더를 고칠 수 없다. r2.dev가 쿠키를 보내는지는 아래 확인 항목이다.

### MCP

- 자원 묶기: 운영 자원(`/mcp/operator`) 토큰을 `/mcp`에, 참가자 토큰을 `/mcp/operator`에, `quest:read cms:draft`를 섞은 토큰을 `/mcp`에 보내면 모두 401 `INVALID_TOKEN`이었다.
- 다른 계정 자원: 계정 B의 토큰으로 계정 A의 미션 ID를 `submit_photo`에 넣으면 `UNKNOWN_MISSION`이었다. 코스 목록은 공개 참가 코스와 본인이 참가한 코스만 돌려준다.
- 사진 주소 서버 요청: `localhost`, `127.0.0.1.nip.io`, `localtest.me`, `10.0.0.1.nip.io`, `169.254.169.254.nip.io`, `http://`, `[::1]`, `[::ffff:127.0.0.1]`, `0x7f000001`, `2130706433`, `127.1`, `file://`, 8443 포트, 사용자 정보가 있는 주소가 모두 `IMAGE_UNREACHABLE`이었다.
- 입력: 형식에 맞지 않는 지역 코드와 UUID는 SDK의 입력 오류(-32602)였고, `kind`의 SQL 문자열은 빈 결과였다. 이름 120자 30곳은 `UNKNOWN_PLACE`였다. 모르는 도구는 -32602 `Unknown tool`이었다. 인증 없는 5MB 본문은 본문을 읽기 전에 401이었다.
- OAuth: 틀린 코드와 갱신 토큰은 `invalid_grant`, 같은 필드 두 번은 거절, JSON 본문과 4096바이트 초과 양식은 `invalid_request`였다. `javascript:` 되돌림 주소와 다른 호스트를 쓰는 `Claude` 이름 등록은 거절, 큰 등록 본문은 413이었다. 인가 요청의 잘못된 클라이언트는 연결 화면으로만 보냈다. 오류 응답에 스택이나 DB 메시지가 없었다.

### 관리자 API

- 역할: 역할 없는 로컬 세션으로 관리자 API 44개 요청이 모두 403이었다.
- 출처: 모든 역할을 준 세션으로 쓰기 요청 34개를 `Origin: http://evil.example`, `Origin` 없음, `Sec-Fetch-Site: same-site`로 보내면 모두 403 `ORIGIN_DENIED`였다. 같은 출처에서는 입력 검사(400·404)까지 갔다.
- 읽기 요청 10개에는 출처 확인이 없다. 운영 쿠키는 `SameSite=Lax`라 다른 사이트가 응답을 읽지 못한다. 보고서 CSV를 GET으로 받으면 내려받기 기록이 한 줄 남는다.

## 확인하지 못한 것

| 항목 | 이유 | 담당 · 확인 시점 |
| --- | --- | --- |
| Vercel에서 저장소로 가는 요청 헤더 | 로컬 `next start`에서만 쿠키가 빠지는 것을 봤다. Vercel이 미들웨어의 요청 헤더 지정을 외부 rewrite에도 적용하는지는 운영 요청을 보지 않고는 모른다. | 조정자 · 이 배포 뒤 서울 지도를 한 번 열고, 저장소 앞에 둔 기록용 주소나 Cloudflare 로그로 확인 |
| 캐시된 서울 지도 파일과 접근 쿠키 | Vercel 문서는 미들웨어가 캐시보다 먼저 돈다고 적는다. 운영에서 쿠키 없이 캐시된 파일을 요청해 보지 않았다(운영 요청 금지). | 조정자 · 운영 반영 단계 |
| 이름에 해시가 붙은 서울 파일의 404 | 프록시는 저장소의 응답 상태를 보기 전에 `max-age=31536000, immutable`을 붙인다. 올리기 전에 같은 이름을 요청하면 404가 1년 캐시에 남는지는 Vercel에서만 확인된다. 릴리스는 올리기를 배포보다 먼저 한다. | 조정자 · 다음 서울 지도 올리기 때 |
| r2.dev 응답의 `Set-Cookie` | r2.dev에 요청을 보내지 않았다. | 조정자 · 위 첫 항목과 함께 |
| 운영 접근 암호를 처음 값에서 바꿨는지 | 마이그레이션 063에 사용자가 정한 처음 값의 해시가 있다. 저장소는 비공개지만 읽을 수 있는 사람은 해시로 4자 이상 값을 혼자 맞혀 볼 수 있다. 운영 DB를 보지 않았다. | 조정자 · 운영 설정 화면의 판본이 1이면 사용자에게 바꿀지 묻는다 |

## 요청

- 조정자: 마이그레이션 064를 운영 DB에 적용한다. 함수 인자와 결과가 063과 같아 이전 코드와 함께 돈다.
- 조정자: 접근 암호 최소 길이는 사용자가 정한 4자다. 064의 상한(10분 30번)으로 4자리 숫자 1만 개를 다 시도하려면 약 55시간이 걸린다. 더 긴 암호를 쓸지는 사용자가 정한다.
