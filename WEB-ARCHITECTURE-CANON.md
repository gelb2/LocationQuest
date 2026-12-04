# Next.js·React 웹 구조 정본

2026-12-02 · LocationQuest 첫 웹 구현 기준

[PRD LQ-05](PRD.md#첫-시험-범위) · [정본 안내](CANONICAL.md)

**Next.js App Router와 TypeScript로 웹·API를 한 앱에 둔다. React는 약식 FSD의 네 계층을 쓴다.** 서버에서 퀘스트·접수·심사 상태를 읽고, 카메라·위치·타이머·업로드만 브라우저에서 처리하도록 설계한다. 현재 웹판의 위치 채집은 후속 범위다. 첫 구현은 [시간 제한 퀘스트·사진 인증 구현 정본](TIMED-QUEST-EVIDENCE-CANON.md)을 따른다. 로컬·Vercel·Neon·GCP 배치는 [인프라·마이그레이션 정본](INFRASTRUCTURE-MIGRATION-CANON.md)에 있다.

미션 목록은 서버가 고른 수락 가능 과제 또는 이미 수령한 과제를 보여 준다. 참가자가 수락을 누르면 서버가 발급하고 미션 화면을 연다. 선택 AI는 [로컬 읽기 전용 MCP](USER-LLM-CANON.md)로 검증한다. 게임 상태를 변경하는 기능은 기존 게임 API에서 처리한다. 로컬 시험 세션은 홈에서 종료한다. 서버는 같은 출처 요청에서만 세션 쿠키를 지운다.

링크는 눌렀을 때 다음 화면을 읽는다. 다음 미션으로 가는 대표 버튼만 미리 읽는다. [링크](src/shared/ui/Link.tsx)

페이지 배치·색·버튼·반응형 구현은 [시각 디자인 정본](VISUAL-DESIGN-CANON.md)을 따른다. 코스 홈·퀘스트·탐색 지도·사진 제출의 첫 화면과 그래픽 비교는 [모바일 웹과 게임 지도 제작 검토](research/WEB-GAME-SCREEN-REVIEW.md)에 있다.

## 익명 계정

근거는 `ProjectRoadRage/research/BENCHMARK_GEOJIMAP.md` §3.3의 거지맵 번들 분석이다. 거지맵은 가입 화면 없이 익명 세션을 주고 닉네임과 비밀번호로 작성자를 확인한다. DC는 이름과 이메일을 파기하고 이메일 대신 보안 코드를 쓰기로 했다. [보안뉴스 보도](https://m.boannews.com/html/detail.html?idx=103310)

| 동작 | 저장과 판정 |
| --- | --- |
| 익명 입장 | 참가를 누르면 서버가 계정과 세션을 만든다. 입력을 받지 않는다. 세션은 마지막으로 미션을 수락한 날부터 90일 동안 유지한다. |
| 닉네임 등록 | 같은 계정에 닉네임과 비밀번호를 붙인다. 닉네임은 대소문자를 가리지 않고 한 사람만 쓴다. 비밀번호는 scrypt 해시로 저장한다. |
| 복구코드 | 서버가 만든 100비트 코드의 SHA-256만 저장하고 등록 직후 한 번 보여 준다. 코드로 비밀번호를 바꾸면 새 코드를 주고 기존 세션을 모두 끝낸다. |
| SNS 연동 | 로그인한 계정에서 시작한다. `accounts.sns_ids`에 `snsType:snsId` 값을 추가한다. 이미 다른 계정에 연동된 SNS는 거절한다. |
| 시도 제한 | 닉네임마다 5분에 10번, 운영 코드는 계정마다 5분에 5번까지 확인한다. 비교 전에 횟수를 먼저 센다. |
| 요청 상한 | 한 시간에 통신망마다 새 참가 3,000번과 로그인·복구 1,000번, 계정마다 수락 200번과 사진 요청 600번을 받는다. 넘으면 `429 TOO_MANY_REQUESTS`다. 통신망 주소는 서버 키로 해시한 값만 저장하고 시간이 지난 값은 매시 지운다. IPv6는 앞 64비트로 센다. [상한](src/shared/server/request-limit.ts) |
| 계정 지우기 | 닉네임, 로그인, 사진, 거리 기록을 지우고 순위에서 뺀다. 운영 권한이 있으면 거절한다. [저장 항목](PRIVACY-CANON.md#저장-항목) |
| 최고관리자 | 닉네임을 등록한 뒤 DB 소유자가 `grant_first_super_admin`을 한 번 실행한다. 첫 로그인에서 인증 앱을 등록하고 30분마다 코드를 확인한다. |

실제 상금을 지급하기 전에는 한 사람이 여러 익명 계정으로 받는 경우의 지급 조건을 정한다.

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

## 첫 구현 파일 구조

```text
src/
  app/
    (play)/runs/[runId]/page.tsx                 # 코스·현재 발급 조회와 제안 화면
    (play)/quests/[issueId]/page.tsx              # 안내·타이머·사진·접수 결과 조립
    (admin)/admin/submissions/[id]/page.tsx       # 운영자 심사 화면
    api/runs/[runId]/quests/route.ts              # GET 제안과 POST 수락
    api/quests/[issueId]/route.ts                 # GET 현재 상태와 서버 시간
    api/quests/[issueId]/capture-sessions/route.ts
    api/quests/[issueId]/submissions/route.ts
    api/admin/submissions/[id]/review/route.ts
    api/evidence/[fileId]/preview/route.ts        # 소유자·심사 권한 확인 후 열람
  features/
    start-quest/
      ui/QuestOfferPanel.tsx
      server/quest-offer.ts
      index.ts                                  # UI 공개 진입점
      web.server.ts                             # Next 서버용 진입점
    submit-evidence/
      ui/QuestTimer.tsx
      ui/CaptureAndSubmit.tsx
      model/use-quest-clock.ts
      model/use-capture-submission.ts
      api/quest-evidence-client.ts
      server/open-capture-session.ts
      server/finalize-submission.ts
      server/inspect-evidence-job.ts
      index.ts
      web.server.ts
    review-evidence/
      ui/ReviewForm.tsx
      server/review-submission.ts
      index.ts
      web.server.ts
  entities/
    quest/
      contract.ts                               # 상태·요청/응답 타입, 공개 DTO
      server/quest-repository.ts                # 조회·잠금·갱신
      web.server.ts                             # 페이지·GET용 권한 검사 조회
    evidence/
      contract.ts
      server/evidence-repository.ts              # 접수·파일·심사·작업 적재
      web.server.ts                             # 권한 검사 후 미리보기 열람
  shared/
    server/auth.ts                              # 인증된 계정과 역할
    server/postgres.ts                          # 쿼리·트랜잭션 공통 연결
    server/object-storage.ts                    # 발급·조회·비공개 열람·정리
    http/response.ts                            # 상태 코드와 안전한 오류 응답
    ui/                                         # 버튼, 필드, 상태 알림
db/
  migrations/                                   # 버전이 붙은 SQL
scripts/
  process-evidence-jobs.mjs                      # 별도 DB 역할로 사진을 검사하는 실행기
```

경로는 이 기능에 필요한 기준이다. 소규모 코드는 한 파일에 유지하고, 역할이 생긴 파일부터 만든다. `*.tsx` UI와 공개 DTO·스키마에 DB 연결, 파일 토큰, 원본 위치를 포함하지 않는다. `web.server.ts`와 Next 전용 인증·서버 모듈에 `import 'server-only'`를 둔다. 페이지와 Route Handler는 이 진입점을 사용한다. 일반 Node 실행기가 사용하는 백그라운드 검사 모듈은 Next 전용 import 없이 동작하게 두고, 의존성 검사에서 클라이언트의 `server/` 및 `*.server.ts` 참조를 차단한다. 파일 이름만으로 브라우저 의존이 차단되지는 않는다. [Next.js 서버·클라이언트 구성](https://nextjs.org/docs/app/getting-started/server-and-client-components) · [Next.js 데이터 보안](https://nextjs.org/docs/app/guides/data-security)

## 탐색 지도

웹 홈과 코스 화면의 **지도**에서 브라우저 렌더러를 연다. 구역을 고르는 주소는 [지도 안내](game-map/README.md#구역)에 있다. Next.js 프로덕션 빌드는 지도 번들을 같은 서비스의 `/game-map/`에 함께 배치한다. 지도 번들은 2D·3D 조립과 조작을 맡고, Next.js는 링크와 정적 파일 제공을 맡는다. 코스·촬영 인증 API와 분리하며 지도만 열어 볼 때 인증, DB, LLM이 필요하지 않다. 게임 서버가 답하면 다녀온 장소, 하던 코스의 남은 촬영 지점과 다음 미션 버튼을 더한다. 장면 출처와 미터 좌표 형식은 [지형 정본](design/TERRAIN-DATA-CANON.md)에 있다.

로컬 지도 후보를 검증할 때는 빌드 뒤 합성 서버를 별도 포트에서 띄운다. 정적 HTML이 지정한 스크립트와 스타일, 정적 모듈이 참조하는 청크도 같은 주소에서 파일 형식과 바이트를 대조한다. 오래된 서버를 같은 포트에서 열면 HTML은 보이면서 재빌드로 바뀐 파일을 404로 반환할 수 있다. Safari에서 각 모드의 실제 지도와 조작을 확인한다. [시각 검사 기록](evidence/verification.md)

## Next.js 요청과 저장 코드

Route Handler는 Node 런타임에서 동작한다. 인증 세션에서 사용자 ID를 얻고, 쓰기 요청의 허용 Origin과 경로·본문·요청 키를 검증한다. 기능 서버 코드는 리소스 소유권과 역할을 확인한 뒤 트랜잭션을 시작하거나 비공개 파일을 요청한다. 저장소는 SQL·제약·잠금을 담당한다. 응답에는 화면이 쓰는 DTO와 정해진 사유만 포함한다. 요청이 없는 렌더에서는 발급·접수 같은 쓰기를 실행하지 않는다. 비공개 페이지와 API의 응답을 공유 캐시에 넣지 않는다. [Next.js Route Handler](https://nextjs.org/docs/app/api-reference/file-conventions/route) · [Next.js 데이터 보안](https://nextjs.org/docs/app/guides/data-security)

아래는 최종 제출 Route Handler의 연결 예시다. 함수명과 처리 경계의 기준으로 쓰며 구현 상태는 마지막 절에 기록한다.

```ts
import { finalizeSubmission } from '@/features/submit-evidence/web.server'
import { requireActor, requireWriteOrigin } from '@/shared/server/auth'
import { parseSubmissionRequest } from '@/entities/evidence/contract'
import { jsonResult, jsonError } from '@/shared/http/response'

export const runtime = 'nodejs'

export async function POST(
  request: Request,
  { params }: { params: Promise<{ issueId: string }> },
) {
  try {
    requireWriteOrigin(request)
    const actor = await requireActor(request)
    const { issueId } = await params
    const input = await parseSubmissionRequest(request, issueId)
    const result = await finalizeSubmission(actor, input)
    return jsonResult(result)
  } catch (error) {
    return jsonError(error)
  }
}
```

`parseSubmissionRequest`는 ID, 요청 키, 제한된 JSON 크기와 값 범위를 검사한다. `finalizeSubmission`은 참가자 소유권, 객체·접수 확인, 마감 판정과 DB 적재를 맡는다. `jsonResult`와 `jsonError`는 계약의 상태 코드와 `Cache-Control: private, no-store`를 적용한다. 예외의 상세는 서버 로그에 필요한 식별자와 오류 종류만 남긴다. 브라우저는 상세 SQL, 비공개 객체 키 또는 인증 토큰을 받지 않는다.

## React 화면과 상태

- **서버 컴포넌트**는 첫 상태를 서버 조회 함수에서 바로 읽는다. 내부 API에 자기 요청을 보내지 않는다. 권한 확인한 DTO를 브라우저 컴포넌트에 넘긴다.
- **클라이언트 컴포넌트**는 `QuestOfferPanel`, `QuestTimer`, `CaptureAndSubmit`, `ReviewForm`처럼 브라우저 이벤트가 필요한 곳에 둔다. 촬영·업로드·접수 진행은 화면 모델에서 다루고 최종 상태는 API를 다시 읽어 표시한다. 타이머는 서버 시각과 마감을 받아 브라우저에서 계산한다. 초가 바뀔 때마다 API를 부르거나 위치·남은 시간을 전송하지 않는다. 화면 복귀·재연결 시 남은 시간이 있으면 상태를 읽는다. 표시가 0이면 만료 확인 POST를 한 번 보낸다. DB 시각과 저장된 상태로 만료 전이 여부를 결정한다.
- **사진 처리**는 권한 요청, 직접 촬영, 미리보기, 직접 업로드, 제출 확정을 단계별로 표시한다. 촬영 화면을 닫거나 재진입할 때 카메라 스트림과 이미지 미리보기 URL을 해제한다. 새로고침 뒤 기존 발급과 접수 상태를 다시 읽고, 사진·좌표는 브라우저 영구 저장소에 남기지 않는다.
- **심사**는 지정 조건, 파일 처리 상태, 권한이 있는 사진 미리보기를 표시한다. 위치 분류는 위치 채집을 연결할 때 추가한다. 판정 요청에는 읽어 온 발급 버전과 심사 사유를 담는다. 이미 다른 운영자가 판단을 저장했다면 최신 상태를 불러온다.

## 구현 검사

`npm run check:fsd`는 TypeScript 소스에서 정적·동적 import와 재수출을 읽고 약식 FSD와 클라이언트 의존성을 확인한다. `npm run build`는 Next 번들과 타입을 검사한다. 로컬 검사의 접속은 루프백, 임시 PostgreSQL, 시험 계정으로 제한한다. 현행 시험 코스는 합성 자료다.

제품 import 그래프에서 상향 import·기능 간 직접 참조·순환·클라이언트의 DB와 서버 접근을 검사한다. Next 빌드로 서버·클라이언트 경계를 확인하고, 로컬 웹의 시작→촬영→접수→심사→조회 흐름을 DB와 함께 검사한다. 모바일 카메라·위치 권한은 [로컬 HTTPS 시험 방법](INFRASTRUCTURE-MIGRATION-CANON.md#1-환경별-구성과-검증-범위)에 따라 실기기에서 확인한다. 로컬 제품 동선으로 코스 시작, 조회와 타이머, 카메라 미리보기·JPEG 제출·접수 상태를 시험했다. 이미지 검사는 한 번에 네 작업까지 처리하는 별도 실행기가 맡는다. 운영 계정과 휴대폰 동선은 별도 검증이 필요하다. [후속 실행 기록](AUDIT-FOLLOWUP.md)
