# LocationQuest 문서 관계도

[PRD](PRD.md)는 LocationQuest의 최상위 기획 정본이다. 모든 LocationQuest 문서는 PRD를 직접 참조한다. 변경 순서는 [PRD의 문서 권한과 변경 순서](PRD.md#문서-권한과-변경-순서)를 따른다.

```mermaid
flowchart TD
  PRD["PRD · 제품 요구·범위·통과 조건"]
  Policy["작업 규칙 · AGENTS · 브랜치 · 루비얀카"]
  Spec["분야별 하위 정본 · 규칙"]
  Skill["스킬 · 반복 작업의 순서"]
  Code["코드·마이그레이션·에셋 · 진입 파일의 정본 링크"]
  Check["검사 · check:docs와 실행 시험"]
  Proof["실행 기록·판정·SaaS 전달 자료"]
  Research["고객 발언·원문·연구"]
  PRD --> Policy
  PRD --> Spec
  Spec --> Skill
  Policy --> Code
  Spec --> Code
  Skill --> Code
  Code --> Check
  Check --> Proof
  Research -. 근거 .-> PRD
  Research -. 근거 .-> Spec
```

정본에는 규칙을, 스킬에는 순서를 둔다. 같은 사실은 담당 정본 한 곳에 쓰고 다른 문서는 링크로 가리킨다.

## PRD 요구별 정본·코드·검사

| PRD 요구 | 담당 정본 | 소비 코드 | 검사 |
| --- | --- | --- | --- |
| LQ-01 장소 등록과 공개 | [장소 데이터](PLACE-DATA-CANON.md) | [장소 관리](src/features/manage-places/) · [장소 제보 API](src/app/api/place-submissions/) · [공개 트랜잭션](db/migrations/005_place_publication.sql) | [장소 HTTP](verification/check_place_api.py) |
| LQ-02 제안·수락·중복 | [퀘스트 발급](QUEST-SYSTEM-CANON.md) | [미션 시작](src/features/start-quest/) · [퀘스트 도메인](src/entities/quest/) · [제안과 수락 함수](db/migrations/009_quest_offers.sql) · [놓친 미션 다시 받기](db/migrations/027_second_chance.sql) | [PostgreSQL](verification/check-postgres.py) · [다시 받기](verification/check_second_chance.py) · [먼 곳에서 수락](verification/check-far-offer.mjs) · [운영 서명 제안](verification/check_hosted_offer.py) · [마감 오류 차단](verification/test-git-workflow.py) |
| LQ-02 미션 수량 | [지역별 미션 수량과 소진](QUEST-SYSTEM-CANON.md#지역별-미션-수량과-소진) | [수량 보고](scripts/inspect-quest-inventory.mjs) · [수량 함수](db/migrations/013_quest_inventory.sql) | [로컬 HTTP](verification/check-web.py) |
| LQ-02 코스 작성과 등록 | [코스 작성](QUEST-COURSE-CANON.md) | [코스 자료](db/places/) · [지역 코스 등록](scripts/register-area-course.mjs) · [검수 코스 등록](scripts/publish-quest-course.mjs) · [코스 저장](src/entities/quest/server/course/repository.mjs) · [코스 다시 열기](src/features/manage-quests/server/editions.ts) · [장소 출처 주소](db/migrations/033_place_source_urls.sql) | [지역 코스](verification/check_area_course.py) · [다시 열기](verification/check_course_edition.py) |
| LQ-02 참가자 AI · LQ-07 운영 MCP | [참가자 AI](USER-LLM-CANON.md) · [운영 MCP](USER-LLM-CANON.md#운영-mcp) · [AI 사용 기록](USER-LLM-CANON.md#ai-사용-기록) | [MCP 기능](src/features/quest-mcp/) · [AI 사용 기록 조회](src/features/operator-ai-usage/) · [MCP 경로](src/app/mcp/) · [연결 화면](src/app/account/connect/page.tsx) · [연결 안내](src/app/account/ai/page.tsx) · [코스 사실](src/entities/quest/course-facts.ts) · [운영 초안](src/entities/quest/server/course/mcp-draft.ts) | [MCP 시험](verification/check_mcp_lab.py) · [운영 MCP 시험](verification/check_mcp_operator.py) · [검토 항목 시험](verification/check_mcp_review.py) · [메타데이터 문서 시험](verification/check-client-metadata.mjs) · [연결 화면 시험](verification/check_ai_connect_screen.py) · [연결 안내 시험](verification/check_ai_guide.py) · [운영 후보](scripts/check-mcp-deployment.mjs) |
| LQ-03 시간 제한과 사진 | [시간 제한·사진 접수](TIMED-QUEST-EVIDENCE-CANON.md) · [위치·사진의 판정](QUEST-SYSTEM-CANON.md#4-사진위치마감-판정) | [사진 제출](src/features/submit-evidence/) · [사진 검사](src/features/inspect-evidence/) · [사진 지우기](src/features/remove-photos/) · [증빙 도메인](src/entities/evidence/) · [촬영·접수](db/migrations/003_evidence_receipts.sql) · [자동 승인 보류](db/migrations/026_photo_holds.sql) · [제한 시간 없는 미션](db/migrations/034_untimed_missions.sql) · [장소 건너뛰기](src/features/skip-place/) · [건너뛰기 함수](db/migrations/035_skip_places.sql) · [사진 검사 실행기](scripts/process-evidence-jobs.mjs) | [사진 검사](verification/check_evidence_review.py) · [위치 승인](verification/check_location_approval.py) · [자동 승인 보류](verification/check_photo_holds.py) · [참가자 사진](verification/check_participant_evidence.py) · [사진 파일](verification/check-evidence-image.mjs) · [검사기 복구](verification/check_worker_recovery.py) · [제한 시간 없는 코스](verification/check_untimed_course.py) · [장소 건너뛰기](verification/check_skip_place.py) · [위치 조작 시험](verification/probe-spoofing.mjs) · [위치 조작 방어 검토](research/SPOOFING-DEFENSE-REVIEW.md) |
| LQ-04 심사와 점수 | [퀘스트·보상](QUEST-SYSTEM-CANON.md#접수와-판정) · [심사 상태](TIMED-QUEST-EVIDENCE-CANON.md#작업-임대와-시험-보상) | [심사](src/features/review-evidence/) · [점수 받기](src/features/claim-reward/) · [심사·보상 함수](db/migrations/006_committed_quest_replays.sql) · [판정 바꾸기](db/migrations/028_changed_reviews_and_photo_removal.sql) | [판정 바꾸기·사진 지우기](verification/check_changed_records.py) · [HTTP·브라우저](verification/check-web.py) |
| LQ-05 웹 구조 | [웹 구조](WEB-ARCHITECTURE-CANON.md) · [방문자 첫 화면](INFRASTRUCTURE-MIGRATION-CANON.md#방문자-첫-화면) | [Next.js 진입점](src/app/) · [HTTP 공통](src/shared/http/) · [서버 공통](src/shared/server/) · [응답 정책과 방문자 첫 화면](src/proxy.ts) · [미리 만든 방문자 첫 화면](src/app/visitor/) | [의존성](verification/check-fsd.mjs) · [참가자 화면 흐름](verification/check_journey.py) · [방문자 조회](verification/check_visitor_reads.py) · [방문자 첫 화면 측정](verification/measure-visitor-home.mjs) · [세션 없는 API](verification/check_access.py) |
| LQ-05 화면·글자·버튼 | [시각 디자인](VISUAL-DESIGN-CANON.md) · [UI](design/UI-CANON.md) · [색](design/COLOR-TONE-CANON.md) | [공통 UI](src/shared/ui/) · [화면 스타일](src/app/styles.css) | [브라우저](verification/check-browser.mjs) · [누름](verification/check-taps.mjs) · [접근성](verification/check-a11y.mjs) · [디자인 검토](design-review/index.html) |
| LQ-05 소리와 진동 | [소리와 진동](design/UI-CANON.md#소리와-진동) | [게임 소리](src/shared/ui/sound.ts) · [지도 배경 소리](game-map/src/sound/) | [소리 렌더](verification/check-sound.mjs) · [순간별 소리](verification/check-sound-moments.mjs) |
| LQ-05 지형 자료와 구역 | [지형 데이터와 렌더러 인계](design/TERRAIN-DATA-CANON.md) | [구역 목록](game-map/geodata/regions.json) · [수집과 장면 생성](game-map/tools/geography/) · [장면 인계](game-map/src/mapped/) · [구역별 인계본](game-map/public/data/) · [구역 열기](game-map/README.md#구역) | [인계 검사](verification/check-map-data.mjs) · [지물 점검](verification/audit-map-features.mjs) · [구역 크기](game-map/src/regions.test.js) · [지도 시험](game-map/src/mapped.test.js) |
| LQ-05 3D 지도 | [그래픽 렌더링](design/GRAPHICS-RENDERING-CANON.md) · [렌더링 전략](design/RENDERING-STRATEGY-CANON.md) · [광원·효과](design/LIGHTING-EFFECTS-CANON.md) · [에셋](design/ASSET-BUILD-CANON.md) · [리깅](design/RIGGING-CANON.md) · [Three.js 제작·검수](THREEJS-ART-PRODUCTION-CANON.md) | [지도 진입](game-map/src/main.js) · [3D 장면](game-map/src/world-real/) · [제작 도구](game-map/tools/) · [제작 실험 장면](game-map/src/illustration/) · [그래픽 작업 스킬](.agents/skills/render-locationquest-environments/SKILL.md) | [지도 브라우저](verification/check-map-browser.mjs) · [지도 번들](verification/check_map_bundle.py) · [광원](game-map/src/lighting.test.js) · [원본과 계측](research/RENDERING-LIGHT-AND-FX-20261203.md) |
| LQ-05 2D 지도와 촬영 지점 | [2D 지도와 핀](design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀) · [촬영 지점의 모습](design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습) | [2D 장면](game-map/src/pixel-real/) · [촬영 지점 목록](game-map/src/mapped/shots.json) · [목록 생성](game-map/tools/shots.mjs) · [장소 그림](public/places/) | [2D 타일](game-map/src/pixel-tiles.test.js) · [촬영 지점](game-map/src/shot.test.js) · [찍을 물건](game-map/src/subjects.test.js) |
| LQ-06 로컬 검증과 운영 | [인프라·마이그레이션](INFRASTRUCTURE-MIGRATION-CANON.md) · [로컬 실행 환경 ADR](ADR-001-MACOS-NATIVE.md) | [마이그레이션](db/migrations/) · [드리즐 설정](drizzle.config.ts) · [소유자 연결](scripts/owner-connection.mjs) · [소유자 변수 지우기](src/instrumentation.ts) · [실행 권한](db/runtime-grants.sql) · [운영 명령](scripts/) · [상태 점검 API](src/app/api/health/) · [운영 DB 변경 스킬](.agents/skills/apply-locationquest-migration/SKILL.md) · [응답 헤더](next.config.mjs) · [릴리스 크기 상한](.agents/team/release.sh) | [로컬 웹](verification/check-web.py) · [DB 연결 끊김과 SQL 출력](verification/check_service_health.py) · [드리즐·기준선·SQL 편집기](verification/check_migration_tool.py) · [소유자 연결 변수](verification/check-owner-variables.mjs) · [백업](verification/check_backup.py) · [사진 복원](verification/check_evidence_snapshot.py) · [규모](verification/measure-scale.py) · [동시 접속](verification/measure-api-load.mjs) · [지도 크기 추정](verification/measure-map-size.mjs) · [DB 크기 전망](verification/measure-db-growth.mjs) · [팀 배포 스크립트](verification/check_team_release.py) · [실행 폴더·보관 상한·검사 브라우저](verification/check_team_artifacts.py) |
| LQ-06 익명 계정과 로그인 | [익명 계정](WEB-ARCHITECTURE-CANON.md#익명-계정) · [참가자 로그인](WEB-ARCHITECTURE-CANON.md#운영-후보의-참가자-로그인) | [익명 계정](src/features/anonymous-account/) · [계정 도메인](src/entities/account/) · [웹 세션](src/shared/server/web-session/) · [세션 API](src/app/api/session/) | [익명 계정](verification/check_anonymous_accounts.py) · [OIDC](verification/check_web_oidc.py) |
| LQ-06 휴대폰 점검과 현장 오류 | [휴대폰 점검과 현장 시험](FIELD-CHECK-GUIDE.md) | [휴대폰 점검](src/features/phone-check/) · [화면 오류](src/features/screen-failures/) · [점검 화면](src/app/check/) | [점검](verification/check_phone.py) · [점검 화면](verification/check-phone.mjs) · [3D 지도 프레임 회귀](verification/check-map-frames.mjs) · [프레임 검사 기기 잠금](verification/check-machine-lock.mjs) · [오류 기록](verification/check_failures.py) |
| LQ-06 Android 배포 후보 | [App Links 준비](ANDROID-DELIVERY-CANON.md) | [Android 셸](android/) · [서명과 도메인 대조](scripts/prepare-android-app-links.mjs) | 같은 명령의 대조 결과 |
| LQ-06 LLM 키 관리 | [LLM 키 관리](LLM-SECRET-CANON.md) | 서버 환경 변수 | [공개 번들 검사](verification/check-private-build.mjs) |
| LQ-07 운영 CMS·계정·DB 권한 | [운영 CMS와 접근 제어](OPERATOR-SECURITY-CANON.md) | [운영 화면](src/app/admin/) · [운영 API](src/app/api/admin/) · [운영자 계정](src/features/operator-accounts/) · [운영 첫 화면](src/features/operator-tasks/) · [변경·접속 기록](src/features/operator-audit/) · [운영 점검](src/features/operator-system/) · [퀘스트 관리](src/features/manage-quests/) · [프로그램](src/features/manage-programs/) · [회원 관리](src/features/manage-members/) · [회원 정지](db/migrations/058_member_suspension.sql) · [프로그램 도메인](src/entities/program/) · [운영 스위치](src/features/manage-operations/) · [운영 스위치 함수](db/migrations/039_operations_settings.sql) · [예약 작업 기록](db/migrations/044_job_runs.sql) · [초대 코드](db/migrations/046_program_invites.sql) · [운영 보고서](src/features/manage-operations/server/report.ts) · [요청 상한](src/shared/server/request-limit.ts) | [CMS](verification/check_quest_cms.py) · [프로그램](verification/check_program_admin.py) · [응답 정책](verification/check_operator_headers.py) · [게임 지도·없는 주소 화면 정책](verification/check-page-policies.mjs) · [실행 역할](verification/check_runtime_roles.py) · [역할별 화면·API](verification/check_operator_roles.py) · [전 흐름 인수 시험](verification/check_cms_acceptance.py) · [운영 목록](verification/check_operator_lists.py) · [CMS 납품 점검표](DELIVERY-CHECKLIST-CMS.md) · [운영 스위치](verification/check_operations_settings.py) · [예약 작업 기록](verification/check_job_runs.py) · [초대 코드](verification/check_program_invites.py) · [운영 보고서](verification/check_program_reports.py) · [운영자 안내서](OPERATOR-GUIDE.md) · [Candidate 비교](research/OPERATOR-CMS-REVIEW.md) |
| LQ-07 원천 자료 파이프라인 | [원천 자료 파이프라인](SOURCE-PIPELINE-CANON.md) | [원천 자료 관리](src/features/manage-sources/) · [규칙 매핑](src/features/manage-sources/datasets.ts) · [공간정보 읽기](src/features/manage-sources/shapefile.ts) · [걷는 길 격자](src/features/manage-sources/build_walk_grid.py) · [원천 판본과 후보](db/migrations/036_source_pipeline.sql) · [두 번째 자료와 새 판본](db/migrations/037_source_versions.sql) · [일괄 새 발급 중지](db/migrations/045_place_batches.sql) · [장소 특징과 행동 양식](db/migrations/047_place_features.sql) · [특징의 원천과 특징 미션](db/migrations/050_feature_missions.sql) · [다리 아래 하천](src/features/manage-sources/build_bridge_streams.py) · [정류장 자르기](src/features/manage-sources/cut_bus_stops.py) · [새 판본이 바꾼 특징](src/features/manage-places/source-changes.server.ts) · [특징을 현장 확인 전으로](db/migrations/054_source_feature_rechecks.sql) · [규칙 미션 후보](src/features/manage-quests/server/candidates.ts) · [코스 조합기](src/features/manage-sources/compose.ts) | [원천 자료 시험](verification/check_source_pipeline.py) · [판본 영향과 일괄 중지](verification/check_place_batches.py) · [새 판본과 특징](verification/check_source_editions.py) · [장소 특징과 코스 조합기](verification/check_features_composer.py) · [특징 미션](verification/check_feature_missions.py) · [규칙 미션 후보 시험](verification/check_rule_candidates.py) · [초안 걷는 시간](verification/check-draft-walks.mjs) · [Candidate 진단](research/CANDIDATE-CMS-PIPELINE-REVIEW.md) |
| LQ-08 순위·등급·도장·친구 겨루기 | [순위와 완료 기록](QUEST-SYSTEM-CANON.md#순위와-완료-기록) · [등급·도장·겨루기](QUEST-COURSE-CANON.md#코스-정책) | [순위 조회](src/entities/quest/server/ranking-repository.ts) · [겨루기 조회](src/entities/quest/server/race-repository.ts) · [겨루기 화면](src/features/race-friends/) · [겨루기 기록](db/migrations/030_race_friends.sql) | [순위](verification/check_ranking.py) · [코스 17개의 소개·동네·겨루기·도장](verification/check_all_courses.py) · [서버 작업 기록](evidence/server-record.md) |
| LQ-09 개인정보와 위치정보 | [개인정보와 위치정보](PRIVACY-CANON.md) · [처리방침·위치 약관 초안](PRIVACY-TERMS-DRAFT.md) | [본인 정보](src/features/own-data/) · [본인 정보 기록](db/migrations/029_own_data.sql) · [처리방침](src/app/privacy/page.tsx) · [위치 약관](src/app/location-terms/page.tsx) · [공개 설정](src/shared/server/provider.ts) | [본인 정보](verification/check_own_data.py) · [공개 설정](verification/check-legal-pages.mjs) |
| 작업과 릴리스 | [작업 진입](AGENTS.md) · [브랜치 관리](BRANCH-MANAGEMENT.md) · [루비얀카 실행 절차](LUBYANKA-ORACLE.md) · [자아비판문](LUBYANKA-SELF-CRITIQUE.md) | [Git 훅](.githooks/) · [실행 정답지](lubyanka-oracle.json) | [Git 후보](verification/verify-tree.mjs) · [문서 권한](verification/document-authority.mjs) · [문서·코드 연결](verification/check-doc-links.mjs) · [검사 목록](verification/README.md) |

## 스킬·에이전트·병렬 작업

| 대상 | 문서 | 쓰는 때 |
| --- | --- | --- |
| 글쓰기 | [write-locationquest-text](.agents/skills/write-locationquest-text/SKILL.md) · [금지 표현과 바꿔 쓰기](.agents/skills/write-locationquest-text/references/banned-phrases.md) | 화면·퀘스트 문구, 정본, 보고서, 대화. 메타카피·면책·얼버무림·작성자 태도·자기합리화·AI 상투문·과장·근거 없는 수치를 걷어 낸다 |
| 보고서·제안서 | [write-locationquest-report](.agents/skills/write-locationquest-report/SKILL.md) | 보고서, 제안서, 고객 보고, 에이전트 진행·최종 보고, 작업 기록. 결론·결과·근거·확인하지 못한 것·요청 순서 |
| 견적서 | [write-locationquest-quote](.agents/skills/write-locationquest-quote/SKILL.md) | 견적서, 추가 개발 제안, 청구 금액표. 항목마다 금액 하나, 완료와 미착수 구분, 시키지 않은 기능 빼기, 합계 일치 |
| 표면·광원·효과 | [render-locationquest-environments](.agents/skills/render-locationquest-environments/SKILL.md) | 2D·3D 지면·수면·접촉 음영·반사 |
| 지도 구역 만들기 | [build-locationquest-region](.agents/skills/build-locationquest-region/SKILL.md) | 새 구역을 더하거나 원천 자료에서 다시 만들 때. 경계·원천·장면 자료·검사·장소 그림·성능·배포 |
| 운영 DB 변경 | [apply-locationquest-migration](.agents/skills/apply-locationquest-migration/SKILL.md) | 배포가 HELD로 멈췄을 때 마이그레이션을 읽고, 영향 행을 조회하고, 적용·확인한 뒤 배포 |
| 코스 만들기 | [build-locationquest-course](.agents/skills/build-locationquest-course/SKILL.md) | 공개 자료에서 후보를 뽑아 코스 파일·이야기·지도 그림을 만들고 원본과 대조 |
| 코스 운영 등록 | [register-locationquest-course](.agents/skills/register-locationquest-course/SKILL.md) | 코스 파일을 SQL 편집기로 조회·미리 보기·저장하고 `바뀐 내용이 없습니다`까지 반복 |
| 에이전트 | [lq-server](.claude/agents/lq-server.md) · [lq-product](.claude/agents/lq-product.md) · [lq-graphics](.claude/agents/lq-graphics.md) · [lq-cms](.claude/agents/lq-cms.md) | 사용자가 작업을 여러 에이전트로 나누라고 할 때. `lq-cms`는 운영 CMS·최고관리자·원천 자료 파이프라인과 다른 프로젝트 조사 |
| 병렬 작업 | [병렬 작업 지침](.agents/team/BRIEF.md) · [조정자 안내](.agents/team/COORDINATOR.md) | 작업 폴더·담당 파일·배포 순서, 배포 보류·코스 등록·운영 DB 변경, 배포 크기 상한 |

스킬은 `.agents/skills/<이름>/SKILL.md`에 두고 `.claude/skills/<이름>`이 같은 폴더를 가리킨다.

## 정본이 아닌 문서

| 상태 | 문서 | 읽을 내용 |
| --- | --- | --- |
| 근거 | [고객 발언](CUSTOMER-REQUIREMENTS-20261202.md) · [제공 화면](FIELD-QUEST-REVIEW.md) | 전달받은 요구와 제공 자료에서 직접 관측한 동작 |
| 근거 | [개발 가능성 검토](FEASIBILITY-PLAN-20261202.md) · [PRD 전 기술 진단](PRE-PRD-TECHNICAL-REVIEW-20261202.md) · [구현 방식 비교](IMPLEMENTATION-OPTIONS.md) · [평가 기준](ASSESSMENT-GUIDE.md) | 기획을 만든 근거와 당시 검토한 대안 |
| 근거 | [게임 프로젝트 조사](PROJECT-REVIEW.md) · [자료 색인](SOURCE-INDEX.md) · [연구](research/) · [비교용 사본](references/) | 게임·거지맵·공공데이터·화면과 그래픽의 출처 |
| 실행 과제 | [실행 과제](AUDIT-BACKLOG.md) · [추가 과제](AUDIT-EXPANSION.md) | 1,100개 과제의 실행 순서와 통과 조건 |
| 기록 | [전수진단 2026-12-03](REPOSITORY-AUDIT-20261203.md) · [후속 기록](AUDIT-FOLLOWUP.md) · [그래픽 검사 기록](evidence/verification.md) · [서버 작업 기록](evidence/server-record.md) · [CMS 작업 기록](evidence/cms-record.md) · [CMS 납품 기능 기록](evidence/cms-delivery-record.md) | 판본별 차이, 실제 관측, 남은 검증 |
| 실행 안내 | [README](README.md) · [게임 지도](game-map/README.md) · [디자인 검토](design-review/index.html) · [운영자 안내서](OPERATOR-GUIDE.md) · [운영 인수인계서](OPERATIONS-HANDOVER.md) · [고객 시연 순서](DEMO-SCRIPT.md) · [실기기 리허설 순서](DEVICE-REHEARSAL.md) · [참가자 AI 연결 안내](AI-CONNECT-GUIDE.md) | 실행 주소와 제작 기록, 역할별 운영 화면 사용법, 고객 운영 담당의 매일 할 일·사고 대응·백업, 10분 시연 흐름과 시연 기록 넣기·지우기, 시연 휴대폰으로 30분 동안 실기기 항목을 확인하는 순서, 참가자가 Claude·ChatGPT에 연결하는 순서와 출처 |
| 대외 자료 | [SaaS 집필 자료](sass/README.md) · [진척](sass/PROGRESS.md) · [원문·출처](sass/SOURCES.md) | 대외 보고와 제안서에 인용할 실행 근거 |
| 지난 인계 | [2026-12-04 인계](HANDOVER-CLAUDE.md) | 그때의 판본·남은 검증. 작업 위치, Safari 직접 확인, main 판본은 현행이 아니다. 현행 작업은 [작업 진입](AGENTS.md)과 [병렬 작업 지침](.agents/team/BRIEF.md)을 따른다. |

폴더의 README(예: [scripts](scripts/README.md), [마이그레이션](db/migrations/README.md))는 그 폴더의 파일과 담당 정본을 잇는 목록이다. 규칙은 정본에 둔다.

## 문서와 코드의 연결 검사

`npm run check:docs`가 세 검사를 실행한다. [문서 권한](verification/document-authority.mjs)은 모든 문서가 PRD를 직접 가리키는지 본다. [글쓰기 검사](verification/check_writing.py)는 정본·안내 문서와 화면 문구에서 [금지 표현](.agents/skills/write-locationquest-text/references/banned-phrases.md)을 찾고, 그 목록의 바꿔 쓰기 표로 검사 자신을 시험한다. 꼭 둘 문장은 [예외 목록](verification/writing-exceptions.tsv)에 파일·문장·쓰임·이유로 둔다. [문서·코드 연결](verification/check-doc-links.mjs)은 다음을 본다.

- 문서의 상대 링크가 있는 파일·폴더를 가리키고, `#절`이 그 문서의 제목에 있다. `#L12`는 그 줄이 있으면 통과한다.
- 관계도, 정본, `design/`, 스킬·에이전트 안내, README에 백틱으로 적은 저장소 경로가 있다. 저장소에 없는 첫 폴더로 시작하는 경로와 `<이름>`처럼 자리 표시가 든 경로는 건너뛴다.
- 모듈마다 진입 파일 하나 또는 폴더 README의 첫 12줄에 `정본: [이름](경로.md#절)` 링크가 있다. 모듈은 `src/features/*`, `src/entities/*`, `src/shared/*`, `src/app`, `game-map/src/*`, `game-map/tools/*`, `db/migrations`, `scripts`, `verification`이다.
- 이 관계도가 모든 `*-CANON.md`, `design/` 정본, 스킬, 에이전트, 병렬 작업 문서와 모듈을 링크한다.
- 문서와 `game-map/geodata/*.json`에 지워질 임시 작업 폴더 경로가 없다.

새 모듈을 만들면 진입 파일에 담당 정본 링크를 넣고 이 표의 해당 요구 행에 더한다.

문서 체계는 Grimoire의 `PLANNING_GRIMOIRE.md`와 `docs/AGENTS.md`에서 기획→규칙→명세→구현의 관계와 주제별 원본 위치를, Zenith의 `project-zenith-brief.md`와 `doc-pyramid.md`·`doc-registry.md`에서 상위부터 변경하는 순서와 문서별 책임 목록을 참고했다.
