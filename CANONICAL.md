# LocationQuest 문서 관계도

[PRD](PRD.md)는 LocationQuest의 최상위 기획 정본이다. 이 페이지에서 요구별 담당 문서와 실행 증거를 찾는다. 모든 LocationQuest 문서는 PRD를 직접 참조한다. 변경 순서는 [PRD의 문서 권한과 변경 순서](PRD.md#문서-권한과-변경-순서)를 따른다.

```mermaid
flowchart TD
  PRD["PRD · 제품 요구·범위·통과 조건"]
  Policy["작업 규칙 · AGENTS · 브랜치 · 루비얀카"]
  Spec["분야별 하위 정본 · 장소·퀘스트·사진·웹·지도·인프라"]
  Code["코드·마이그레이션·에셋·실행 검사"]
  Proof["실행 기록·판정·SaaS 전달 자료"]
  Research["고객 발언·원문·연구"]
  PRD --> Policy
  PRD --> Spec
  Policy --> Code
  Spec --> Code
  Code --> Proof
  Research -. 근거 .-> PRD
  Research -. 근거 .-> Spec
```

## 하위 정본과 소비 경로

| PRD 범위 | 담당 정본 | 소비 코드와 검증 위치 |
| --- | --- | --- |
| LQ-01 장소 등록과 공개 | [장소 데이터](PLACE-DATA-CANON.md) | [공개 트랜잭션](db/migrations/005_place_publication.sql) · [장소 HTTP 검사](verification/check_place_api.py) |
| LQ-02 퀘스트 제안과 수락 | [퀘스트 발급](QUEST-SYSTEM-CANON.md) | [제안과 수락 함수](db/migrations/009_quest_offers.sql) · [서버 기능](src/features/start-quest/web.server.ts) · [마감 오류 차단 시험](verification/test-git-workflow.py) |
| LQ-02 코스 등록 | [코스 작성](QUEST-COURSE-CANON.md) | [등록 명령](scripts/publish-quest-course.mjs) · [로컬 HTTP 시험](verification/check-web.py) · [읽기 전용 MCP 시험](verification/check_mcp_lab.py) · [운영 후보 검사](scripts/check-mcp-deployment.mjs) |
| LQ-02 미션 수신·수령과 참가자 AI 연구 | [퀘스트 발급](QUEST-SYSTEM-CANON.md) · [참가자 AI](USER-LLM-CANON.md) | [미션 목록](src/features/start-quest/ui/QuestOfferPanel.tsx) · [로컬 HTTP 시험](verification/check-web.py) |
| LQ-03 시간·사진, LQ-04 심사·보상 | [시간 제한·사진 접수](TIMED-QUEST-EVIDENCE-CANON.md) | [촬영·접수](db/migrations/003_evidence_receipts.sql) · [자동 승인 보류](db/migrations/026_photo_holds.sql) · [사진 검사 대기열](db/migrations/007_skip_exhausted_evidence_jobs.sql) · [검사 한도 소진](db/migrations/008_record_exhausted_inspections.sql) · [만료 처리와 공개 판정 사유](db/migrations/009_quest_offers.sql) · [심사·시험 보상 수령 함수](db/migrations/006_committed_quest_replays.sql) · [PostgreSQL 시험](verification/check-postgres.py) · [HTTP·브라우저 시험](verification/check-web.py) |
| LQ-05 웹 | [웹 구조](WEB-ARCHITECTURE-CANON.md) | [Next.js 페이지와 API](src/app/) · [의존성 검사](verification/check-fsd.mjs) |
| LQ-05 시각·지도 | [시각 디자인](VISUAL-DESIGN-CANON.md) | [디자인 검토](design-review/index.html) · [두 지도 제작·실행 기록](game-map/README.md) |
| LQ-05 실제 지형·지물 | [지형 데이터와 렌더러 인계](design/TERRAIN-DATA-CANON.md) | [수집 목록](game-map/geodata/gyeongan.json) · [지도 제작·실행 기록](game-map/README.md) · [인계 검사](verification/check-map-data.mjs) |
| LQ-05 세부 미술 | [UI](design/UI-CANON.md) · [색](design/COLOR-TONE-CANON.md) · [렌더링](design/GRAPHICS-RENDERING-CANON.md) · [광원·효과](design/LIGHTING-EFFECTS-CANON.md) · [에셋](design/ASSET-BUILD-CANON.md) · [리깅](design/RIGGING-CANON.md) · [Three.js 제작·검수](THREEJS-ART-PRODUCTION-CANON.md) | [지도 소스](game-map/src/) · [그래픽 작업 스킬](.agents/skills/render-locationquest-environments/SKILL.md) · [원본과 계측](research/RENDERING-LIGHT-AND-FX-20261203.md) |
| LQ-06 로컬 및 운영 | [인프라·마이그레이션](INFRASTRUCTURE-MIGRATION-CANON.md) · [로컬 실행 환경 ADR](ADR-001-MACOS-NATIVE.md) | [로컬 웹 시험](verification/check-web.py) · [사진 처리 실행기](scripts/process-evidence-jobs.mjs) · [DB 백업과 복원 대조](scripts/backup-database.py) |
| LQ-06 휴대폰 점검 | [휴대폰 점검과 현장 시험](FIELD-CHECK-GUIDE.md) | [점검 화면](src/app/check/page.tsx) · [시험](verification/check_phone.py) |
| LQ-06 Android 배포 후보 | [App Links 준비](ANDROID-DELIVERY-CANON.md) | [Android 셸](android/) · [서명과 도메인 대조](scripts/prepare-android-app-links.mjs) |
| LQ-06 LLM 키 관리 | [LLM 키 관리](LLM-SECRET-CANON.md) | [참가자 AI 연구](USER-LLM-CANON.md) · [HTTP 검사](verification/check-web.py) |
| LQ-07 운영 CMS·계정·DB·웹 보안 | [운영 CMS와 접근 제어](OPERATOR-SECURITY-CANON.md) | [운영 경로](src/app/admin/) · [운영 API](src/app/api/admin/) · [Candidate 비교](research/OPERATOR-CMS-REVIEW.md) |
| LQ-08 순위와 완료 기록 | [퀘스트 발급](QUEST-SYSTEM-CANON.md#순위와-완료-기록) | [조회 함수](src/entities/quest/server/ranking-repository.ts) · [순위 시험](verification/check_ranking.py) · [서버 작업 기록](evidence/server-record.md) |
| LQ-09 개인정보와 위치정보 | [개인정보와 위치정보](PRIVACY-CANON.md) | [본인 정보 서버 코드](src/features/own-data/web.server.ts) · [시험](verification/check_own_data.py) |
| 작업과 릴리스 | [작업 진입](AGENTS.md) · [브랜치 관리](BRANCH-MANAGEMENT.md) · [루비얀카 실행 절차](LUBYANKA-ORACLE.md) · [자아비판문](LUBYANKA-SELF-CRITIQUE.md) · [글쓰기 스킬](.agents/skills/write-locationquest-text/SKILL.md) | [실행 정답지](lubyanka-oracle.json) · [Git 후보 검사](verification/verify-tree.mjs) |

## 기획 근거와 실행 기록

| 문서 | 읽을 내용 |
| --- | --- |
| [고객 발언](CUSTOMER-REQUIREMENTS-20261202.md) · [제공 화면](FIELD-QUEST-REVIEW.md) | 전달받은 요구와 제공 자료에서 직접 관측한 동작 |
| [개발 가능성 검토](FEASIBILITY-PLAN-20261202.md) · [PRD 전 기술 진단](PRE-PRD-TECHNICAL-REVIEW-20261202.md) · [구현 방식 비교](IMPLEMENTATION-OPTIONS.md) · [평가 기준](ASSESSMENT-GUIDE.md) | 기획을 만든 근거와 당시 검토한 대안 |
| [게임 프로젝트 조사](PROJECT-REVIEW.md) · [자료 색인](SOURCE-INDEX.md) · [연구](research/) | 게임·거지맵·공공데이터·화면과 그래픽의 출처 |
| [전수진단](REPOSITORY-AUDIT-20261203.md) · [후속 기록](AUDIT-FOLLOWUP.md) · [검사 기록](evidence/verification.md) | 판본별 차이, 실제 관측, 남은 검증 |
| [실행 과제](AUDIT-BACKLOG.md) · [추가 과제](AUDIT-EXPANSION.md) | 지역 데이터와 퀘스트 수량, 사진·위치·LLM·그래픽·운영의 실행 순서와 과제별 통과 조건 |
| [SaaS 집필 자료](sass/README.md) · [진척](sass/PROGRESS.md) · [원문·출처](sass/SOURCES.md) | 대외 보고와 제안서에 인용할 실행 근거 |

문서 체계는 Grimoire의 `PLANNING_GRIMOIRE.md`와 `docs/AGENTS.md`에서 기획→규칙→명세→구현의 관계와 주제별 원본 위치를, Zenith의 `project-zenith-brief.md`와 `.claude/knowledge/doc-pyramid.md`·`doc-registry.md`에서 상위부터 변경하는 순서와 문서별 책임 목록을 참고했다.
