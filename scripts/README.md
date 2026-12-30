# 운영 명령

[안내](../CANONICAL.md#문서-등급) · [LocationQuest PRD LQ-06](../PRD.md#첫-시험-범위) · 정본: [인프라·마이그레이션](../INFRASTRUCTURE-MIGRATION-CANON.md#현재-운영-후보)

DB 소유자 연결로 실행하는 명령이다. 운영 DB에는 조정자의 맥에서 `vercel env run -e production -- node scripts/<명령>`으로 실행하고, [소유자 연결](owner-connection.mjs)이 Neon 통합의 `LQ_NEON_DATABASE_URL_UNPOOLED`를 먼저 쓴다. 웹 요청과 타이머는 이 명령을 부르지 않는다.

| 명령 | 하는 일 | 담당 정본 |
| --- | --- | --- |
| [`apply-migrations.mjs`](apply-migrations.mjs) | 남은 마이그레이션을 시험 실행하고 되돌려 파일마다 바꾼 행 수를 출력한 뒤 드리즐로 적용하고 같은 연결에서 실행 권한 적용(`npm run db:migrate`), 그 뒤 최고관리자 `admin`이 없으면 비밀번호 없이 넣기. 드리즐 기록 없이 복원한 DB에 기준선 쓰기(`--write-baseline`). 이전 경로의 SQL 편집기용 단계별 SQL과 드리즐 기준선 SQL 출력 | [운영 DB 마이그레이션](../INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션) · [운영 DB 변경 스킬](../.agents/skills/apply-locationquest-migration/SKILL.md) |
| [`owner-connection.mjs`](owner-connection.mjs) | 운영 명령의 소유자 연결 선택(`vercel env run` 아래에서는 `LQ_NEON_DATABASE_URL_UNPOOLED`만, 없으면 웹 역할 연결로 실행하지 않음)과 Vercel 빌드·함수에서의 실행 거절 | [Vercel이 관리하는 Neon](../INFRASTRUCTURE-MIGRATION-CANON.md#vercel이-관리하는-neon) |
| [`set-operator-password.mjs`](set-operator-password.mjs) | 운영자 계정의 비밀번호를 숨김 입력으로 두 번 받아 해시만 저장하고 그 계정의 운영 로그인을 닫는다(`npm run admin:password -- <아이디>`). 사용자가 자기 맥에서 `vercel env run -e production -- node scripts/set-operator-password.mjs admin`으로 실행한다. 시험은 `--stdin` | [최고관리자 계정](../OPERATOR-SECURITY-CANON.md#최고관리자-계정) |
| [`new-migration.mjs`](new-migration.mjs) | 다음 번호의 마이그레이션 파일과 드리즐 저널 항목 만들기(`npm run db:new -- <이름>`) | [새 마이그레이션 작성](../INFRASTRUCTURE-MIGRATION-CANON.md#새-마이그레이션-작성) |
| [`register-area-course.mjs`](register-area-course.mjs) | `db/places`의 장소와 코스를 미리 보기·등록(직접 연결), 이전 경로의 SQL 편집기용 출력. `"course": null` 파일은 장소만 등록 | [여러 지역 한 번에 등록](../QUEST-COURSE-CANON.md#여러-지역-한-번에-등록) |
| [`publish-quest-course.mjs`](publish-quest-course.mjs) | 검수한 코스 입력 하나를 미리 보기 해시로 등록 | [입력과 등록](../QUEST-COURSE-CANON.md#입력과-등록) |
| [`inspect-quest-inventory.mjs`](inspect-quest-inventory.mjs) | 지역의 지물·공개 장소·발급 가능한 미션 수를 읽기만 해서 보고 | [지역별 미션 수량과 소진](../QUEST-SYSTEM-CANON.md#지역별-미션-수량과-소진) |
| [`process-evidence-jobs.mjs`](process-evidence-jobs.mjs) | 사진 검사 역할로 대기 중인 사진 검사 | [저장 데이터와 상태 전이](../TIMED-QUEST-EVIDENCE-CANON.md#3-저장-데이터와-상태-전이) |
| [`backup-database.py`](backup-database.py) · [`copy-evidence.mjs`](copy-evidence.mjs) · [`check-evidence-integrity.mjs`](check-evidence-integrity.mjs) | DB 백업(`public`과 드리즐 기록)·복원 대조, 빈 새 DB로 복원(`--restore`), 참가자 사진과 현장 확인 사진의 백업·복원, 복원한 사진의 해시 대조 | [로컬 사진 백업과 복원](../INFRASTRUCTURE-MIGRATION-CANON.md#로컬-사진-백업과-복원) |
| [`check-mcp-deployment.mjs`](check-mcp-deployment.mjs) | MCP를 켠 배포의 참가자·운영 리소스와 인가 서버 검사, 시험 토큰이 있으면 참가자 도구와 진행 중 미션 읽기 | [운영 후보 검사](../USER-LLM-CANON.md#운영-후보-검사) |
| [`build-seoul-places.py`](build-seoul-places.py) | 서울 지도 구역마다 두 원천이 일치하는 장소와 정류장만 담은 등록 파일 `db/places/seoul/<구역>.json` 만들기(2026-12-26 33구역 8,926곳). 구역이 가질 장소는 [구역별 후보](../src/features/manage-sources/seoul/zone_candidates.py)가 정한다 | [여러 지역 한 번에 등록](../QUEST-COURSE-CANON.md#여러-지역-한-번에-등록) |
| [`clean-builds.mjs`](clean-builds.mjs) · [`clean-builds/`](clean-builds/README.md) | 모든 작업 사본에서 앞선 치트·테스트·정식 빌드를 지우고 종류마다 최신 정상판 하나 남기기(`npm run clean:builds`, 지우려면 `-- --apply`). DB에 연결하지 않는다 | [빌드 정리](../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리) |
| [`upload-map-store.mjs`](upload-map-store.mjs) | `npm run build:map` 뒤 `map-store.json`의 도시 지도 파일을 Cloudflare R2 버킷에 같은 경로로 올리기(해시 이름이 이미 있으면 건너뜀, `.gz`는 gzip 인코딩, 올린 뒤 공개 주소에서 크기 확인, `--dry-run`). 릴리스 스크립트가 조정자 맥의 Wrangler OAuth 로그인으로 올린다. 동시 작업 수는 1~8개다. 비대화식 실행에서 로그인 정보를 읽지 못한 파일은 같은 설정으로 한 번 더 올린다. 4xx 응답은 다시 시도하지 않는다. 조각 목록이나 조각 파일이 없거나 확인한 수가 다르면 판본을 넘기지 않는다 | [Cloudflare R2 지도 저장소](../INFRASTRUCTURE-MIGRATION-CANON.md#cloudflare-r2-지도-저장소) |
| [`demo-data.mjs`](demo-data.mjs) | 시연 기록 넣기와 지우기 | [운영 DB 마이그레이션](../INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션) · 안내: [시연 순서](../DEMO-SCRIPT.md#시연-기록-넣기와-지우기) |
| [`argos-copy-defaults.mjs`](argos-copy-defaults.mjs) | 운영 화면이 보는 저장소 문구(`src/shared/argos-copy`)를 네 언어 판과 규칙에서 다시 만들기. DB를 읽지 않는다 | [아르고스 문구](../OPERATOR-SECURITY-CANON.md#아르고스-문구) |
| [`seoul-tour-list.mjs`](seoul-tour-list.mjs) | 운영 화면의 관광코스 목록 `src/shared/seoul-tours/tours.json`을 지도의 코스 목록에서 만들기. DB를 읽지 않는다 | [서울 관광코스](../QUEST-COURSE-CANON.md#서울-관광코스) |
| [`pack-deploy.mjs`](pack-deploy.mjs) | [워커 빌드](../cloudflare/build.mjs)가 광주 지도 자료의 배포용 사본을 정리할 때 쓰는 함수 | [클라우드플레어 워커](../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커) |
| [`app-icon/build.mjs`](app-icon/build.mjs) | 앱 아이콘 모두 만들기 | [앱 아이콘](../design/UI-CANON.md#앱-아이콘) |
| [`app-name.mjs`](app-name.mjs) | 스토어와 앱의 이름, 번들 ID | [앱 이름](../AGENTS.md#앱-이름) |
| [`prepare-android-app-links.mjs`](prepare-android-app-links.mjs) | APK 서명과 웹의 App Links 선언 대조 | [서명과 도메인 대조](../ANDROID-DELIVERY-CANON.md#서명과-도메인-대조) |
| [`reset-operator-authenticator.mjs`](reset-operator-authenticator.mjs) | 혼자인 최고관리자처럼 CMS에서 해제할 사람이 없을 때 그 아이디의 인증 앱 등록을 지우고 운영 로그인을 닫는다. 기록에 DB 소유자로 남는다. 사용자가 자기 맥에서 `vercel env run -e production -- node scripts/reset-operator-authenticator.mjs admin`으로 실행한다 | [최고관리자 계정](../OPERATOR-SECURITY-CANON.md#최고관리자-계정) |
| [`districts-cloudrun/`](districts-cloudrun/README.md) | 서울 리전(`asia-northeast3`) Cloud Run Job으로 서울 자치구 소식 수집·번역·게시를 실행하기 위한 컨테이너, 진입점과 배포 명령 | [자치구 소식 받기](../SOURCE-PIPELINE-CANON.md#자치구-소식-받기) |
