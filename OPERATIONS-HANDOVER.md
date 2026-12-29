# LocationQuest 운영 인수인계서

[안내](CANONICAL.md#문서-등급) · [PRD](PRD.md) · [운영자 안내서](OPERATOR-GUIDE.md) · [CMS 납품 점검표](DELIVERY-CHECKLIST-CMS.md) · [운영 CMS·계정 정본](OPERATOR-SECURITY-CANON.md) · [인프라·마이그레이션 정본](INFRASTRUCTURE-MIGRATION-CANON.md)

[운영 화면](https://locationquest.rainmaker8492.workers.dev/admin)에서 운영자 아이디와 비밀번호로 로그인한다. 운영 DB 소유자는 비밀번호 명령으로 운영자 비밀번호를 정하거나 바꾼다. [첫 최고관리자 준비](#첫-최고관리자-준비) · [운영 계정 기록](records/PAUSE-TODO-PLAN-20261207.md)

[매일 할 일](#매일-할-일) · [사고 대응](#사고-대응) · [백업과 복원](#백업과-복원) · [배포와 되돌리기](#배포와-되돌리기)

## 지금 상태

공개 코스와 참가자 사진 제출은 2026-12-12부터 중지 상태다. 사진 심사까지 확인할 때는 전체 게임을 켠 시험 서버를 쓴다. [서비스 방향](PRD.md#서비스-방향)

### 2026-12-06~07 운영 전환 기록

- 2026-12-06 운영 DB를 Vercel이 관리하는 Neon으로 옮기고 코스 17개와 장소를 등록 전용 익명 계정 하나로 다시 등록했다. 같은 날 마이그레이션 055로 운영자 계정을 참가자 계정과 나눴다. 조정자가 같은 날 22시대에 읽기 전용 세션으로 조회한 운영 DB는 PostgreSQL 18.7, 판본 55이고 운영자 계정은 둘이다. `admin`(최고관리자, 비밀번호 아직 없음)과 `op-e0ec472a`(장소 관리자·퀘스트 게시자, 055가 등록 계정에서 옮긴 계정, 비밀번호 없음)다. 참가자 계정에 남은 운영 역할은 0개다. `op-e0ec472a`의 처리는 [옮겨 온 계정](OPERATOR-SECURITY-CANON.md#옮겨-온-계정)에 있다. 같은 날 cms 배포가 056을 적용했고(릴리스 출력 `production database at 56`), 로그인을 아이디·비밀번호만으로 바꾼 배포(PR #347·#348)가 057을 넣었다. 조정자가 그 뒤 운영 로그인 화면에 인증 앱 칸이 없는 것을 확인했다. 2026-12-07 cms 배포(PR #405·#406, AI 사용 기록)의 릴리스 출력은 `production database at 61`이다.
- 운영 화면은 맥미니의 일회용 PostgreSQL과 로컬 운영 빌드에서 로그인해 열었다. 2026-12-06 운영 주소 시험은 로그인 전까지였다. `/admin`은 307로 `/admin/login`에 보냈고, `/admin/login`은 200(운영자 전용 문구, 검색 제외), `/mcp`는 404였다. 같은 날 `/api/health`는 `{"database":true,"storage":true,"schema":true,"photos":true}`였다.
- 2026-12-05·06에는 휴대폰 390px·데스크톱 1280px에서 운영 화면을 캡처했다. `npm run check:web`은 인수 시험과 기능별 검사를 실행한다. [운영자 안내서](OPERATOR-GUIDE.md) · [인수 시험](verification/check_cms_acceptance.py)

## 준비물

비밀번호 변경, DB 변경, 백업, 배포 명령은 맥에서 저장소를 받은 폴더에서 실행한다. [로컬 실행 환경](ADR-001-MACOS-NATIVE.md)

| 준비 | 명령 · 확인 |
| --- | --- |
| Node.js 22 | 저장소의 `package.json`이 `"node": "22.x"`를 요구한다. `node --version`이 `v22`로 시작해야 한다. |
| 저장소 | `git clone git@github.com:gelb2/LocationQuest.git` 뒤 그 폴더에서 `npm ci` |
| Vercel CLI 로그인과 프로젝트 연결 | `npm install -g vercel`, `vercel login`, 저장소 폴더에서 `vercel link`로 프로젝트 `locationquest`를 고른다(팀이 여럿이면 `--scope <팀>`). 연결 파일 `.vercel/`은 Git이 무시한다. 운영 명령은 `vercel env run -e production -- …`으로 운영 변수를 받는다. |
| PostgreSQL 18 도구 | Homebrew로 `brew install postgresql@18`. 운영 DB가 PostgreSQL 18.7이라 `pg_dump`·`pg_restore`·`psql`은 `/opt/homebrew/opt/postgresql@18/bin`의 것을 쓴다. 다른 주 판본은 판본이 달라 멈춘다. |

## 매일 할 일

| 순서 | 누가 | 화면 | 할 일 | 확인 근거 |
| --- | --- | --- | --- | --- |
| 1. 오늘 할 일 | 운영자 모두 | `대시보드`(`/admin`) | 받은 역할에서 기다리는 일과 건수를 본다. 항목을 누르면 그 일을 하는 화면이 열린다. 아래 `운영 현황`에서 오늘과 최근 7일의 발급·접수·승인·완주 수를 본다. [오늘 할 일](OPERATOR-GUIDE.md#오늘-할-일) | 안내서 캡처 03·19·24·25, [역할별 검사](verification/check_operator_roles.py) |
| 2. 사진 심사 | 사진 심사자 | `/admin/submissions` | 서버가 승인하지 못한 사진(위치 없음, 촬영 지점 15m 밖, 같은 파일 등)을 승인·재촬영 요청·실패로 판정하고 참가자에게 보일 사유를 적는다. 같은 판정은 여러 장을 골라 한 번에 내린다. AI 앱·웹 AI 채팅으로 낸 사진은 자동 승인 없이 언제나 여기로 오고, 목록 위 `AI 앱 제출·위치 미확인 수락`으로 거른다. [사진 심사](OPERATOR-GUIDE.md#7-사진-심사) | 안내서 캡처 16~18, 인수 시험 7단계 |
| 3. 운영 점검 | 최고관리자 | `운영 점검`(`/admin/system`) | 맨 위 `확인할 것 N개`를 본다. SNS 로그인을 쓰지 않으면 그 줄만 `참고`이고 나머지는 `정상`이어야 한다. `확인 필요` 줄은 그 `할 일`대로 고친다. `사진 검사 대기`가 `확인 필요`이면 `사진 검사 DB 연결` 줄을 본다. [운영 점검](OPERATOR-GUIDE.md#17-운영-점검) · [예약 작업](OPERATOR-GUIDE.md#11-예약-작업과-사진-다시-검사) | 안내서 캡처 34, 인수 시험 11단계 |

## 사고 대응

멈춤은 새 미션 발급을 막는다. 이미 받은 미션은 마감까지 사진을 낼 수 있고, 장소를 멈출 때 진행 중 미션 취소를 고른 경우만 함께 멈춘다. 장소·코스의 멈춤과 재개는 최고관리자의 `변경·접속 기록`(`/admin/audit`)에, 운영 스위치 변경은 `설정`(`/admin/settings`)의 `최근 변경`에 사유·시각·담당자가 남는다.

| 상황 | 누가 | 화면과 버튼 | 되돌리기 | 확인 근거 |
| --- | --- | --- | --- | --- |
| 서비스 전체의 새 발급을 멈춘다 | 최고관리자 | `/admin/settings`에서 `새 미션 발급 중지`를 고르고 `변경 사유`를 적어 `운영 스위치 저장`. 참가자에게는 `지금은 새 미션을 받을 수 없습니다. 잠시 뒤 다시 누르세요.`가 나온다. [운영 스위치](OPERATOR-GUIDE.md#9-운영-스위치) | 같은 화면에서 끄고 저장 | 안내서 캡처 50·51, 인수 시험 10단계(멈춘 동안 수락 409, 다시 켠 뒤 같은 요청 201) |
| 장소 여러 곳을 한 번에 멈춘다 | 장소 관리자 | 원천 자료 새 판본 화면 `/admin/sources/{판본}`의 `공개 장소에 미치는 영향`에서 장소를 고르고 `중지 사유`를 적어 `고른 장소 새 발급 중지`. 한 번에 50곳까지다. 받은 미션까지 멈추려면 `진행 중 미션도 취소`를 고른다. [새 판본에서 빠진 장소 멈추기](OPERATOR-GUIDE.md#12-새-판본에서-빠진-장소-멈추기) | 장소 화면 `/admin/places/{장소}`의 `새 발급 재개` | 안내서 캡처 53·54, [일괄 중지 검사](verification/check_place_batches.py) |
| 장소 한 곳을 멈춘다 | 장소 관리자 | `/admin/places`에서 장소를 찾아 열고 `새 발급 일시 중지`를 펼쳐 `변경 사유`를 적고 누른다. 받은 미션까지 멈추려면 `진행 중인 미션도 중지하고 참가자에게 사유 표시`를 고른다. [장소 찾기](OPERATOR-GUIDE.md#장소-찾기) | 같은 자리의 `새 발급 재개` | 인수 시험 5단계(같은 요청으로 멈추고 다시 연다) |
| 코스 하나의 새 발급을 멈춘다 | 퀘스트 게시자 | `/admin/quests`의 `게시한 코스`에서 그 코스의 `새 발급 중지`를 펼치고 `변경 사유`를 적어 `새 발급 중지`. [새 발급 중지](OPERATOR-GUIDE.md#6-미리보기-게시-새-발급-중지) | 같은 자리의 `새 발급 재개` | 안내서 캡처 15, 인수 시험 6단계 |
| 사진 자동 승인을 끈다 | 최고관리자 | `/admin/settings`에서 `사진 자동 승인`을 끄고 사유를 적어 `운영 스위치 저장`. 촬영 지점 15m 안에서 찍은 사진도 사진 심사 목록으로 온다. | 다시 켜면 다음 검사 때 기다리던 사진을 같은 기준으로 승인한다 | [운영 스위치 검사](verification/check_operations_settings.py) |

### 사고 연락

| 상황 | 먼저 할 일 | 알릴 곳 |
| --- | --- | --- |
| 참가자 화면이 열리지 않거나 사진이 접수되지 않는다 | `https://locationquest.rainmaker8492.workers.dev/api/health`의 네 값을 본다. `database`·`storage`가 `false`이면 [Cloudflare 상태](https://www.cloudflarestatus.com)와 [Neon 상태](https://neonstatus.com)를 본다. 배포 직후 생겼으면 [되돌리기](#배포와-되돌리기)를 한다. 계속 받으면 안 되면 위 표대로 새 발급을 멈춘다. | 최고관리자 → 배포 권한이 있는 사람 |
| 참가자 정보나 사진이 서비스 밖에서 발견됐다 | 새 발급과 장소 제보를 멈춘다. 노출된 비밀값은 `npx wrangler secret put <이름>`으로 워커에서 바꾼다. `변경·접속 기록`에서 그 기간의 운영 화면 열기와 로그인 실패를 거른다. | 최고관리자 → 서비스 운영 책임자 |
| `변경·접속 기록`에 본인이 하지 않은 운영 로그인·변경이 있다 | 최고관리자가 그 계정의 역할을 모두 철회한다. DB 소유자가 비밀번호 명령으로 새 비밀번호를 정한다(그 계정의 로그인이 모두 닫힌다). | 최고관리자 |

알릴 사람의 이름과 연락처는 인수 때 고객 팀이 이 표에 적는다. Vercel·Neon 지원 요청은 각 대시보드의 도움말에서 프로젝트 소유 계정으로 한다.

## 백업과 복원

아래 표의 사진 복사 결과는 2026년 12월 6일 Blob 환경의 기록이다. 현재 Cloudflare 운영 사진은 R2를 쓴다. [사진 백업 정본](INFRASTRUCTURE-MIGRATION-CANON.md#로컬-사진-백업과-복원)의 합성 R2 검사와 운영 복원을 구분한다. 운영에서는 DB 백업 시점과 DB가 가리키는 원본·미리보기의 대조, 실행 권한, 관리자 접근을 모두 확인한 뒤 복구 완료를 기록한다.

명령은 저장소 폴더에서 실행한다. 백업 파일과 폴더는 저장소 밖에 두고 소유자만 읽게 한다. DB 백업에는 닉네임과 비밀번호 해시가 들어 있고, 30일 안에 지운다. 보관 기간과 복원 순서는 [로컬 사진 백업과 복원](INFRASTRUCTURE-MIGRATION-CANON.md#로컬-사진-백업과-복원)에 있다.

| 할 일 | 명령 | 2026-12-06 확인한 결과 |
| --- | --- | --- |
| DB 백업 | 운영: `vercel env run -e production -- python3 scripts/backup-database.py <파일.dump>`. 로컬: `DATABASE_URL=<DB 소유자의 직접 연결> python3 scripts/backup-database.py <파일.dump>` | 등록 코스 17개를 넣은 로컬 일회용 DB에서 `테이블 61개의 행 2245개와 제약·인덱스·함수 598개가 원본과 같습니다. 백업 506,983바이트, 1.2초.` 백업을 일회용 PostgreSQL에 복원해 대조한 값이다. |
| 백업 다시 확인 | `python3 scripts/backup-database.py <파일.dump>` (`DATABASE_URL` 없이) | 같은 파일을 다시 복원해 같은 결과, 1.0초. |
| 사진 백업 | 운영: `vercel env run -e production -- node scripts/copy-evidence.mjs save <백업 폴더의 절대 경로>`. 로컬: `DATABASE_URL=<DB 소유자의 직접 연결> LOCATIONQUEST_LOCAL_FILES=<사진 폴더> node scripts/copy-evidence.mjs save <백업 폴더의 절대 경로>` | 참가자 사진과 현장 확인 사진(`place_feature_checks`)의 원본·미리보기를 함께 센다. 로컬(토큰 대신 `LOCATIONQUEST_LOCAL_FILES`)에서 사진이 없는 DB로 `{"copied":0,"kept":0,"missing":0,"changed":0}`. 사진이 있는 경우는 아래 연습과 [사진 복원 시험](verification/check_evidence_snapshot.py)이 본다. |
| 사진 되돌리기 | 같은 변수로 `node scripts/copy-evidence.mjs restore <백업 폴더의 절대 경로>` | 위와 같은 실행에서 같은 결과. |
| 복원한 로컬 사진 폴더 대조 | `DATABASE_URL=… LOCATIONQUEST_LOCAL_FILES=<절대 경로> node scripts/check-evidence-integrity.mjs` | `"examined":0`, `"fieldChecks":0`, `"issues":[]`. 현장 확인 사진도 검사하고 `fieldChecks`에 센다. 200건씩 검사하고 다음은 출력의 `nextAfter`를 `--after`로 넘긴다. |
| 새 DB로 복원 | 새 DB에 실행 역할 두 개를 만들고 `DATABASE_URL=<새 DB 소유자의 직접 연결> node scripts/apply-migrations.mjs --apply lq_web_cf lq_inspector_cf 0` 뒤 `DATABASE_URL=<같은 연결> python3 scripts/backup-database.py --into <파일.dump>`. 순서는 [새 계정으로 옮기기](INFRASTRUCTURE-MIGRATION-CANON.md#새-계정으로-옮기기)의 2·3·8~10이다. | 같은 날 `check-web.py` 웹 시험의 [계정 이전 연습](verification/check_account_move.py)이 같은 명령으로 빈 새 DB와 새 사진 폴더에 옮겨 행·제약·인덱스·함수, 실행 역할 권한, 드리즐 기록, 사진 109개의 해시가 같았다. 쓰기를 멈춘 시간 1.8초. |

장애로 운영 DB를 백업에서 되돌릴 때는 위 `새 DB로 복원`(계정 이전 경로) 대신 [로컬 사진 백업과 복원](INFRASTRUCTURE-MIGRATION-CANON.md#로컬-사진-백업과-복원)의 복원 순서를 따른다. 빈 새 DB에 `backup-database.py --restore`로 넣고, 드리즐 기록이 없는 백업이면 기준선을 쓴 뒤, 실행 역할과 실행 권한을 적용하고 `apply-migrations.mjs --check`로 확인한다.

2026-12-06 조정자가 운영 DB 백업을 처음 실행했다. 운영 덤프 559,672바이트를 받았고, 그 덤프의 복원 확인은 `pg_attver`에서 멈췄다. server가 백업 도구를 고친 뒤 조정자가 운영 백업을 다시 받아 복원 대조를 통과했다(조정자 기록). 같은 날 server가 두 명령을 [소유자 연결 규칙](scripts/owner-connection.mjs)에 맞췄다. `vercel env run -e production`으로 부르면 production 변수의 `LQ_NEON_DATABASE_URL_UNPOOLED`(소유자 직접 연결)를 쓰고, 웹 실행 역할의 풀 연결인 `DATABASE_URL`은 쓰지 않으며 주소를 출력하지 않는다. [백업 검사](verification/check_backup.py)가 풀 연결 `DATABASE_URL`과 함께 그 변수를 일회용 DB로 주어 그 DB를 백업하는 것을 본다. 055를 적용하기 전에 받은 백업을 복원할 때는 마이그레이션 전에 [아이디 충돌 확인](OPERATOR-SECURITY-CANON.md#055-이전-백업을-복원할-때)을 한다.

## 운영 DB 변경

운영 DB 변경은 DB 소유자 권한이 있는 사람이 [운영 DB 마이그레이션](INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션)과 [운영 DB 변경 적용](.agents/skills/apply-locationquest-migration/SKILL.md)을 따른다. 지금은 [릴리스 스크립트](.agents/team/release.sh)가 main에 병합하기 전에 Vercel CLI가 로그인된 맥에서 아래 `--apply`를 실행하고, 성공해야 병합·배포한다([배포에서 자동 실행](INFRASTRUCTURE-MIGRATION-CANON.md#배포에서-자동-실행)). 2026-12-06 cms 변경(053)도 이 경로로 적용됐다(릴리스 출력 `production database 52 -> 53`, `production database at 53`). 사람이 직접 실행할 때의 명령은 아래 모양이다.

```sh
vercel env run -e production -- node scripts/apply-migrations.mjs --check lq_web_cf lq_inspector_cf            # 바꾸지 않고 판본·실행 권한을 읽는다
vercel env run -e production -- node scripts/apply-migrations.mjs --apply lq_web_cf lq_inspector_cf <지금 판본>  # 남은 마이그레이션과 실행 권한을 적용한다
```

- `--apply`는 지금 판본이 적은 값과 다르면 아무것도 바꾸지 않는다. 판본은 `--check`의 출력에서 읽는다.
- 새 DB 변경은 `npm run db:new -- <이름>`으로 만들고, 지금 배포된 코드와 함께 돌아가는 순방향 변경만 넣는다. [새 마이그레이션 작성](INFRASTRUCTURE-MIGRATION-CANON.md#새-마이그레이션-작성)

## 배포와 되돌리기

저장소 팀은 [조정자 배포 순서](.agents/team/COORDINATOR.md#배포-순서와-작업-폴더)에 따라 [보류 해제 명령](.agents/team/unhold.sh)이 [릴리스 명령](.agents/team/release.sh)을 부르는 경로를 쓴다. 운영 DB 변경이 실패하면 main 병합 전에 멈춘다. Worker를 되돌린 뒤 이전 버전, `/api/health`, 관리자 운영 점검을 다시 확인한다. 코드 되돌림 커밋은 [브랜치 관리](BRANCH-MANAGEMENT.md)에 따라 develop에서 만든다. [개발·운영 배포 마감](INFRASTRUCTURE-MIGRATION-CANON.md#개발운영-배포-마감)

고객 팀이 새 판을 직접 낼 때는 [준비물](#준비물)을 갖춘 맥의 저장소 폴더에서 아래 순서로 한다. DB를 먼저 바꾸고 코드를 나중에 배포한다. 마이그레이션은 이전 코드와 함께 도는 순방향 변경만 넣으므로, 코드를 되돌려도 DB는 되돌리지 않는다.

1. 배포할 판을 받는다: `git switch main && git pull`, `npm ci`.
2. 일회용 DB 시험: `npm run check:web`. PostgreSQL 18 도구가 필요하고, 2026-12-06 server가 맥미니에서 잰 시간은 165초였다.
3. `npm run build:cloudflare`와 `npm run check:draw-budget`이 통과하면 `node scripts/upload-map-store.mjs`를 실행하고 마지막 줄 `LQ_MAP_EDITION=<지도 판본>`을 적어 둔다. 지금 운영 판본을 읽는다: `vercel env run -e production -- node scripts/apply-migrations.mjs --check lq_web_cf lq_inspector_cf`. 남은 파일(`pending`)이 있으면 `vercel env run -e production -- node scripts/apply-migrations.mjs --apply lq_web_cf lq_inspector_cf <읽은 판본>`으로 먼저 적용한다. 하나라도 실패하면 모두 되돌아가고 운영 코드는 그대로다.
4. 배포: `npx wrangler deploy --var LQ_MAP_EDITION:<지도 판본>`. 처음 한 번 `npx wrangler login`이 필요하다. 출력의 `Current Version ID`를 적어 둔다.
5. 확인: `/api/health`의 네 값이 모두 `true`이고, 최고관리자가 `운영 점검`에서 `확인할 것이 없습니다.`(SNS 로그인을 쓰지 않으면 그 줄만 `참고`)를 본다.

배포 뒤 문제가 생기면 워커의 앞 판으로 되돌린다.

```sh
npx wrangler deployments list        # 앞 판의 Version ID를 찾는다
npx wrangler rollback <Version ID>   # 운영을 앞 판으로 옮긴다
```

수정한 판은 위 배포 순서로 올린다. 릴리스 스크립트는 3·4단계에서 지도와 DB를 먼저 준비한 뒤 워커를 배포한다. [Cloudflare 되돌리기](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/) · [릴리스 스크립트](.agents/team/release.sh)

## 첫 최고관리자 준비

최고관리자 계정은 아이디 `admin`으로 이미 있다. 운영 DB 변경을 적용하는 명령(`apply-migrations.mjs --apply`)이 055를 적용한 뒤 비밀번호 없이 넣었다(출력 `최고관리자 admin을 비밀번호 없이 만들었습니다`). 로그인은 아이디와 비밀번호만 쓴다(2026-12-06 사용자 지시로 휴대폰 인증 앱 단계를 뺐다). 운영자 계정은 참가자 계정과 따로 있어서 게임에서 가입하지 않는다.

1. **첫 비밀번호(사용자).** 아래의 비밀번호 명령에 아이디 `admin`을 넣어 비밀번호(8~100자)를 정하고, `https://locationquest.rainmaker8492.workers.dev/admin/login`에서 로그인한다. 비밀번호가 없는 계정은 로그인할 수 없다. DB에는 해시만 남고, `계정·권한`의 계정 기록에 `비밀번호 정함 · DB 소유자의 비밀번호 명령`이 남는다. [로그인](OPERATOR-GUIDE.md#1-로그인)
2. **다른 담당자(최고관리자).** `계정·권한`의 `운영자 계정 만들기`에서 아이디·역할·사유를 넣고, 담당자 본인이 그 자리에서 첫 비밀번호를 두 번 넣는다. 담당자는 `/admin/login`에서 그 아이디와 비밀번호로 로그인한다. [운영자 계정과 역할](OPERATOR-GUIDE.md#2-운영자-계정과-역할)
3. **두 번째 최고관리자(최고관리자).** 2처럼 운영자 계정을 하나 더 만들어 최고관리자 역할을 준다. 한 사람이 자리를 비워도 계정 만들기와 권한 변경을 할 수 있다.
4. 최고관리자가 `운영 점검`을 열어 `확인 필요`가 없는지 본다.

비밀번호를 잊었거나 다시 정할 때는 Vercel CLI가 로그인된 맥의 저장소 폴더에서 아래 명령을 실행한다. 화면에 보이지 않는 입력으로 비밀번호(8~100자)를 두 번 묻고, 비밀번호는 인수·화면·셸 기록에 남지 않는다. 다시 정하면 그 계정의 운영 로그인이 모두 닫힌다.

```sh
vercel env run -e production -- node scripts/set-operator-password.mjs <아이디>
```

성공하면 `<아이디> 비밀번호를 저장했습니다. 열려 있던 운영 로그인 N개를 닫았습니다. 연결: LQ_NEON_DATABASE_URL_UNPOOLED`가 나온다. 일회용 DB에서 비밀번호 없는 `admin`의 로그인 거절 → 비밀번호 명령 → 로그인 → 대시보드 → 로그아웃 → 같은 비밀번호로 다시 로그인과 다른 비밀번호 거절, 처음 보는 브라우저의 틀린 비밀번호 뒤 거절과 로그인한 적이 있는 브라우저의 로그인은 [운영자 계정 시험](verification/check_operator_accounts.py)이 본다.

`계정·권한`의 `op-e0ec472a`는 055가 코스 등록 계정에서 옮긴 운영자 계정이고 비밀번호가 없어 로그인할 수 없다. [코스 등록 명령](scripts/register-area-course.mjs)이 이 계정을 등록 계정으로 쓴다. 2026-12-16 사용자 지시로 역할을 거뒀고, 등록할 때만 사용자 승인을 받아 장소 관리자·퀘스트 게시자 역할을 주고 끝나면 거둔다. 사람이 장소·코스 일을 하려면 그 사람의 운영자 계정을 새로 만든다. 등록 명령이 쓸 다른 계정을 정하면 이 계정의 역할을 모두 철회한다. [옮겨 온 계정](OPERATOR-SECURITY-CANON.md#옮겨-온-계정)

## 새 계정으로 옮기기

납품 때 새 Vercel·Neon 계정으로 옮기는 순서는 [새 계정으로 옮기기](INFRASTRUCTURE-MIGRATION-CANON.md#새-계정으로-옮기기)를 따른다. CMS 때문에 따로 챙길 일(행을 옮긴 DB의 운영자 계정은 그대로, 옮긴 뒤 운영 점검)은 [운영 이전 시 할 일](DELIVERY-CHECKLIST-CMS.md#운영-이전-시-할-일)에 있다.

## 외부 서비스

| 구분 | 서비스 |
| --- | --- |
| 계정이 있는 서비스 | Cloudflare(웹 워커, 지도와 사진의 R2) · Vercel(옛 주소 넘기기, Neon 통합의 소유자 연결 변수) · Neon(PostgreSQL) · GitHub(코드 저장소) |
| 원천 자료를 받는 곳 | 공공데이터포털 · V-World(국토교통부 공간정보) |
| 등록했을 때만 | SNS 로그인 공급자(Google 또는 카카오) · 직접 산 도메인의 등록 기관 |
