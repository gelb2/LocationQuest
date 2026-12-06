# Candidate CMS·원천 자료 파이프라인 진단

[기록](../CANONICAL.md#문서-등급) · [LocationQuest PRD LQ-07](../PRD.md#첫-시험-범위) · [적용 정본: 운영 CMS](../OPERATOR-SECURITY-CANON.md) · [적용 정본: 원천 자료 파이프라인](../SOURCE-PIPELINE-CANON.md) · [이전 비교](OPERATOR-CMS-REVIEW.md)

Candidate는 공식 원문을 불변 판본으로 쌓고, 규칙으로 묶고, LLM 초안을 결정적 검사로 막은 뒤 게시하는 파이프라인을 운영 중이다. 반대로 관리자 역할은 2026-10-14에 코드에서 되돌려져 지금은 모든 관리자 계정이 같은 권한을 가진다. LocationQuest는 원천 자료의 판본·해시·사용 기록과 실패 폐쇄 규칙을 가져오고, 계정·권한은 지금의 DB 함수 방식을 유지한다. 로그인은 2026-12-06 사용자 지시로 Candidate처럼 아이디·비밀번호만 쓴다.

## 조사 범위

2026-12-05에 Candidate 저장소를 읽기만 했다. `.env`, `account.md`, `private/`, `.runtime/`, 후보·유권자 사진과 민원 원문은 열지 않았다. 아래 경로는 각 저장소 루트 기준이다.

| 저장소 | 판본 | 읽은 범위 |
| --- | --- | --- |
| 허브 `ProjectMidElection_Candidate_PR` | `111e64c` (develop) | `AGENTS.md`, `INDEX.md`, `HANDOVER-FIRST-FUNCTIONAL-CHANGE.md`, `PROGRESS.md`의 역할 기록, `docs/canon/v2-editorial-publishing-pipeline.md`(`c0ff438`), `docs/canon/admin-mobile-shell.md`, `docs/research/수집대상제어_출시검증_2026-10-14.md`, `contracts/*.json`, `apps/infrastructure-atlas/README.md`, `handovers/` 목록 |
| Web `ProjectMidElection_Candidate_PR_Web` | `76fe738` (develop, 2026-11-30) | `docs/service-map.md`, `docs/admin-roles-release.md`, `docs/chatbot.md`, `docs/chatbot-hallucination-defense.md`, `docs/ingest-device-auth.md`, `drizzle/0052_admin_roles.sql`, `drizzle/0055_restore_original_product_triggers.sql`, `src/shared/auth/*`, `src/shared/db/schema.ts`, `src/shared/db/admins.repo.ts`, `src/shared/db/mutations.ts`, `src/app/api/admin/login/route.ts`, `src/app/admin/(dash)/settings/actions.ts`, `scripts/seed-admin.mjs`, `src/shared/content-v2/council-*.ts`, `src/shared/db/council-deep-collector.ts`, `src/shared/content-v2/editorial-*.ts`, `src/shared/db/editorial-ai.ts`, `src/shared/db/editorial-automation-orchestrator.ts` |
| Android `ProjectMidElection_Candidate_PR_Android` | `b3836a5` | 폴더 구성. 서버 계약은 Web `docs/ingest-device-auth.md`로 확인 |

이전 비교 문서 [OPERATOR-CMS-REVIEW](OPERATOR-CMS-REVIEW.md)는 Web `05c46c7`의 `docs/admin-roles-release.md`와 `drizzle/0052_admin_roles.sql`을 근거로 "Candidate는 편집·게시·접속 관리·최고관리자를 나누고 서버가 현재 계정 역할을 읽는다"고 적었다. 코드로 다시 확인한 결과 이 설명은 설계와 DB에만 맞다. 역할을 검사하던 코드는 `97b01a8`(2026-10-14 07:27)에 들어왔고 `8e8370a`(같은 날 12:17)에서 빠졌다. `05c46c7`(2026-10-18)과 현재 `76fe738` 모두 역할 검사가 없다.

## 1. CMS와 최고관리자 계정

### 지금 동작

| 항목 | 현재 코드의 동작 | 근거 |
| --- | --- | --- |
| 계정과 역할 | `admins` 행 하나가 관리자 한 명이다. 코드의 스키마에는 역할이 없고 주석이 "둘 다 슈퍼어드민(권한 동일, role 없음)"이다. DB에는 `0052`가 만든 `role`(기본값 `editor`)·`role_version`·`admin_account_audit`·`manage_admin_account()`가 남아 있지만 호출하는 코드가 없다. | Web `src/shared/db/schema.ts`의 `admins`, `drizzle/0052_admin_roles.sql`, `grep manage_admin_account src` 결과 0건 |
| 권한 검사 | `requireAdmin()`과 서버 액션은 세션이 있는지만 본다. 세션은 HS256 JWT 쿠키(12시간)이고 요청마다 `findAdminById`로 계정이 남아 있는지 확인한다. 계정을 지우면 다음 요청부터 막힌다. | `src/shared/auth/guard.ts`, `src/shared/auth/session.ts` |
| 최초 최고관리자 | `node scripts/seed-admin.mjs <아이디> <비밀번호>`가 `role='superadmin'`으로 넣는다. 같은 아이디가 있으면 비밀번호만 바꾼다. 감사 기록은 남기지 않는다. | `scripts/seed-admin.mjs` |
| 계정 추가·삭제 | 로그인한 관리자 누구나 `/admin/settings`에서 계정을 만들고 지운다. 본인 삭제와 마지막 계정 삭제를 막는다. 마지막 계정 판단은 `countAdmins()` 뒤 별도 문장으로 지운다. 생성 감사 실패는 `.catch(() => {})`로 무시한다. 삭제는 쓰기 뒤 감사를 쓰는 `auditedWrite`이고, Neon HTTP가 트랜잭션을 지원하지 않아 원자적이지 않다고 주석에 적혀 있다. | `src/app/admin/(dash)/settings/actions.ts`, `src/shared/db/mutations.ts` |
| 추가 인증 | 없다. 아이디·bcrypt 비밀번호다. 로그인 시도 제한은 서버리스 인스턴스 메모리의 IP별 15분 10회다. | `src/app/api/admin/login/route.ts` |
| 옛 배포 차단 | Vercel `ssoProtection`을 사용자 도메인 외 전부에 걸어 과거 배포 주소의 로그인·관리 API를 막는다. 2026-10-14에 옛 배포 4개의 8요청이 302로 이동한 기록이 있다. | `docs/admin-roles-release.md` |
| 운영 화면 | 248px 업무 탐색과 모바일 `<dialog>` 서랍. 메뉴는 민원, 민원폰, 직접 글, 유튜브, 원문·의정활동, 메인 화면, 공약 연결, 공개 콘텐츠·검색·챗봇, AI 원고, 접속 코드, 운영 현황, 보고서, 변경·접속 기록, 설정이다. 대시보드는 숫자보다 "오늘 할 일"을 먼저 둔다. | 허브 `docs/canon/admin-mobile-shell.md`, Web `src/app/admin/(dash)/SidebarNav.tsx` |
| 입력 방식 | 사람이 쓰는 원고만 자유 입력이다. 상태·역할·유형은 선택 상자와 서버 허용 목록·DB enum, 관계는 사람이 읽는 제목을 보여 주는 선택 상자, UUID·hash·판본은 읽기 전용 또는 숨은 동시성 값이다. | 허브 `docs/canon/v2-editorial-publishing-pipeline.md` §7.1 |
| 민원폰 등록 | 관리자가 30분짜리 1회용 코드를 만들고 DB에는 HMAC만 남긴다. 코드 사용과 기기 자격 발급은 한 SQL 문장이다. 기기 중지는 비밀번호를 다시 확인한다. | Web `docs/ingest-device-auth.md` |

### 콘텐츠의 초안·검수·게시·중지·판본

허브 `docs/canon/v2-editorial-publishing-pipeline.md`(§3, §4, §6, §11)와 Web `drizzle/0009_round_james_howlett.sql`이 기준이다.

- 원문 상태: `discovered → needs_review → approved | rejected | archived`. 원문 hash가 바뀌면 `changed`, 완전히 성공한 실행에서 두 번 연속 보이지 않으면 `source_missing`이다. 원문 승인은 공개 승인이 아니다.
- 편집 상태: `draft → editorial_review → approved → published → needs_recheck | archived`. 저장은 `editorial_review`까지만 바꾼다. 게시만 불변 publication revision을 만든다.
- 게시본: `renewal_activity_publications`의 JSON snapshot과 활성 포인터(부분 unique index). 공개 화면은 활성 snapshot만 읽는다. 롤백은 이전 revision을 다시 활성화한다. 교정도 새 revision이다.
- 원문 변경 영향: 근거 추가·삭제, 원문 판본, 이미지 사용권·hash, 영상 검증 상태가 바뀌면 DB trigger가 같은 트랜잭션에서 원고 revision을 올리고 승인을 재검토로 돌린다(§24). 공개 snapshot은 재게시 전까지 유지한다.
- 게시 준비도: 승인된 원문의 불변 판본에 연결된 1차 근거, 핵심 주장마다 원문 위치, `changed`·`source_missing`이 아닌 원문, 사용 승인과 alt·출처가 있는 이미지, 확인 시각이 있는 영상, 정확한 판본의 데스크톱·모바일 미리보기, 게시자와 사유(§6).
- 게시 방식: `draft_only`, `review_required`, `auto_publish`. 기본값은 `review_required`, 원문 검수 기본값은 `manual_review`다(`renewal_editorial_settings`). 운영은 2026-08-23부터 공식 출처 자동 승인(`trusted_official_auto_approve`, §13)을 쓰고, 2026-09-22 사용자 결정으로 자동 공개(`auto_publish`)를 기본으로 유지한다(§27).

### 잘된 점

- 원문 계층부터 게시 계층까지 여섯 층을 분리했다. 사람이 고친 원고, 원문, 게시본이 서로를 덮어쓰지 않는다.
- 게시는 불변 revision이고 롤백도 같은 게시 경로를 지난다. 원문이 바뀌면 공개본을 지우지 않고 재검토로 돌린다.
- 입력 방식 규칙이 UUID·상태를 자유 입력으로 받지 않게 한다. LocationQuest의 운영 화면도 같은 방향이다.
- 민원폰 1회용 등록 코드의 원자적 사용, Vercel 보호로 옛 배포 차단.

### 문제점

- **역할이 코드에서 빠졌다.** `8e8370a`가 개입 전 판본으로 141개 경로를 되돌릴 때 역할 검사도 빠졌다. DB에는 `role` 기본값 `editor`가 남아 새 계정이 DB에서는 편집자, 코드에서는 전체 권한이다. `admin_account_audit`는 더 쓰이지 않는다. 같은 복구로 수집 대상별 중지·재개 trigger(`0054`)도 `0055`에서 빠졌다.
- 아무 관리자나 다른 관리자를 만들고 지울 수 있다. 마지막 관리자 확인과 삭제가 한 트랜잭션이 아니어서 두 관리자가 서로를 동시에 지우면 둘 다 통과할 수 있다(코드 읽기로 판단, 실행하지 않음).
- 계정 생성 감사 실패를 무시한다. 최초 등록 스크립트는 비밀번호를 명령 인자로 받고, 같은 아이디면 감사 없이 비밀번호를 덮어쓴다.
- 추가 인증이 없고 로그인 제한이 인스턴스마다 따로 센다.
- `docs/admin-roles-release.md`는 "과거 참고"로 표시돼 있지만 같은 저장소의 다른 문서와 이전 LocationQuest 비교는 이 설계를 현행으로 읽었다. 정본과 코드가 다를 때 표시만으로는 막지 못했다.

## 2. 외부 데이터 수집과 보관

### 무엇을 어디서 받나

| 자료 | 받는 곳·방법 | 보관 | 근거 |
| --- | --- | --- | --- |
| 관악구의회 의원 페이지 10개 경로(언론보도, 갤러리, 발언·5분발언·구정질문 회의록, 발언·5분발언·구정질문 영상, 의안) | 승인 경로 목록의 HTML을 `fetch`(`redirect: manual`, 12초, 응답 상한)로 받는다. 일일 cron이 Vercel Queue를 시작하고 45초씩 이어서 처리한다. | 받은 HTML 전체를 `council_crawl_pages.raw_body`에 실행·URL별로 보관하고 `sha256(raw_body)`를 함께 둔다. | Web `src/shared/content-v2/council-provenance.ts`의 `APPROVED_MEMBER_ROUTES`, `src/shared/db/council-deep-collector.ts`의 `fetchOfficialPage`, `schema.ts`의 `council_crawl_pages` |
| 공식 영상 메타데이터 | 의회 영상 뷰어가 부르는 공식 JSON에서 의원 코드 `10091` 항목의 시작 시각과 MP4 경로만 읽는다. 영상 파일은 받지 않는다. | 상세 판본의 `extracted_data` | 허브 정본 §14.3, §22 |
| 원문 사진·첨부 | 허용 경로(`/attach/`, 의원 게시판 다운로드, 회의록 원본)에서 15MB까지 받는다. | 바이트 SHA-256, 크기, 형식을 기록하고 Private Blob `council-media/<sha256>.<확장자>`에 복제한다. `rights_status` 기본값은 `review_required`다. | `council-deep-collector.ts`의 `fetchOfficialMedia`·`archiveOfficialMedia`, `schema.ts`의 `council_media_assets` |
| 의회 목록에 연결된 언론 기사 | 의회 언론보도 탭에 실린 기사만, 관측한 언론사 호스트 목록(와일드카드 없음)에서 본문·발행일·사진을 받는다. | 같은 불변 상세 판본과 Blob/hash | 허브 정본 §27, Web `src/shared/content-v2/external-press.ts` |
| 유튜브 | 승인한 채널·영상 ID의 제목·채널·재생 가능 여부(oEmbed, Data API 키가 있으면 상태) | 영상별 확인 시각 | 허브 정본 §17 |
| 민원 문자·메일 | Android 앱이 기기 토큰으로 `/api/ingest/sms`에 보낸다. 1~100건 배치를 모두 검증한 뒤 저장하고, 저장 건수가 맞을 때만 ack 목록을 돌려준다. Gmail은 Apps Script가 보낸다. | 원문 그대로 `text`, `dedupKey`로 재전송 중복 제거 | Web `docs/ingest-device-auth.md` |

### 판본과 해시

- 같은 원문 항목은 `council_source_items`(종류+외부 ID 고유) 하나다. 내용이 바뀔 때만 `council_source_versions`가 늘고, 목록과 따로 바뀌는 상세는 `council_source_detail_versions`에 쌓는다. 같은 항목이 여러 목록에 나온 경로는 `council_source_occurrences`에 실행마다 남긴다.
- 해시는 두 가지다. 원문 페이지 해시는 받은 바이트 그대로의 SHA-256이다. 판본 해시는 파싱한 필드를 키 정렬한 JSON의 SHA-256이며, 목록 주소처럼 바뀌어도 내용이 같은 값은 빼고 계산한다(`fingerprintProvenanceCandidate`). 그래서 페이지 장식이 바뀌어도 판본이 늘지 않고, 원문 HTML로 언제든 다시 파싱할 수 있다.
- 한 번의 수집은 Queue 호출 여러 번에 걸친 논리 실행이다. 승인 경로 전체와 파생 상세·미디어 작업이 끝난 `succeeded/completed`만 완전 실행이다. 부분 실행은 누락 판정에 쓰지 않는다(§3.1).
- 원문 사용 장부 `renewal_editorial_source_usage`가 원문 판본이 AI 입력, 게시 근거, 같은 사건 병합에 쓰인 때를 덧붙이기만 하는 기록으로 남긴다. 이미 쓴 판본은 새 기사 후보에서 빠진다(§14).

### 잘된 점

- 받은 원문 그대로를 보관해 파서가 바뀌어도 당시 자료로 다시 파싱할 수 있다. 원문 바이트 해시와 내용 판본 해시를 나눴다.
- 실패를 성공으로 숨기지 않는다. 허용 목록 밖 URL, 허용 밖 이동, 형식 오류, 크기 초과는 `policy_error`·`parse_error`로 남고, 시도는 작업별로 덧붙여 기록한다(`council_crawl_attempts`).
- 파일 보존과 공개 사용을 나눴다. 사진은 받아 두되 사용권 검수 전에는 공개하지 않는다.
- 사용 장부로 같은 원문을 두 번 기사로 만드는 일을 막는다.

### 문제점

- 원문 HTML 전체를 운영 DB 행으로 쌓는다. 수집 주기와 경로 수가 늘면 DB 용량과 백업 시간이 함께 는다.
- 2026-09-02에 Vercel Blob이 사용량 한도로 멈추자 새 사진 저장이 실패해 실행이 `partial`로 닫혔다(§19.6, §22.5). 보관소 하나가 멈추면 수집 전체가 부분 실패가 된다.
- 수집 대상별 중지·재개 제어는 `0055`에서 trigger가 빠진 뒤 남아 있지 않다.

## 3. LLM 없는 매핑·파싱

### 과정

1. **경로 발견.** 의원 메인 페이지의 링크를 읽어 알려진 10개 경로는 승인, 처음 보는 경로는 `unknown_member_route`, `approved: false`로 남긴다. 사람이 승인하기 전에는 수집하지 않는다(`discoverMemberRoutes`).
2. **목록 파싱.** 경로마다 cheerio 선택자 파서가 있다. 예: 언론보도는 `a.media_link[data-uid]`, 회의록은 `/viewer/minutes.do?uid=`가 든 행에서 제목에 `관악구의회`가 있는 것만, 날짜는 `YYYY.MM.DD`를 한국 시간 자정으로 바꾸고 달력에 없는 날은 버린다(`council-parser.ts`, 파서 판본 `council-v3.1.1`).
3. **검증.** 종류·외부 ID·제목·공식 URL·원문 위치가 비면 후보가 아니다(`validateProvenanceCandidate`). 회의록 제목과 본문의 회의 식별자가 다르면 예외다.
4. **실패 폐쇄.** 목록이 20페이지를 넘으면 앞부분만 저장하지 않고 `PAGE_LIMIT_EXCEEDED`로 멈춘다. 직전 완전 실행보다 0건이 되거나, 10건 이상에서 절반 미만으로 줄면 `COLLECTION_COUNT_ANOMALY`로 실패하고 누락 판정을 하지 않는다(`detectCollectionAnomaly`, 허브 §18.2).
5. **관련성.** 발언자 이름과 의원 코드가 모두 맞거나 대표 발의면 직접 활동, 위원회 출석만이면 맥락, 이름만 나오면 언급이다(`classifyCouncilRelevance`).
6. **사건 묶기.** 회기·위원회가 다르면 유사도 0, 같은 회기·위원회라도 차수가 다르면 사실 근거로 합치지 않는다. 사진은 명시적 자료사진 규칙으로만 붙인다. `제316회` 자료가 `제315회` 기사에 합쳐진 실제 사고 뒤 생긴 규칙이다(허브 §18).
7. **기사 형식.** 단신·일반기사는 AI가 고르지 않는다. 코드가 공식 본문 길이와 근거 수로 먼저 정한다(§19.1).
8. **사람이 보는 지점.** 원문 인박스(신규·변경·누락·미완료·권리 대기), 원문 상세의 `새 활동 초안`·`근거로 연결`·`무시/병합`, 원문과 원고를 나란히 보는 대조 화면, 저장된 원문 HTML 판본 보기(`/admin/renewal-content/sources/[id]/raw/[versionId]`), 사진 사용권 승인.

### 잘된 점

- 처음 보는 경로를 자동으로 수집하지 않는다. 허용 목록이 코드에 있고 바꾸려면 배포가 필요하다.
- 결과 수 급감, 페이지 상한 초과를 실패로 다룬다. 부분 결과로 "사라진 원문"을 판정하지 않는다.
- 실제 사고에서 나온 병합 금지 조건을 코드와 회귀 검사로 고정했다.
- 사진·일시만 있는 갤러리 기록은 LLM 없이 템플릿으로 단신을 만든다(`buildDeterministicGalleryBrief`, `provider: 'local'`, `model: 'official-gallery-fields'`, `25eb5c4` 2026-09-15 이후).

### 문제점

- 선택자 파서는 의회 사이트 마크업에 묶여 있다. 마크업이 바뀌면 0건 감지로 실패를 알지만 고칠 때까지 수집이 멈춘다.
- 운영은 공식 출처 자동 승인(`trusted_official_auto_approve`)을 쓴다. 원문 인박스의 사람 검수는 코드에 있지만 운영 설정에서는 거치지 않는다.

## 4. LLM이 들어가는 단계와 근거 추적

### LLM이 하는 일

기사 제목·부제·리드·본문 블록 초안(`draft_generation`)과 그 초안의 사실 검토(`fact_review`) 두 단계다. 원문 수집, 판본, 사건 묶기, 기사 형식, 영상 좌표, 공약 후보, 게시 판단은 코드가 한다(`editorial-automation-orchestrator.ts`).

### 입력

- 사건 하나의 불변 **사실 패킷**(`renewal_editorial_fact_packets`)과 원문 판본 연결. 패킷 hash로 같은 입력을 식별한다.
- 호출 직전에 만든 복사본만 줄인다. 같은 문장을 한 번만 보내고 원문 종류별 글자 예산(1차 18,000자, 회의록·영상 10,000자, 기타 8,000자, 전체 72,000자)을 넘는 긴 필드만 자른다. 요약하거나 고쳐 쓰지 않고 원문 ID를 유지한다(§15.1). 운영 패킷 10건 기준 141,338자가 109,486자가 됐다는 기록이 있다(§15.3).
- 영상·음성·이미지 파일은 보내지 않는다. 의회가 공개한 발언 전문과 메타데이터만 보낸다(§8.2).

### 출력

- 강제 도구 호출로 받은 구조화 원고: 기사 유형·형식(패킷 값 고정), `paragraph`·`heading`·`quote`·`fact_band`·`policy_bridge`·`official_video`·`media_gallery` 블록, 그리고 문장마다 `grounding`(필드, 문장, 원문 판본 ID, 원문 발췌). Sonnet 5.5에서는 `tool_choice: auto`를 쓴다(`editorial-ai.ts`의 `editorialToolOptions`).

### 검증

1. 인용 블록을 원문 문장에 맞춘다(`alignEditorialQuotesToSources`).
2. 결정적 검사 15개(`checkEditorialDraft`): 문장별 원문 위치(`sentence-grounding`), 금지 메타카피, 직접 인용 글자 일치와 원문 판본, 수치(근거 문자열에 없는 숫자+단위 차단, 반올림·환산 금지), 공식 영상 허용 목록, 공약 연결, 기사 유형·형식, 구조, 템플릿, 주체, 고위험 표현(`참석`·`참여`·`이수` 등이 원문에 없으면 차단), 길이·중복, 상투어.
3. `sentence-grounding`은 공개 문장 하나하나가 `grounding` 항목을 가져야 하고, 그 발췌가 해당 원문 판본의 제목·본문·발언 발췌에 공백만 정리한 상태로 그대로 있어야 통과한다. 생략 표지 `[중간 생략]`이 든 발췌는 거절한다(`editorial-grounding.ts`).
4. 모두 통과하면 별도 호출로 Claude 사실 검토를 한 번 더 한다. 실패하면 게시하지 않는다.
5. 영상 블록의 MP4·시작점은 AI 값을 버리고 서버가 불변 상세 판본 값으로 다시 넣는다. 게시 준비도가 다시 대조한다(§22).
6. 실패하면 `needs_editor`로 남고 cron이 다시 돌리지 않는다. 작업당 시도 3회, 외부 호출 6회, 하루 생성 한도(기본 6)를 DB에서 확인·차감한다(§18.2, §24).

### 근거 추적

사실 패킷 → 생성 기록(`renewal_editorial_generations`: 공급자·모델·프롬프트 판본·입력 hash·원출력·파싱 결과) → 호출 기록(`renewal_editorial_ai_calls`: 단계·입력 글자 수·토큰·지연·원응답) → 검사 결과 → 작업본 revision → 게시 revision → 원문 사용 장부. 사람이 AI 초안을 고치면 `renewal_editorial_review_feedback`에 차이와 이유가 남는다. 챗봇은 별도로 주장·인용 판(`knowledge_claims`, `knowledge_citations`)을 쓰고, 모델이 돌려준 인용 ID를 서버가 현재 승인 상태와 다시 대조한 뒤 실제 URL로 바꾼다. 유효한 인용이 없으면 고정 안내로 대신한다(Web `docs/chatbot.md`).

### 잘된 점

- LLM을 꺼도 수집 → 사람 작성 → 승인 → 게시 → 롤백이 그대로 된다(§8, §11).
- 출처 없는 문장을 막는 장치가 여러 겹이다: 문장별 원문 발췌의 문자 일치, 숫자 대조, 고위험 표현 대조, 인용 글자 일치, 좌표 재주입, 독립 검토.
- 원출력과 실패 이유를 지우지 않는다. 운영 기록에서 실패 5건 가운데 근거 없는 수치 `11명`·`2025년`, 원문에 없는 인과관계를 결정적 검사와 사실 검토가 막은 사례가 있다(§14.5).

### 문제점

- 문장별 원문 위치 검사는 `1fc75ca`(2026-11-30)에 들어왔다. 그 전 석 달 동안 자동 공개된 글은 숫자·인용·고위험 낱말 검사만 거쳤다. 기존 게시본을 새 검사로 다시 판정한 기록은 찾지 못했다.
- 발췌 일치는 "그 문장이 원문 어딘가에서 왔다"까지만 보장한다. 문장 뜻이 발췌와 같은지는 같은 회사 모델의 사실 검토가 판단한다. 초안과 검토가 같은 모델 계열이라 같은 오류를 함께 놓칠 수 있다.
- 숫자 검사는 원문 전체에서 같은 숫자+단위를 찾는다. 다른 대상에 붙은 숫자도 통과할 수 있고, 문장별 검사가 이를 보완한다.
- 운영은 자동 공개다. 사람이 게시 전에 보는 단계가 없다.
- 정본 한 편(672줄)에 계약과 날짜별 운영 기록이 섞여 있다. 현재 규칙을 찾으려면 기록을 걸러 읽어야 한다.

## 5. LocationQuest에 적용할 것

| Candidate 방식 | LocationQuest 적용 | 정본 |
| --- | --- | --- |
| 원문 바이트 해시와 내용 판본을 함께 보관 | 운영자가 올린 공공데이터 파일의 SHA-256·바이트 수·자료 기준일을 서버가 재고 메타데이터만 DB에 둔다. 원본은 맥의 원천 보관 폴더에 둔다. 같은 해시는 새 판본을 만들지 않는다. | [원천 자료 파이프라인](../SOURCE-PIPELINE-CANON.md) |
| 허용 목록 밖 경로는 승인 전 수집 금지 | 데이터셋 허용 목록과 열 이름 매핑이 코드에 있다. 목록 밖 파일은 받지 않는다. | 같은 정본 |
| 부분 결과·급감은 실패 | 필수 열이 없거나 광주시 행이 0건이면 저장하지 않는다. 행마다 제외 사유를 센다. | 같은 정본 |
| 원문 인박스와 원문 판본 보기 | 원천 자료 목록·판본 상세·후보 검수 화면. 후보 장소마다 그 원래 행만 저장해 보여 준다. | 같은 정본 |
| 사용 장부 | 후보 → 공개 장소 판본 → 코스로 이어지는 기록. 이미 공개한 후보는 다시 승인하지 않는다. | 같은 정본 |
| 템플릿 단신(LLM 없음) | 미션 문구는 자료에 적힌 시설 이름과 정해진 문형으로만 만든다. | [코스 정책](../QUEST-COURSE-CANON.md#코스-정책) |
| 문장별 원문 발췌 대조 | LLM을 쓸 때의 하한 조건으로 정본에 둔다. 지금은 LLM을 쓰지 않는다. | 같은 정본 |
| 불변 게시와 판본 | 지금의 장소 판본, 코스 초안 판본·미리보기 해시 규칙을 그대로 쓴다. | [퀘스트 관리와 판본](../OPERATOR-SECURITY-CANON.md#퀘스트-관리와-판본) |

가져오지 않는 것:

- 공유 관리자 비밀번호와 동등 권한. LocationQuest는 운영자마다 계정을 두고 역할별 DB 함수와 마지막 최고관리자 잠금을 쓴다.
- 자동 승인·자동 공개. 원천 자료에서 나온 장소는 사람이 승인해야 공개된다.
- 원문을 운영 DB에 쌓는 방식. LocationQuest는 원본 파일·지도 조각을 DB에 넣지 않고, 원천의 메타데이터와 후보 장소 단위의 결과만 둔다.
