# 인프라·마이그레이션 정본

[정본](CANONICAL.md#문서-등급) · [PRD LQ-06](PRD.md#첫-시험-범위) · [로컬 실행 환경 ADR](ADR-001-MACOS-NATIVE.md)

**MVP는 로컬에서 먼저 검증한다. 운영의 웹·사진·지도는 Cloudflare, DB는 Neon PostgreSQL에 둔다(2026-12-20부터). 규모가 커져 현행 구성의 병목이 반복되면 GCP로 이전한다.** 같은 앱과 PostgreSQL 스키마를 단계별로 쓴다. 발급·사진·보상 규칙은 [퀘스트 발급·사진 인증 정본](QUEST-SYSTEM-CANON.md)을 따른다. 앱과 작업 실행기의 파일 경계는 [Next.js·React 웹 구조 정본](WEB-ARCHITECTURE-CANON.md)에 있다.

## 1. 환경별 구성과 검증 범위

| 환경 | 구성 | 확인할 것 |
| --- | --- | --- |
| 로컬 개발·검증 | 맥미니 macOS의 웹/API와 PostgreSQL, 비공개 파일 저장 경로 또는 로컬 객체 저장소, 같은 코드의 작업 실행 명령. [로컬 실행 환경 ADR](ADR-001-MACOS-NATIVE.md) | 퀘스트 후보 생성·분포·중복·소진, 마감·재시도·동시 요청, 테스트 계정·권한, 증빙 업로드·심사, 가상 보상, 수집 오류·재처리, DB 백업·복원 |
| 로컬 서버의 휴대폰 시험 | Wi-Fi에서 접근 가능한 테스트 장비의 HTTPS 주소로 iOS·Android 접속. 기기가 신뢰하는 테스트 인증서를 쓰고 테스트 DB·계정을 사용 | 브라우저 카메라·위치 권한, 현장 위치 오차, 화면 전환, 파일 형식과 업로드 도중 통신 중단. 실제 코스의 수행 가능성과 체감 다양성은 참가자 시험에서 확인 |
| 첫 배포 | Cloudflare 워커의 웹·API, Neon PostgreSQL, 비공개 R2 버킷, 운영자 실행 작업 | 실제 외부 접근, HTTPS·인증 리디렉션, 워커 실행·업로드 제약, Neon 연결 풀·유휴 복귀 지연, 외부 저장소 권한, 작업 지연·재시도와 실제 비용 |
| GCP 이전 목표 | Cloud Run 서비스, Cloud SQL for PostgreSQL, 비공개 Cloud Storage, Cloud Run Jobs와 Cloud Scheduler, Secret Manager | 운영 DB·증빙·권한 이전, 배치와 실시간 요청 병행, 복구 시간과 데이터 대조, 전환·중단·복구 훈련. 처리량을 보고 기존 서비스의 일부를 먼저 옮길 수 있다. |

내 컴퓨터에서 여는 `localhost`는 로컬 브라우저의 카메라 시험에 쓸 수 있다. 휴대폰에서 입력한 `localhost`는 휴대폰 자신을 가리킨다. 휴대폰이 다른 컴퓨터의 사설 IP에 일반 HTTP로 접속하면 보안 컨텍스트가 아니어서 카메라·위치 API를 쓸 수 없다. 모바일 시험은 LAN의 신뢰된 HTTPS 주소를 사용한다. [W3C Secure Contexts](https://www.w3.org/TR/secure-contexts/#is-origin-trustworthy) · [W3C 카메라 API](https://www.w3.org/TR/mediacapture-streams/#dom-mediadevices-getusermedia) · [W3C 위치 API](https://www.w3.org/TR/geolocation/)

로컬에는 합성 계정·장소·사진과 승인된 현장 표본을 사용한다. 빈 DB에 마이그레이션을 적용한 뒤 시드 데이터를 넣고, 동일한 시드와 알고리즘 버전으로 실패를 재현한다. 로컬 파일은 공개 정적 디렉터리 밖에 두고, 운영과 같은 업로드 자격·소유권·열람 규칙을 거친다. 데스크톱에서 위치와 시간을 고정해 경계값을 검사하고, 휴대폰에서 이동·위치 오차·권한 거부·브라우저 복귀를 검사한다.

Android 배포 후보는 실제 서명과 게임 도메인을 [Android App Links 준비](ANDROID-DELIVERY-CANON.md)에서 대조한다. 참가자 웹 로그인은 [웹 정본의 운영 후보 인증](WEB-ARCHITECTURE-CANON.md#운영-후보의-참가자-로그인)을 따른다. 코스 화면의 미션 제안과 수락은 AI 자격 증명 없이 운영한다. 보호된 MCP 연동은 [참가자 AI 정본](USER-LLM-CANON.md)에서 검증하고, 비밀 관리는 [LLM 키 관리 정본](LLM-SECRET-CANON.md)을 따른다.

운영 후보의 웹 로그인은 `LOCATIONQUEST_WEB_ORIGIN`, `LOCATIONQUEST_OIDC_ISSUER`, `LOCATIONQUEST_OIDC_CLIENT_ID`, `LOCATIONQUEST_OIDC_CLIENT_SECRET`, `LOCATIONQUEST_OIDC_COOKIE_KEY`를 서버에 설정해 켠다. 쿠키 암호화 키는 무작위 32바이트를 base64url로 인코딩한 값이다. 미션 제안의 서명에는 같은 형식의 별도 값을 `LOCATIONQUEST_OFFER_KEY`로 설정한다. 이 값이 없으면 새 미션 제안을 열 수 없다. 로컬 시험 로그인의 비밀은 제안 서명에 쓰지 않는다. 인가 서버의 등록 콜백은 게임 출처의 `/api/session/callback`으로 고정한다. 마이그레이션 012 적용 뒤 운영자가 인가 서버의 발급자·사용자 식별자와 내부 참가자 계정을 연결한다. 기존 연결을 교체할 때는 옛 연결을 삭제해 그 연결로 발급한 세션을 함께 종료한다. 주기적인 DB 호출 없이 다음 로그인 때 해당 계정의 만료 세션을 최대 16건 정리한다.

### 네이티브 앱 후보와 설치

[문서 관계도의 플랫폼 항목](CANONICAL.md#prd-요구별-정본코드검사)에 연결된 [앱 이름 규칙](AGENTS.md#앱-이름)과 [ID 정의](scripts/app-name.mjs)를 따른다. iOS 시험판과 데스크톱 치트·측정판은 `.validation`, 데스크톱 샌드박스판은 `.sandbox`로 구분한다. Android의 debug 빌드는 `.dev` ID와 디버그 서명을 쓰고 release 빌드는 배포 서명을 쓴다. [앱 이름 검사](verification/check-app-name.mjs) · [Android 서명과 도메인 대조](ANDROID-DELIVERY-CANON.md#서명과-도메인-대조)

iOS의 Seoul Atlas와 Seoul Breach는 제품별 스킴과 정식·개발 설정을 쓴다. 개발판에는 `.dev` ID와 `Dev` 이름을 붙이고 일반 게임과 진행 저장을 제공한다. SB 치트는 기존 `.validation` ID와 시험 기능을 쓴다. 기존 통합 앱의 `--app` 경로와 Seoul Breach 정식판은 같은 ID를 쓰므로 한 기기에서 서로를 교체한다. [iOS 제품 설정](ios/scripts/editions.mjs)

맥·윈도와 Android도 두 앱으로 나눠 만든다(세션 판단). 데스크톱은 `node desktop/tauri/scripts/app.mjs --product=atlas|breach --channel=dev|prod`로 만든다. 앱에는 첫 화면과 그 앱의 모드만 넣고, 맥 서명은 `LQ_MAC_SIGNING_IDENTITY`가 없으면 임시 서명이다. Android는 Gradle flavor `atlas`와 `breach`다. [데스크톱 제품 설정](desktop/tauri/scripts/editions.mjs) · [앱 이름](AGENTS.md#앱-이름)

| 플랫폼 | 설치·저장·복구 | 확인 근거 |
| --- | --- | --- |
| iPhone·iPad | [설치와 실행](ios/README.md#차례) · [서명](ios/README.md#서명) · [첫 화면 복구](ios/README.md#되살리기). 정식 앱은 자기 저장 폴더에 기록하고 시험판은 시작할 때 해당 폴더를 비운다. [저장 경로](ios/host/mod.rs) · [포장과 서명](ios/scripts/xcode.mjs) | [빌드·실행 검사](ios/tests/build.test.mjs) · [첫 화면 복구 검사](ios/tests/start.test.mjs) · [실물·시뮬레이터 측정](records/FRAME-HANDOVER-20261228.md). 이 측정 기록에서 스토어용 정식 앱의 서명·설치는 확인되지 않았다. |
| 맥·윈도 | [Tauri 앱 포장](desktop/tauri/scripts/app.mjs) · [맥 앱 실행](desktop/tauri/scripts/play.mjs) · [윈도 설치 파일 대조](desktop/tauri/scripts/windows-package.mjs). 정식 맥 앱은 새 진행 폴더가 비어 있을 때만 옛 ID의 저장을 복사한다. 복사에 실패해도 앱은 열리므로 새 앱에서 이어하기를 확인한다. [저장 경로 선택](desktop/tauri/src/mod.rs) · [이관과 복구](tauri/src-tauri/src/progress.rs) | [윈도 설치 파일 검사](desktop/tauri/tests/windows-package.test.mjs) · [맥 앱 측정 기록](records/FRAME-HANDOVER-20261228.md#맥). 로컬 맥 서명 검사와 윈도 시험 설치 파일 대조는 스토어·배포 서명과 별개다. |
| Android | [로컬 후보·App Links](ANDROID-DELIVERY-CANON.md#로컬-후보-빌드) · [Gradle 설정](android/app/build.gradle). 런처는 Chrome Custom Tab으로 게임 주소를 열며, 정식 도메인은 배포 서명으로 별도 대조한다. | [앱 링크 판정 코드](scripts/prepare-android-app-links.mjs) · [시험 APK 실기기 기록](AUDIT-FOLLOWUP.md#실기기-app-links와-사용자-ai-호스트). 운영 도메인과 배포 서명의 조합은 별도 확인 대상이다. |

현행 LQ의 웹·사진·지도는 [Cloudflare](#클라우드플레어-워커), DB와 관리자 권한은 [Neon 연결과 운영 역할](OPERATOR-SECURITY-CANON.md#db-연결과-운영-출시)을 쓴다. Firebase 프로젝트 연동, FCM 단말 등록·발송, Firebase App Distribution 업로드 경로는 저장소에 구성돼 있지 않다.

### 검사 DB 정리

검사가 띄운 일회용 PostgreSQL은 검사가 어떻게 끝나도 남지 않는다. [PostgreSQL 시험](verification/check-postgres.py)의 `disposable_database`는 SIGINT·SIGTERM·SIGHUP(부모의 시간 제한이 보내는 신호 포함)을 정상 종료와 같은 정리 경로로 보낸다: 그 데이터 폴더의 서버를 `pg_ctl -D <폴더> stop`(fast, 안 되면 immediate)으로 끄고 꺼진 것을 확인한 뒤 폴더를 지운다. 꺼지지 않으면 폴더를 남기고 PID와 데이터 경로를 출력한 뒤 실패한다. SIGKILL은 정리가 돌지 않으므로 부모 정리 경로가 자기 임시 폴더의 `lq-db-*/pg`를 같은 방법으로 끄고([정리 함수](verification/native-postgres.mjs)), 모두 꺼졌을 때만 폴더를 지운다. 남은 서버가 있으면 폴더를 두고 PID·경로를 출력하고 실패한다. 서버는 데이터 경로로만 끄고 이름·포트로 찾지 않는다. 2026-12-13 진단(C02)은 DB를 쥔 Python에 SIGTERM을 보내 PostgreSQL이 남는 것을 재현했다. 공유 메모리도 남기지 않는다. 이 맥의 SysV 공유 메모리 조각은 32개(`kern.sysv.shmmni`)까지이고, 2026-12-13 붙은 프로세스가 없는 조각 22개가 쌓여 커밋 훅의 initdb가 `shmget`으로 실패했다. PostgreSQL은 SIGKILL로 죽은 postmaster의 조각을 지우지 못한다(fast·immediate 종료와 데이터 폴더가 사라져 스스로 끝나는 경우는 지운다). 후보 제한 환경에서는 POSIX 공유 메모리가 막혀 initdb가 동적 공유 메모리를 SysV로 골라 서버 하나가 조각 2~3개를 썼다. 지금은 일회용 DB마다 `dynamic_shared_memory_type = mmap`(데이터 폴더 안 파일, 폴더와 함께 지워짐)을 써서 서버 하나가 조각 1개만 쓰고, 시작 전에 이 사용자의 조각 가운데 붙은 프로세스가 0이고 만든 프로세스가 끝난 것을 `ipcrm`으로 지운다(`remove_orphan_segments`, 제한 환경 안에서는 `ipcs`를 못 돌리므로 verify-tree.mjs가 검사 전에 같은 일을 한다). 실행 중인 서버의 조각은 프로세스가 붙어 있고 만든 프로세스가 살아 있어 건드리지 않는다. [종료 시험](verification/check_pg_termination.py)이 SIGTERM·SIGINT·시간 초과·SIGKILL, 서버 강제 종료 뒤 다음 시작의 조각 청소, 커밋 훅 시간 초과(`LQ_VERIFY_DB_TIMEOUT_MS`로 8초) 뒤 조각·서버가 남지 않는 것을 전체 시험마다 돌린다.

### 커밋 훅의 DB 검사 시간

커밋 훅의 DB 검사(`verify-tree.mjs`가 제한 환경에서 돌리는 [PostgreSQL 시험](verification/check-postgres.py))는 90초 제한 안에 끝나야 한다. 2026-12-13 그래픽 작업 6~9개가 함께 커밋하는 동안 이 제한에 하루 수십 번 걸렸다. 같은 맥에서 잰 원인은 질의마다 새로 띄운 psql 프로세스(질의 273개와 역할 검사 51개)였다. 부하 33에서 일반 실행의 검사 31초 가운데 29초였다. 제한 환경 initdb는 부하 37에서 10초였다. 제한 시간과 검사 항목은 그대로 두고 아래처럼 바꿨다.

- 질의는 psql 한 프로세스로 보낸다(`PsqlSession`). 질의마다 따로 연결한 것과 같게, 오류가 나면 그 프로세스가 끝나 예외가 되고 다음 질의는 새 프로세스를 띄운다. 질의 뒤에는 `ROLLBACK`과 `DISCARD ALL`로 열린 트랜잭션·역할·설정을 지운다. 다른 질의와 동시에 돌아야 하는 질의만 따로 psql을 띄운다.
- 실행 역할 검사(허용·금지 동작)는 역할마다 연결 하나로 보낸다. 금지 동작은 문장마다 표시를 넣고 그 사이의 오류가 `permission denied`인지 본다.
- initdb는 PostgreSQL 빌드마다 한 번 해 둔 클러스터를 APFS 복제(`cp -c`)로 가져와 대신한다.
- 같은 입력(후보의 마이그레이션·실행 권한 파일, 검사 파일, PostgreSQL 빌드)으로 모두 통과한 결과는 다시 쓴다. 2026-12-12~13 커밋 317개의 DB 입력은 4가지였다. 실패한 결과는 남기지 않는다.
- 한 맥에서 DB 검사는 한 번에 하나만 돈다. 기다리는 시간은 90초 제한에 들어가지 않는다.

결과·템플릿·잠금은 git 공통 폴더의 `locationquest-workflow-db/`에 둔다(`LQ_VERIFY_DB_CACHE`로 바꾼다). 제한 환경에서 같은 시점에 번갈아 잰 결과(2026-12-13, 맥 부하 평균 68~177): 바꾸기 전은 두 번 모두 240초 안에 끝나지 않았고, 바꾼 뒤는 39초와 25초였다. 부하 21에서는 74초가 8초가 됐다. 같은 입력의 두 번째 훅은 DB 검사를 하지 않는다. [종료 시험](verification/check_pg_termination.py)이 결과 재사용과 시간 초과 뒤 정리를 매번 본다.

### 로컬 PostgreSQL 판본

운영 Neon은 PostgreSQL 18.7이다(2026-12-06 조정자 백업 기록). 로컬 시험의 일회용 DB와 `psql`·`pg_dump`도 같은 주 판본인 Homebrew `postgresql@18`(이 맥은 18.3)을 쓴다. [PostgreSQL 시험](verification/check-postgres.py)의 `PG_MAJOR`가 기본값 18을 정하고 `LOCATIONQUEST_PG_MAJOR`로 한 번의 실행만 바꾼다. 루비얀카 제한 환경도 같은 값을 쓴다([제한 환경](verification/native-postgres.mjs)). 이 맥의 `/opt/homebrew/bin/psql`은 16.13이라 시험 도구는 PATH 앞에 `postgresql@18`의 폴더를 둔다. 2026-12-06 전의 측정 기록에 적힌 PostgreSQL 16.13은 그때의 판본이다.

## 현재 운영 후보

| 대상 | 설정 |
| --- | --- |
| 웹 | 2026-12-20부터 Cloudflare 무료 워커 `locationquest` 하나(사용자 Cloudflare 계정). [릴리스 스크립트](.agents/team/release.sh)가 `wrangler deploy`로 올린다. 운영 주소는 `https://locationquest.rainmaker8492.workers.dev`이다. 전의 운영 주소 `locationquest-self.vercel.app`은 같은 경로의 새 주소로 넘기기만 한다([옛 주소 설정](cloudflare/old-address/vercel.json)). MCP는 켜져 있다(`LOCATIONQUEST_MCP=on`). [클라우드플레어 워커](#클라우드플레어-워커) |
| DB | 2026-12-06부터 Vercel이 관리하는 Neon의 `locationquest-db`(싱가포르 `sin1`, production 환경에만 연결). 사용자 결정("Vercel–Neon 구성으로 간다")에 따라 조정자가 `vercel integration add neon`으로 만들었다. 이전 Neon 무료 조직 `LocationQuest`의 프로젝트는 그대로 두었고 그 시험 데이터는 옮기지 않았다. [Vercel이 관리하는 Neon](#vercel이-관리하는-neon) |
| 사진 | 비공개 Cloudflare R2 버킷 `locationquest-evidence`(아시아태평양). 2026-12-20 Vercel Blob의 파일 2개를 옮기고 해시를 대조했다 |
| 자치구 상태 저장소 | 비공개 Cloudflare R2 버킷 `locationquest-districts-state`(아시아태평양, 공개 주소 없음). 서울 자치구 소식 수집의 SQLite 상태(`state/districts.sqlite.gz`, 매니페스트, 분산 잠금 `state/lock.json`, 스냅샷 3벌), 주소록(`state/address-book.sqlite.gz`), 피드(`state/feeds/`), 주간 백업(`backups/`, 4벌)을 보관한다. [상태 동기화](src/features/manage-sources/districts/state-sync.mjs) · [R2 S3 클라이언트](src/features/manage-sources/districts/r2-s3.mjs) |
| 자치구 서버 작업 | GitHub Actions 워크플로([일일 수집·게시](.github/workflows/seoul-districts-daily.yml), [되살리기](.github/workflows/seoul-districts-recover.yml), [주간 점검·백업](.github/workflows/seoul-districts-maintenance.yml), [공개 감시](.github/workflows/seoul-districts-watch.yml))가 `seoul-districts-pipeline` 직렬화 그룹으로 실행한다. GitHub 저장소 비밀값으로 `LQ_R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `GEMINI_API_KEY`(번역 단계 전용), 선택적 `LQ_OPS_ALERT_WEBHOOK_URL`·`LQ_OPS_ALERT_WEBHOOK_TOKEN`을 둔다. |
| 지도 저장소 | 2026-12-12부터 Cloudflare R2 버킷 `locationquest-maps`(사용자 Cloudflare 계정, 아시아태평양, Standard). 서울 지도 자료를 앱 배포 밖에 두는 자리다. 워커가 바인딩으로 읽는다. [Cloudflare R2 지도 저장소](#cloudflare-r2-지도-저장소) |
| 실행 계정 | 워커는 `lq_web_cf`(웹)와 `lq_inspector_cf`(사진 검사)를 쓴다. 2026-12-20 임의 비밀번호로 만들어 워커 비밀값 `DATABASE_URL`·`LOCATIONQUEST_EVIDENCE_DATABASE_URL`에 넣었다. 전의 `lq_web`·`lq_inspector`는 Vercel 배포로 되돌릴 때를 위해 남겨 두었다. DB 소유자 연결은 Vercel production의 `LQ_NEON_*` 변수에 있고, 마이그레이션과 코스 등록은 조정자의 맥에서 `vercel env run -e production`으로 한다. [운영 DB 마이그레이션](#운영-db-마이그레이션) |
| 자료 수집 계정 | V-World(국토교통부 공간정보). 사용자의 카카오 통합로그인을 쓴다. 2026-12-04에 Safari에서 로그인해 건물 파일을 받았다. 비밀번호·세션·인증키를 저장하지 않으며 오픈API 인증키는 발급하지 않았다. 공공데이터포털 파일은 로그인 없이 받는다. 2026-12-12 서울 원천: 사용자가 Safari에서 브이월드(카카오 통합로그인)와 국토정보플랫폼 map.ngii.go.kr(카카오톡 로그인)에 로그인해 두었고, 조정자가 그 창으로 받는다. 브이월드 서울 GIS건물통합정보(AL_D010_11, 2026-12-09)를 받았다. 국토정보플랫폼의 연속수치지형도는 지도에서 범위를 골라 신청하는 화면이라 받는 중이다. |

마이그레이션의 적용, 배포에서의 자동 실행, 소유자 연결의 보안 조건과 새 파일 작성 규칙은 [운영 DB 마이그레이션](#운영-db-마이그레이션)에 있다.

`GET /api/health`는 DB 연결, DB 판본, 사진 저장소, 두 시간 넘게 검사를 기다린 사진을 확인한다. 하나라도 이상하면 503을 준다. DB가 답한 결과는 서버 프로세스마다 1분 동안 다시 쓴다([상태 점검](#상태-점검)). DB를 5분보다 짧은 간격으로 깨우면 Neon이 쉬지 못해 무료 사용 시간이 줄어든다. 무료 한도 100 CU-시간은 가장 작은 DB를 켠 채 400시간 쓰는 양이다. 다 쓰면 [다음 달까지 DB가 멈춘다](https://neon.com/docs/introduction/plans). 그래서 세션이 없는 방문자가 여는 화면은 조회 결과를 30분 동안 함께 쓰고, 방문자 첫 화면은 미리 만들어 둔다. 참가자 화면도 코스 정보와 코스 목록처럼 모두에게 같은 자료는 함께 쓴다([공개 코스 자료](#공개-코스-자료)). 운영 화면에서 코스나 장소를 바꾸면 바로 새로 읽는다. [공유 조회](src/shared/server/visitor-query.ts) · [방문자 첫 화면](#방문자-첫-화면) 보관 정리(사진 접수, 미션 수락, 운영자 로그인, AI 앱 연결 뒤 서버마다 한 시간에 한 번까지)는 하루 지난 미접수 사진과 만료된 로그인 세션도 지운다. 접수한 사진은 지우지 않는다. 두 시간 넘게 검사를 기다린 사진은 예약 재검사가 없는 지금 다음 사진 접수 전까지 그대로 남으므로, 상태 점검이 503으로 알리면 운영자가 사진 검사 DB 연결을 확인한다.

 익명 참가와 닉네임 로그인에는 `LOCATIONQUEST_WEB_ORIGIN`이 필요하다. 운영자는 2026-12-06부터 아이디·비밀번호만으로 로그인한다. `LOCATIONQUEST_OPERATOR_KEY`를 읽는 코드는 없다. 그 전에 봉인한 인증 앱 행이 남아 있어 옛 값은 보관한다. SNS 연동에 쓸 OIDC 클라이언트는 아직 등록하지 않았다.

### 운영 도메인 공개 점검

2026-12-06 운영 도메인을 연 뒤 로그인 없이 읽은 응답이다. 참가자 화면(`/`, `/ranking`, `/runs/…`, `/account`, `/check`)과 없는 주소는 스크립트 정책(요청마다 그리는 화면은 nonce, 미리 만든 방문자 첫 화면과 없는 주소 화면은 `'self' 'unsafe-inline'`), `frame-ancestors 'none'`, HSTS(`max-age=63072000`), `nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, 카메라·위치만 같은 출처에 허용하는 `Permissions-Policy`를 보냈다. 운영 화면(`/admin`)은 카메라·위치·마이크를 모두 막고 `Referrer-Policy: same-origin`이다. `/mcp`와 인가 서버 발견 문서는 404다. `robots.txt`는 `/api/`, `/admin`, `/mcp`, `/ranking`을 막고 첫 화면과 누구나 참가하는 코스를 사이트맵에 둔다. `/ranking`, `/account`, `/check`, 미션 주소와 없는 주소 화면은 `<meta name="robots" content="noindex">`를 보냈고 게임 지도(`/game-map`)는 색인을 막지 않는다. `/api/health`는 `{ database, storage, schema, photos }` 참거짓만 준다. 이때는 부를 때마다 DB를 깨웠고, 지금은 프로세스마다 1분에 한 번만 DB를 본다([상태 점검](#상태-점검)). [검색과 공유 미리보기](WEB-ARCHITECTURE-CANON.md#검색과-공유-미리보기) · [브라우저 BFF와 응답](OPERATOR-SECURITY-CANON.md#브라우저-bff와-응답)

### 상태 점검

2026-12-06 운영 도메인을 연 뒤 조정자 요청으로 바꿨다. 누구나 `/api/health`를 부를 수 있어 부를 때마다 DB를 확인하면 Neon을 계속 깨운다. [상태 점검](src/shared/server/health.ts) · [검사](verification/check_hosted_server.py)

- **응답.** 공개 응답은 그대로 `{ database, storage, schema, photos }` 참거짓 네 개와 200·503이다.
- **다시 쓰기.** DB가 답한 결과(`database: true`, 나머지 값과 관계없이)를 서버 프로세스마다 60초 동안 다시 쓴다. 확인하는 동안 들어온 요청은 그 확인 하나를 함께 기다린다. DB가 답하지 못한 결과는 남기지 않아 다음 요청이 다시 확인한다.
- **배포 직후.** 새 배포는 새 프로세스에서 돌아 처음 받는 요청이 DB를 직접 확인한다. 릴리스 뒤 조정자의 `curl -s https://locationquest.rainmaker8492.workers.dev/api/health`와 [`live.py`](.agents/team/tools/live.py)는 그 배포의 실제 상태를 본다. 같은 배포에서 1분 안에 다시 부르면 앞 답이 나올 수 있으므로, 배포 없이 DB를 고친 뒤 확인할 때는 1분 지나 부른다.
- **남는 비용.** 1분보다 자주 불러도 DB 확인은 프로세스마다 1분에 한 번이다. 1분~5분 간격으로 계속 부르는 감시가 있으면 Neon은 여전히 쉬지 못한다.
- **시험 설정.** `LOCATIONQUEST_HEALTH_SECONDS`(기본 60)는 상태를 바꾸고 바로 읽는 웹 시험이 0으로 둔다. 운영에는 넣지 않는다.

맥미니의 일회용 PostgreSQL 18과 운영과 같게 설정한 두 번째 서버(로컬 시험 로그인 없음, MCP는 웹 주소)에서 `/api/health` 60번(동시 40번, 이어서 20번)이 모두 200이었고 DB 로그의 상태 확인 문장은 1번이었다. 그 뒤 DB 판본 행을 지워도 같은 프로세스는 200을 주었고, 서버를 다시 시작하자 첫 요청이 503과 `schema: false`를 주었다(확인 2번째).

2026-12-06 같은 서버에서 세션 없이 각 주소를 호출했다. 요청마다 DB에 닿은 주소와 웹 역할이 실행한 SQL 문장 수를 기록했다.

| 주소 | DB 문장 | 처리 |
| --- | --- | --- |
| `GET /api/health` | 첫 번째 1, 두 번째 0 | 이번에 고쳤다 |
| `GET /`, `/ranking`, `/runs/<코스>`, `/api/rankings`, `/api/rankings?course=<코스>`, `/check`, `/api/me/next` | 첫 번째 1~2, 두 번째 0 | 이미 방문자 조회를 30분 함께 쓴다 |
| `/sitemap.xml`, `/account`, `/admin`, `/api/me/places`, `/places/report`, MCP가 꺼진 `/mcp`·발견 문서 | 0 | — |
| `GET /runs/<없는 ID>`(307), `GET /api/rankings?course=<없는 ID>`(404) | 매번 새 ID면 1~3 | 같은 ID는 30분 함께 쓴다. 새 ID마다 DB가 있는지 봐야 하므로 캐시로 막을 수 없다 |
| `GET /api/places/<장소>`(있는 장소 200, 없는 ID 404) | 같은 ID면 첫 번째 1, 두 번째 0 | 처음에는 장소를 멈춰도 방문자 캐시를 비우지 않아 캐시하지 않았다. 장소 쓰기가 공유 사본을 비우게 한 뒤 함께 읽는다([공개 코스 자료](#공개-코스-자료)). 새 ID마다 1이다 |
| 형식이 맞는 가짜 세션 쿠키(`__Host-lq-session=` 43자)로 여는 모든 화면 | 매번 1(세션 조회) | 고치지 않았다. 세션은 DB에서만 확인할 수 있고 쿠키 값을 바꾸면 캐시를 비켜 간다 |
| `POST /api/failures`(화면 오류 보고) | 매번 1 | 프로세스 안에서 2초 동안 모아 한 번에 쓰지만 앞 쓰기가 끝나면 다음 요청이 다시 쓴다. 통신망 상한은 프로세스 메모리에서 세어 DB 쓰기를 더하지 않는다. 앱 판본은 지금 배포만 그대로 적고 나머지는 `other` 하나로 모아, 지어낸 판본이 하루 500줄을 채우지 못한다(2026-12-25) |
| `POST /api/session/login`(틀린 비밀번호) | 매번 3(통신망 칸, 닉네임 칸, 로그인 조회) | 쓰기라 캐시하지 않는다. [요청 상한](WEB-ARCHITECTURE-CANON.md#요청-상한)의 `password`·`password_name`을 센다 |
| `POST /api/programs/<프로그램>/join`(새 익명 참가) | 매번 4 | 계정을 만드는 쓰기다. [요청 상한](WEB-ARCHITECTURE-CANON.md#요청-상한)의 `join`을 센다 |

### 일반 공개 전 순서

1. [초안](PRIVACY-TERMS-DRAFT.md)의 법률 검토 뒤 [사업자 정보 여섯 개](PRIVACY-CANON.md#사용자가-할-일)와 `LOCATIONQUEST_LEGAL_PAGES=on`을 넣고 배포해 처리방침, 위치 약관과 동의 화면을 확인한다. 하나라도 없으면 세 화면 모두 닫혀 있다(2026-12-06 운영 주소의 `/privacy`·`/location-terms`는 404).
2. Neon 요금제를 정한다. 무료는 [한 달 400시간이 지나면 멈추고](https://neon.com/docs/introduction/plans) 6시간 전까지만 되돌린다. [Launch](https://neon.com/pricing)는 최소 요금 없이 CU-시간당 0.106달러이고 7일 전까지 되돌린다. 가장 작은 DB를 한 달 내내 켜면 약 19달러다.
3. DB와 사진을 [백업](#로컬-사진-백업과-복원)한다.
4. 2026-12-15 사용자 지시로 운영과 미리보기의 Vercel 로그인 제한을 해제했다.

## 운영 DB 마이그레이션

마이그레이션은 드리즐(drizzle-orm 0.45.2의 마이그레이터)로 적용한다. 2026-12-05 사용자가 다른 프로젝트처럼 드리즐로 바꾸라고 결정했다. Candidate Web과 같이 설정 파일, 마이그레이션 폴더의 SQL과 `meta/_journal.json`, `npm run db:migrate`를 쓴다. 파일 이름은 `db/migrations/<세 자리 번호>_<이름>.sql`을 유지하고 저널이 순서와 시각을 적는다. 적용 기록은 DB의 `drizzle.__drizzle_migrations`(해시, 저널 시각)에 남는다. 스키마를 TypeScript로 다시 쓰지 않았고 쿼리 코드도 그대로다. [설정](drizzle.config.ts) · [적용 명령](scripts/apply-migrations.mjs) · [저널](db/migrations/meta/_journal.json)

```sh
vercel env run -e production -- node scripts/apply-migrations.mjs --apply lq_web_cf lq_inspector_cf <지금 판본>   # 운영, 조정자의 맥
DATABASE_URL=<DB 소유자의 직접 연결> npm run db:migrate -- <지금 판본>                                      # 로컬·일회용 DB
```

적용 명령은 Neon 통합의 소유자 직접 연결(`LQ_NEON_DATABASE_URL_UNPOOLED`)이 있으면 그것을 쓰고 어느 변수를 썼는지만 출력한다. `vercel env run`이 넣는 `VERCEL=1`이 있으면 그 변수만 쓴다. 그 환경의 `DATABASE_URL`은 웹 실행 역할의 풀 연결이라, 소유자 변수가 없으면 `DATABASE_URL`로 떨어지지 않고 아무것도 바꾸지 않은 채 멈춘다. `VERCEL=1`이 없는 로컬·일회용 DB는 `DATABASE_URL`을 쓴다. `VERCEL=1`이 있어도 맥에서는 돌고, Vercel의 빌드와 함수(Linux)에서는 거절한다. [소유자 연결](scripts/owner-connection.mjs) 명령은 연결 하나에서 다음을 순서대로 한다. 실행 잠금을 잡고, `schema_migrations` 판본과 드리즐 기록이 서로 맞는지와 지금 판본을 확인한다. 남은 파일을 트랜잭션 하나에서 먼저 시험 실행하고 되돌린다. 파일마다 그 파일의 `INSERT`·`UPDATE`·`DELETE`·`MERGE` 문장이 바꾼 행 수와 행이 바뀐 표를 출력한다. 표는 행 수가 바뀌면 `전→후`, 행 수는 같고 내용만 바뀌면 `<n>행 내용 바뀜`으로 적는다. `DO` 블록 안에서 바꾼 행은 이 표 목록으로만 보인다. 055를 054 DB에서 시험 실행한 줄은 `055_separate_operator_accounts 시험 실행: INSERT 1행. 행 수: account_roles 3행 내용 바뀜, accounts 4→6, operator_account_audit 없음→2, operator_accounts 없음→2, operator_role_audit 0→6, operator_sessions 없음→0, schema_migrations 54→55. 되돌렸습니다.`였다(참가자 계정 2개가 역할 3개를 가진 일회용 DB). 시험 실행에서 실패한 파일은 드리즐을 부르기 전에 실행을 멈춘다. 그다음 드리즐로 남은 파일을 트랜잭션 하나에 적용하고, 같은 연결에서 `db/runtime-grants.sql`을 적용한다. 파일 하나가 실패하면 그 실행의 파일이 모두 되돌려지고 실행 권한은 적용하지 않는다. 지금 판본이 다르면 아무것도 바꾸지 않는다. 마지막 파일까지 이미 적용된 DB에서는 실행 권한만 다시 적용한다. 풀 연결(호스트 이름에 `-pooler`)은 세션 잠금과 트랜잭션을 지키지 않아 거절한다. 실행 전후에 판본, 드리즐 기록 수, 두 실행 역할의 설정과 읽기·쓰기 테이블 수·실행 함수 수를 출력한다. 연결에 실패하면 오류 코드만 출력하고 주소는 출력하지 않는다. `drizzle-kit migrate`도 같은 폴더와 기록 표를 읽지만 실행 권한을 적용하지 않으므로 운영에 쓰지 않는다.

실행 권한 단계는 커밋 직전에 기록 표의 주석을 `LQ grants V<판본> <실행 권한 SQL의 SHA-256 앞 12자리>`로 바꾼다. `--check`가 이 값으로 실행 권한이 이 판본에서 커밋됐는지 읽는다.

파일은 지금처럼 끝에서 자기 번호를 `schema_migrations`에 적는다. 이 행과 드리즐 기록은 같은 트랜잭션에서 커밋되므로 어긋나지 않는다. `/api/health`의 `schema`와 릴리스 스크립트는 번호를 읽는다. 릴리스 스크립트는 저널의 마지막 번호를, 저널이 없는 이전 판본에서는 가장 큰 파일 번호를 읽는다.

### Vercel이 관리하는 Neon

운영 DB는 Vercel의 Neon 통합이 만든 `locationquest-db`다. 지역 `sin1`, production 환경에만 연결하고 변수 접두사는 `LQ_NEON`이다. 통합이 DB 소유자 연결을 Vercel production 변수 `LQ_NEON_*`(직접 연결 `LQ_NEON_DATABASE_URL_UNPOOLED` 포함)로 넣고, 이 변수들은 읽을 수 있는 설정이다. 실행 역할 `lq_web`·`lq_inspector`의 풀 연결 주소는 `DATABASE_URL`·`LOCATIONQUEST_EVIDENCE_DATABASE_URL`(민감 변수)에 있다. 마이그레이션은 `vercel env run -e production -- node scripts/apply-migrations.mjs --apply lq_web_cf lq_inspector_cf <판본>`으로 적용한다. 코스 등록 계정은 운영자 계정 `op-e0ec472a`다. 2026-12-16 사용자 지시로 이 계정의 역할을 거뒀다. 등록할 때만 사용자 승인을 받아 두 역할을 주고 끝나면 거둔다. [코스 운영 등록](.agents/skills/register-locationquest-course/SKILL.md) · [구성 경위](records/INFRA-RECORD-20261207.md)

**보안 조건.** 이 구성은 편의를 위해 다음을 받아들인다.

| 조건 | 영향 | 줄이는 방법 |
| --- | --- | --- |
| 소유자 주소가 Vercel production 변수에 읽을 수 있는 설정으로 있다. | 이 프로젝트의 환경 변수를 읽을 수 있는 팀원(`vercel env pull`, 대시보드)은 DB 소유자 권한을 얻는다. 실행 역할의 권한 분리를 건너뛴다. | Vercel 팀에서 이 프로젝트에 접근하는 사람을 줄이고, 그 변수를 민감 변수로 바꿀 수 있으면 바꾼다(사용자가 정할 일). 주소가 새거나 사람이 바뀌면 Neon에서 소유자 비밀번호를 바꾼다. 로컬 파일·대화·로그에 옮기지 않는다. 운영 명령은 `vercel env run`의 자식 환경으로만 받는다. |
| 같은 주소가 production 함수의 환경에도 들어간다. | 앱은 쓰지 않지만, 서버 코드 실행이나 환경 변수 노출 취약점이 생기면 소유자 주소가 함께 샌다. | [서버 시작 훅](src/instrumentation.ts)이 요청을 받기 전에 `LQ_NEON_*`을 프로세스 환경에서 지운다(운영체제가 넘긴 원래 환경 블록은 남는다). 앱 코드는 이 변수를 읽지 않고, 운영 명령은 [한 모듈](scripts/owner-connection.mjs)로만 읽는다. [검사](verification/check-owner-variables.mjs)가 둘을 확인하고, [빌드 검사](verification/check-private-build.mjs)가 합성 값을 넣어 브라우저 파일에 나오지 않는 것을 본다. `NEXT_PUBLIC_` 접두사가 없어 번들에 들어가지 않는다. |
| 마이그레이션이 조정자의 맥에서 돈다. | 그 맥의 Vercel CLI 로그인이 운영 DB 변경 권한이 된다. | 적용 명령은 판본이 기대와 다르면 아무것도 바꾸지 않고, 풀 연결을 거절하고, 주소 대신 변수 이름과 오류 코드만 출력한다. 릴리스 스크립트는 주소를 자식 환경에만 두고 그 명령의 줄과 종료 코드만 받는다. |

### 배포에서 자동 실행

[릴리스 스크립트](.agents/team/release.sh)는 develop 저널의 마지막 번호가 main보다 크거나 `db/runtime-grants.sql`이 바뀌었으면, main에 병합하기 전에 이 맥에서 `vercel env run -e production -- node scripts/apply-migrations.mjs --apply lq_web_cf lq_inspector_cf <main의 마지막 번호>`를 실행한다. 성공하면 main에 병합하고 배포한다. 릴리스 출력에는 적용 명령의 줄 가운데 연결 변수, 파일마다의 `시험 실행` 행 수와 `적용`, `실행 권한 적용`, `최고관리자 admin…` 줄이 남는다. DB를 먼저 바꾸고 코드를 나중에 배포하므로 새 파일은 이전 코드와 함께 돌아야 한다. 워커는 기준 폴더의 파일로 빌드하므로, 배포 직전에 기준 폴더의 `HEAD` 트리가 `origin/main` 트리와 같고 바뀐 파일이 없는지 본다. 다르면 `DEPLOY STOPPED: this folder …`로 멈추고 운영 주소는 그대로다. 실패하면 main과 운영 주소를 그대로 두고 `MIGRATION FAILED`와 적용 명령의 마지막 줄을 출력한다. production 변수에 `LQ_NEON_DATABASE_URL_UNPOOLED`가 없으면 `HELD`로 멈춘다. 조정자가 직접 적용한 뒤 `unhold.sh <판본> "<제목>"`으로 배포한다. 판본 없이 `unhold.sh "<제목>"`을 부르면 같은 적용을 한다. [릴리스 시험](verification/check_team_release.py)은 가짜 `vercel`로 보류, 실패, 직접 적용한 판본, 적용 뒤 병합의 순서, 시험 실행 줄과 `admin` 줄이 출력에 남는 것, 기준 폴더가 main의 트리가 아닐 때 배포 전에 멈추는 것과 주소가 출력에 나오지 않는 것을 확인한다.

`vercel env run -e production -- node scripts/apply-migrations.mjs --check lq_web_cf lq_inspector_cf`는 아무것도 바꾸지 않는 확인이다. 세션을 읽기 전용(`default_transaction_read_only`)으로 열고 PostgreSQL 판본, DB 소유자 여부, `schema_migrations` 판본, 드리즐 기록 수, 남은 파일, 두 실행 역할의 설정과 읽기·쓰기 테이블 수·실행 함수 수, 실행 권한 주석이 지금 `db/runtime-grants.sql`과 같은지를 출력한다. 소유자 연결이 아니거나, 두 기록이 다르거나, 실행 역할이 없으면 실패한다.

코스 등록도 같은 방식이다. `vercel env run -e production -- node scripts/register-area-course.mjs db/places <등록 계정 ID> --publish`. [코스 운영 등록](.agents/skills/register-locationquest-course/SKILL.md)

### 새 마이그레이션 작성

모든 에이전트가 따른다. 적용 명령은 아래 규칙을 어긴 파일이 있으면 아무것도 실행하지 않는다.

- `npm run db:new -- <영문_소문자_이름>`으로 파일과 저널 항목을 함께 만든다. 번호는 앞 파일 다음이고 저널 `when`은 앞 항목보다 크다. 드리즐은 DB에 기록된 마지막 시각보다 늦은 파일만 실행한다. develop을 합쳤더니 번호가 겹치면 내 파일과 저널 항목을 지우고 다시 만든다.
- `BEGIN`·`COMMIT`을 넣지 않는다. 적용 도구가 트랜잭션으로 감싼다.
- 끝에서 `INSERT INTO schema_migrations (version) VALUES (<번호>);`로 번호를 적는다.
- 이전 코드와 함께 도는 순방향 변경만 넣는다. 기존 행을 지우거나 고치는 문장(`DELETE`·`UPDATE`·`TRUNCATE`, 행을 옮기는 `DO` 블록)이 있으면 파일 머리 주석에 바뀔 행의 조건과 이유를 적는다. 릴리스는 묻지 않고 적용한다. 대신 적용 명령의 시험 실행 줄(파일마다 바꾼 행 수)이 릴리스 출력에 남고, 조정자는 그 수를 주석의 조건과 비교한다. [운영 DB 변경 적용](.agents/skills/apply-locationquest-migration/SKILL.md) 적용한 파일은 고치지 않는다.
- 실행 역할에 줄 권한은 `db/runtime-grants.sql`에 더한다. `SECURITY DEFINER` 함수는 `SET search_path`를 두고 `PUBLIC` 실행 권한을 거둔다.

### 사이트 접근 암호의 저장과 전달

웹 서버는 공통 암호를 받거나 승인 쿠키를 발급하지 않는다. 기존 데이터베이스의 암호 변경 기록과 감사 이력은 보존한다. [사이트 접근 암호](OPERATOR-SECURITY-CANON.md#사이트-접근-암호)

프록시는 방문자 첫 화면으로의 주소 전환과 지도 파일 전달을 허용한다. 보호된 응답에는 브라우저와 공유 캐시 모두에 저장 금지 지시를 보낸다. 방문자 첫 화면의 서버 내부 재생성 캐시는 기존 주기를 쓴다.

### 드리즐과 이전 도구

| 항목 | 이전 도구 | 드리즐 |
| --- | --- | --- |
| SQL 파일 순서 적용 | 번호 순서. 파일마다 트랜잭션 하나라서 중간에 실패하면 앞 파일은 남았다. | 저널 순서. 남은 파일을 트랜잭션 하나로 적용해 하나라도 실패하면 모두 되돌린다. |
| 판본 기록 | 파일이 `schema_migrations`에 번호를 적었다. | `drizzle.__drizzle_migrations`에 해시와 저널 시각. 기록된 마지막 시각보다 늦은 파일만 실행한다. 번호는 파일이 계속 적는다. |
| SECURITY DEFINER 함수·역할 권한 | 같은 실행에서 실행 권한 파일을 적용했다. | 함수는 SQL 그대로 실행한다. 역할 권한 단계가 없어 같은 연결의 후속 단계로 실행 권한 파일을 적용한다. |
| 일회용 DB 시험 | 파일을 psql로 차례로 적용했다. | 같은 적용 명령을 일회용 DB에 실행해 위 세 DB를 비교한다. |

드리즐로 바꾸면서 001~036의 `BEGIN;`·`COMMIT;` 줄을 지웠다. 드리즐의 트랜잭션 안에서 파일의 `COMMIT`이 그 트랜잭션을 먼저 끝내기 때문이다. 다른 문장은 바꾸지 않았고, 위 시험에서 이전 파일로 만든 DB와 같았다.

## 지도 조각 전달

**게임 지도 자료는 앱과 같은 워커의 정적 파일에 둔다.** 같은 출처라 CORS·CSP가 앱과 같고, 지도 코드와 자료 판본이 한 배포로 함께 바뀐다. 정적 파일에 없는 이름만 워커가 R2에서 읽는다([클라우드플레어 워커](#클라우드플레어-워커)). **지도 자료와 원천 파일은 DB에 넣지 않는다.** 2026-12-05 운영 DB는 13MB(표 44개, 장소 193곳)이고 Neon 무료 한도는 1GB다. 광주시 전체 조각만으로 원본 116MB다. 자료의 내용과 형식은 [지형 데이터 정본](design/TERRAIN-DATA-CANON.md)이 정하고, 이 절은 주소·캐시·압축·배포 크기를 정한다.

이름에 내용의 해시가 든 지도·코드·소리 파일은 `Cache-Control: public, max-age=31536000, immutable`로 보내 기기에 남긴다. 내용이 바뀌면 이름도 바뀐다. 이름이 그대로인 목록과 그림은 `public, no-cache`로 보내 열 때마다 바뀌었는지 묻고, 그대로면 304로 답한다. 쿠키마다 답이 다른 화면(HTML)은 `private, no-store`다. 이름에 해시가 없는데 다시 묻지 않게 되는 파일이 있으면 빌드가 멈춘다. [규칙](cloudflare/keep.mjs)

| 파일 | 주소 |
| --- | --- |
| 레이어 | `/game-map/<data\|rings\|tiles>/<구역 또는 조각 ID>/<레이어>-<12자리>.json`과 같은 이름에 `.gz`를 붙인 압축본 |
| 지도 스크립트 | `/game-map/assets/<이름>-<8자리>.js`, `.css` |
| 위에서 본 먼 땅 | `/game-map/far/<높이·그림·건물 상자>-<12자리>.bin`, `.webp`(2026-12-06 graphics #291) |
| 이름이 고정된 파일 | `index.html`, `manifest.json`, 조각 목록, 먼 땅 목록 `far/ground.json` |

- 12자리는 압축하기 전 내용의 SHA-256 앞 12자리 소문자 16진수다. 레이어 이름은 소문자 영문만, 조각 ID는 소문자·숫자·`_`·`-`만 쓴다. [응답 헤더](next.config.mjs)
- 내용이 바뀐 조각은 새 파일 이름을 받는다.
- 조각마다 고정 이름의 목록을 두지 않고 광주시 조각 목록 하나에 조각별 레이어 이름·해시·크기를 적는다. 휴대폰은 목록에서 현재 조각의 주소를 찾는다.
- 지도를 연 채 새 배포가 나가면 바뀐 조각의 옛 이름은 404가 된다. 지도는 브라우저에 남은 목록이 아니라 서버의 조각 목록을 다시 받아 새 이름으로 한 번 더 요청한다. 목록은 함께 404를 받은 조각들이 나눠 쓴다. 이미 연 조각은 처음 받은 이름을 먼저 쓴다. [조각 이름](game-map/src/mapped/load-tiles.js)
- Vercel은 JSON을 요청의 `Accept-Encoding`에 따라 gzip이나 br로 압축해 보낸다. 아래 스크립트 한 파일에서 Vercel이 보낸 크기와 미리 만든 gzip 9의 차이는 2% 안쪽이었다.
- 광주 지도 자료(`tiles`·`data`·`rings`)는 [워커 빌드](cloudflare/build.mjs)가 압축해 정적 파일에 싣는다. 저장소의 원본은 그대로다. 서울 지도도 묶음으로 정적 파일에 싣는다.
- [워커 빌드](cloudflare/build.mjs)는 정적 파일이 20,000개를 넘거나 한 파일이 25MiB를 넘으면 멈춘다. [릴리스 스크립트](.agents/team/release.sh)는 그때 main 병합 전에 멈춘다.

2026-12-05에 잰 값이다.

| 항목 | 값 |
| --- | --- |
| 운영 주소의 응답 | 첫 화면, 게임 지도, 레이어 파일 모두 Vercel 로그인으로 302, `cache-control: no-store, max-age=0`, 서울 엣지(`icn1`). 로그인 없이 정적 파일의 헤더를 읽을 수 없다. 운영 도메인을 연 2026-12-06에 다시 재니 지도 `index.html`은 `public, max-age=0, must-revalidate`(엣지 HIT), 해시 붙은 지도 스크립트는 `public, max-age=31536000, immutable`이었고 둘 다 `icn1`이었다. |
| 같은 플랫폼의 공개 정적 사이트(3D 원본 OPEN CRAB)의 해시 붙은 스크립트 | `cache-control: public, max-age=0, must-revalidate`, `content-encoding: br`, `x-vercel-cache: HIT`, `icn1`. ETag로 다시 물으면 304가 맥미니에서 19~24ms에 왔다. 812,793바이트를 br 251,634바이트, gzip 248,629바이트로 보냈다. 맥에서 압축하면 br 품질 4가 244,466, gzip 6이 247,350, gzip 9가 246,823바이트다. |
| 구역 11곳(85.8km², 구역과 둘레 파일 154개) | 원본 36.7MB, gzip 9 8.3MB, br 11 6.1MB. 1km²당 원본 0.13MB(남한산성)~0.79MB(경안천) |
| 광주시 전체 추정(1km² 조각 404개, 건물 81,896채) | 구역 11곳에서 맞춘 식(1km²당 73KB + 건물 한 채당 1.06KB, 구역별 오차 최대 24%)으로 원본 116MB, gzip 27MB, br 20MB. 조각 하나에 레이어 6개면 파일 약 2,400개 |
| 지금 올리는 양 | 마지막 운영 배포 39MB. 그래픽 작업 폴더(둘레 800m 판) 64.8MB·1,541개, 그중 구역 16.7MB, 둘레 19.9MB, 수집 추출본(`game-map/geodata/source`) 13.9MB |

광주시 전체를 올리면 약 145MB(조각 116MB와 지도 밖 파일 28MB)이고 추출본이 늘면 더 커진다. Vercel CLI는 Hobby에서 100MB, Pro에서 1GB까지 받는다. [Vercel 한도](https://vercel.com/docs/limits) Hobby는 하루 한 번보다 잦은 예약 작업이 있으면 배포를 거절한다. 2026-12-11까지 매시 예약 작업이 있는 배포가 READY였으므로 그때 팀은 Pro나 Pro 체험판이었다. 2026-12-12 매시 사진 재검사 예약 작업을 뺐고(사용자 지시 "사진 기능은 걷어낸다기 보단 재검사 작업을 빼라") 지금 배포에는 예약 작업이 없어 이 거절 조건은 더 걸리지 않는다. 요금제 화면은 열지 않았다. 체험판은 14일 뒤 결제 수단이 없으면 Hobby로 돌아간다. [Pro 체험판](https://vercel.com/docs/plans/pro-plan/trials) 정적 파일 요청과 304도 CDN 요청 수에 들어가고 Hobby는 한 달 100만 건까지다. [CDN 사용량](https://vercel.com/docs/manage-cdn-usage)

정적 파일이 20,000개나 파일마다 25MiB에 가까워지면 순서대로 바꾼다. DB로 옮기지 않는다.

1. 저장소의 조각을 `.json.gz`만 둔다. 광주시 전체 약 27MB다. `DecompressionStream`이 없는 브라우저(iOS 16.4 미만)는 지도를 열지 못한다.
2. 그래도 넘으면 조각을 앱 배포 밖으로 옮긴다. 2026-12-12 사용자 결정으로 그 자리는 Cloudflare R2다(Vercel Blob은 내려받기 전송료가 있다). [Cloudflare R2 지도 저장소](#cloudflare-r2-지도-저장소)

### 도시별 지도 자료

2026-12-12 서울 남산 구역부터 지도가 도시 둘을 연다. 도시 식별자는 `gwangju`·`seoul`이고, 도시가 없거나 모르는 값이면 `gwangju`다. 도시별 격자·조각 번호·경로는 지도의 도시 설정 파일(`cities.json`, [지형 데이터 정본](design/TERRAIN-DATA-CANON.md))이 정하고, 웹은 이름과 경위도 상자만 [도시 설정](src/shared/city/)에 같은 값으로 둔다. [검사](verification/check-city-map.mjs)가 두 파일을 대조한다.

- **주소.** 광주 파일의 주소·이름·해시는 그대로다. 서울 파일은 모두 `/game-map/cities/seoul/` 아래(조각 목록 `tiles/index.json`, 조각 레이어 `tiles/<조각>/<레이어>-<12자리>.json`, 구역 `data/<구역>/manifest.json`)에 있고, 지도 화면은 같은 `/game-map/index.html`에 `city=seoul`을 붙여 연다.
- **헤더와 접근.** [응답 헤더](next.config.mjs)의 `/game-map/:path*` 규칙과 [프록시](src/proxy.ts)가 서울 파일에도 그대로 걸린다. 쿠키 없이 열어도 광주 파일과 같은 보안 정책·권한 정책이다. 로컬 Next 서버는 `private, no-store`로, 운영 워커는 [지도 조각 전달](#지도-조각-전달)의 규칙으로 보낸다. [지도 파일 검사](verification/check_map_bundle.py)가 서울 조각 목록·구역 목록을 광주 조각 목록과 비교한다. 서울 파일 때문에 새 API는 없다.
- **장소의 도시.** 장소 표에 도시 열은 없다. 입구 좌표를 담은 상자의 도시다. 두 상자가 겹치는 송파·강동과 남한산성에서는 동경 127.168° 서쪽이 서울, 동쪽이 광주다(2026-12-20. 겹친 곳에서 서울은 127.1614°에서 끝나고 광주는 127.1756°에서 시작한다). 지도 주소([지도 주소](src/entities/quest/game-map.ts))는 서울 좌표에 `city=seoul&view=3d&spot=…`(코스는 `at=…`)를 쓰고, 광주 좌표의 주소는 바뀌지 않는다.
- **배포 크기.** 워커의 정적 파일에 싣는 목록은 [싣는 파일](cloudflare/keep.mjs)이 정한다. 지도 자료 검사(`npm run check:map`)는 병합 전 배포 스크립트의 빌드에서 돈다.

| 남산 구역 계산 | 조각 25개(4.8km 사방) | 근거 |
| --- | --- | --- |
| 조각 | 16.8MB / 24.6MB (조각당 672KB / 986KB) | [서울 전달 진단](records/SEOUL-DIAG-DELIVERY-20261207.md) 예상·최대 밀도 |
| 구역과 둘레 | 5MB + 3.3MB | 광주 구역 상한 5MB, 둘레는 광주 평균 1MB × 3.3 |
| 먼 땅 | 0 | 남산 단계는 먼 땅 없음(도시 설정 `far.spanM` 0) |
| 합계 | 270.1MB / 277.9MB, 파일 약 6,200개 | 상한 300MB·15,000개 안. 남는 22MB면 최대 밀도로 조각 22개를 더 받는다 |

### Cloudflare R2 지도 저장소

사용자 지시(2026-12-12): "클라우드플레어 계정은 … 이다 사파리 띄워놨으니까 r2 쓸 준비 하고 진행 해라" · R2 구독 추가 승인 "어 눌러라" · 공개 개발 주소 승인 "켜라" · "인프라가 지금 한겹 더 추가 된거니까 인프라 관련 문서나 이 프로젝트 정본 문서에 제대로 기입 해놔라". 2026-12-20부터 인프라는 웹 Cloudflare 워커, DB Neon, 지도와 사진 자료 R2 세 겹이다. R2는 파일 저장소(S3 호환 객체 저장소)이고 DB가 아니다. Neon과 서로 연결하지 않는다.

| 항목 | 값 |
| --- | --- |
| 계정 | 사용자의 Cloudflare 계정, 계정 ID `ddd3cdd10f0209a5ef923759826a7ec0`. 대시보드는 조정자가 Safari로만 연다. 비밀번호·토큰은 저장소에 두지 않는다 |
| 구독 | 2026-12-12 R2 활성화. 기본료 $0, 계정에 등록된 카드로 무료 한도 초과분만 월 청구. R2에는 지출 차단이 없다. [R2 요금](https://developers.cloudflare.com/r2/pricing/) |
| 무료 한도 | 저장 10GB-월, 쓰기(Class A) 월 100만 건, 읽기(Class B) 월 1,000만 건, 내려받기 전송료 0 |
| 버킷 | `locationquest-maps`, 위치 자동(아시아태평양), 저장 등급 Standard(무료 한도는 Standard에만 적용) |
| 공개 주소 | 공개 개발 주소 `https://pub-5a0fae5c2dac4ffcae3c0fe065ad047b.r2.dev`(2026-12-12 사용자 승인으로 켬). Cloudflare는 이 주소를 개발용으로 두고 운영에는 사용자 도메인 연결을 권한다. 요청 수 제한(넘으면 429)이 있고 Cloudflare 캐시·Access를 쓸 수 없다. [R2 공개 버킷](https://developers.cloudflare.com/r2/buckets/public-buckets/) |
| 앱과 잇는 방법 | 설정 파일 [`map-store.json`](map-store.json)의 `enabled` 하나로 켠다(2026-12-12 운영 업로드가 278MB가 되어 `true`로 켰다). 서울 지도는 워커의 정적 파일로 나간다. 정적 파일에 없는 이름만 워커가 바인딩 `MAPS`로 R2에서 읽고, 공개 개발 주소를 쓰지 않는다([클라우드플레어 워커](#클라우드플레어-워커)). 이 칸의 나머지는 Vercel 배포로 되돌렸을 때 읽는 방법이다. Vercel의 빌드(`VERCEL=1`)만 저장소를 쓰고, 로컬 빌드와 그 시험은 이 폴더의 파일을 써서 밖으로 연결하지 않는다. 켜면 브라우저는 지금처럼 `/game-map/cities/<도시>/…`를 요청하고, [프록시](src/proxy.ts)가 R2 공개 주소로 rewrite한다. 이름에 해시가 붙은 파일은 같은 경로(객체 키 `game-map/cities/<도시>/…`), 목록·매니페스트는 그 배포가 빌드 때 받은 판본의 경로(`editions/<판본>/game-map/cities/<도시>/…`, `LQ_MAP_EDITION`)다. 판본이 없는 빌드(로컬 `LQ_MAP_ORIGIN` 확인)는 모든 파일을 같은 경로로 읽는다. [경로](src/shared/server/map-store/request.ts) 저장소에는 GET·HEAD만 보내고 다른 방법은 405로 답한다. 요청 헤더는 `accept`·`accept-encoding`·`if-modified-since`·`if-none-match`·`range`·`user-agent`만 보내서 쿠키(참가자·운영자 세션)와 `Authorization`이 저장소 주소로 가지 않는다(2026-12-13 로컬 확인 전에는 브라우저의 쿠키가 모두 갔다). [요청 헤더](src/shared/server/map-store/request.ts) · [보안 시험 기록](records/SECURITY-PROBE-20261213.md). `next.config.mjs`의 외부 rewrite는 `next start`에서 설정 헤더가 붙지 않아(2026-12-12 로컬 확인) 프록시가 지도 헤더(보안 정책·권한 정책 등, `next.config.mjs`의 값)를 직접 붙인다. 브라우저에는 광주 파일과 같은 `Cache-Control: private, no-store`, Vercel 캐시에는 `x-vercel-enable-rewrite-caching: 1`과 `Vercel-CDN-Cache-Control`(이름에 해시가 붙은 파일 `max-age=31536000, immutable`, 목록·매니페스트 `max-age=60`)이다. 꺼져 있으면 앱 배포의 파일을 쓴다. 로컬에서는 `LQ_MAP_ORIGIN`에 시험용 정적 서버를 넣고 빌드해 확인한다. [Vercel rewrite 캐시](https://vercel.com/docs/routing/rewrites#caching-rewrites-to-external-origins) · [라우팅 미들웨어](https://vercel.com/docs/routing-middleware) |
| 노출 | 앱과 R2 주소에서 지도 파일을 공개한다. |
| 올리기 | 조정자의 맥에서만 한다. Wrangler OAuth 로그인(2026-12-12 사용자 승인, 조정자 실행)을 쓰고 토큰·비밀값은 저장소에 두지 않는다. [올리기 명령](scripts/upload-map-store.mjs)이 `npm run build:map` 산출물 `public/game-map/cities/<도시>/` 아래 파일을 같은 경로로 올린다: `env -u CLOUDFLARE_API_TOKEN WRANGLER_HIDE_BANNER=true CLOUDFLARE_ACCOUNT_ID=ddd3cdd10f0209a5ef923759826a7ec0 ~/.local/share/lq-wrangler/node_modules/.bin/wrangler r2 object put locationquest-maps/<경로> --file <파일> --content-type <형식> --cache-control <캐시> --remote`(Wrangler 4.173.1). 셸에 R2 권한이 없는 다른 Cloudflare 토큰이 있어 `CLOUDFLARE_API_TOKEN`을 빼고 실행해야 OAuth 로그인이 쓰인다. 그 값은 읽거나 출력하지 않는다. `.gz`는 원래 파일의 형식에 `--content-encoding gzip`(Wrangler 도움말로 확인)을 붙이고, 지도는 압축된 바이트와 풀린 바이트를 모두 읽는다. 이름에 해시가 붙은 파일은 r2.dev에 HEAD로 물어 같은 크기가 있으면 건너뛴다. 확인은 12개씩, 올리기는 4개씩 병렬로 한다. 공개 주소가 429로 거절하면 1·2·4초를 쉬고 다시 묻는다(2026-12-23 측정: 16개씩은 초당 85개를 모두 답했고 32개씩은 1,600개 중 1,071개를 거절했다). 파일마다 5xx 응답이나 연결 오류면 1·2·4초를 기다려 4번까지 시도하고, 4xx는 바로 실패로 센다(2026-12-13 운영 배포가 502 한 번에 멈춘 뒤). 네 번 모두 서버 오류였던 파일은 나머지를 다 올리고 30초 뒤 한 번 더 올린다(2026-12-23 파일 하나의 502가 7초 넘게 이어져 배포가 멈춘 뒤). 순서는 두 단계다. 먼저 이름에 해시가 붙은 파일을 모두 올리고, 이미 있던 파일과 새로 올린 파일 모두 공개 주소에서 크기로 확인한다. 하나라도 실패하면 목록·매니페스트는 올리지 않고 0이 아닌 값으로 끝난다. 다음에 목록·매니페스트를 그 내용으로 정한 판본(경로와 내용의 SHA-256 앞 12자리) 경로 `editions/<판본>/…`에 올리고 하나씩 확인한 뒤 마지막 줄에 `LQ_MAP_EDITION=<판본>`을 낸다. 운영 중인 배포가 읽는 판본의 파일은 다시 쓰지 않는다. 2026-12-13 진단(C03) 전에는 해시 파일과 목록을 같은 병렬 대기열에 넣어, 해시 파일이 실패해도 운영 앱이 읽는 목록이 바뀌었다. `enabled`가 `true`면 [릴리스 스크립트](.agents/team/release.sh)가 main을 옮기기 전에 지도 빌드와 올리기를 하고, 판본을 `wrangler deploy --var LQ_MAP_EDITION:<판본>`으로 넘긴다. 운영 앱의 지도 판본은 새 워커 판이 열릴 때 함께 바뀐다. 올리기·DB 변경·main 병합·배포 가운데 어디서 멈춰도 운영 앱은 이전 판본의 목록을 읽고, 새로 올라간 해시 파일과 새 판본 경로는 쓰이지 않은 채 남는다. [올리기 시험](verification/check-map-store-upload.test.mjs) |
| 운영 정지 때 | Vercel 프로젝트 일시 정지와 함께 버킷 Settings → Public Development URL → Disable로 r2.dev를 끈다. 다시 열 때 Enable(확인 입력 `allow`) |
| GCP로 옮길 때 | 파일을 Google Cloud Storage로 그대로 복사하고 rewrite 대상 주소만 바꾼다 |

교차 확인한 모순(R2 결제 수단 필수, r2.dev 개발용, 정지 때 노출)은 [Cloudflare 진단 기록](records/SEOUL-CLOUDFLARE-READINESS-20261210.md#교차-확인한-모순-codexgemini-2026-12-10)에 있다.

### 클라우드플레어 워커

사용자 결정(2026-12-20): 웹도 Cloudflare 무료 요금제로 옮긴다. 워커는 하나만 쓰고 화면과 동작은 그대로 둔다. 같은 날 운영을 이 워커로 바꿨다. 같은 코드는 Vercel에서도 돌아, 앞 Vercel 배포로 되돌릴 수 있다. `npm run build:cloudflare`([빌드](cloudflare/build.mjs))가 `.open-next`를 만들고 [워커 설정](wrangler.jsonc)이 그것을 올린다. 빌드에 넣은 `LQ_HOST=cloudflare`로 코드가 갈리고([호스트 구분](src/shared/server/host.mjs)), 다른 호스트의 코드는 프로그램에 들어가지 않는다.

워커는 `GET`·`HEAD`로 `/`를 요청하면 서울 상공 첫 화면을, 지도 질의가 있으면 지도 화면을 정적 파일 바인딩(`ASSETS`)으로 읽어 보낸다. 브라우저 주소와 질의는 그대로 유지한다. 지도 화면의 HTML은 이름으로 요청해도 워커가 먼저 받아(`run_worker_first`) 앞 화면과 다른 `Cross-Origin-Opener-Policy`를 붙인다. 지도 화면을 한 번 여는 데 워커 요청 하나를 쓴다. [새 프로세스에서 열기](design/RENDERING-STRATEGY-CANON.md#메모리와-끊김) 전체 코스를 켠 환경에서는 지도 질의가 없거나 `region`만 있으면 `/`를 참가자 앱에 넘긴다. [워커 진입점](cloudflare/worker.mjs)

#### 단독 도메인의 경로 차단

`atlas.sass.studio`는 둘러보기만, `breach.sass.studio`는 전투만 연다. 워커는 다른 처리보다 먼저 아래 경로를 거른다. 경로는 퍼센트 인코딩, 겹친 `/`, 대소문자를 풀어서 비교한다. [차단 규칙](cloudflare/standalone.mjs) · [경로 격리 시험](cloudflare/standalone.test.mjs)

| 요청 | `atlas` | `breach` |
| --- | --- | --- |
| `/admin`, `/login`, `/signup`, `/account`, `/access`, `/connect`, `/mcp`와 그 아래 | 404 | 404 |
| `/api/admin`, `/api/session`, `/api/local-session`, `/api/oauth`와 그 아래, `/.well-known/oauth-*` | 404 | 404 |
| `/game-mode`, `/game-mode/`, `/game-mode/index.html` | 404 | 404 |
| `/game-map/battle.html` | `/`로 302 | 전투 화면 |
| `/game-map/explore.html` | 둘러보기 화면 | `/`로 302 |
| `battle`이나 `operation` 질의가 붙은 지도 화면 | `/`로 302 | 연다 |
| `/.well-known/assetlinks.json` | Atlas 앱의 지문. 등록 전에는 404 | Breach 앱의 지문. 등록 전에는 404 |

방문 신호, 오류 기록, 지도 API, 법적 고지, 정적 파일은 두 도메인에서도 연다. `/game-mode/index.html`은 정적 파일이 워커보다 먼저 답하므로 `run_worker_first`에 넣는다. 전체 코스를 켜도 두 도메인의 `/`는 참가자 앱으로 넘기지 않는다. `/`와 `/game-map`은 모든 도메인에서 `index.html`을 보낸다. 다른 도메인의 경로는 그대로다.

`/favicon.ico`와 `/apple-touch-icon.png`는 `run_worker_first`에 넣고 `atlas`에서는 `/icons/atlas/`의 파일을 준다. 지도 화면은 `/icon-192.png`를 탭 아이콘으로 적어 화면을 열 때 이 두 주소를 부르지 않는다. 워커는 지도 화면에 [공유 미리보기](WEB-ARCHITECTURE-CANON.md#검색과-공유-미리보기) 태그를 넣고, 두 도메인에는 자기 매니페스트, `atlas`에는 자기 아이콘 주소를 적는다.

| 할 일 | Vercel | 워커 |
| --- | --- | --- |
| 화면과 API | Node 함수 | Durable Object(한 개만 뜨는 서버 객체) `AppServer` 하나에서 Next.js를 돌린다. [워커 진입점](cloudflare/worker.mjs) |
| 정적 파일·광주 지도·게임·소리 | Vercel CDN | 워커의 정적 파일. 머리글은 빌드가 [응답 헤더](next.config.mjs)와 프록시의 값으로 `_headers`에 적는다 |
| 서울 지도 | 프록시가 r2.dev로 rewrite | 정적 파일이다. 조각·건물의 낱개 파일은 싣지 않고 조각마다 묶음 하나로 싣는다. 첫 로딩의 묶음(`flight/`, `starts/`, `wide/`), 모든 구역의 목록·고도·장소와 둘레의 목록을 이은 묶음(`lists/`), 나머지 조각의 묶음(`rest/`), 먼 땅·길·구역 자료와 목록이다. [싣는 파일](cloudflare/keep.mjs) · [나머지 묶음](game-map/tools/pack-rest.mjs) 지도는 파일 이름으로 부르고, 브라우저가 `tiles/bundles.json`에서 그 조각의 묶음 이름을 찾아 받아 꺼낸다. [조각 묶음](game-map/src/mapped/tile-bundles.js) 정적 파일에 없는 이름만 워커가 R2 바인딩 `MAPS`로 읽는다. 앞 배포에서 연 페이지가 부르는 옛 낱개 파일과 옛 `flight/`·`starts/`·`wide/` 묶음이 여기서 나간다. `rest/`는 R2에 올리지 않으며, 옛 묶음이 없으면 지도가 낱개 파일을 받는다. 공개 개발 주소를 쓰지 않는다 |
| 사진 저장 | Vercel Blob 비공개 | R2 바인딩 `PHOTOS`(버킷 `locationquest-evidence`). 버킷에 공개 주소를 열지 않는다. 이름은 Blob과 같은 `evidence/…`다 |
| 사진 확인·미리보기 | sharp | Images 바인딩 `IMAGES`([사진 처리](src/shared/server/photo.mjs)). 무료 한도는 한 달 변환 5,000건이고 넘으면 과금 없이 오류(9422)로 답하며, 그 사진은 검사 대기로 남는다. 사진 한 장이 변환 2건을 쓴다 |
| 방문자 화면과 조회 저장 | Vercel 캐시 | `AppServer`의 저장 공간([화면 저장](cloudflare/cache.mjs)). 30분이 지나면 그 요청에서 다시 만든다 |
| 외부 주소 받기 | 검사한 주소로 연결을 고정 | 이름의 모든 주소가 공인 주소인지 확인한 뒤 받는다. 워커에는 사설망이 없고 `global_fetch_strictly_public`로 공개 인터넷만 나간다. [외부 주소 받기](src/features/quest-mcp/server/worker-fetch.ts) |
| 걷는 길 격자 | 서버 코드 | 워커 안에서만 읽는 파일 `cdn-cgi/_lq/walk-grid.bin` |
| 접속 주소 | `x-forwarded-for` | 진입점이 `cf-connecting-ip` 값으로 `x-forwarded-for`를 다시 쓴다. 요청이 적어 온 값은 버린다 |

- **CPU 한도.** 무료 워커는 요청마다 CPU 10ms이고, Durable Object는 요청마다 30초다. 화면 렌더와 비밀번호 확인이 10ms를 넘어서 앱 전체를 `AppServer`에 둔다. [워커 한도](https://developers.cloudflare.com/workers/platform/limits/) · [Durable Object 한도](https://developers.cloudflare.com/durable-objects/platform/limits/)
- **하루 한도.** 워커 요청 100,000건, Durable Object 요청 100,000건과 13,000GB-초. 정적 파일 요청은 세지 않는다. 서울 지도와 그 목록을 바뀌었는지 묻는 요청(304)은 정적 파일이라 세지 않는다. 앞 배포에서 연 페이지가 옛 이름을 부를 때만 R2에서 읽고, 파일마다 워커 요청 한 건이다. 화면 HTML과 API 요청은 워커 요청이다. [정적 파일 요금](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- **방문 통계.** `AppServer`와 같은 클래스의 둘째 객체 `visits`가 SQLite에 [방문](OPERATOR-SECURITY-CANON.md#방문-통계)을 센다. 신호는 워커 진입점에서 바로 이 객체로 가고 앱 객체를 깨우지 않는다. 신호 하나에 워커 요청 한 건, Durable Object 요청과 행 쓰기는 각각 최대 한 건이다. 한 모드에서 4분 30초 활동하고 나가면 열기·입장·매분 네 번·나가기로 신호가 일곱 건이다. 같은 조건으로 하루 100·1,000·10,000회 방문하면 워커 요청은 700·7,000·70,000건이다. 90일 지난 기록을 지울 때도 기존 기록은 브라우저별로, 새 기록은 방문별로 한 줄씩 쓰기에 든다. 무료 행 쓰기는 하루 100,000건이다. 하루 30,000건을 쓰면 그날은 더 세지 않는다. [요금과 무료 한도](https://developers.cloudflare.com/durable-objects/platform/pricing/)
- **크기.** 워커는 압축 전 64MiB까지다(2026-12-20 공식 문서). 정적 파일은 20,000개, 파일마다 25MiB까지이고 빌드가 넘으면 멈춘다. 저장소의 원본으로 센 [시험](cloudflare/static-count.test.mjs)은 15,000개를 넘으면 실패한다. 2026-12-26 어림은 9,800개(서울 1,073개)다. 빌드한 도시 폴더에서 모든 조각의 묶음이 낱개 파일과 바이트까지 같은지는 `node verification/check-tile-bundles.mjs public/game-map/cities/seoul`로 본다.
- **DB 연결.** `AppServer`가 하나라서 연결 네 개를 요청끼리 나눠 쓴다. Hyperdrive는 쓰지 않는다.
- **닫아 둔 것.** 로컬 시험 로그인과 약관 초안은 워커에서 항상 닫힌다. `/_next/image`는 404다.
- **비밀값.** `DATABASE_URL`, `LOCATIONQUEST_EVIDENCE_DATABASE_URL`, `LOCATIONQUEST_OFFER_KEY`, `LOCATIONQUEST_OPERATOR_KEY`, `LOCATIONQUEST_MCP`를 `wrangler secret`으로 둔다. 2026-12-20 두 키는 새로 만들었다. 읽을 수 없으므로 옮기지 않고 다시 만든다. 운영 주소는 [워커 설정](wrangler.jsonc)의 `vars`, 지도 판본 `LQ_MAP_EDITION`은 릴리스가 넣는다.
- **되돌리기.** 워커의 앞 판으로는 `wrangler rollback`, Vercel로는 `vercel rollback https://locationquest-fomo6w9lj-gelb2s-projects.vercel.app -y`(v1.0.25)다. DB는 함께 쓰므로 그대로다.
- **잰 값(2026-12-20, 운영 워커).** 주소 23개의 응답 코드가 Vercel과 같았다. `/api/health` 1.1~1.5초, 첫 화면 0.6초. 비밀번호 계산 10번(CPU 약 1초)을 한 요청에 넣은 시험 워커와 연속 80건이 모두 200이었다.
- **로컬 확인.** `npm run build:cloudflare` 뒤 `LQ_ROOT=$PWD LQ_PORT=43910 LQ_HOST=cloudflare python3 .agents/team/tools/server.py`가 일회용 DB에 이어 wrangler로 띄운다. 사진 처리는 `npm run check:photos`, 화면 저장은 [시험](cloudflare/cache.test.mjs)으로 본다.
- **화면 경로 검사.** 워커를 일회용 DB에 연결하고 `npm run check:worker-routes -- http://127.0.0.1:43910`을 실행한다. 전체 코스를 끈 상태에서 `/`와 지도 질의를 붙인 `/`의 `GET`·`HEAD` 상태와 헤더를 확인한다. 지도, 내 코스, AI 연결, 라이선스, 상태 점검도 확인한다. [검사 코드](verification/check-worker-routes.mjs)

## 개발·운영 배포 마감

팀 릴리스는 [조정자 배포 순서](.agents/team/COORDINATOR.md#배포-순서와-작업-폴더)를 따른다. 고객 인계용 절차와 Worker 되돌리기 뒤 상태 확인은 [배포와 되돌리기](OPERATIONS-HANDOVER.md#배포와-되돌리기)에 있다. 운영 DB 판본과 실행 권한은 [운영 출시 정본](OPERATOR-SECURITY-CANON.md#db-연결과-운영-출시)에 맞춘다.

1. 개발 배포는 원격 develop 커밋과 개발 주소, 운영 배포는 원격 main 커밋과 실제 서비스 주소를 대조한다. 각 환경의 상태 응답과 변경한 화면을 확인한다. 병합만 했거나 배포가 보류되면 배포 완료로 기록하지 않는다.
2. 검사나 배포를 시작할 때 실행별 임시 폴더를 만든다. 시험 프로필, 임시 DB, 복제한 빌드, 중간 캡처는 그 안에만 둔다. 최신 검증 증거와 필요한 실패 기록, 원본과 복구 파일은 밖에 보관한다. 성공·실패·취소 모두 직접 시작한 브라우저와 서버를 종료하고 점유와 잔류를 확인한다.
3. [보류 해제 명령](.agents/team/unhold.sh)은 [종료 처리](.agents/team/common.sh)에서 실행별 임시 파일을 정리한다. 배포용 사본은 커밋이 기본 작업 사본 또는 해당 역할의 작업 브랜치에 남아 있고 변경·점유·별도 보관 파일이 없을 때만 제거한다. 강제 종료 잔여분은 다음 배포 시작 때 같은 조건으로 검사한다. 제거하지 못한 사본은 상위 폴더와 함께 보존한다.
4. 작성자는 배포 중에도 쓸 수 있는 자기 작업 트리를 작업 종료 때 닫는다. 원격을 갱신하고 작업 커밋이 대상 브랜치에 포함됐는지 확인한다. 추적·미추적 변경과 무시된 파일, 다른 작업자의 사용 여부를 확인한다. 폴더 밖에서 `git worktree remove` 후 `git branch -d`로 해당 브랜치만 지운다. 원격 작업 브랜치도 같은 커밋에서 병합됐고 다른 작업자가 쓰지 않을 때만 지운다.
5. develop에 머지한 직후와 main 배포가 끝난 직후에 [남은 것 검사](.agents/team/tools/leftovers.sh)를 돌린다. 미커밋, 보관(stash), 계획(`WORKTREE.md`) 없는 작업 사본, 원격에 없는 커밋, 머지가 끝난 작업 사본과 브랜치, [앞선 빌드](#빌드-정리)를 한 줄씩 출력한다. 합친 판의 [문서와 코드의 연결 검사](CANONICAL.md#문서와-코드의-연결-검사)도 돌려 걸린 곳을 남은 것으로 센다. 보류 해제 명령은 하나라도 있으면 main 전에 멈추고, 배포 명령은 끝날 때 다시 출력한다. `git status`, `git branch --no-merged develop`, `git branch --no-merged main`, `git worktree list`, `git stash list`로 잔류를 확인한다. 팀 상태 폴더의 `close.log`에 기록한 경로와 삭제 전 용량(KiB), 잔류 여부를 확인한다. 보존 사유와 다음 처리 조건을 배포 결과에 남긴다.

## 로컬 산출물 보관

2026-12-05 사용자 지시로 HeavyMach 1·2와 MachDefense의 규칙(허브의 `tools/maintenance`와 작업 지침의 로컬 산출물 보관 절)을 LocationQuest 팀 배포 도구에 적용했다. 분류마다 이 맥에 1GB까지 둔다. 분류는 리포트·검증 자료(실행 로그, 캡처, 측정)와 빌드(`.next`, game-map/dist, `public/game-map`)이고 기준 폴더와 모든 작업 폴더를 합산한다.

- [보류 해제 스크립트](.agents/team/unhold.sh)는 실행마다 `<팀 상태 폴더>/runs/<역할>-<시각>-<PID>/`를 만든다. 로그와 임시 파일(`TMPDIR`)이 여기 모인다. 브라우저 프로필, 일회용 DB, 빌드 중간물, 릴리스 스크립트의 임시 파일도 `TMPDIR`을 따른다.
- 성공·실패·Ctrl-C·SIGTERM 뒤 로그는 역할의 `log-<역할>/last-success` 또는 `last-failure` 하나로 남고 이전 것을 대신한다. 실행 폴더는 위 마감 조건을 충족하면 지운다. 남아 있으면 PID를 출력하고 폴더를 둔다. SIGTERM은 진행 중인 단계가 끝난 뒤 처리한다.
- 끝날 때 [보관 도구](.agents/team/tools/retention.py)가 두 분류의 바이트를 출력한다. 상한을 넘으면 다시 만들 수 있다고 알려진 것만 오래된 순서로 지운다. 빌드는 `.next/cache`, game-map/dist, `.next`, `public/game-map` 순서다. 리포트에서 지우는 것은 캡처(`.jpg`·`.png`·`.webp`·`.gif`·동영상)와 로그(`.log`·`.txt`, 배포 단계 로그)뿐이다. 작업 사본과 사용 중인 파일이 없고 임시 파일과 로그만 남은 종료 폴더를 지운다. 배포한 작업 폴더의 `.next/cache`가 300MB를 넘으면 지운다.
- `log-<역할>` 아래는 첫 단계 폴더 하나를 한 묶음으로 판정한다. 그 안 어디에든 원천 자료로 보이는 파일(`.zip`·`.gz`·`.tif`·`.shp`·`.osm`·`.pbf`·`.json`·`.csv`·`.bin` 등)이나 `.keep-source` 파일이 있으면 묶음 전체를 남긴다. 스크립트·메모처럼 알려지지 않은 종류의 파일도 남긴다. 원천 자료는 `log-*`에 두지 말고 `<팀 상태 폴더>/graphics-sources`처럼 보관 도구가 보지 않는 폴더에 둔다.
- 지우기 전에 그 폴더(빌드 폴더, 리포트 묶음)를 쓰는 작업이 있는지 본다. 한 시간 안에 바뀐 파일이 있거나, 실행 중인 프로세스가 인수로 그 경로를 쓰거나, 그 안의 파일을 열고 있거나 그 안에서 일하면(`lsof`) 남긴다. 빌드는 그 작업 폴더 안에서 일하는 프로세스(정리를 부른 배포 자신은 빼고)가 있어도 남긴다. 서버나 검사는 빌드 파일을 필요할 때만 열기 때문이다. 2026-12-06 03:4x 이전 판이 다른 역할의 배포 끝에서 server 작업 폴더의 `public/game-map`을 지워, 그 폴더에서 돌던 프레임 검사가 지도를 열지 못하고 180초 뒤 멈췄다. 같은 날 10:18에는 graphics의 `public/game-map`을 지웠다. graphics의 측정용 정적 서버([`serve.mjs`](.agents/team/tools/serve.mjs)는 `LQ_ROOT`로 폴더를 받고 파일을 계속 열어 두지 않는다)가 지도 포트에서 그 빌드를 내보내던 중이라 잠시 404가 났다. 그래서 빌드는 프로세스가 그 작업 폴더를 인수로 받았거나, 그 역할의 팀 포트(server 43910·43911, product 43920·43921, graphics 43930·43931, cms 43940·43941)에서 대기하거나, 다른 팀 포트에서라도 작업 폴더 안에서 대기하면 남긴다. 포트는 `lsof -iTCP:43910-43941 -sTCP:LISTEN`으로 그 포트만 묻고, 대기하는 프로세스의 작업 폴더만 따로 본다. 포트 확인에서는 이름·명령줄·환경을 읽지 않는다. 그사이 다른 작업이 지운 파일과 폴더는 건너뛴다.
- 지운 것은 `<팀 상태 폴더>/retention-log`에 시각, 바이트, 경로, 이유를 한 줄씩 남긴다.
- 배포의 작업 폴더 사본(`runs/<실행>/ship`)은 리포트로 세지 않는다. 위 마감 조건을 충족하면 지우고 `node_modules`는 APFS 복제다. 2026-12-06 배포 다섯 개가 줄을 서자 사본마다 730~960MB로 세어져 리포트가 2,773MB로 나왔고, 그때마다 `log-*`의 캡처가 상한 초과로 지워졌다.
- 2026-12-06 이전 판은 `log-graphics/s3`에 둔 OpenStreetMap 추출본을 파일마다 한 시간이 지나면 지웠다. 그 파일을 읽던 광주시 조각 생성이 02:56:37 조각 86에서 `FileNotFoundError`로 멈췄다. 같은 정리가 그사이 없어진 `log-graphics/s3/diag.py`를 지우려다 `FileNotFoundError`로 끝나 배포 실행이 실패로 남은 일도 두 번 있었다.
- 실행이 부르는 tsc와 vite는 Node 컴파일 캐시를 켠다. 캐시 위치를 `NODE_COMPILE_CACHE`로 `<팀 상태 폴더>/cache/node-compile-cache` 한 곳에 둔다. 2026-12-05까지는 실행마다 `TMPDIR`에 4~5MB씩 생겨 실행 끝에 `left in its temporary folder: node-compile-cache`가 나왔다. 보관 도구는 이 캐시가 300MB를 넘으면 지운다.
- 지우지 않는 것: 소스와 Git이 추적하는 파일, Git이 무시하지 않는 빌드 폴더, 미커밋 작업, `game-map/.terrain-cache` 원천 자료, DB, 다른 역할이 쓰는 중인 폴더, 역할마다 마지막 성공·실패 로그.

[시험](verification/check_team_artifacts.py)은 일회용 저장소에서 성공·실패·Ctrl-C·SIGTERM과 프로세스가 남은 경우, 상한 초과 정리를 확인한다. 상한 초과 정리에서는 원천 자료가 든 폴더(`.json` 조각, 스크립트, 캡처), `.keep-source` 폴더, 방금 바뀐 파일이 있는 폴더, 다른 프로세스가 파일을 연 폴더, 인수로 쓰는 폴더의 캡처와, 프로세스가 일하는 작업 폴더의 빌드, 그 역할의 팀 포트에서 작업 폴더 밖으로부터 대기하는 서버·다른 팀 포트에서 작업 폴더 안으로부터 대기하는 서버·작업 폴더를 인수로 받은 프로세스가 있는 빌드가 모두 남고(시험은 포트를 47310부터 옮겨 쓴다), 다른 폴더의 캡처와 단계 로그만 지워져 `retention-log`에 크기와 함께 남는 것, 이미 없는 파일과 폴더를 건너뛰는 것을 본다.

### 빌드 정리

사용자 지시(2026-12-28): "헤비멕 1,2, 맥디펜스 보고 치트빌드나 정식빌드 만든거 -- 최신버전 말고는 주기적으로 특정 시점마다 날리는 거 -- 똑같이 도입해 용량 다 먹어서 날리지 말고."

같은 날 사용자 지시로 치트·테스트·정식 빌드의 최신 정상판을 종류마다 하나만 둔다. 아래 세부 기준은 세션이 정했다. [빌드 정리 도구](scripts/clean-builds/README.md)가 저장소 본체와 모든 작업 사본의 따로 구운 빌드(`.local-data`, 안드로이드 출력, Xcode 공용 폴더)를 합쳐 센다. `.next`, game-map/dist, `public/game-map`은 위의 보관 도구가 맡는다.

- **종류.** 플랫폼, 치트·테스트·정식, 앱 식별자, 출력 형식이 모두 같으면 한 종류다. 아이폰·아이패드 앱은 서명한 기기용, 서명 없는 기기용, 맥에서 아이패드 앱으로 켤 것, 시뮬레이터용을 따로 센다. 안드로이드의 apk와 aab도 따로 센다. 앱 식별자가 없는 웹 빌드는 쓰는 곳(게임, 데스크톱 앱, 아이폰 앱)으로 가른다. 앞 이름의 번들 ID로 만든 앱은 새 이름의 앞선 빌드로 친다. 데스크톱 Atlas·Breach의 웹 폴더(`.local-data/tauri/variants`)는 제품·판마다 따로 센다.
- **치트.** 치트 표식 `cheat-wall.js`가 든 빌드, 아이폰 시험판(`.local-data/ios/trial`의 `SBCheat`, 앞 이름 `LQCheat`), 이름에 `Validation`이 든 윈도 설치 파일이다.
- **테스트.** 측정판(`Measure`), 치트 표식이 없는 `.validation` 앱, 치트 판이 없는 아이폰 묶음, 안드로이드의 debug 빌드다. 나머지는 정식이다.
- **최신.** 실행 파일이나 `index.html` 같은 대표 파일이 쓰인 시각으로 정한다. 대표 파일이 없거나 빈 판은 앞선 판을 대신하지 못하고 지울 대상이 된다. 실험하려고 다시 서명하거나 옮긴 사본과 맥 회차가 재려고 복사해 둔 치트 앱은 원본이 없을 때만 최신이 된다.
- **더 남기는 것.** 남긴 빌드가 링크로 쓰는 빌드와, 지금 비교 중이라 [보존 목록](scripts/clean-builds/README.md#하나를-더-남길-때)에 경로·까닭·지울 때를 적은 빌드다. 지울 때가 지난 줄은 효력이 없다. 운영 판과 소스가 같은 옛 빌드는 더 남기지 않는다.
- **건너뛰는 것.** 한 시간 안에 바뀐 것, 열려 있거나 도는 프로그램의 명령에 적힌 것, 서버가 도는 작업 사본의 웹 빌드, 빌드가 도는 작업 사본의 모든 빌드, 깃이 추적하는 파일이 든 것이다. 다음 정리에서 다시 확인한다.
- **출처를 모르는 것.** 다른 앱의 식별자, 대표 파일이 링크인 빌드, 표에 적힌 파일이 없는 아이폰 묶음은 최신으로 치지도 지우지도 않고 까닭을 미리보기의 표 아래에 적는다. 안드로이드 파일은 옆의 `output-metadata.json`에 이 저장소의 식별자와 그 파일 이름이 있을 때만 다룬다. 이 파일이 없는 aab는 남는다.
- **지우기 직전.** 지울 판과 같은 종류의 남길 판이 찾았을 때와 같은지 다시 본다. 어느 쪽이든 바뀌었거나 남길 판의 대표 파일이 비었으면 지우지 않는다. 지우는 동안 새로 생긴 파일은 `.clean-builds-left.`로 시작하는 이름으로 남기고 그 경로를 알린다. 끝나면 남긴 빌드의 대표 파일 해시를 앞과 견준다.
- **자리.** [자리 표](scripts/clean-builds/places.mjs)에 적힌 곳만 찾는다. 새 자리에 빌드를 만든 작업자가 표에 더한다. 소스와 원본, 저장 자료, `.secrets`, 측정값·사진·기록, 도구, 빌드 캐시, 타임머신의 복원 지점은 표에 없다. Xcode 보관용 묶음(확장자 xcarchive)도 디버그 기호와 배포 복구 자료가 들어 있어 표에 넣지 않고 지우지 않는다. 심볼릭 링크는 따라가지 않는다. 웹 빌드 폴더의 맨 위에 사람이 둔 파일은 남긴다. `game-map`처럼 빌드가 만든 폴더 안의 파일은 빌드와 함께 지운다.
- **예상 절약량과 실제 빈 공간.** 예상 절약량은 지울 빌드의 크기로 센다. APFS 사본이 나눠 쓰는 내용은 마지막 사본을 지울 때 한 번만 센다. 실제 빈 공간은 정리 전후에 디스크에서 잰 값이고 따로 적는다. 지운 자리가 타임머신의 복원 지점에도 있으면 실제 빈 공간은 macOS가 그 지점을 지울 때 늘어난다.
- **기록.** 지운 것, 남긴 것, 건너뛴 것과 까닭, 예상 절약량, 정리 전후의 실제 빈 공간을 `<팀 상태 폴더>/clean-builds`의 `last.json`과 `previous.json`에 남긴다. 지운 것이 있는 정리 두 번의 기록만 둔다.

| 지우는 때 | 부르는 곳 |
| --- | --- |
| 새 치트 빌드가 돌아간 것을 확인한 뒤 | [치트 빌드의 무기 검사](verification/cheat/arsenal.mjs)(`npm run check:arsenal`), [치트 빌드 검사](verification/cheat/run.py)(`npm run check:cheat`) |
| 새 맥 앱이 대본을 끝까지 돌린 뒤 | [데스크톱 실행 검사](desktop/tauri/scripts/play.mjs) |
| 운영 배포가 끝나고 판 번호를 붙인 뒤 | [배포 명령](.agents/team/release.sh) |
| 맥·시뮬레이터 회차가 합격하거나 번갈아 재기가 모두 성공하고, 켠 앱과 시뮬레이터를 끈 뒤 | [회차 도구](ios/scripts/round.mjs), [번갈아 재는 도구](ios/scripts/pair.mjs) |
| 윈도, 안드로이드의 새 판이 돌아간 것과 위 두 도구를 쓰지 않은 아이폰·아이패드의 새 판이 돌아간 것을 확인한 뒤 | 작업자가 `npm run clean:builds -- --apply`를 돌린다 |
| 작업을 마감할 때 | [남은 것 검사](.agents/team/tools/leftovers.sh)가 지울 빌드를 `남은 것`으로 센다. `npm run clean:builds -- --apply`로 지운다 |

정리가 실패하면 까닭을 화면에 적고, 부른 검사와 배포의 결과는 그대로 둔다.

### Mac Storage Guardian 정리 목록

2026-12-06 사용자가 Mac Storage Guardian이 이 맥의 파일을 주기적으로 지우게 했다. LocationQuest에서 Guardian이 지워도 되는 것과 지우면 안 되는 것이다. 지워도 되는 것도 7일 넘게 바뀌지 않은 것만 지운다.

| 지워도 됨 | 다시 생기는 방법 |
| --- | --- |
| 작업 폴더의 `tsconfig.tsbuildinfo`, `build/` | 다음 tsc·빌드가 다시 만든다. |
| `<팀 상태 폴더>/runs` | 배포 실행 폴더다. 지운 뒤 다음 배포 스크립트가 `git worktree prune`으로 남은 워크트리 등록을 정리한다. |
| `<팀 상태 폴더>/cache` | Node 컴파일 캐시다. 다음 실행이 다시 만든다. |
| `<팀 상태 폴더>/<역할>-scratch` | 세션이 시험에 쓴 폴더다. |
| `<팀 상태 폴더>/log-<역할>` | 실행 로그·캡처다. 원천 자료는 여기 두지 않는다. |

| 지우면 안 됨 | 이유 |
| --- | --- |
| 기준 폴더의 `node_modules` | 웹 빌드와 [수동 통합 검사](verification/regression/README.md)에서 설치한 의존성을 사용한다. |
| `game-map/.terrain-cache` | 지형 원천(약 5.5GB)이다. |
| `evidence/`, `references/` | Git이 추적하는 기록과 비교용 사본이다. |
| `<git 공통 폴더>/locationquest-workflow` | 설치된 훅과 정답지다. |
| `<팀 상태 폴더>/wt` | 작업 폴더다. [워크트리 계획](.agents/team/COORDINATOR.md#워크트리-계획)대로 조정자가 지운다. |
| `<팀 상태 폴더>/graphics-sources` | 지도 원천 자료다. |
| `<팀 상태 폴더>/BRIEF.md`, `lock`, `hold-release`, `PAUSE-COMMITS` | 조정 상태다. |

## 검사 브라우저

검사와 팀 도구가 띄운 Chrome·Chromium은 성공·실패·중단 어느 경우에도 닫는다. `finally`에서 `browser.close()`로 닫고, Ctrl-C·SIGTERM·처리하지 못한 오류에서도 닫은 뒤 끝낸다. 강제 종료(`kill -9`)는 정상 종료가 실패했을 때 기록한 PID에만 쓴다. 사용자나 다른 세션의 Chrome은 닫지 않는다. 설치된 Google Chrome은 띄울 때마다 `com.google.Chrome.code_sign_clone` 폴더를 만들고, 깨끗하게 닫히지 않으면 그 폴더와 `playwright_chromiumdev_profile-*` 프로필 폴더가 남는다. 2026-12-05 조정자가 226개가 쌓인 것을 확인했다.

검사는 [공통 실행](verification/browser.mjs)으로 Playwright의 headless Chromium(Chrome Headless Shell)을 띄운다. 처음 한 번 `node node_modules/playwright-core/cli.js install --only-shell --no-remove chromium`으로 받는다. GPU 결과에 의존하는 것만 설치된 Chrome을 쓴다.

| 브라우저 | 스크립트 | 이유 |
| --- | --- | --- |
| Playwright Chromium | `check-browser.mjs`, `check-taps.mjs`, `check-far-offer.mjs`, `check-sound.mjs`, `check-sound-moments.mjs`, `check-photo-evidence.mjs`, `check-map-browser.mjs` | 화면 조작, 소리 렌더, 사진 처리, 소프트웨어 WebGL로 충분하다. |
| 설치된 Chrome | `check-map-frames.mjs`, `check-phone.mjs` | 3D 지도의 프레임 시간을 Metal GPU에서 잰다. |
| 설치된 Chrome | `game-map/tools/capture.mjs`, `.agents/team/tools/app.mjs`, `regions.mjs`, `flat.mjs` | 3D 지도의 화면을 GPU로 그려 보고 판단한다. 실패·신호에서도 닫도록 했다. |

배포 스크립트는 `check:web` 뒤 테스트가 띄운 브라우저·DB 프로세스와 남은 프로필 수를 출력한다. 실행 폴더를 지울 때도 같은 것을 다시 확인한다.

### GPU 측정 잠금

사용자 지시(2026-12-12): "맥미니로 플젝 2,3개 돌리는게 불가능하다고 지금 이러는 건가?" 이 맥에서 여러 프로젝트가 함께 돌 때 GPU 수치를 재는 작업은 맥 공용 잠금을 잡은 동안에만 잰다. 잠금은 `~/.gpu-measure.lock` 폴더(원자적 `mkdir`)이고 안에 `pid`·`project`·`started`가 있다. 주인 프로세스가 끝났거나 폴더를 만든 뒤 10초 동안 `pid`가 없으면 다음 사람이 치우고 가져간다.

- **LocationQuest.** [3D 지도 프레임 회귀 검사](verification/check-map-frames.mjs)가 LocationQuest 안의 프레임 검사 잠금을 잡은 뒤 이 잠금을 잡는다. 다른 프로젝트가 잡고 있으면 최대 30분 기다리고, 그래도 놓지 않으면 실패가 아니라 `맥이 바빠 재지 못함`(종료 코드 75)으로 끝난다. 측정 기준(다른 프로그램 GPU 0.35 아래, 코어 90% 아래)은 그대로다. [잠금](verification/machine-lock.mjs) · [시험](verification/check-machine-lock.mjs)
- **다른 프로젝트(셸).** 측정하는 셸에서 한 줄씩 쓴다. `$$`는 측정이 끝날 때까지 살아 있는 그 셸의 PID다.
  - 잡기(최대 30분 기다림, 잡으면 0, 못 잡으면 75): `bash <LocationQuest 폴더>/.agents/team/tools/gpu-lock.sh take DuskSortie $$`
  - 풀기(자기 PID의 잠금만 푼다): `bash <LocationQuest 폴더>/.agents/team/tools/gpu-lock.sh release $$`
  - [셸 도구](.agents/team/tools/gpu-lock.sh)는 `GPU_MEASURE_LOCK`(폴더)와 `GPU_MEASURE_PATIENCE`(초)로 바꿀 수 있다.

### 프레임 측정 미룸

아래의 연기 절차는 과거 자동 배포 기록이다. 2026-12-29부터 커밋·병합·빌드로 프레임 검사나 배포를 시작하지 않는다. 사용자가 요청하면 [수동 절차](verification/regression/README.md)를 따른다.

2026-12-13 사용자 승인("그렇게 바꾸고 계속 진행해"). 여러 프로젝트가 같은 맥을 쓰는 밤에 배포가 3D 지도 프레임을 재지 못해 연달아 멈췄다(12-12 22:06~23:52 server 배포 네 번, 다른 프로그램 GPU 0.89~0.98). 이제 [배포 스크립트](.agents/team/ship.sh)는 전체 시험이 프레임만 재지 못하고 75로 끝나면 병합을 이어 가고 `프레임 측정 미룸` 한 줄과 함께 그 커밋을 `.git/team/frames-pending/<커밋>`에 적는다. 다른 프레임 검사나 [GPU 측정 잠금](#gpu-측정-잠금)을 오래 기다리다 끝난 경우도 같다. 조용한 측정에서 기준(다른 프로그램 GPU 0.35·코어 11개 아래, 프레임 문턱)을 넘으면 지금처럼 실패한다. 기준값은 바꾸지 않았다.

- **측정 중지(frames-off).** 2026-12-13 사용자 지시("내가 말 할때까진 프레임 재지마", "앞으로 48시간동안 프레임 재지 말고 배포해")로 2026-12-15 00:50 KST까지 프레임 측정을 멈췄다. `<팀 상태 폴더>/frames-off`가 있는 동안 전체 시험은 3D 지도 프레임 검사를 아예 돌리지 않고 잠금도 기다리지 않으며, 배포는 그 커밋을 `frames-pending`에 남기고 develop까지 간다. `measure-pending-frames.sh`도 돌지 않는다. 기한이 지나면 조정자가 파일을 지운다. [전체 시험](verification/check-web.py)
- **나중에 재기.** `bash .agents/team/tools/measure-pending-frames.sh`(미룬 것이 없어도 재려면 `--now`). develop 최신 커밋을 따로 빌드해 프레임 검사만 돌린다. 이 검사는 두 잠금을 잡고 잰다. 0이면 잰 커밋에 든 미룬 커밋을 지우고, 1이면 `.git/team/frames-regressed`에 커밋과 값을 남기며, 75면 그대로 둔다. [도구](.agents/team/tools/measure-pending-frames.sh) · [시험](verification/check_team_queue.py)

## 2. 첫 운영 방식과 공급사 의존성

- **웹과 API.** Cloudflare 워커에서 모바일 웹과 짧은 API 요청을 운영한다. 서버는 발급·제출 확정·심사·수령을 DB 트랜잭션으로 처리한다. 시간 제한은 DB에 고정한 마감과 요청 시점 검사로 집행한다. 2026-12-12부터 예약 실행이 없다. 보관 기간이 지난 기록·미제출 사진·끝난 로그인 정리는 사진 접수, 미션 수락, 운영자 로그인, AI 앱 연결 뒤 서버마다 한 시간에 한 번까지 돈다([예약 작업 기록](OPERATOR-SECURITY-CANON.md#예약-작업-기록)). 첫 소규모 운영에서 더 빠른 작업이 필요하면 접수 작업을 기록하고 운영자 화면에서 재시도 가능한 짧은 작업을 실행한다. 지속적인 대기열 처리가 필요해지면 전용 작업 실행 환경으로 옮긴다. [클라우드플레어 워커](#클라우드플레어-워커)
- **DB.** 앱의 짧은 요청은 트랜잭션을 지원하는 Neon 풀 연결을 사용한다. 다단계 검사는 같은 트랜잭션 안에서 실행한다. DB가 끊은 연결로 보낸 쿼리는 아무것도 쓰지 않는 읽기(`read`·`readNamed`·방문자 조회)만 새 연결로 다시 보낸다. 쓰기와 기록 함수는 한 번만 보내고 오류를 호출자에게 돌린다: 답을 잃은 쓰기는 DB에 이미 들어갔을 수 있어, 2026-12-13 진단(C01)이 모든 쿼리를 다시 보내던 코드에서 한 번 부른 쓰기가 두 번 적용되는 것을 재현했다. 다시 보낼 수 있는 쓰기는 요청 키와 DB의 중복 방지로 같은 결과 한 건을 돌려준다(미션 수락·사진 접수). [연결](src/shared/server/postgres.ts) · [결함 시험](verification/check-server-faults.test.mjs) 마이그레이션·논리 백업·복원은 직접 연결과 별도 관리 역할을 쓴다. 웹 실행 역할과 사진 검사 역할의 허용·거절 범위는 [운영 DB 권한](OPERATOR-SECURITY-CANON.md#db-연결과-운영-출시)을 따른다. 로컬과 첫 운영에서 같은 PostgreSQL 메이저 버전을 맞추고 버전 변경은 복원 검사 뒤 채택한다. API와 DB는 선택 가능한 인접 리전에서 실제 왕복 지연을 측정한다. [Neon 연결 풀과 직접 연결](https://neon.com/docs/connect/connection-pooling)
- **권한 적용.** 전용 데이터베이스에 마이그레이션과 역할 권한을 적용한다. 로컬 통합 시험에서도 웹 실행 계정과 사진 검사 계정으로 각각 접속한다. 사진 검사기는 `LOCATIONQUEST_EVIDENCE_DATABASE_URL`을 사용한다. 사진을 접수하면 응답을 보낸 뒤 검사를 시작하고, 읽지 못하면 11초·21초 뒤 다시 검사한다. 그래도 남은 사진은 다음 사진을 접수할 때 함께 검사한다. 매시 재검사 예약 작업과 `CRON_SECRET`은 2026-12-12에 뺐다. DB 제한 시간은 연결 옵션 대신 실행 역할에 저장해 Neon 풀 연결에서도 적용한다. [DB 권한 적용 SQL](db/runtime-grants.sql)
- **증빙 사진.** 브라우저가 같은 출처의 웹 서버로 사진을 보내고 서버가 소유권을 확인한 뒤 비공개 R2 버킷 `locationquest-evidence`에 저장한다. 촬영본은 긴 변 1280px의 JPEG이고 파일당 4 MiB까지 받는다. 같은 경로에 다른 파일을 덮어쓰지 않는다. 더 큰 원본을 받게 되면 브라우저 직접 업로드로 바꾼다. 로컬에서는 `LOCATIONQUEST_LOCAL_FILES` 폴더를 쓴다. 검수 화면은 권한 검사 후 작은 미리보기를 제공한다. 큰 원본을 열람해야 하면 인증된 전송 경로와 응답 한도를 함께 검증한다. DB에는 논리 객체 키, 실제 버전 또는 불변 파일 키, 해시와 접근 정책을 기록한다. 저장소 주소나 토큰은 서버가 필요할 때 만든다. 클라우드마다 다른 업로드·열람·삭제는 저장소 연결부에서 처리한다. [사진 저장소의 전환](#클라우드플레어-워커)
- **환경과 배포.** 로컬·미리보기·운영은 서로 다른 연결·인증 비밀·저장 범위를 쓴다. 미리보기에는 합성 데이터를 사용한다. 스키마 변경은 버전이 붙은 SQL로 관리하고 Vercel 인스턴스 시작 때마다 실행하지 않는다. 운영 배포 전에 백업과 복원 경로를 확인한다. 배포를 되돌릴 때 직전 앱이 새 스키마를 읽고 쓸 수 있는지도 확인한다. 삭제가 필요한 스키마 정리는 이전 앱의 사용을 끝낸 뒤 실행한다.
- **이전 가능한 데이터.** 퀘스트 의미 ID, 사용자 내부 ID, 발급·제출 기한, 문구 버전, 파일 기록, 심사·수령은 PostgreSQL에 남긴다. 인증 공급사의 계정은 내부 사용자와 연결한다. PostgreSQL 표준 제약과 트랜잭션을 우선 사용하고 확장은 목록과 버전을 기록한다. PostGIS가 필요해지면 로컬·Neon·Cloud SQL에서 함수와 인덱스 호환을 먼저 검사한다. 작업 큐는 DB의 작업 상태와 재시도 키로 관리하며 실행 환경을 교체해도 같은 일을 두 번 적용하지 않는다. [Neon PostGIS](https://neon.com/docs/extensions/postgis) · [Cloud SQL 지원 확장](https://docs.cloud.google.com/sql/docs/postgres/extensions)

### 쿼리·쓰기·저장량 기준

| 경로 | 구현 기준 |
| --- | --- |
| 제안과 수락 | 제안 열람은 읽기만 한다. 참가자가 수락할 때 발급과 재전송 키를 기록한다. 새 제안을 보여 줘야 하는 경우 요청을 자동으로 다시 수락하지 않는다. |
| 타이머와 화면 | 최초 조회 이후 타이머 표시만 바뀌는 동안 추가 API·DB 조회·쓰기는 0건이다. 마감 도달·재연결·화면 복귀는 별도 사건으로 처리한다. 조회는 상태 행을 갱신하지 않고 만료 쓰기는 유효한 발급이 실제로 만료될 때 한 번만 반영한다. 운영자 목록은 페이지 단위로 읽는다. |
| 발급·업로드·접수·심사 | 실제 상태가 바뀔 때 필요한 행만 트랜잭션에 적재한다. 같은 요청 재전송으로 상태 이력·파일·작업을 추가하지 않는다. 사진 바이트는 웹 서버를 거쳐 비공개 저장소에 두고 DB에는 객체 참조·크기·해시·심사 근거만 둔다. 업로드 진행률과 연속 GPS는 저장하지 않는다. |
| 과부하와 작업 | 계정·발급별 사진 수, 크기·픽셀, 동시 작업 수, HTTP 재시도, DB 연결·잠금 대기의 상한을 설정한다. 요청이 몰리면 새 작업 접수를 줄이고, 이미 접수한 영수증과 판정은 보존한다. 일괄 만료·삭제·수집은 인덱스와 제한된 배치를 사용한다. 실패한 재시도는 간격을 늘리고 상한에 도달한 원인을 기록한다. |
| 보관량 | 예상 사진 용량은 일일 접수 수 × 평균 사진 크기 × 보관 일수로 산정한다. 미리보기·미접수 파일·저장소 파일 버전·백업으로 늘어나는 양을 더한다. 미접수 업로드와 만료한 파일·원본 위치는 보관 정책에 따라 삭제한다. 감사에 필요한 상태·사유·영수증과 삭제 기록은 정해진 기간 동안 보존한다. |

배포 전에는 예상 참가자 수와 행사 종료 직전의 동시 제출량을 넣어 로컬과 시험 환경에서 재현한다. **브라우저 네트워크 기록, 단위 동작당 SQL 호출·변경 행 수, DB 연결·잠금 대기, 발급·제출 p95, 작업 적체, 사진·인덱스 크기**를 함께 기록한다. 초기 구현에서 정상 행동별 읽기·쓰기 수를 고정하고, 이후 변경이 그 수를 늘리면 쿼리와 증가 원인을 확인한다. 타이머만 켜 둔 구간에는 최초 로딩·경계 시점의 조회를 분리해 각각 0건인지 검증한다. 마감 직전 일제 제출, 만료 작업 동시 실행, 동일 사진 재시도와 네트워크 재연결도 포함한다. 첫 행사 규모와 허용 지연은 실측값으로 정한다. [마감 인덱스와 배치](TIMED-QUEST-EVIDENCE-CANON.md#타이머와-만료-처리의-부하-기준)

### DB 크기 전망

**참가자 1,000명이 8곳 코스를 하나씩 끝내면 DB가 약 30MB 늘고, 1만 명이면 약 0.3GB다. 참가자 한 명이 40곳(8곳 코스 다섯 개)을 하면 1,000명에 약 0.14GB, 1만 명에 약 1.4GB로 Neon 무료 한도 1GB를 넘는다.** 사진 바이트는 R2에 있어 넣지 않았다.

2026-12-06 로컬 일회용 앱(PostgreSQL 18, 등록 코스 17개)에서 [측정 명령](verification/measure-db-growth.mjs)으로 참가자 1,000명이 실제 API로 코스에 참가하고, 미션 8,000건을 촬영 지점 15m 안의 사진 한 장씩으로 내 자동 승인받고, 점수를 받았다. 표마다 늘어난 행과 `pg_total_relation_size`(본문·인덱스·TOAST)를 쟀다. 미션 사이 이동 시간 보류를 피하려고 앞 카메라 시각을 두 시간 앞당겼다. `VACUUM ANALYZE` 뒤에도 합계는 0.1% 안에서 같았다.

| 단위 | 행 | 바이트 | 표별 바이트 |
| --- | --- | --- | --- |
| 참가자 한 명 | 4 | 약 1,170 | 계정 197, 웹 로그인 연결 336, 웹 세션 311, 프로그램 참가 328 |
| 미션 한 건 | 12 | 약 3,540 | 사진 파일 603, 접수 515, 발급 501, 심사 410, 촬영 세션 335, 검사 작업 283, 상태 이력 2행 299, 수락 키 178, 점수 자격 175, 촬영 요청 키 148, 점수 받음 90 |
| 요청 상한 카운트 | 참가자당 2 | 약 350 | 기록하지 않는 표(`UNLOGGED`)이고 한 시간 뒤 지운다. 쌓이지 않는다. |

| 참가자 | 한 명이 8곳 | 한 명이 40곳 |
| --- | --- | --- |
| 1,000명 | 30MB(측정) | 약 0.14GB |
| 1만 명 | 약 0.3GB | 약 1.4GB |

- **늘어나는 방식.** 미션 행은 지우지 않는다. 참가자가 사진을 지우거나 [보관 기간](PRIVACY-CANON.md#저장-항목)이 지나 거리를 지워도 행은 남아 DB는 미션 수에 비례해 는다. 웹 세션은 끝나면 지운다. 다시 찍기와 실패한 접수는 촬영 세션·요청 키 행을 더한다(측정은 한 장씩만 냈다). 1만 명 행과 40곳 열은 1,000명·8곳 측정을 비례로 늘린 추정이다.
- **Neon 한도.** 무료는 프로젝트마다 1GB, 계정 전체 20GB이고 유료 저장 단가가 없다. Launch·Scale은 상한 없이 GB-월 0.35달러다. 저장량은 데이터의 논리 크기를 한 시간마다 재고, 되돌리기 기록은 Launch·Scale에서 GB-월 0.20달러로 따로 센다(무료는 6시간·변경 1GB까지). 1.4GB를 Launch에 두면 저장만 월 약 0.5달러이고 되돌리기 기록은 재지 않았다. [Neon 요금제](https://neon.com/docs/introduction/plans)(2026-12-01 갱신) · [사용량 지표](https://neon.com/docs/introduction/usage-metrics)
- **운영 DB의 지금 크기.** 2026-12-05에 13MB였다([지도 조각 전달](#지도-조각-전달)). 다시 볼 때는 조정자가 기준 폴더에서 읽기 전용 조회를 돌린다: `vercel env run -e production -- sh -c '/opt/homebrew/opt/postgresql@18/bin/psql "$LQ_NEON_DATABASE_URL_UNPOOLED" -XAt -c "SELECT pg_database_size(current_database()), (SELECT count(*) FROM accounts), (SELECT count(*) FROM quest_issues)"'`

### 로컬 검증에서 수집하는 값

운영 빌드를 일회용 PostgreSQL과 비공개 파일 디렉터리에 연결한다. 카운트다운 관측 전후의 애플리케이션 DB 문장과 브라우저 요청을 센다. 사진 접수·심사·수령은 재전송 뒤 대상 행과 상태 버전이 그대로인지 비교한다. 루프백 웹과 시험 DB 소켓만 연결한 상태에서 발급·사진 처리·심사를 끝낸다. [실행 기록](AUDIT-FOLLOWUP.md) · [로컬 통합 검사](verification/check-web.py)

PostgreSQL 16.13에서 완주 데이터의 논리 백업을 별도 로컬 DB에 복원했다. DB 실행 역할을 다시 적용하고 현재 검사 판본의 핵심 테이블 23개에서 행 해시를 대조했다. 첫 운영 준비에는 호스팅 인증 연결, 비공개 객체 저장소와 작업 실행 환경, 로컬과 같은 데이터·권한 검사가 필요하다. 행사 규모와 p95 목표는 첫 부하 시험에서 정한다. GCP에서는 Cloud SQL과 객체 복사를 시험하고 복구 시간과 허용 중단 시간을 대조한다. [관측 기록](AUDIT-FOLLOWUP.md#웹과-사진-검사기의-db-권한)

### 로컬 사진 백업과 복원

운영 워커의 사진은 [R2 저장 코드](src/shared/server/evidence-store.mjs)가 요청 중 받은 바인딩으로 읽고 쓴다. [사진 복사 명령](scripts/copy-evidence.mjs)의 아래 Vercel Blob 절차는 Blob 환경에 적용한다. [#1064의 대역 검사](verification/check_evidence_snapshot.py) `--r2-local`은 저장·복원·재실행과 해시 불일치를 합성 R2로 확인했다. 독립 맥 CLI의 운영 R2 접근과 운영 사진 복원은 미확인이다. 복원 때 DB와 사진의 백업 시점, 실행 역할과 관리자 접근은 [운영 인수인계 절차](OPERATIONS-HANDOVER.md#백업과-복원)에서 대조한다.

백업 파일은 30일 안에 지운다. 참가자가 지운 정보가 백업에 남지 않게 한다. DB를 먼저 백업하고 사진을 복사한다. 접수한 사진은 바뀌지 않으므로 서비스를 멈추지 않아도 백업한 행의 사진이 모두 남는다. 두 명령 모두 DB 소유자의 직접 연결을 `DATABASE_URL`로 받는다.

| 할 일 | 명령 | 확인하는 값 |
| --- | --- | --- |
| DB 백업 | 운영: `vercel env run -e production -- python3 scripts/backup-database.py <저장소 밖의 파일.dump>`. 로컬: `DATABASE_URL=<소유자 직접 연결> python3 scripts/backup-database.py <파일.dump>`. 두 명령 모두 `LQ_NEON_DATABASE_URL_UNPOOLED`(Neon 통합의 소유자 직접 연결)가 있으면 그것을 쓰고 주소를 출력하지 않는다. `vercel env run` 아래에서 그 변수가 없으면 웹 실행 역할의 풀 연결인 `DATABASE_URL`로 떨어지지 않고 멈춘다. 로컬은 `DATABASE_URL`을 쓴다. | 백업한 시점의 행 수와 내용, 제약·인덱스·함수를 일회용 PostgreSQL에 복원해 대조한다. 같은 이름의 백업은 덮어쓰지 않는다. `DATABASE_URL` 없이 실행하면 있는 백업만 다시 복원해 본다. |
| 사진 백업 | Vercel Blob 환경: `vercel env run -e production -- node scripts/copy-evidence.mjs save <백업 폴더의 절대 경로>`(소유자 연결과 `BLOB_READ_WRITE_TOKEN`을 production 변수에서 받는다). 로컬: `DATABASE_URL=… LOCATIONQUEST_LOCAL_FILES=… node scripts/copy-evidence.mjs save <폴더>` | 참가자가 접수한 사진과 장소 관리자가 현장 확인에 찍은 사진(`place_feature_checks`, 052)의 원본과 미리보기를 해시로 확인하며 없는 파일만 복사한다. |
| 사진 복원(로컬·Blob) | `node scripts/copy-evidence.mjs restore <백업 폴더>` | 복원한 DB가 가리키는 파일을 서비스 저장소에 되돌린다. |

DB 백업에는 닉네임과 비밀번호 해시가 들어 있다. 파일은 소유자만 읽을 수 있게 저장한다. 참가자가 지운 사진은 다음 백업부터 빠진다. 이전 백업을 복원하면 그 뒤에 지운 사진이 다시 나타나므로 원본 DB의 `evidence_files.removed_at`을 보고 먼저 지운다. 백업 명령은 서버의 주 판본을 읽어 Homebrew `postgresql@<주 판본>`의 `pg_dump`·`psql`을 쓰고, 복원 확인은 백업 머리말의 원본 판본과 같은 주 판본으로 띄운 일회용 DB에서 한다. 그 판본의 도구가 없으면 `PostgreSQL <주 판본> 도구가 없습니다.`로 멈춘다. [PostgreSQL pg_dump](https://www.postgresql.org/docs/18/app-pgdump.html) · [열 판본](#열-판본-pg_attver)

백업에는 `public` 스키마와 드리즐 기록(`drizzle` 스키마, 2026-12-06부터)이 들어가고 실행 역할의 권한(GRANT)은 들어가지 않는다. 그 전 백업에는 드리즐 기록이 없어, 복원한 DB에서 `--check`가 `드리즐 기준선이 없습니다`로 멈췄다. 새 DB로 복원할 때는 기준선 → 실행 역할 → 실행 권한 순서로 한다.

1. **복원.** `DATABASE_URL=<빈 새 DB 소유자의 직접 연결> python3 scripts/backup-database.py --restore <파일.dump>`. 테이블·함수가 있는 DB에는 넣지 않는다. 행·제약·인덱스·함수와 드리즐 기록을 백업 시점 값과 대조하고, 백업에 따라온 실행 권한 주석을 지운다. 끝에 남은 순서와 판본을 출력한다.
2. **드리즐 기준선.** 드리즐 기록이 없는 백업만 한다. `DATABASE_URL=… node scripts/apply-migrations.mjs --write-baseline <판본>`이 그 판본까지의 파일을 적용한 것으로 기록한다. 마이그레이션은 실행하지 않는다. 판본이 다르거나 기록이 이미 있으면 거절한다.
3. **실행 역할.** 새 클러스터면 `lq_web_cf`·`lq_inspector_cf`를 SQL로 만든다([새 계정으로 옮기기](#새-계정으로-옮기기)의 2).
4. **실행 권한.** `DATABASE_URL=… node scripts/apply-migrations.mjs --apply lq_web_cf lq_inspector_cf <판본>`. 남은 파일이 없으면 실행 권한만 적용하고 `admin`을 확인한다. 저장소가 더 새 판본이면 남은 파일을 시험 실행한 뒤 적용한다.
5. **확인.** `DATABASE_URL=… node scripts/apply-migrations.mjs --check lq_web_cf lq_inspector_cf`가 `확인: 판본 <N>, 드리즐 기록 <N>개, 남은 파일 0개`와 `db/runtime-grants.sql과 같음`을 보여야 한다. 4 전에는 실행 권한 주석이 `기록 없음`이다.

[백업 검사](verification/check_backup.py)가 일회용 PostgreSQL 18에서 이 순서를 돈다. 2026-12-06 맥미니에서 백업을 빈 새 DB에 복원하고 실행 권한을 적용하면 `--check`가 판본 55, 드리즐 기록 55개, `db/runtime-grants.sql과 같음`으로 통과했다. 드리즐 기록을 뺀 이전 형식의 백업은 2의 기준선을 쓴 뒤 같은 결과였다. 4 전에는 웹 역할에 `public` 사용 권한과 테이블 읽기 권한이 없었다.

복원 후보의 `DATABASE_URL`, 절대 경로 `LOCATIONQUEST_LOCAL_FILES`를 유지보수 프로세스에 주입하고 `node scripts/check-evidence-integrity.mjs`를 실행한다. 로컬 SHA-256 버전을 사용하는 참가자 사진과 현장 확인 사진의 원본, 준비된 미리보기를 ID 순서로 한 번에 최대 200건씩 검사한다. 출력의 `fieldChecks`가 그중 현장 확인 사진 수이고, 문제는 참가자 사진이면 `fileId`, 현장 확인 사진이면 `checkId`로 적는다. 다음 조회는 출력의 `nextAfter`를 `--after`로 넘긴다. 원본 누락·크기나 해시 불일치, 미리보기 누락·해시 불일치를 분리한다. 파일을 보완한 뒤 읽기 전용 검사를 다시 실행한다. 외부 저장소 포맷과 파일 권한은 각 운영 호스팅에서 별도로 확인한다.

### 열 판본 (pg_attver)

PostgreSQL 18.7은 조합 타입 변경을 막으려고 열마다 판본을 `pg_attribute.attoptions`의 내부 값 `pg_attver`로 둔다. 이 값은 DDL로 정할 수 없다. 18.7의 `pg_dump`는 이 값을 덤프에서 빼지만 그보다 낮은 18의 `pg_dump`(이 맥은 18.3)는 `ALTER TABLE ONLY … ALTER COLUMN … SET (pg_attver=…)`로 적는다. 그래서 2026-12-06 운영 백업(559,672바이트, 열 433개)의 복원이 `unrecognized parameter "pg_attver"`에서 멈췄다. Neon만의 설정이 아니고 서버와 도구의 부 판본 차이다. [PostgreSQL 18.7 릴리스 노트(CVE-2026-6460)](https://www.postgresql.org/docs/release/18.7/) · [pg_attribute](https://www.postgresql.org/docs/18/catalog-pg-attribute.html)

[백업 명령](scripts/backup-database.py)은 복원할 때 스키마(pre-data)를 SQL로 풀어 `pg_attver`만 빼고 넣은 뒤 행과 인덱스·제약(data, post-data)을 `pg_restore`로 넣는다. 복원하는 서버가 열 판본을 새로 매기므로 빠지는 것은 없다. 행·제약·인덱스·함수 대조는 그대로 한다. `pg_dump`가 서버보다 낮은 부 판본이면 백업할 때 그 사실을 한 줄로 알리고, 복원 결과에 뺀 열 판본 수를 적는다. [백업 검사](verification/check_backup.py)는 일회용 DB의 카탈로그에 `pg_attver`를 써서 같은 덤프를 만들고, 그대로 `pg_restore`하면 같은 오류로 멈추는 것과 백업 명령은 통과하는 것을 본다.

### 제한된 로컬 DB 부하 시험

일회용 Unix 소켓 DB에 제품 마이그레이션을 적용한다. 동시 요청 1·4·16개를 비교하고 연결 풀은 4개로 고정한다. 발급·사진 접수·승인·수령은 최초 성공과 같은 키·대상의 재전송을 나눠 잰다. 연결을 얻기까지 걸린 시간, SQL 응답 시간, 둘을 합친 응답 시간의 p95를 각각 기록한다. PostgreSQL 잠금 로그와 일부러 잠금을 보유한 별도 트랜잭션을 사용해 풀 대기와 행 잠금을 구별한다. 쓰기 행 수는 별도 트랜잭션에서 같은 동작을 실행해 집계한다. 저장을 끝낸 요청의 재전송은 쓰기 잠금을 기다리지 않고 조회할 수 있어야 한다. DB 부하 시험과 맥미니 Safari 화면 검증의 결과를 따로 기록한다.

PostgreSQL 16.13 로컬 시험에서 동시 요청 16건과 연결 4개를 사용했다. 확정된 요청을 재전송하면 발급·사진 접수·심사·수령에서 추가 쓰기 0행이 관측됐다. 행을 잠가 둔 시험에서 수정 전 발급·심사·수령 재전송이 연결 4개를 점유했다. 수정 뒤에는 잠금이 풀리기 전에 각 동작의 요청 16건이 완료됐다. 같은 참가자의 서로 다른 발급 키 16개는 발급 1행과 키 기록 16행을 만들었다. 첫 운영의 피크 허용량과 풀 크기는 Vercel·Neon 시험 환경에서 별도로 잰다. [측정 결과와 설계 변경](AUDIT-FOLLOWUP.md#퀘스트-db-부하-시험)

### 참가자 동시 접속

운영 빌드(`next start` 한 프로세스)와 일회용 PostgreSQL에 실제 코스 17개를 등록한다. 참가자 N명이 한 통신망 주소(`X-Forwarded-For` 하나)에서 첫 화면을 열고, 참가하고, 코스 목록·코스 화면·순위를 보고, 상태 점검을 부르고, 미션을 받아 사진 제출을 준비·전송·제출하고, 다음 미션을 받아 건너뛰고, 이어 할 곳(`/api/me/next`)과 미션을 다시 연다. 요청마다 p50·p95와 2xx가 아닌 응답, 실행 역할별 최대 DB 연결 수를 기록한다. [측정 명령](verification/measure-api-load.mjs)

한 서버 프로세스는 웹 요청에 DB 연결을 4개까지, 사진 검사에 4개까지 쓴다. Next.js 빌드가 연결 모듈을 여러 묶음에 따로 넣으므로 연결 풀은 프로세스 전역에 하나만 둔다. [연결 풀](src/shared/server/postgres.ts)

Neon의 가장 작은 DB(0.25 CU)는 연결 112개를 받고 그중 7개를 Neon 관리 계정이 쓴다. 0.5 CU는 225개, 1 CU는 450개, 2 CU는 901개다. 풀 연결(호스트 이름에 `-pooler`, PgBouncer 트랜잭션 모드)은 클라이언트 연결을 10,000개까지 받고, 역할·DB마다 `max_connections`의 90%(0.25 CU면 100개)만큼 실제 연결을 나눠 쓴다. 그보다 많은 쿼리는 풀러에서 120초까지 기다린 뒤 실패한다(`query_wait_timeout`). Neon은 이 값을 바꾸게 하지 않는다. 웹은 풀 연결을 쓰므로 Vercel 인스턴스 하나가 연결 8개를 열어도 1,250개 인스턴스까지 클라이언트 상한에 닿지 않는다. 직접 연결을 쓰면 인스턴스 13개에서 105개가 찬다. 운영 DB `locationquest-db`의 계산 크기는 이 작업에서 열어 보지 않았다. [Neon 연결 풀](https://neon.com/docs/connect/connection-pooling)

Vercel 함수의 동시 실행은 문서에 정한 수가 없고 "수요에 따라 자동으로 늘어난다"(2026-08-24 판)이다. Fluid compute는 한 인스턴스가 여러 요청을 함께 처리하고 쉬는 인스턴스부터 쓴 뒤 늘린다. 인스턴스마다 파일 기술자 1,024개(DB·HTTP 연결 포함)를 함께 쓰고, 함수 하나는 기본 2GB·1 vCPU, 최대 실행 300초다. 한 인스턴스가 받는 요청이 많아도 웹 DB 연결은 4개라 그 인스턴스의 나머지 쿼리는 풀에서 기다린다. [Vercel 함수 한도](https://vercel.com/docs/functions/limitations) · [Fluid compute](https://vercel.com/docs/fluid-compute)

2026-12-05 맥미니(Apple M4 Pro)에서 잰 값이다. 20명과 100명은 세 번 잰 값의 중앙값, 300명은 한 번이다. 모든 요청이 2xx였고 웹 연결은 최대 4개였다.

| 요청 | 20명 p50·p95(ms) | 100명 | 300명 |
| --- | --- | --- | --- |
| 첫 화면(방문자) | 68 · 69 | 273 · 395 | 716 · 1,080 |
| 참가 | 14 · 23 | 205 · 230 | 551 · 643 |
| 코스 목록(참가자 첫 화면) | 81 · 86 | 295 · 494 | 760 · 1,008 |
| 미션 제안 | 15 · 29 | 95 · 356 | 281 · 772 |
| 미션 수락 | 20 · 31 | 102 · 225 | 413 · 530 |
| 사진 제출 준비 | 11 · 21 | 51 · 76 | 127 · 149 |
| 사진 올리기(0.29MB) | 17 · 26 | 68 · 76 | 184 · 199 |
| 사진 제출 | 18 · 143 | 78 · 246 | 375 · 392 |
| 건너뛰기 | 11 · 14 | 80 · 105 | 478 · 491 |
| 이어 하기 | 21 · 36 | 135 · 157 | 507 · 536 |
| 미션 다시 열기 | 8 · 16 | 40 · 95 | 135 · 320 |
| 전체 시간 | 0.4초 | 2.3초 | 5.6초 |

참가자 첫 화면은 2026-12-05에 세션 확인과 조회 여섯 건을 보냈다(2026-12-06 측정은 세션 확인을 포함해 네 문장). 같은 DB에서 이 조회들은 실행(0.1~1.3ms)보다 계획(0.8~1.5ms)에 시간이 더 걸렸다. 그래서 이 조회와 이어 하기·미션 다시 열기, 계정이 있는 공유 조회를 이름 붙인 문장으로 보낸다. 연결마다 한 번 계획한 뒤에는 계획 시간이 0.01ms 아래였다. Neon 풀 연결은 프로토콜 수준의 이름 붙인 문장을 받는다(PgBouncer 1.22 이상, 연결마다 1,000개). 선택 열에 `*`를 쓰지 않는다. 열을 더하는 마이그레이션 뒤 이미 준비한 문장의 결과 형태가 바뀌면 PostgreSQL이 거절하기 때문이다. [이름 붙인 조회](src/shared/server/postgres.ts) · [Neon 풀 연결](https://neon.com/docs/connect/connection-pooling)

첫 화면의 DB 조회만 연결 4개로 동시에 보냈을 때 300명은 737ms에서 342ms, 100명은 254ms에서 86ms가 걸렸다(번갈아 8회씩 잰 중앙값). 첫 화면 전체 응답은 같은 시간에 다른 작업으로 맥미니 부하 평균이 200~360이어서 고치기 전과 뒤가 구별되지 않았다. 300명이 동시에 열면 DB를 쓰지 않는 방문자 첫 화면도 약 1초 걸린다. 남은 시간은 화면 렌더링이다(요청 하나에 CPU 약 3.5ms, HTML 약 100KB).

웹 연결을 8개에서 4개로 줄인 앞뒤로 100명의 전체 시간은 1.7~2.3초로 같았다. 고치기 전 판의 100명 시험 2.9초 동안 서버 프로세스는 CPU 7.2초를 썼다. Vercel 함수의 CPU와 Neon까지의 왕복 시간은 재지 않았다. [앞뒤 비교](evidence/server-record.md#참가자-동시-접속과-db-연결)

#### 한 통신망의 참가자 1,000명

2026-12-06 PRD LQ-07의 "통신사 주소 하나를 함께 쓰는 참가자 1,000명이 이어서 참가해도 막지 않는다"를 맥미니(Apple M4 Pro, 다른 세션이 함께 돌아 부하 평균 50~100)의 운영 빌드 한 프로세스와 일회용 PostgreSQL 18.3에서 쟀다. 모두 같은 `X-Forwarded-For`(`203.0.113.7`)로 보냈고 매초 도는 사진 검사 실행기를 함께 띄웠다. 각각 한 번 잰 값이다. [측정 명령](verification/measure-api-load.mjs)

| 요청 | 10초에 걸쳐 도착(초당 100명) p50·p95(ms) | 한꺼번에 도착 p50·p95(ms) | 요청 하나의 DB 문장 |
| --- | --- | --- | --- |
| 첫 화면(방문자) | 11 · 33 | 484 · 1,006 | 0 |
| 참가 | 1,889 · 3,026 | 1,310 · 1,536 | 4 |
| 첫 화면(참가자) | 1,230 · 1,736 | 2,671 · 4,058 | 4 |
| 코스 화면 | 2,455 · 3,276 | 3,755 · 4,501 | 9~10 |
| 순위 | 964 · 1,687 | 1,819 · 2,322 | 3 |
| 상태 점검 | 3 · 13 | 2 · 11 | 0(1분에 1) |
| 미션 제안 | 718 · 1,629 | 407 · 1,130 | 2 |
| 미션 수락 | 1,555 · 3,814 | 685 · 1,012 | 5 |
| 사진 제출 준비 | 920 · 2,375 | 513 · 590 | 3 |
| 사진 올리기(0.29MB) | 1,117 · 2,378 | 617 · 642 | 3 |
| 사진 제출 | 1,449 · 2,928 | 621 · 705 | 4 |
| 건너뛰기 | 1,250 · 2,607 | 636 · 725 | 4 |
| 이어 하기 | 1,248 · 2,344 | 954 · 1,033 | 6 |
| 미션 다시 열기 | 599 · 1,794 | 434 · 519 | 2 |
| 전체 시간 | 27.9초, 1,000명 모두 끝까지 | 16.8초, 918명 끝까지 | — |

- **막힘.** 두 경우 모두 2xx가 아닌 응답이 0건이었다. 새 참가 상한(`join`, [요청 상한](WEB-ARCHITECTURE-CANON.md#요청-상한))의 칸은 1,009까지 찼다. 한꺼번에 도착한 경우의 82명은 첫 연결에서 `ECONNRESET`을 받았다. 이 맥의 TCP 대기열(`kern.ipc.somaxconn` 128)이 한 프로세스에 동시에 연 연결 1,000개를 받지 못한 것이고 서버 응답이 아니다. 운영에서는 Vercel 앞단이 연결을 받는다.
- **연결.** 웹 실행 역할은 최대 4개, 사진 검사는 최대 5개(실행기를 매초 새로 띄워 앞 프로세스와 겹침)를 열었다. 서버 프로세스의 최대 메모리는 1,004MB(한꺼번에는 1,442MB), CPU는 최대 378%였다.
- **N+1.** 같은 DB에 참가자 3명만 있을 때와 1,000명이 지나간 뒤에 한 명씩 다시 걸어 요청마다 웹 역할의 문장을 셌다. 코스 화면이 10에서 9가 된 것(처음 한 번 채우는 방문자 캐시) 밖에는 같았다. 데이터가 늘어도 요청마다 늘어나는 문장은 없었다. 문장 하나가 읽는 양은 따로 봐야 했다. 끝까지 걸은 코스 조회는 모든 참가자의 미션을, 겨루기 조회는 그 코스의 모든 참가자를 읽고 있었다([공개 코스 자료](#공개-코스-자료)에서 고쳤다).
- **연결 풀.** 웹 연결을 12개로 늘린 빌드로 같은 10초 도착을 한 번 재자 전체 23.2초, 코스 화면 p95 2,999ms, 미션 수락 p95 3,557ms였다. 한 번씩 잰 값이고 부하가 큰 맥에서 차이가 작아 4개를 유지했다. 한 프로세스의 CPU가 먼저 찼다.

#### 같은 통신망의 상한

기준은 PRD LQ-07의 "통신사 주소 하나를 함께 쓰는 참가자 1,000명이 이어서 참가해도 막지 않는다"다. 통신망 칸은 그 주소를 서버 키로 해시한 값이고(IPv6는 앞 64비트), 모든 서버 프로세스가 DB의 같은 칸을 센다. 넘으면 `429 TOO_MANY_REQUESTS`와 `Retry-After`다. 값은 [요청 상한](WEB-ARCHITECTURE-CANON.md#요청-상한)에 있고, 아래는 상한마다 그 값을 정한 이유다. [상한](src/shared/server/request-limit.ts)

| 상한 | 세는 단위 | 이유 |
| --- | --- | --- |
| 새 참가(`join`, 익명 계정을 만들 때만) | 통신망 | 1,000명이 한 번씩 만들고 남는다. 계정이 없을 때만 세므로 나눌 단위가 없다. |
| 닉네임 로그인·복구(`password`) | 통신망 | 1,000명이 한 번씩 로그인하고 몇 명이 비밀번호를 틀리면 1,000을 넘는다. 한 번마다 PBKDF2(100,000번)나 옛 scrypt(N=32,768)를 한 번 돌리므로 서버 CPU를 지키는 상한으로 남긴다. |
| 같은 닉네임의 로그인·복구(`password_name`, 새로) | 닉네임(소문자로 맞춤) | 통신망 상한을 올려도 한 계정을 여러 통신망에서 맞혀 보지 못하게 한다. 그 닉네임으로 한 시간에 상한만큼 시도가 쌓이면 누가 보냈든 그 시간 동안 로그인·복구가 거절된다. 이미 열린 세션은 그대로 쓴다. |
| 휴대폰 점검 사진 시험(`check`) | 통신망 | 행사 전에 1,000명이 한두 번씩 점검한다. 세션 없이도 여는 화면이라 계정으로 나눠 세면 쿠키를 빼고 피할 수 있어 통신망으로만 센다. |
| 휴대폰 점검 전체(`checks`) | 모두 | 시험 한 번에 사진 저장소 업로드 1번(Advanced Operation)과 읽기 1번(Simple Operation)을 쓰고 지우기는 무료다. Pro 요금은 문서 예시(iad1)로 업로드 100만 번에 5달러, 한 달 내내 상한이면 216만 번이다. Hobby는 한 달 업로드 2,000번을 넘기면 30일 동안 저장소를 못 쓰는데, 그 경우 참가자 사진도 함께 막히므로 이 상한으로 지킬 수 없다. [Vercel Blob 요금](https://vercel.com/docs/vercel-blob/usage-and-pricing) |
| MCP 토큰 요청(`mcp_token`) | 클라이언트, 클라이언트 ID가 없거나 문서 주소면 통신망 | 한 AI 앱의 사용자는 같은 클라이언트와 같은 나가는 주소를 함께 쓴다. 1,000명이 연결하면 교환과 매시 갱신으로 시간당 1,000번을 넘는다. 승인 코드와 갱신 토큰은 256비트라 맞혀 볼 수 없고 해시로 한 번 찾는다. |
| MCP 경로의 401(`mcp_unauthorized`) | 통신망 | 토큰이 끝난 AI 앱이 같은 나가는 주소에서 401을 받고 갱신한다. 토큰을 해시로 한 번 찾는 비용만 든다. |
| 클라이언트 등록(`mcp_client`) | 통신망 | 같은 이름과 돌아갈 주소면 먼저 등록한 클라이언트를 돌려주므로 사용자 수만큼 늘지 않는다. |
| AI 앱의 정보 문서 읽기(`mcp_document`, 모두 합쳐 `mcp_documents`) | 통신망, 모두 | 한 번 읽은 문서는 10분 동안 모두가 함께 쓰므로 같은 앱을 연결하는 사람이 늘어도 횟수는 늘지 않는다. |
| 화면 오류 보고(`failures`) | 통신망 | 한 화면은 같은 오류를 한 번만 보내고 20초 동안 모아 보낸다. 통신망 하나에 한 시간 3,000번이라 함께 쓰는 1,000명이 세 번씩 보내도 남는다. DB를 쓰지 않고 서버 프로세스의 메모리에서 센다. 그래서 Cloudflare의 `AppServer` 하나에서는 정확하고, 다시 시작하면 0부터 세며, Vercel에서는 인스턴스마다 따로 센다. 통신망이 10,000곳을 넘으면 뒤에 온 곳들은 한 칸을 함께 쓴다. |
| 접속 주소가 없는 요청 | `unknown` 하나 | `x-forwarded-for`만 읽는다. 워커 진입점이 `cf-connecting-ip`로 다시 쓰는 값이다. 요청이 스스로 적을 수 있는 `cf-connecting-ip`·`x-real-ip`는 읽지 않는다. 값이 없으면 상한을 건너뛰지 않고 모두 `unknown` 한 칸에서 센다. |
| 수락(`accept`), 사진 요청(`photo`), 장소 제보(`place`), 닉네임 등록(`nickname`), MCP 도구(`mcp_read`), 계획(`mcp_plan`) | 계정 | 계정 단위라 통신망을 함께 써도 서로 막지 않는다. |

[로그인 상한 시험](verification/check_photo_holds.py)은 한 통신망에서 서로 다른 닉네임 7번, 그 칸을 5,000으로 올린 뒤 같은 /64에서 429, 다른 통신망에서 401을 본다. 이어 한 닉네임을 통신망 9곳에서 9번, 그 칸을 20으로 올린 뒤 열 번째 통신망에서 그 닉네임(대문자로 바꿔도)은 로그인·복구 모두 429, 다른 닉네임은 401이다. [휴대폰 점검 시험](verification/check_phone.py)은 한 통신망의 칸을 1,999로 올리고 다음 두 번이 415와 429, 다른 통신망은 415인 것을 본다.

### 공개 코스 자료

2026-12-06 조정자 요청으로 코스 화면과 참가자 첫 화면이 요청마다 보내던 DB 문장을 줄였다. 참가자마다 같은 자료는 모두가 함께 읽고, 그 자료를 바꾸는 운영 쓰기에서 비운다. 참가자마다 다른 것(세션, 미션 제안, 걸은 기록, 순위, 겨루기, 아직 참가하지 않은 코스 목록)과 코스의 일시 중지는 요청마다 읽는다. 공유는 방문자 조회와 같은 [`rowsFor(null, …)`](src/shared/server/visitor-query.ts)(Next.js `unstable_cache`, 표지 `visitors`, 30분)다.

| 함께 읽는 것 | 쓰는 곳 | 비우는 쓰기 |
| --- | --- | --- |
| 코스의 이름, 장소 수, 프로그램, 누구나 참가하는지([`publicCourse`](src/entities/quest/journey.server.ts)) | 코스 화면의 걸은 기록과 링크 미리보기, 코스 순위의 공개 여부 | 코스 일시 중지·새 판본·초안 게시, 프로그램 변경, 계정 삭제 |
| 제안한 미션의 촬영 지점 좌표(`offeredSpot`) | 코스 화면 | 장소 제보 심사, 장소 관리자의 직접 공개, 장소 중지·재개(한 곳과 여러 곳) |
| 공개 장소(`GET /api/places/<장소>`) | 화면은 쓰지 않는다 | 장소 쓰기. 이전에는 장소를 멈춰도 비우지 않아 캐시하지 않았다 |

- **한 요청 안에서 한 번.** Next.js는 한 요청에서 같은 `unstable_cache`를 여러 번 불러도 따로 읽는다. 코스 정보는 링크 미리보기·걸은 기록·순위가 함께 쓰므로 React `cache`로 한 번만 읽는다. 참가자의 참가 코스·최근 미션·점수·끝까지 걸은 코스는 한 문장([`participantOverview`](src/entities/quest/server/participant-repository.ts))으로 읽고, 화면에서는 React `cache`로 한 번, API(`/api/me/next`)에서는 직접 한 번 부른다.
- **비우는 시점.** 운영 화면과 API의 쓰기는 응답 전에 `visitors`를 비운다. 운영 명령(`register-area-course.mjs` 등)으로 바꾸면 앱이 모르므로 30분 안에 다시 읽힌다. [방문자 첫 화면](#방문자-첫-화면)과 같다. 그래서 운영 명령이 바로 바꾸는 코스의 일시 중지와 참가자의 코스 목록은 함께 읽지 않는다. 참가자 목록도 공유 목록에서 참가한 프로그램을 빼게 바꿨다가, 운영 명령으로 등록한 코스 17개가 참가자 첫 화면에 나오지 않아([전체 코스 검사](verification/check_all_courses.py)) 되돌렸다.
- **시험.** [장소 HTTP 검사](verification/check_place_api.py)는 공개 장소를 한 번 읽어 공유 사본을 채운 뒤 장소를 멈추면 바로 다음 요청이 404이고, 다시 열면 200, 제보 심사로 고친 장소는 다음 요청에 판본 2와 바뀐 값이 나오며, 먼저 읽어 둔 장소를 직접 공개로 폐점하면 다음 요청이 404인 것을 본다. [방문자 조회 검사](verification/check_visitor_reads.py)는 코스를 멈추고 다시 열 때 첫 화면이 바로 바뀌는 것을 본다.
- **문장 수.** 한 명씩 걸으며 웹 역할의 문장을 세면(공유 사본이 찬 뒤) 코스 화면 9~10 → 5, 참가자 첫 화면 4 → 3, 이어 하기 6 → 4다. 코스 화면은 세션 확인 뒤 제안·걸은 기록·순위·겨루기를 한꺼번에 보내 DB 왕복이 4번에서 2번이 됐다. 참가자 한 명이 측정 경로 전체에서 보내는 문장은 56 → 49다.
- **문장 하나가 읽는 양.** 끝까지 걸은 코스 조회는 `NOT EXISTS`로 모든 참가자의 미션을 해시하고 미션마다 재도전 함수를 불렀다(미션 400건에서 3.4ms, 미션 수에 비례). 이 참가자의 미션만 읽게 고쳐 0.3ms다. 겨루기 조회는 코스 참가자 모두의 겨루기 코드를 만들었다(참가자 71명인 코스에서 실행 0.51~0.56ms). 이 참가자와 겨루는 사람의 코드만 만들게 고쳐 0.37~0.40ms이고, 이름 붙인 문장으로 보내 계획을 연결마다 한 번만 한다. 100명이 걷는 동안 한 번의 평균(계획 포함)은 0.62~0.66ms → 0.19ms였다. 겨루기 조회는 1,200명이 지나간 DB에서 세 경우(본인, 본인과 받은 코드, 코드만) 바꾸기 전과 결과가 같았다. 끝까지 걸은 코스는 [여정 검사](verification/check_journey.py)가 놓친 미션 하나를 남기고 코스를 끝낸 참가자로 본다.
- **DB 시간.** 참가자 100명이 30초에 걸쳐 걷는 동안 웹 역할의 구문 분석·계획·실행 시간 합은 1,159~1,246ms → 910ms였다.

같은 조건(맥미니 M4 Pro, 운영 빌드 한 프로세스, 일회용 PostgreSQL 18.3, 같은 `X-Forwarded-For`, 1,000명이 10초에 걸쳐 도착)에서 고치기 전 develop(564c350c)과 지금을 번갈아 세 번씩, 매번 새 DB로 쟀다. 1분 부하 평균은 20~39였다. 세 번의 중앙값이고 괄호는 p95의 범위다. 모든 요청이 2xx였고 웹 연결은 최대 4개였다.

| 요청 | 전 p50 · p95(ms) | 지금 p50 · p95(ms) |
| --- | --- | --- |
| 첫 화면(방문자) | 10 · 30 (25~56) | 12 · 34 (27~77) |
| 참가 | 1,791 · 2,720 (2,453~3,572) | 1,965 · 3,057 (2,760~4,000) |
| 첫 화면(참가자) | 1,156 · 1,537 (1,316~2,060) | 1,193 · 1,701 (1,449~2,198) |
| 코스 화면 | 2,166 · 2,928 (2,569~3,985) | 1,282 · 1,691 (1,441~2,181) |
| 순위 | 971 · 1,522 (1,306~2,026) | 1,169 · 1,689 (1,437~2,189) |
| 미션 수락 | 1,545 · 3,457 (3,082~4,595) | 1,235 · 3,842 (3,447~5,049) |
| 사진 제출 | 1,247 · 2,709 (2,516~3,515) | 1,211 · 3,052 (2,766~3,692) |
| 건너뛰기 | 1,160 · 2,247 (1,938~2,249) | 830 · 2,482 (2,204~2,538) |
| 이어 하기 | 1,137 · 1,903 (1,789~2,047) | 700 · 1,789 (1,738~2,362) |
| 미션 다시 열기 | 542 · 864 (858~932) | 279 · 673 (558~782) |
| 전체 시간 | 24.2~29.5초 | 20.3~28.5초 |

1,000명이 한꺼번에 도착하는 시험도 한 번씩 했지만 이 맥의 TCP 대기열(`somaxconn` 128) 때문에 연결을 받은 사람이 539명(전)과 1,000명(지금)으로 달라 비교하지 않았다.

- **코스 화면은 절반 가까이, 참가자 첫 화면은 그대로.** 같은 쌍끼리 코스 화면 p95는 0.49~0.66배, 참가자 첫 화면은 0.94~1.29배였다. 첫 화면은 고치기 전에도 세션 확인 뒤 한 번에 조회를 보냈고, 문장이 4개에서 3개로 줄어도 DB 왕복은 2번 그대로다.
- **다른 요청이 늘어난 까닭.** 이 측정에서 참가자마다 요청이 하나씩 걸려 있고 서버는 처음부터 끝까지 꽉 차 있다. 한 프로세스가 처리하는 요청 수가 그대로면 한 요청이 빨라진 만큼 다른 요청이 그 자리를 채운다. 수락·사진 제출·순위의 p95가 오른 것이 그것이다. 전체 시간은 쌍마다 3~22% 줄었다.
- **남은 비용은 화면 그리기.** 요청 사이를 150ms씩 띄워 한 명씩 걸으며 요청마다 프로세스 CPU를 재면 참가자 첫 화면 8.5ms → 8.2ms, 코스 화면 6.8ms → 6.4ms였다. 줄어든 DB 문장은 프로세스 CPU를 거의 줄이지 않았다. 1,000명 부하를 CPU 프로파일러로 보면 시간이 Next.js·React의 화면 그리기, 스트림, 비동기 문맥 전파에 흩어져 있었고 pg 모듈은 전체 표본의 2%였다. 참가자 첫 화면의 HTML 70KB 가운데 44KB가 브라우저로 넘기는 화면 데이터(RSC)다.

### Vercel에서 달라지는 것

2026-12-06 조정자 요청으로 정리했다. 운영 주소에 부하를 주지 않고 저장소의 배포 설정과 Vercel·Neon 문서만 근거로 썼다. Vercel 프로젝트 화면과 Neon 콘솔은 열지 않았다.

- **로컬 수치가 재는 것.** 위의 1,000명 측정은 `next start` 한 프로세스다. 참가자가 도착하는 동안 이벤트 루프 사용률이 대부분 95~100%였고, 웹 연결 4개를 기다리는 조회가 최대 1,512개 쌓였다. 쿼리 하나가 연결을 쥔 시간은 0.2초 구간마다 중앙값 0.6~2.6ms였지만 DB가 쓴 시간(구문 분석·계획·실행)은 문장마다 평균 0.2ms였다. 연결이 이벤트 루프를 기다린 것이다. 한 프로세스의 CPU가 상한이다. [공개 코스 자료](#공개-코스-자료)
- **배포 설정.** [`vercel.json`](vercel.json)은 함수 지역을 싱가포르(`sin1`) 하나로 정하고 메모리·CPU·동시 실행은 정하지 않는다. `package.json`의 Node.js는 22.x다. Vercel 문서상 2025-04-23 뒤 만든 프로젝트는 Fluid compute가 기본으로 켜지고, 함수 인스턴스는 기본 1 vCPU·2GB(Pro는 4GB·2 vCPU까지)다. 이 프로젝트의 Fluid 설정은 화면을 열어 확인하지 않았다. [Fluid compute](https://vercel.com/docs/fluid-compute) · [함수 한도](https://vercel.com/docs/functions/limitations)
- **인스턴스가 늘어나는 방식.** Fluid compute는 한 인스턴스에 요청 여러 개를 함께 넣고, 쉬는 자원을 먼저 쓴 뒤 인스턴스를 늘린다. 동시 실행은 "수요에 따라 자동으로 늘어난다"고만 적혀 있고 인스턴스 수나 인스턴스당 동시 요청 수는 문서에 없다(2026-08-24 판). 그래서 로컬 한 프로세스의 p95를 운영 p95로 옮길 수 없다. 운영 p95는 Vercel이 인스턴스를 언제 늘리느냐에 달렸고 그 기준은 문서에 없다. 인스턴스마다 파일 기술자 1,024개를 DB·HTTP 연결과 함께 쓴다.
- **인스턴스와 함께 늘어나는 것.** 인스턴스마다 웹 연결 풀이 4개다. Neon 풀러는 클라이언트 연결을 10,000개까지 받고 역할·DB마다 실제 연결을 `max_connections`의 90%까지 쓴다. 0.25 CU면 100개라 인스턴스 25개까지는 모든 연결이 실제 연결이고, 그보다 많으면 풀러에서 차례를 기다린다(120초가 넘으면 실패). 운영 DB의 계산 크기와 자동 확장 범위는 열어 보지 않았다. [Neon 연결 풀](https://neon.com/docs/connect/connection-pooling)
- **늘어나지 않는 것.** DB는 인스턴스 수와 관계없이 하나다. 로컬 PostgreSQL에서 참가자 한 명이 측정 경로를 걷는 데 쓴 DB 시간은 고치기 전 11.6~12.5ms, 지금 9.1ms다(참가자 100명, M4 Pro). 1,000명이 같은 경로를 걸으면 이 맥 기준으로 DB 작업이 약 9초 생긴다. Neon 문서는 CU를 "메모리 약 4GB와 그에 딸린 CPU"로만 적고 vCPU 수를 밝히지 않는다(0.25 CU는 1GB). 0.25 CU가 이 작업을 몇 초에 하는지는 재지 않았다. 공개 행사 전에 계산 크기를 정할 때 이 DB 시간을 Neon 시험 브랜치에서 다시 잰다. [Neon 계산 크기](https://neon.com/docs/manage/computes)
- **공유 조회.** `unstable_cache`는 Vercel Data Cache에 저장된다. 지역마다 하나라 `sin1`의 모든 인스턴스가 같은 값을 읽고, `revalidateTag`는 300ms 안에 모든 지역에 퍼진다. 팀의 재검증 호출은 Pro에서 초당 200번, 항목은 2MB까지다. 2026-10-30 뒤 새로 만든 팀은 Runtime Cache를 쓰고 기존 팀은 따로 옮겨진다(지역 캐시, 같은 API). 읽기는 8KB마다 과금된다. 참가자 코스 화면은 공유 조회를 1~3번(코스 정보 1, 제안이 있으면 촬영 지점 1~2) 읽고 참가자 첫 화면은 읽지 않는다. [Data Cache](https://vercel.com/docs/runtime-cache/data-cache) · [Runtime Cache](https://vercel.com/docs/runtime-cache)

### 방문자 첫 화면

서울 상공 첫 화면은 지도 빌드가 만든 HTML을 `/`에서 보낸다. 도시·전투·지도 주소 값이 있으면 지도 HTML을 보낸다. 전체 코스를 켠 시험 환경의 방문자 첫 화면은 아래 캐시를 쓴다. [첫 화면 배치](design/UI-CANON.md#서비스-화면)

지도 빌드는 원본 정적 파일을 결과 폴더에 복사한 뒤 압축 자료와 미리 세운 모형을 만든다. APFS처럼 파일 복제를 지원하는 볼륨에서는 수정 전까지 원본과 사본이 같은 저장 블록을 쓴다. [지도 빌드](game-map/vite.config.js)

**세션 쿠키가 없는 방문자가 웹 주소의 `/`를 열면 미리 만든 화면을 보낸다.** 2026-12-05 product가 요청했다. 방문자 첫 화면은 요청마다 약 3ms를 그렸고 300명이 한꺼번에 열면 마지막 응답까지 0.75~0.8초였다. [프록시](src/proxy.ts)가 요청에 배포 ID와 공유 카드의 언어를 표시로 붙이고 [`next.config.mjs`](next.config.mjs)가 표시된 요청을 `/visitor/<배포 ID>-<언어>`(`?lang`을 적었으면 끝에 `-q`)로 바꾼다. 화면은 배포와 언어마다 하나씩 만든다. 로컬 서버는 배포 ID 대신 시작할 때 만든 값을 쓰므로, 다시 띄운 서버가 앞서 다른 DB로 만든 화면을 보내지 않는다. [미리 만든 화면](src/app/visitor/)은 참가자 첫 화면과 같은 코드를 요청 없이 그린다.

- 조건 세 가지를 본다. Host가 웹 주소(`LOCATIONQUEST_WEB_ORIGIN`)와 같고, 세션 쿠키(`__Host-lq-session`, `lq_session`)가 없고, 홈이 읽는 쿼리(`signin`, `next`, `region`)가 없다. 하나라도 어긋나면 지금처럼 요청마다 그린다. 요청이 보낸 표시 헤더는 프록시가 지운다. `/visitor/…`를 직접 요청하면 404다.
- 첫 요청에서 만들고 30분 동안 같은 화면을 보낸다. 30분이 지난 뒤 첫 방문은 이전 화면을 받고, 그 요청이 화면을 다시 만든다. 다시 만들 때는 30분 공유 조회를 거치지 않고 DB를 읽는다.
- 운영 화면에서 코스를 바꾸면 `visitors` 표지를 비워 다음 요청이 새 화면을 만든다.
- 운영 명령으로 코스를 등록하거나 바꾸면 앱은 알지 못한다. 첫 화면은 만든 지 30분이 지난 뒤 첫 방문에서 다시 만들어지고, 그다음 방문부터 바뀐다. 다시 배포하면 새 배포의 첫 요청이 새로 만든다. 새 코스의 주소(`/runs/<ID>`)는 바로 열린다. 재생성 주기를 15초로 줄인 빌드에서 SQL로 코스를 멈추자 15초 뒤 첫 요청은 이전 화면(`STALE`), 그다음 요청은 코스가 빠진 화면이었다. 공유 조회를 거쳐 다시 만들게 한 빌드는 두 번 다시 만든 뒤에도 코스가 남았다.
- 오늘의 코스 표시는 화면을 만든 시각의 한국 날짜를 따른다. 자정 뒤 최대 30분 동안 전날 표시가 남을 수 있다.
- 미리 만든 화면에는 응답마다 다른 nonce를 넣을 수 없어 스크립트를 `'self' 'unsafe-inline'`으로 허용한다. 이 화면에는 요청에서 온 값이 들어가지 않는다. 나머지 정책은 참가자 화면과 같다. 세션이 있는 참가자 화면과 운영 화면은 응답마다 nonce를 쓴다. [응답 정책](OPERATOR-SECURITY-CANON.md#브라우저-bff와-응답)

2026-12-05 맥미니에서 잰 값이다. 운영 빌드(`next start` 한 프로세스), 일회용 DB, 실제 코스 17개다. 고치기 전과 뒤 빌드를 번갈아 두 번씩 띄우고, 한 번 띄울 때마다 하나씩 200번과 300명 동시를 세 번 쟀다. 부하 평균은 9.7~12.3이었다. 응답의 보이는 글자는 두 화면이 같았다. [측정 명령](verification/measure-visitor-home.mjs)

| 방문자 `/` | 요청마다 그리기 | 미리 만든 화면 |
| --- | --- | --- |
| 하나씩 200번 p50 | 3.0~3.7ms | 0.7~1.2ms |
| 300명 동시, 마지막 응답까지 | 747~800ms | 196~247ms |
| HTML | 66,872바이트 | 67,873바이트 |

프록시는 요청마다 실행한다. [Vercel ISR](https://vercel.com/docs/incremental-static-regeneration) Vercel에서의 값은 재지 않았다. 측정한 2026-12-05에는 운영 주소가 Vercel 로그인 뒤에 있었고, 2026-12-06부터 운영 도메인 `locationquest-self.vercel.app`은 로그인 없이 열린다([운영 도메인 공개 점검](#운영-도메인-공개-점검)).

## 새 계정으로 옮기기

**납품할 때 사용자가 새 Vercel·Neon 계정을 만들고 운영을 옮긴다(2026-12-05 사용자 계획). 아래 순서를 차례로 실행한다.** 이 순서는 웹이 Vercel에 있던 2026-12-06에 만들었다. 지금 웹·사진·지도는 Cloudflare에 있으므로 Blob, 환경 변수, `vercel deploy`, 도메인 단계는 옮기기 전에 [워커](#클라우드플레어-워커) 기준으로 고친다. 쓰기를 멈추는 동안 옮기는 것은 DB 행과 그 사이에 접수된 사진뿐이다. 스키마, 실행 권한, 사진 대부분, 새 프로젝트와 환경 변수는 서비스가 도는 동안 준비한다. 명령은 기준 폴더에서 실행한다.

비밀값은 실행하는 터미널의 환경 변수로만 넣고 파일·대화·로그에 남기지 않는다. 아래 `$OLD_OWNER`·`$NEW_OWNER`는 옛·새 Neon 프로젝트의 DB 소유자 **직접 연결**(호스트에 `-pooler` 없음)이다. 새 쪽은 1의 Neon 통합이 새 Vercel 프로젝트의 production 변수 `LQ_NEON_DATABASE_URL_UNPOOLED`에 넣는 값과 같다. `$OLD_BLOB`·`$NEW_BLOB`은 옛·새 Blob 저장소의 읽기·쓰기 토큰, `<폴더>`와 `<파일.dump>`는 저장소 밖의 경로다.

### 준비 (서비스는 그대로 돈다)

1. **새 Vercel 프로젝트와 Neon DB.** 새 계정에서 이 저장소로 Vercel 프로젝트를 만들고 Neon DB를 붙인다. 기준 폴더는 11까지 옛 프로젝트에 연결돼 있으므로, 새 프로젝트의 Storage 화면에서 Neon을 추가하거나 새 프로젝트에 연결한 다른 폴더에서 `vercel integration add neon`을 실행한다. 지역 `sin1`(AWS Asia Pacific Singapore), production 환경에만 연결, 변수 접두사 `LQ_NEON`. 지금 운영을 만든 방식과 같다([Vercel이 관리하는 Neon](#vercel이-관리하는-neon)). 통합이 새 Neon 프로젝트를 만들고 DB 소유자 연결을 production 변수 `LQ_NEON_*`으로 넣는다. 그 DB의 기본 역할이 DB 소유자다. 아직 배포하지 않는다.
   - Neon 콘솔에서 프로젝트를 따로 만들지 않는다. Vercel이 관리하는 통합은 설치할 때 새 Neon 프로젝트를 만들고, 기존 프로젝트를 잇는 방법은 문서에 없다. 기존 Neon 프로젝트를 잇는 Neon 관리형 통합은 `DATABASE_URL`·`DATABASE_URL_UNPOOLED`를 넣고 접두사 설정이 문서에 없어 웹 실행 역할의 `DATABASE_URL`과 겹친다. 두 통합은 한 Vercel 프로젝트에 함께 붙지 않는다. Neon의 프로젝트 이전도 Vercel이 관리하는 조직 안팎으로는 되지 않으므로 옛 DB는 8에서 행을 옮긴다. [Vercel 관리형 통합](https://neon.com/docs/guides/vercel-managed-integration) · [Neon 관리형 통합](https://neon.com/docs/guides/neon-managed-vercel-integration) · [통합 비교](https://neon.com/docs/guides/vercel-overview) (2026-12-06 확인)
2. **실행 역할 두 개.** 1의 Neon 프로젝트의 SQL 편집기에서 만든다. 콘솔이나 API로 만든 역할은 `neon_superuser` 권한을 받으므로 실행 역할로 쓰지 않는다. SQL로 만든 역할은 기본 권한만 받는다. [Neon 역할](https://neon.com/docs/manage/roles)
   ```sql
   CREATE ROLE lq_web_cf WITH LOGIN PASSWORD '<새로 만든 긴 무작위 값>';
   CREATE ROLE lq_inspector_cf WITH LOGIN PASSWORD '<다른 긴 무작위 값>';
   ```
3. **스키마와 실행 권한.** `DATABASE_URL=$NEW_OWNER node scripts/apply-migrations.mjs --apply lq_web_cf lq_inspector_cf 0`. 드리즐이 빈 DB에 모든 마이그레이션을 적용하고 같은 연결에서 `db/runtime-grants.sql`을 적용한다. 출력의 `적용 후`에서 두 역할의 읽기·쓰기 테이블 수와 실행 함수 수를 본다. 적용 명령은 최고관리자 `admin`을 비밀번호 없이 만든다(`최고관리자 admin을 비밀번호 없이 만들었습니다`). 이 계정은 8에서 옛 DB의 행으로 바뀐다. `DATABASE_URL=$NEW_OWNER node scripts/apply-migrations.mjs --check lq_web_cf lq_inspector_cf`의 `server`가 지금 운영과 같은 주 판본 18인지 본다. [운영 DB 마이그레이션](#운영-db-마이그레이션)
4. **Blob.** 1의 Vercel 프로젝트의 Storage에서 비공개 Blob 저장소를 싱가포르에 만들어 연결하면 `BLOB_READ_WRITE_TOKEN`이 환경 변수로 들어간다. 함수 지역(`sin1`)과 Vercel 빌드 명령은 [`vercel.json`](vercel.json)이 정한다. 예약 작업은 없다.
5. **환경 변수.** 아래 [표](#새-프로젝트의-환경-변수)의 값을 Production 환경에 넣는다.
6. **사진 미리 복사.** `DATABASE_URL=$OLD_OWNER BLOB_READ_WRITE_TOKEN=$OLD_BLOB node scripts/copy-evidence.mjs save <폴더>`. 접수한 사진은 바뀌지 않으므로 이때 대부분이 옮겨진다. 없는 파일만 복사하고 해시를 확인한다.

### 전환 (쓰기를 멈춘 뒤 도메인까지)

7. **옛 DB 쓰기 멈춤.** `DATABASE_URL=$OLD_OWNER node scripts/apply-migrations.mjs --freeze lq_web_cf lq_inspector_cf`. 두 실행 역할의 쓰기 권한과 함수 실행 권한을 거두고, 모든 테이블에 공유 잠금을 잡아 진행 중인 쓰기가 끝나기를 기다린다. 이때부터 옛 주소에서는 표를 바로 읽는 요청만 되고, 쓰기와 DB 함수를 거치는 요청(미션 제안·수락·사진 제출·심사 등)은 오류로 끝난다.
8. **DB 행 옮기기.**
   ```sh
   DATABASE_URL=$OLD_OWNER python3 scripts/backup-database.py <파일.dump>
   DATABASE_URL=$NEW_OWNER python3 scripts/backup-database.py --into <파일.dump>
   ```
   첫 명령은 지금처럼 백업을 만들고 일회용 DB에 복원해 대조한다. 두 번째 명령은 새 DB의 제약·인덱스·함수와 드리즐 기록이 백업과 같은지 먼저 확인한다. 같으면 외래 키를 잠시 내리고 모든 표를 비운 뒤 백업의 행과 시퀀스 값을 넣고 외래 키를 다시 검사해 올린다. 이 과정은 트랜잭션 하나다. 끝나면 모든 표의 행 수와 행 해시, 제약·인덱스·함수를 원본과 대조한다. 참가 기록(`program_participations`, `quest_issues`, `evidence_files`)이 있는 DB에는 넣지 않는다. 드리즐 기록은 3에서 새 DB가 쓴 것을 그대로 둔다. 운영자 계정도 옛 DB의 행으로 바뀐다. [옮긴 뒤 운영자 계정](#옮긴-뒤-운영자-계정)
9. **나머지 사진.** 7 이전에 접수돼 6에서 빠진 사진을 같은 폴더로 받고 새 저장소에 넣는다.
   ```sh
   DATABASE_URL=$OLD_OWNER BLOB_READ_WRITE_TOKEN=$OLD_BLOB node scripts/copy-evidence.mjs save <폴더>
   DATABASE_URL=$NEW_OWNER BLOB_READ_WRITE_TOKEN=$NEW_BLOB node scripts/copy-evidence.mjs restore <폴더>
   DATABASE_URL=$NEW_OWNER BLOB_READ_WRITE_TOKEN=$NEW_BLOB node scripts/copy-evidence.mjs restore <폴더>
   ```
   두 번째 `restore`가 `"copied":0`이고 `missing`·`changed`가 0이면 새 DB가 가리키는 원본과 미리보기가 모두 새 저장소에 있고 해시가 맞다.
10. **새 DB 확인.** `DATABASE_URL=$NEW_OWNER node scripts/apply-migrations.mjs --check lq_web_cf lq_inspector_cf`가 `확인: 판본 <N>, 드리즐 기록 <N>개, 남은 파일 0개`와 `db/runtime-grants.sql과 같음`을 보여야 한다.
11. **배포.** 기준 폴더를 새 프로젝트에 연결하고(`vercel link`, 연결 파일 `.vercel/`은 Git이 무시한다) `vercel deploy --prod`로 배포한다. 방문자 첫 화면은 배포마다 첫 요청이 만들고 30분 동안 쓰므로, 8 전에 새 배포의 첫 화면을 열면 빈 DB로 만든 화면이 30분 동안 나간다. 그래서 8 다음에 배포한다. 새 배포 주소에서 `LQ_LIVE_URL=<주소> python3 .agents/team/tools/live.py`로 `/api/health` 200, 첫 화면, 순위, 게임 지도를 본다. 팀 [릴리스 스크립트](.agents/team/release.sh)도 이 연결로 배포한다.
12. **도메인.** 직접 산 도메인이면 옛 계정의 Domains에서 **Move**로 새 계정의 팀에 옮기고, 새 프로젝트의 Settings → Domains에 추가한다. 옮겨도 DNS 기록은 그대로이고, 옛 프로젝트에 붙어 있던 도메인 설정은 옮겨지지 않는다. [Vercel 도메인 이전](https://vercel.com/docs/domains/working-with-domains/transfer-your-domain) `vercel.app` 주소는 프로젝트마다 다르다. 새 프로젝트를 만들면 주소가 바뀌므로 `LOCATIONQUEST_WEB_ORIGIN`, SNS 로그인의 콜백, Android App Links 선언을 새 주소로 바꾸고 배포한다. 주소가 바뀌면 브라우저의 세션 쿠키가 따라가지 않아, 닉네임을 등록하지 않은 익명 참가자는 기록을 이어 받지 못한다. 주소를 유지하려면 새 프로젝트 대신 옛 프로젝트를 새 계정으로 넘긴다. 이때 환경 변수와 도메인은 함께 넘어가고 Blob은 따로 넘긴다. [Vercel 프로젝트 이전](https://vercel.com/docs/projects/transferring-projects)
13. **운영 명령의 연결.** 11에서 기준 폴더를 새 프로젝트에 연결했으므로 `vercel env run -e production -- node scripts/apply-migrations.mjs --check lq_web_cf lq_inspector_cf`가 `연결: LQ_NEON_DATABASE_URL_UNPOOLED`, 10과 같은 판본, `db/runtime-grants.sql과 같음`을 보여야 한다. 릴리스 스크립트, 비밀번호 명령, 코스 등록이 이 연결을 쓴다. 1의 통합이 넣은 변수이므로 따로 붙이지 않는다. [Vercel이 관리하는 Neon](#vercel이-관리하는-neon)

### 옮긴 뒤 운영자 계정

- 8이 옛 DB의 운영자 계정·역할·비밀번호 해시와 기록을 그대로 옮긴다. 운영자는 같은 아이디·비밀번호로 로그인한다.
- 최고관리자 `admin`을 만드는 때와 첫 비밀번호는 [최고관리자 계정](OPERATOR-SECURITY-CANON.md#최고관리자-계정)을 따른다. 옮긴 뒤 비밀번호를 다시 정할 때는 `vercel env run -e production -- node scripts/set-operator-password.mjs admin`을 쓴다. 이 명령은 production 변수에 `LQ_NEON_DATABASE_URL_UNPOOLED`가 없으면 웹 역할 연결로 실행하지 않고 멈춘다.
- 055는 참가자 계정이 갖던 운영 역할을 운영자 계정으로 옮겼다. 닉네임이 없던 계정은 아이디가 `op-<계정 ID 앞 8자리>`이고 비밀번호가 없다. 2026-12-06 운영 DB에는 장소 관리·게시 역할을 가진 코스 등록 계정 `op-e0ec472a` 하나가 있다. 이 계정은 코스 등록 명령의 등록 계정으로 쓴다. 역할은 2026-12-16에 거뒀다([Vercel이 관리하는 Neon](#vercel이-관리하는-neon)). 로그인이 필요하면 같은 비밀번호 명령으로 비밀번호를 정한다. [코스 운영 등록](.agents/skills/register-locationquest-course/SKILL.md)

### 되돌리기

- **도메인을 옮기기 전, 8~10의 대조가 실패했을 때.** `DATABASE_URL=$OLD_OWNER node scripts/apply-migrations.mjs --apply lq_web_cf lq_inspector_cf <판본>`으로 옛 DB의 실행 권한을 다시 적용해 쓰기를 연다. 옛 주소를 그대로 쓴다. `--into`가 실패하면 그 트랜잭션이 되돌려져 새 DB가 비어 있으므로 원인을 고치고 8부터 다시 한다. 행을 넣은 뒤 대조가 어긋났으면 새 DB를 지우고 다시 만들어 3부터 한다.
- **새 주소로 연 뒤, 새 DB에 쓰기가 생기기 전.** 도메인을 옛 프로젝트로 되돌리고 위 명령으로 옛 DB를 연다.
- **새 DB에 쓰기가 생긴 뒤.** 새 DB를 7로 멈추고, 옛 계정에 만든 빈 DB에 3·8·9·10을 같은 방향으로 실행한 뒤 옛 프로젝트를 그 DB에 연결한다. 옛 DB에는 이미 행이 있어 `--into`가 거절한다.
- 옛 Neon 프로젝트, Blob 저장소, Vercel 프로젝트와 백업 파일은 새 운영을 확인할 때까지 지우지 않는다. 백업 파일의 보관 기간은 [로컬 사진 백업과 복원](#로컬-사진-백업과-복원)을 따른다.

### 새 프로젝트의 환경 변수

코드가 읽는 이름이다. 웹의 비밀값은 `wrangler secret`으로 워커에 넣는다([비밀값](#클라우드플레어-워커)). DB 소유자 연결만 Vercel production 변수에 있다.

| 이름 | 뜻 | 새 계정에서 |
| --- | --- | --- |
| `DATABASE_URL` | 웹 실행 역할 `lq_web_cf`의 풀 연결(호스트에 `-pooler`) | 새 값 |
| `LOCATIONQUEST_EVIDENCE_DATABASE_URL` | 사진 검사 역할 `lq_inspector_cf`의 풀 연결 | 새 값 |
| `BLOB_READ_WRITE_TOKEN` | 사진 저장소 | 새 Blob을 연결하면 Vercel이 넣는다 |
| `LOCATIONQUEST_WEB_ORIGIN` | 게임 주소(`https://…`, 끝에 `/` 없음). 익명 참가·닉네임 로그인·방문자 첫 화면이 쓴다 | 같은 도메인이면 같은 값 |
| `LOCATIONQUEST_OPERATOR_KEY` | 2026-12-06 전 인증 앱 비밀을 봉인한 키(무작위 32바이트, base64url). 지금은 읽는 코드가 없다 | 봉인한 행이 남아 있으므로 옛 값 그대로 둔다 |
| `LOCATIONQUEST_OFFER_KEY` | 미션 제안 서명(무작위 32바이트, base64url) | 옛 값을 쓰면 전환 전에 연 제안을 그대로 수락한다. 새 값이면 그 제안은 새 제안으로 바뀐다 |
| `LOCATIONQUEST_PROVIDER_NAME`, `LOCATIONQUEST_PROVIDER_ADDRESS`, `LOCATIONQUEST_PROVIDER_PHONE`, `LOCATIONQUEST_PROVIDER_EMAIL`, `LOCATIONQUEST_PRIVACY_OFFICER`, `LOCATIONQUEST_TERMS_DATE` | 사업자 정보. 여섯 개가 모두 있고 `LOCATIONQUEST_LEGAL_PAGES=on`이어야 처리방침, 위치 약관, 위치 동의가 열린다 | 같은 값 |
| `LOCATIONQUEST_MCP` | `on`이면 참가자·운영 MCP와 인가 서버를 연다. 없거나 다른 값이면 `/mcp`와 보호 리소스 문서가 404다. 운영은 2026-12-07부터 `on`이다. [운영 후보 검사](USER-LLM-CANON.md#운영-후보-검사) | 옛 프로젝트와 같은 값 |
| `ANTHROPIC_API_KEY` | 웹 채팅(`/chat`)의 Claude API 엔진. 없으면 엔진이 꺼지고 채팅은 빠른 단추만 쓴다. 2026-12-07 그때 운영이던 Vercel production에 넣었다. 2026-12-20 운영을 옮긴 클라우드플레어 워커의 [비밀값 목록](#클라우드플레어-워커)에는 이 키가 없다. 채팅은 게임과 함께 멈춰 있고 멈춘 동안 [채팅 API는 404](WEB-ARCHITECTURE-CANON.md#게임을-멈춘-동안의-api)다. 다시 열 때 워커의 비밀값으로 넣는다. 키의 현재 자리는 이 줄에만 적는다. [웹 안 채팅](USER-LLM-CANON.md#웹-안-채팅) | 같은 키 또는 새 키 |
| `ANTHROPIC_WORKSPACE_ID` | 워크스페이스에 묶이지 않은 키가 쓸 워크스페이스. 넣지 않으면 엔진이 같은 키로 워크스페이스 목록을 읽어 기본 워크스페이스를 쓴다. 운영에는 넣지 않았다 | 넣지 않아도 된다 |
| `LOCATIONQUEST_OIDC_ISSUER`, `LOCATIONQUEST_OIDC_CLIENT_ID`, `LOCATIONQUEST_OIDC_CLIENT_SECRET`, `LOCATIONQUEST_OIDC_COOKIE_KEY` | 참가자 SNS 로그인. 등록한 경우만. 콜백은 게임 주소의 `/api/session/callback`. 2026-12-06부터 운영자는 SNS로 로그인하지 않아 `LOCATIONQUEST_OPERATOR_OIDC_ACR`를 읽지 않는다. | 주소가 바뀌면 인가 서버의 콜백도 바꾼다 |

넣지 않는 것: `LQ_NEON_*`(1의 Neon 통합이 넣는다), `LOCATIONQUEST_LOCAL_*`와 `LOCATIONQUEST_MCP_ORIGIN`·`LOCATIONQUEST_MCP_QA_BEARER`(로컬 시험 전용). 2026-12-06에 쓰지 않게 된 GitHub 비밀값 `NEON_OWNER_DATABASE_URL`은 새 계정에 만들지 않는다. [이전 경로](records/INFRA-RECORD-20261207.md#이전-경로-2026-12-06까지)

### 연습

[연습 검사](verification/check_account_move.py)가 위 3·6~10의 명령을 그대로 실행한다. 원본은 로컬 PostgreSQL 16.13 하나와 사진 폴더, 대상은 빈 PostgreSQL 하나와 빈 폴더다. 행·제약·인덱스·함수, 두 실행 역할의 테이블·열·함수 권한과 역할 설정, 드리즐 기록, 시퀀스, 옮긴 사진 파일의 SHA-256을 비교하고, 옛 DB의 권한을 되돌린 뒤 멈추기 전과 같은지 본다. 쓰기를 멈춘 옛 DB에서 웹 역할의 읽기는 되고 쓰기는 `permission denied`였다.

| 원본 | 쓰기를 멈춘 시간 | 단계별(초) |
| --- | --- | --- |
| 참가자 300명이 앱으로 참가·수락·사진 제출·건너뛰기를 한 DB 14MB, 미션 600건, 사진 300장과 미리보기 300장 | 2.5초 | 새 DB 스키마 0.3, 사진 미리 복사 0.3, 쓰기 멈춤 0.2, DB 백업(복원 대조 포함) 1.4, 새 DB에 넣기 0.3, 나머지 사진 0.1, 새 저장소에 사진 0.4 |

2026-12-05 맥미니에서 `python3 verification/check_account_move.py 300`으로 쟀다. 로컬 디스크끼리의 값이다. Neon과 Blob은 연결마다 네트워크 왕복이 더해지므로 실제 멈춤 시간은 옛 DB에서 백업을 한 번 떠서 재고 정한다. [전체 시험](verification/check-web.py)도 시험이 끝난 DB와 사진 폴더로 같은 연습을 돈다.

### 고정 이름과 바꿀 곳

| 위치 | 고정된 것 | 옮길 때 |
| --- | --- | --- |
| 이 문서의 [현재 운영 후보](#현재-운영-후보), [후속 기록](AUDIT-FOLLOWUP.md)의 2026-12-04 운영 기록 | Vercel 프로젝트 이름 `locationquest`, Neon 조직 이름 `LocationQuest` | 현재 표만 새 이름으로 고친다. 날짜가 있는 기록은 그대로 둔다 |
| [릴리스 스크립트](.agents/team/release.sh)의 `vercel deploy --prod` | 기준 폴더의 `.vercel/` 연결(팀과 프로젝트) | 11의 `vercel link`. 팀이 여럿이면 `--scope <팀>`을 붙인다. [Vercel CLI 연결](https://vercel.com/docs/cli/project-linking) |
| [릴리스 스크립트](.agents/team/release.sh) · [소유자 연결](scripts/owner-connection.mjs) | 변수 이름 `LQ_NEON_DATABASE_URL_UNPOOLED`, 실행 역할 `lq_web_cf`·`lq_inspector_cf` | 새 통합도 접두사 `LQ_NEON`으로 만들면 그대로 |
| [`vercel.json`](vercel.json) | 함수 지역 `sin1` | 새 Neon도 싱가포르면 그대로 |
| [Android 빌드](android/app/build.gradle) | productFlavor별 주소 `https://atlas.sass.studio` · `https://breach.sass.studio` | 도메인을 옮기면 `atlas`·`breach` flavor의 주소를 각자 고친다(`locationQuestOrigin` 속성은 두 flavor를 모두 덮어쓴다). [Android App Links](ANDROID-DELIVERY-CANON.md) |

운영 주소 `locationquest.rainmaker8492.workers.dev`는 시연·운영 안내 문서([시연 순서](DEMO-SCRIPT.md), [운영자 안내](OPERATOR-GUIDE.md))와 이 문서에 적는다. 옛 주소 `locationquest-self.vercel.app`은 새 주소로 넘기기만 한다. 계정을 옮기면 그 문서들의 주소를 새 도메인으로 고친다. Neon 프로젝트·브랜치 ID, Vercel 프로젝트·팀 ID, Blob 저장소 ID와 배포마다 붙는 주소는 코드·스크립트·문서에 두지 않는다. SQL 편집기 주소(`LQ_NEON_EDITOR`)와 운영 주소(`LQ_LIVE_URL`)는 도구가 환경 변수로 받는다.

## 3. GCP 이전 판단

가입자 수만으로 이전 시점을 정하지 않는다. **운영 측정값과 실제 불편을 기준으로 병목이 있는 부분부터 검토한다.** 출시 전에 배정·제출의 응답시간과 실패율, 심사 대기 시간, 복구 목표, 월 운영비 한도를 정한다. 숫자는 로컬 부하 시험과 첫 운영 측정으로 보정한다.

| 반복되는 문제 | 측정과 결정 |
| --- | --- |
| 발급·제출 지연과 오류 | 보통 시간대와 행사 피크에서 p95 응답, DB 연결 대기, 함수 실행 시간과 오류를 비교한다. 쿼리·인덱스·연결 풀·리전을 조정한 뒤에도 기준을 넘으면 웹/API와 DB의 배치·용량을 검토한다. |
| 사진 처리·데이터 수집 적체 | 오래된 미처리 작업의 나이, 재시도 횟수, 처리율을 추적한다. Vercel 요청 실행·예약 제약이 병목이면 이미지·수집 작업을 Cloud Run Jobs에 먼저 분리할 수 있다. 이전 기간에는 작업 소비자를 하나만 활성화한다. |
| 운영비·복구·접근 관리 | 요청당 함수·DB·파일 비용, 저장·전송량과 인력 비용, 백업 복원 시간과 데이터 손실 허용 범위를 비교한다. GCP에서 같은 트래픽과 복구 요건을 시험하고 이전 비용까지 합산한다. |

GCP에서는 Cloud Run과 Cloud SQL·저장소를 가까운 리전에 배치한다. Cloud Run의 인스턴스 수와 인스턴스당 DB 풀 크기를 함께 제한한다. 비공개 Cloud Storage는 짧게 유효한 업로드 권한을 발급하고 서비스 계정 권한을 작업별로 나눈다. Cloud SQL 백업·시점 복구와 객체 보관 정책을 별도로 구성하고 복원 훈련으로 확인한다. [Cloud Run의 Cloud SQL 연결](https://docs.cloud.google.com/sql/docs/postgres/connect-run) · [Cloud Run 예약 작업](https://docs.cloud.google.com/run/docs/execute/jobs-on-schedule) · [Cloud Storage 서명 URL](https://docs.cloud.google.com/storage/docs/access-control/signed-urls) · [Cloud SQL 시점 복구](https://docs.cloud.google.com/sql/docs/postgres/backup-recovery/pitr)

## 4. Neon과 사진을 GCP로 옮기는 절차

**첫 이전 경로는 쓰기 중단 시간을 잡고 `pg_dump`와 `pg_restore`를 쓰는 방식이다.** 예상 중단 시간은 복제본으로 실측한다. 허용 시간을 넘기면 지속 복제를 별도로 검증한다. Google의 지속 이전 출처 목록은 Neon을 명시하지 않는다. Neon 권한·복제 방식과 Google 측 지원 여부, 확장·네트워크를 확인하고, 시험 이전을 통과한 경로만 선택한다. [Cloud SQL 논리 내보내기·가져오기](https://docs.cloud.google.com/sql/docs/postgres/import-export/import-export-dmp) · [Google 지속 이전의 지원 출처](https://docs.cloud.google.com/database-migration/docs/postgres/configure-source-database)

1. **목록과 복원 연습.** 앱 이미지, 마이그레이션 버전, 테이블·제약·시퀀스·확장, 역할·접근 정책, 인증 연결, 저장 객체·해시, 작업·보상 미처리 건을 기록한다. Neon 직접 연결로 합의한 데이터의 논리 덤프를 뜬다. 대상에 역할·확장을 준비하고 격리된 Cloud SQL에 복원한다. `pg_dump`는 한 DB의 덤프다. 클러스터 역할·접근 권한과 저장소 정책은 대상에서 재구성한다. [PostgreSQL pg_dump](https://www.postgresql.org/docs/16/app-pgdump.html)
2. **파일 사전 복사.** 보관 중인 증빙을 비공개 Cloud Storage에 복사하고 논리 키, 원본 해시, 크기와 삭제 기한을 대조한다. 삭제한 파일이 복원되지 않고 비공개 파일에 지정한 계정만 접근하는지 검사한다. 서명 URL은 다시 발급한다.
3. **최종 전환.** 행사 사이에 발급·촬영 세션·제출·심사·수령과 예약 작업의 쓰기를 멈춘다. 진행 중 촬영·업로드는 정해진 안내에 따라 마치거나 정리한다. 최종 DB 덤프와 파일 델타를 복사해 복원한다. 대상에서 발급·제출·심사·보상 수, 상태별 합계, 최근 발급과 파일 해시, 참조 관계·제약·시퀀스와 미처리 작업을 대조한다.
4. **제한 검증 후 재개.** Cloud Run을 격리된 경로에서 확인한다. 테스트 계정으로 인증, 기존 발급·사진 조회, 권한, 중복·마감, 다음 발급, 증빙 제출과 수령을 검사한다. 같은 서비스 주소의 라우팅과 인증 리디렉션을 전환한다. 운영 쓰기와 작업 실행을 한 환경에서 재개하고 연결·오류·대기열을 관찰한다.
5. **되돌릴 조건.** 대상에서 운영 쓰기 재개 전 대조가 실패하면 기존 DB·사진에 연결한 앱과 작업을 다시 연다. 대상에서 새 제출·보상 같은 운영 쓰기가 생긴 뒤에는 먼저 쓰기를 멈추고 누락될 변경을 대조한다. 역이전하거나 GCP에서 복구하는 경로를 확인한 뒤 서비스를 연다. 이전의 원본과 덤프는 정해진 보관 기간 동안 접근을 제한해 남긴다.

## 5. 확인 범위

기존 [로컬 DB 동시성 검사](evidence/quest-concurrency-probe-20261202.json)는 합성 데이터로 중복 발급, 열린 발급 한 건, 다른 참가자의 동일 코스 재현, 동시 보상 수령 등을 확인했다. 2026-12-02에 같은 검사 7건을 다시 실행해 통과했다. PostgreSQL 16.13의 별도 임시 클러스터에서 합성 발급 2건과 수령 1건을 `pg_dump -Fc`와 `pg_restore --no-owner --no-acl`로 빈 DB에 복원했다. 두 레코드의 중복 삽입이 차단됐고, 수령의 외래 키가 작동했다. 다음 발급 ID는 중복 시도 두 번의 시퀀스 소비를 반영해 5로 생성됐다. 검사 DB와 임시 덤프를 정리했다.

실제 Next.js 운영 빌드와 발급·사진 접수·심사·시험 보상은 맥미니의 격리 DB에서 검증했다. Vercel·Neon 운영 연결, 관리형 사진 저장소와 Cloud SQL 복원은 운영 후보에서 검증한다. [로컬 검증 기록](AUDIT-FOLLOWUP.md)
