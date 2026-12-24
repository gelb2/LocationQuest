# LocationQuest 문서 관계도

[정본](#문서-등급) · [PRD 문서 권한과 변경 순서](PRD.md#문서-권한과-변경-순서)

[PRD](PRD.md)는 LocationQuest의 최상위 기획 정본이다. 모든 LocationQuest 문서는 머리의 위계 줄에서 PRD를 직접 링크한다. 변경 순서는 PRD의 [문서 권한과 변경 순서](PRD.md#문서-권한과-변경-순서)를 따른다.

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

## 문서 등급

문서는 네 등급으로 나눈다. 두 문서가 다르게 말하면 등급이 높은 문서를 따르고 낮은 문서를 고친다. 같은 규칙을 정본 둘이 각자 정하면 [요구별 표](#prd-요구별-정본코드검사)의 담당 정본이 주인이다. 다른 정본은 본문을 지우고 주인 정본의 절을 링크한다.

| 등급 | 해당 문서 | 지킬 것 |
| --- | --- | --- |
| PRD | [PRD](PRD.md) | 사용자 정책과 요구의 최상위다. 요구를 바꾸는 사용자 지시가 오면 PRD부터 고친다. PRD에 인용한 사용자 정책 원문은 그대로 둔다. |
| 정본 | `*-CANON.md`, `design/*-CANON.md`, [브랜치 관리](BRANCH-MANAGEMENT.md), [로컬 실행 환경 ADR](ADR-001-MACOS-NATIVE.md), [작업 규칙](AGENTS.md), [용어 사전](GLOSSARY.md), 이 관계도 | 규칙의 유일한 출처다. 규칙 하나는 담당 정본 한 곳에 쓰고 다른 문서는 그 절을 링크한다. PRD에 없는 요구를 더하거나 빼지 않는다. 시험 결과·배포 경위·날짜별 경과는 기록에 쓰고 정본에는 현행 규칙과 그 근거 링크만 둔다. |
| 안내 | `*-GUIDE.md`, [운영 인수인계서](OPERATIONS-HANDOVER.md), [트러블슈팅](TROUBLESHOOTING.md), [고객 시연 순서](DEMO-SCRIPT.md), [실기기 리허설 순서](DEVICE-REHEARSAL.md), [CMS 납품 점검표](DELIVERY-CHECKLIST-CMS.md), [루비얀카 실행 절차](LUBYANKA-ORACLE.md), [자아비판문](LUBYANKA-SELF-CRITIQUE.md), [처리방침·위치 약관 초안](PRIVACY-TERMS-DRAFT.md), README, 스킬, 에이전트, 병렬 작업 지침 | 정본을 따르는 사용법과 순서다. 새 규칙을 만들지 않고 규칙은 정본 링크로 적는다. 정본과 다르면 정본을 따르고 안내를 고친다. |
| 기록 | `AUDIT-*.md`, 이름에 날짜가 붙은 문서, [records/](records/), [research/](research/), [evidence/](evidence/), [자료 색인](SOURCE-INDEX.md), [SaaS 진척](sass/PROGRESS.md)·[원문](sass/SOURCES.md) | 조사·결정·시험 시점의 사실이다. 지난 기록은 고치지 않고 새 기록을 더한다. 깨진 링크와 옮긴 문서 경로만 고친다. 현행 규칙의 출처로 인용하지 않는다. 적용할 결론은 PRD나 담당 정본으로 옮기고 기록에는 그 정본 링크를 남긴다. |

[`references/`](references/)는 다른 저장소에서 가져온 보존 사본이다. 원문과 해시를 보존하므로 등급을 매기지 않고 고치지 않는다. 코드·에셋을 채택할 때는 원래 저장소에서 의존성과 사용 조건을 다시 확인한다. 출처는 [자료 색인](SOURCE-INDEX.md)에 있다.

### 위계 줄

모든 문서는 제목 바로 다음 줄에 등급과 상위 문서를 한 줄로 적는다. 첫 칸은 이 절로 가는 등급 링크, 다음 칸은 PRD 링크, 그다음은 따르는 정본이나 관련 문서다. 기록은 등급 다음 칸에 날짜를 적는다. 제목이 없는 에이전트 정의와 `CLAUDE.md`는 머리말과 `@` 가져오기 줄 다음 첫 줄에 둔다.

```text
[정본](CANONICAL.md#문서-등급) · [PRD LQ-07](PRD.md#첫-시험-범위) · [Candidate 진단](research/CANDIDATE-CMS-PIPELINE-REVIEW.md)
[기록](../CANONICAL.md#문서-등급) · 2026-12-03 · [PRD LQ-03·LQ-04](../PRD.md#첫-시험-범위) · [시간 제한과 접수 정본](../TIMED-QUEST-EVIDENCE-CANON.md)
```

파일 이름과 위치로 등급이 정해지는 문서가 있다. `*-CANON.md`는 정본, `*-GUIDE.md`·README·스킬·에이전트는 안내, `AUDIT-*`·이름 끝에 날짜(`-20261203`)가 붙은 문서·`records/`·`research/`·`evidence/` 아래 문서는 기록이다. 새 조사는 `research/`, 이어 쓰는 작업·검사 기록은 `evidence/`, 한 번 쓰고 끝나는 결정·검토·인계 기록은 이름 끝에 날짜를 붙여 `records/`에 둔다. `AUDIT-*.md`는 [과제 검사](verification/check-audit-goal.mjs)가 읽고 여러 담당이 이어 쓰므로 루트에 둔다.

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
| 사이트 접근 암호 | [운영 CMS·계정·웹 보안](OPERATOR-SECURITY-CANON.md#사이트-접근-암호) | [이전 주소 처리](src/shared/site-access/) · [프록시](src/proxy.ts) · [판본과 기록](db/migrations/063_access_gate.sql) · [전체 시도 상한](db/migrations/064_access_gate_ceiling.sql) | [복귀 주소](verification/check-site-access.test.mjs) · [시도 제한](verification/check-postgres.py) · [공개 화면과 운영자 로그인 시험](verification/check_security_probe.py) · [보안 시험 기록](records/SECURITY-PROBE-20261213.md) |
| LQ-05 화면·글자·버튼 | [시각 디자인](VISUAL-DESIGN-CANON.md) · [UI](design/UI-CANON.md) · [색](design/COLOR-TONE-CANON.md) | [공통 UI](src/shared/ui/) · [화면 스타일](src/app/styles.css) · [지도의 도시 버튼](game-map/src/city-switch.js) · [지도 화면 틀](game-map/src/chrome.css) · [멈춤 스위치](src/shared/service.ts) · [서비스 화면 스타일](src/app/service.css) | [브라우저](verification/check-browser.mjs) · [서비스 화면](verification/check_service_screens.py) · [누름](verification/check-taps.mjs) · [접근성](verification/check-a11y.mjs) · [디자인 검토](design-review/index.html) |
| LQ-05 새 게임과 놀이의 기획 순서 | [기획 정론](design/GAME-PLANNING-CANON.md) | [게임 모드 담당](.claude/agents/lq-game.md) · [기능·기획 담당](.claude/agents/lq-product.md) | [문서 검사](verification/document-authority.mjs) |
| LQ-05 소리와 진동 | [소리와 진동](design/UI-CANON.md#소리와-진동) | [게임 소리](src/shared/ui/sound.ts) · [지도 배경 소리](game-map/src/sound/) | [소리 렌더](verification/check-sound.mjs) · [순간별 소리](verification/check-sound-moments.mjs) |
| LQ-05 지형 자료와 구역 | [지형 데이터와 렌더러 인계](design/TERRAIN-DATA-CANON.md) | [구역 목록](game-map/geodata/regions.json) · [수집과 장면 생성](game-map/tools/geography/) · [장면 인계](game-map/src/mapped/) · [구역별 인계본](game-map/public/data/) · [구역 열기](game-map/README.md#구역) · [서울 건물 자동 제작기](game-map/tools/factory/) · [건물 설정](src/shared/buildings/) | [인계 검사](verification/check-map-data.mjs) · [지물 점검](verification/audit-map-features.mjs) · [구역 크기](game-map/src/regions.test.js) · [지도 시험](game-map/src/mapped.test.js) |
| LQ-05 건물과 유닛 제작 도구 | [제작 도구](design/FACTORY-TOOLS-CANON.md) | [건물 제작기](game-map/tools/factory/) · [유닛 제작기](game-mode/tools/unit-factory/) | [명소와 건물 검사](game-map/tools/factory/verify/) · [유닛 등록 시험](game-mode/tools/unit-factory/tests/test_registration.py) |
| LQ-05 명소 사진 출처와 복구 | [사진과 이미지 보관](design/TERRAIN-DATA-CANON.md#사진과-이미지-보관) | [사진 출처 목록](game-map/tools/factory/landmarks/photo-sources.jsonl) · [복구 도구](game-map/tools/factory/landmarks/restore_photos.py) | [주소와 해시 대조 기록](records/LANDMARK-PHOTO-SOURCES-20261221.md) |
| LQ-05 아르고스 소개 영상 | [장면표와 만드는 법](game-map/tools/film/README.md#장면표) | [촬영 도구](game-map/tools/film/) | [편집표](game-map/tools/film/edit.js) |
| LQ-05 종로·광화문 랜드마크 | [종로·광화문 랜드마크](design/JONGNO-LANDMARKS-CANON.md) | [종로 모형](game-map/src/world-real/jongno/) | [종로 모형 시험](game-map/src/jongno-landmarks.test.js) |
| LQ-05 3D 지도 | [그래픽 렌더링](design/GRAPHICS-RENDERING-CANON.md) · [렌더링 전략](design/RENDERING-STRATEGY-CANON.md) · [광원·효과](design/LIGHTING-EFFECTS-CANON.md) · [에셋](design/ASSET-BUILD-CANON.md) · [남산 정상 부위](design/landmarks/NAMSAN-SUMMIT-CANON.md) · [삼성 랜드마크 부위](design/landmarks/SAMSEONG-LANDMARKS-CANON.md) · [홍대 건물 외관](design/landmarks/HONGDAE-CANON.md) · [동대문 부위](design/landmarks/DONGDAEMUN-CANON.md) · [리깅](design/RIGGING-CANON.md) · [Three.js 제작·검수](THREEJS-ART-PRODUCTION-CANON.md) | [기기별 그림 압축](game-map/src/pictures/) · [지도 진입](game-map/src/main.js) · [3D 장면](game-map/src/world-real/) · [제작 도구](game-map/tools/) · [제작 실험 장면](game-map/src/illustration/) · [그래픽 작업 스킬](.agents/skills/render-locationquest-environments/SKILL.md) | [지도 브라우저](verification/check-map-browser.mjs) · [지도 번들](verification/check_map_bundle.py) · [광원](game-map/src/lighting.test.js) · [원본과 계측](research/RENDERING-LIGHT-AND-FX-20261203.md) |
| LQ-05 지도의 하늘 광고·지상 광고판 | [하늘 광고·지상 광고판](SKY-ADS-CANON.md) | [광고 모듈](game-map/src/ads/) · [모형 굽기·자리 정하기](game-map/tools/ads/) · [모형·자리·시험 소재](game-map/public/ads/) | [광고 시험](game-map/src/ads.test.js) · [광고판 시험](research/billboard-ad-poc/README.md) |
| LQ-05 첫 비행과 모드 전환 | [서비스 화면](design/UI-CANON.md#서비스-화면) · [화면 배치](design/UI-CANON.md#화면-배치) · [가로 화면](design/UI-CANON.md#가로-화면) · [시작 시각](design/LIGHTING-EFFECTS-CANON.md#타임랩스) | [첫 비행](game-map/src/world-real/flyover.js) · [모드 전환](game-map/src/mapped/mode-fade.js) · [지도 시계](game-map/src/mapped/flight-clock.js) · [가로 화면 스타일](game-map/src/landscape.css) · [가로 화면 좌표](game-mode/src/landscape.js) | [첫 화면과 전환](verification/check-entry-modes.mjs) · [노을](game-map/src/opening-light.test.js) · [가로 화면](game-map/src/landscape.test.js) |
| LQ-05 서울 관광코스 | [코스 규칙](QUEST-COURSE-CANON.md#서울-관광코스) · [화면](design/UI-CANON.md#서울-관광코스-화면) | [코스 원본 목록](game-map/geodata/cities/seoul/courses.json) · [길 만들기](game-map/tools/courses/) · [코스 모듈](game-map/src/explore/courses/) | [코스 시험](game-map/src/explore-courses.test.js) · [길 시험](game-map/src/explore-courses-paths.test.js) · [구현 계획](records/SEOUL-COURSES-PLAN-20261224.md) |
| LQ-05 옛 운영 주소 | [현재 운영 후보](INFRASTRUCTURE-MIGRATION-CANON.md#현재-운영-후보) | [옛 주소 경로 설정](cloudflare/old-address/vercel.json) | — |
| LQ-05 지도 전투 | [지도 전투 정본](design/BATTLE-CANON.md) · [장시간 플레이 최적화 계획](design/BATTLE-CANON.md#장시간-플레이-최적화-계획) · [지도 전투 사용법](game-mode/README.md#지도-전투) | [전투 모듈](game-map/src/battle/) · [치트 빌드](game-map/src/cheat/) · [탱크·무기·적·조작](game-mode/src/) | [웨이브](game-map/src/battle-waves.test.js) · [락온](game-map/src/battle-lock.test.js) · [내비게이션](game-map/src/battle-navigation.test.js) · [거리 단계](game-map/src/battle-lod.test.js) · [해상도](game-map/src/draw-ratio.test.js) |
| LQ-05 서울 고가도로와 다리 | [고가도로와 다리](design/TERRAIN-DATA-CANON.md#고가도로와-다리) | [만드는 도구](game-map/tools/geography/viaducts.py) · [자료 읽기](game-map/src/mapped/viaducts.js) · [상판과 교각](game-map/src/world-real/viaducts.js) | [고가도로 시험](game-map/src/viaducts.test.js) |
| LQ-05 강남역·신논현 고층 | [강남 고층 부위 표](design/landmarks/GANGNAM-TOWERS-CANON.md) | [고층 모형](game-map/src/world-real/gangnam/towers.js) | [고층 검사](game-map/src/gangnam-towers.test.js) |
| LQ-05 청량리 건물 | [청량리 구역 건물](design/landmarks/CHEONGNYANGNI-CANON.md) | [경희의료원 모형](game-map/src/world-real/factory/models/kyunghee-medical.js) · [고친 값 목록](game-map/tools/factory/run/corrections.json) · [명소 잇기 규칙](game-map/tools/factory/landmarks/linking.mjs) | [고친 건물 시험](game-map/src/factory-corrections.test.js) · [명소 잇기 시험](game-map/src/factory-linking.test.js) |
| LQ-05 이태원 건물과 길 | [이태원 구역 건물과 길](design/landmarks/ITAEWON-CANON.md) | [해밀턴 호텔 모형](game-map/src/world-real/factory/models/hamilton-hotel.js) · [길 덮어쓰기 자료](game-map/src/mapped/lane-paving.json) · [고친 값 목록](game-map/tools/factory/run/corrections.json) | [블록 골목 시험](game-map/src/lane-paving.test.js) · [전용 모형 시험](game-map/src/factory-models.test.js) |
| LQ-05 2D 지도와 촬영 지점 | [2D 지도와 핀](design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀) · [촬영 지점의 모습](design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습) | [2D 장면](game-map/src/pixel-real/) · [촬영 지점 목록](game-map/src/mapped/shots.json) · [목록 생성](game-map/tools/shots.mjs) · [장소 그림](public/places/) | [2D 타일](game-map/src/pixel-tiles.test.js) · [촬영 지점](game-map/src/shot.test.js) · [찍을 물건](game-map/src/subjects.test.js) |
| LQ-06 로컬 검증과 운영 | [인프라·마이그레이션](INFRASTRUCTURE-MIGRATION-CANON.md) · [로컬 실행 환경 ADR](ADR-001-MACOS-NATIVE.md) | [마이그레이션](db/migrations/) · [드리즐 설정](drizzle.config.ts) · [소유자 연결](scripts/owner-connection.mjs) · [소유자 변수 지우기](src/instrumentation.ts) · [실행 권한](db/runtime-grants.sql) · [운영 명령](scripts/) · [상태 점검 API](src/app/api/health/) · [운영 DB 변경 스킬](.agents/skills/apply-locationquest-migration/SKILL.md) · [응답 헤더](next.config.mjs) · [릴리스 크기 상한](.agents/team/release.sh) | [로컬 웹](verification/check-web.py) · [DB 연결 끊김과 SQL 출력](verification/check_service_health.py) · [드리즐·기준선·SQL 편집기](verification/check_migration_tool.py) · [소유자 연결 변수](verification/check-owner-variables.mjs) · [백업](verification/check_backup.py) · [사진 복원](verification/check_evidence_snapshot.py) · [규모](verification/measure-scale.py) · [동시 접속](verification/measure-api-load.mjs) · [지도 크기 추정](verification/measure-map-size.mjs) · [DB 크기 전망](verification/measure-db-growth.mjs) · [팀 배포 스크립트](verification/check_team_release.py) · [실행 폴더·보관 상한·검사 브라우저](verification/check_team_artifacts.py) |
| 도시별 지도 자료 | [도시별 지도 자료](INFRASTRUCTURE-MIGRATION-CANON.md#도시별-지도-자료) | [도시 설정](src/shared/city/) · [지도 주소](src/entities/quest/game-map.ts) · [Vercel 빌드](vercel.json) · [배포 제외 목록](.vercelignore) · [지도 저장소 설정](map-store.json) · [지도 저장소 올리기](scripts/upload-map-store.mjs) · [지도 저장소로 보내는 요청](src/shared/server/map-store/) | [도시별 지도 주소](verification/check-city-map.mjs) · [지도 저장소 요청 헤더](verification/check-map-store-request.test.mjs) · [지도 저장소 올리기와 판본](verification/check-map-store-upload.test.mjs) · [서울 구역과 장소 파일](verification/check_seoul_places.py) · [AI 도구의 도시 구분](verification/check_mcp_cities.py) · [지도 파일 헤더](verification/check_map_bundle.py) · [서울 장소와 개인 코스](verification/check_seoul_places.py) |
| 클라우드플레어 워커 | [클라우드플레어 워커](INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커) | [워커 진입점](cloudflare/worker.mjs) · [빌드](cloudflare/build.mjs) · [화면 저장](cloudflare/cache.mjs) · [워커 설정](wrangler.jsonc) · [OpenNext 설정](open-next.config.ts) · [호스트 구분](src/shared/server/host.mjs) · [사진 처리](src/shared/server/photo.mjs) · [외부 주소 받기](src/features/quest-mcp/server/worker-fetch.ts) | [화면 저장](cloudflare/cache.test.mjs) · [사진 처리](verification/check-evidence-image.mjs) · [워커 바인딩으로 검사](verification/worker-bindings.mjs) |
| LQ-06 익명 계정과 로그인 · 요청 상한 | [익명 계정](WEB-ARCHITECTURE-CANON.md#익명-계정) · [참가자 로그인](WEB-ARCHITECTURE-CANON.md#운영-후보의-참가자-로그인) · [요청 상한](WEB-ARCHITECTURE-CANON.md#요청-상한) | [익명 계정](src/features/anonymous-account/) · [계정 도메인](src/entities/account/) · [웹 세션](src/shared/server/web-session/) · [세션 API](src/app/api/session/) · [요청 상한](src/shared/server/request-limit.ts) | [익명 계정](verification/check_anonymous_accounts.py) · [OIDC](verification/check_web_oidc.py) |
| LQ-06 휴대폰 점검과 현장 오류 | [3D 지도 프레임 목표](design/RENDERING-STRATEGY-CANON.md#프레임-목표) · 안내: [휴대폰 점검과 현장 시험](FIELD-CHECK-GUIDE.md) | [휴대폰 점검](src/features/phone-check/) · [화면 오류](src/features/screen-failures/) · [점검 화면](src/app/check/) | [점검](verification/check_phone.py) · [점검 화면](verification/check-phone.mjs) · [3D 지도 프레임 회귀](verification/check-map-frames.mjs) · [프레임 검사 기기 잠금](verification/check-machine-lock.mjs) · [오류 기록](verification/check_failures.py) |
| LQ-06 Android 배포 후보 | [App Links 준비](ANDROID-DELIVERY-CANON.md) | [Android 셸](android/) · [서명과 도메인 대조](scripts/prepare-android-app-links.mjs) | 같은 명령의 대조 결과 |
| LQ-06 LLM 키 관리 | [LLM 키 관리](LLM-SECRET-CANON.md) | 서버 환경 변수 | [공개 번들 검사](verification/check-private-build.mjs) |
| LQ-07 운영 CMS·계정·DB 권한 | [운영 CMS와 접근 제어](OPERATOR-SECURITY-CANON.md) | [운영 화면](src/app/admin/) · [운영 API](src/app/api/admin/) · [운영자 계정](src/features/operator-accounts/) · [운영 첫 화면](src/features/operator-tasks/) · [건물 편집기](src/features/manage-buildings/) · [변경·접속 기록](src/features/operator-audit/) · [운영 점검](src/features/operator-system/) · [퀘스트 관리](src/features/manage-quests/) · [프로그램](src/features/manage-programs/) · [회원 관리](src/features/manage-members/) · [회원 정지](db/migrations/058_member_suspension.sql) · [프로그램 도메인](src/entities/program/) · [운영 스위치](src/features/manage-operations/) · [운영 스위치 함수](db/migrations/039_operations_settings.sql) · [예약 작업 기록](db/migrations/044_job_runs.sql) · [초대 코드](db/migrations/046_program_invites.sql) · [운영 보고서](src/features/manage-operations/server/report.ts) · [아르고스 문구 화면·API](src/features/manage-argos-copy/) · [아르고스 문구 검사 규칙](src/shared/argos-copy/) · [아르고스 문구 저장](db/migrations/068_argos_copy.sql) · [아르고스 문구 게임 적용](game-map/src/battle/copy/ticker.js) | [CMS](verification/check_quest_cms.py) · [프로그램](verification/check_program_admin.py) · [응답 정책](verification/check_operator_headers.py) · [게임 지도·없는 주소 화면 정책](verification/check-page-policies.mjs) · [실행 역할](verification/check_runtime_roles.py) · [역할별 화면·API](verification/check_operator_roles.py) · [전 흐름 인수 시험](verification/check_cms_acceptance.py) · [운영 목록](verification/check_operator_lists.py) · [CMS 납품 점검표](DELIVERY-CHECKLIST-CMS.md) · [운영 스위치](verification/check_operations_settings.py) · [예약 작업 기록](verification/check_job_runs.py) · [초대 코드](verification/check_program_invites.py) · [운영 보고서](verification/check_program_reports.py) · [아르고스 문구 저장·API](verification/check_argos_copy.py) · [아르고스 문구 게임](game-map/src/battle-argos-copy.test.js) · [운영자 안내서](OPERATOR-GUIDE.md) · [Candidate 비교](research/OPERATOR-CMS-REVIEW.md) |
| LQ-07 원천 자료 파이프라인 | [원천 자료 파이프라인](SOURCE-PIPELINE-CANON.md) | [원천 자료 관리](src/features/manage-sources/) · [규칙 매핑](src/features/manage-sources/datasets.ts) · [공간정보 읽기](src/features/manage-sources/shapefile.ts) · [걷는 길 격자](src/features/manage-sources/build_walk_grid.py) · [원천 판본과 후보](db/migrations/036_source_pipeline.sql) · [두 번째 자료와 새 판본](db/migrations/037_source_versions.sql) · [일괄 새 발급 중지](db/migrations/045_place_batches.sql) · [장소 특징과 행동 양식](db/migrations/047_place_features.sql) · [특징의 원천과 특징 미션](db/migrations/050_feature_missions.sql) · [다리 아래 하천](src/features/manage-sources/build_bridge_streams.py) · [정류장 자르기](src/features/manage-sources/cut_bus_stops.py) · [새 판본이 바꾼 특징](src/features/manage-places/source-changes.server.ts) · [특징을 현장 확인 전으로](db/migrations/054_source_feature_rechecks.sql) · [규칙 미션 후보](src/features/manage-quests/server/candidates.ts) · [코스 조합기](src/features/manage-sources/compose.ts) · [서울 원천 받기](src/features/manage-sources/seoul/) · [서울 원천 수집](records/SEOUL-SOURCES-20261212.md) | [원천 자료 시험](verification/check_source_pipeline.py) · [판본 영향과 일괄 중지](verification/check_place_batches.py) · [새 판본과 특징](verification/check_source_editions.py) · [장소 특징과 코스 조합기](verification/check_features_composer.py) · [특징 미션](verification/check_feature_missions.py) · [규칙 미션 후보 시험](verification/check_rule_candidates.py) · [초안 걷는 시간](verification/check-draft-walks.mjs) · [Candidate 진단](research/CANDIDATE-CMS-PIPELINE-REVIEW.md) |
| LQ-08 순위·등급·도장·친구 겨루기 | [순위와 완료 기록](QUEST-SYSTEM-CANON.md#순위와-완료-기록) · [등급·도장·겨루기](QUEST-COURSE-CANON.md#코스-정책) | [순위 조회](src/entities/quest/server/ranking-repository.ts) · [겨루기 조회](src/entities/quest/server/race-repository.ts) · [겨루기 화면](src/features/race-friends/) · [겨루기 기록](db/migrations/030_race_friends.sql) | [순위](verification/check_ranking.py) · [코스 17개의 소개·동네·겨루기·도장](verification/check_all_courses.py) · [서버 작업 기록](evidence/server-record.md) |
| LQ-09 개인정보와 위치정보 | [개인정보와 위치정보](PRIVACY-CANON.md) · [처리방침·위치 약관 초안](PRIVACY-TERMS-DRAFT.md) | [본인 정보](src/features/own-data/) · [본인 정보 기록](db/migrations/029_own_data.sql) · [처리방침](src/app/privacy/page.tsx) · [위치 약관](src/app/location-terms/page.tsx) · [공개 설정](src/shared/server/provider.ts) | [본인 정보](verification/check_own_data.py) · [공개 설정](verification/check-legal-pages.mjs) |
| 작업과 릴리스 | [작업 진입](AGENTS.md) · [브랜치 관리](BRANCH-MANAGEMENT.md) · [루비얀카 실행 절차](LUBYANKA-ORACLE.md) · [자아비판문](LUBYANKA-SELF-CRITIQUE.md) | [Git 훅](.githooks/) · [실행 정답지](lubyanka-oracle.json) | [Git 후보](verification/verify-tree.mjs) · [문서 권한](verification/document-authority.mjs) · [문서·코드 연결](verification/check-doc-links.mjs) · [검사 목록](verification/README.md) |

## 스킬·에이전트·병렬 작업

| 대상 | 문서 | 쓰는 때 |
| --- | --- | --- |
| 글쓰기 | [write-locationquest-text](.agents/skills/write-locationquest-text/SKILL.md) · [금지 표현과 바꿔 쓰기](.agents/skills/write-locationquest-text/references/banned-phrases.md) | LocationQuest의 게임·웹 UI, 퀘스트 지시, 오류·알림, 정본·보고서·제안서·발표·대화·에이전트 보고 문구를 쓰거나 고칠 때 적용한다. 실제 행동과 근거를 쓰고 메타카피, 면책·얼버무림, 작성자 태도, 자기합리화, AI 상투문, 과장, 근거 없는 수치를 걷어 낸다. 보고서·제안서·최종 보고는 write-locationquest-report를, 견적서는 write-locationquest-quote를 함께 적용한다. |
| 보고서·제안서 | [write-locationquest-report](.agents/skills/write-locationquest-report/SKILL.md) | LocationQuest의 보고서, 제안서, 고객 보고, 에이전트 진행·최종 보고, 배포 기록과 작업 기록(AUDIT-FOLLOWUP·evidence)을 쓰거나 고칠 때 적용한다. 결론·결과·근거·남은 확인을 정한 순서로 쓰고 write-locationquest-text의 금지 표현을 걸러 낸다. |
| 기술 문서 | [write-locationquest-techdoc](.agents/skills/write-locationquest-techdoc/SKILL.md) · [문서 틀](.agents/skills/write-locationquest-techdoc/references/templates.md) · [용어 사전](GLOSSARY.md) | LocationQuest의 정본·안내·ADR·설계 문서·운영 절차서·장애 분석서·참조 문서·README를 새로 쓰거나 구조를 고치거나 진단할 때 적용한다. 문서 종류를 정해 틀을 고르고, 독자 수준, 숫자 근거, 용어 사전, 그림 규칙을 적용한 뒤 독자 시험을 돌린다. 문장 규칙은 write-locationquest-text, 보고서·제안서·작업 기록은 write-locationquest-report를 따른다. |
| 3D animation | [threejs-animation](.agents/skills/threejs-animation/SKILL.md) | "Keyframe, skeletal and morph-target animation, procedural motion and clip blending, on WebGL or with WebGPU and TSL. Use when animating objects, playing glTF animations, posing bones, driving morph targets, or mixing and crossfading clips." |
| 3D geometry | [threejs-geometry](.agents/skills/threejs-geometry/SKILL.md) | "Creating and shaping three.js geometry: built-in shapes, 3D text, vertex buffers and attributes, merging, instancing, batching, point clouds and lines, on WebGL or with WebGPU and TSL. Use when building 3D shapes or text, custom vertex data, custom meshes, instanced meshes, or point clouds." |
| 3D lighting | [threejs-lighting](.agents/skills/threejs-lighting/SKILL.md) | "Light types and physical units, shadow maps, HDR environment lighting, light probes, and lighting performance, on WebGL or with WebGPU and TSL. Use when adding or tuning lights, fixing shadow acne, setting up image-based lighting, or dimming an environment map." |
| 3D materials | [threejs-materials](.agents/skills/threejs-materials/SKILL.md) | "Choosing and configuring three.js materials - unlit, diffuse, specular, PBR, toon, point and line materials - shared properties like blending and stencil, environment response, and the WebGPU node-material and TSL equivalents. Use when styling meshes or tuning material behavior." |
| 3D performance | [threejs-performance](.agents/skills/threejs-performance/SKILL.md) | "Measuring and optimizing three.js speed: render statistics, memory counters, fewer draw calls via merging, instancing, batching and LOD, fill rate, shadows, CPU work per frame, shader stalls and GPU compute for particles, WebGL or WebGPU with TSL. Use when a scene is slow, janks or exceeds memory." |
| 3D postprocessing | [threejs-postprocessing](.agents/skills/threejs-postprocessing/SKILL.md) | "Three.js post-processing: composer pass chains, built-in renderer effects, and the WebGPU/TSL node pipeline — bloom, depth of field, ambient occlusion, custom screen effects. Use when adding visual effects, color grading, blur, glow, or screen-space shaders, on WebGL or with WebGPU and TSL." |
| 3D shaders | [threejs-shaders](.agents/skills/threejs-shaders/SKILL.md) | "Custom GLSL vertex and fragment shaders: uniforms, varyings, shader chunks, extending built-in materials, instanced attributes, plus the same effects as node materials with TSL on WebGPU. Use when writing a shader, a custom material or effect, moving vertices in a shader, or porting GLSL to TSL." |
| 3D textures | [threejs-textures](.agents/skills/threejs-textures/SKILL.md) | "Three.js textures: image loading, color spaces, UV channels and transforms, texture types from canvas to HDR and KTX2, render targets, texture memory. Use when working with images on materials, UV coordinates, cubemaps, render targets or texture optimization; on WebGL or with WebGPU and TSL." |
| 견적서 | [write-locationquest-quote](.agents/skills/write-locationquest-quote/SKILL.md) | LocationQuest 견적서·추가 개발 제안·청구 금액표를 쓰거나 고칠 때 반드시 적용한다. 항목마다 금액 하나, 완료와 미착수를 섞지 않기, 시키지 않은 기능 빼기, 고객이 읽는 이름, 합계 일치, 메타카피·면책·얼버무림 금지. |
| 코스·장소 자료 | [build-locationquest-course](.agents/skills/build-locationquest-course/SKILL.md) | LocationQuest에 새 지역 코스를 만들거나 기존 코스의 장소를 바꿀 때 쓴다. 공개 원천 자료에서 후보를 뽑아 장소를 고르고, 코스 파일(db/places)·성공 화면 이야기·코스 지도 그림을 만들고 원본과 대조한다. 지도 구역·촬영 지점·장소 그림은 build-locationquest-region, 운영 DB 등록은 register-locationquest-course가 맡는다. |
| 지도 자료 | [build-locationquest-region](.agents/skills/build-locationquest-region/SKILL.md) | LocationQuest 지도 자료를 만들 때 쓴다. 새 코스의 지도 구역(땅 조각에서 자르거나 원천에서 수집), 2D·3D 검사, 촬영 지점의 주인공, 성공 화면 장소 그림, 성능 측정, 배포를 순서대로 하고 단계마다 통과 조건을 확인한다. 코스·장소 자료는 build-locationquest-course, 화면 품질은 render-locationquest-environments가 맡는다. |
| 지도 화면 품질 | [render-locationquest-environments](.agents/skills/render-locationquest-environments/SKILL.md) | LocationQuest 2D 픽셀 지도와 3D(Three.js) 지도의 지면·물·빛·접촉 음영·반사·효과와 건물 표면을 고치고, 헤비멕·OPEN CRAB 원본과 플레이 화면에서 대조해 화면과 비용을 검수할 때 쓴다. 지도 자료(구역·촬영 지점·장소 그림)는 build-locationquest-region이 맡는다. |
| 코스 운영 등록 | [register-locationquest-course](.agents/skills/register-locationquest-course/SKILL.md) | develop이나 main에 들어간 LocationQuest 코스 파일(db/places/*.json)을 운영 DB(Vercel이 관리하는 Neon)에 넣을 때 쓴다. 조정자의 맥에서 vercel env run으로 등록 명령을 직접 연결로 실행해 미리 보고, 저장하고, 모든 장소가 kept이고 코스가 existing으로 나올 때까지 반복한다. |
| 운영 배포 | [release-locationquest](.agents/skills/release-locationquest/SKILL.md) | LocationQuest의 develop을 운영 주소에 올릴 때 쓴다. 조정자의 맥에서 배포 전 확인, 배포 명령, 출력별 대처, 운영 주소와 실기기 확인, 되돌리기를 순서대로 한다. 운영 DB를 손으로 바꿀 때는 apply-locationquest-migration을 쓴다. |
| 운영 DB 변경 | [apply-locationquest-migration](.agents/skills/apply-locationquest-migration/SKILL.md) | LocationQuest develop의 마이그레이션을 운영 DB(Vercel이 관리하는 Neon)에 적용한다. 배포가 MIGRATION FAILED나 HELD로 멈췄거나 직접 적용해야 할 때, 조정자의 맥에서 vercel env run으로 읽기 확인·적용·확인을 하고 main 배포 보류를 푼다. |
| 에이전트 | [lq-server](.claude/agents/lq-server.md) | LocationQuest의 DB·서버·API·운영 도구·성능·안정성을 맡는다. 사용자가 LocationQuest 작업을 여러 에이전트로 나누라고 할 때 쓴다. |
| 에이전트 | [lq-product](.claude/agents/lq-product.md) | LocationQuest의 화면·버튼·기획 정책·게임 기능·코스를 맡는다. 사용자가 LocationQuest 작업을 여러 에이전트로 나누라고 할 때 쓴다. |
| 에이전트 | [lq-graphics](.claude/agents/lq-graphics.md) | LocationQuest의 실제 데이터로 2D·3D 게임 지도를 만들고 개선한다. 사용자가 LocationQuest 작업을 여러 에이전트로 나누라고 할 때 쓴다. |
| 에이전트 | [lq-cms](.claude/agents/lq-cms.md) | LocationQuest의 운영 CMS, 최고관리자 계정, 외부 데이터 수집·매핑·파싱과 LLM 최소 개입 산출 파이프라인을 맡는다. 다른 프로젝트(Candidate 등) 조사와 문서화를 함께 한다. |
| 에이전트 | [lq-game](.claude/agents/lq-game.md) | LocationQuest의 게임 모드를 맡는다. 사용자가 준 초중전차 시안의 원본 보존, 현재 Three.js 판으로 옮기기, 웹 배포, 탱크·폭발·이펙트·적 유닛·파괴. 사용자가 게임 모드 작업을 맡기라고 할 때 쓴다. |
| 병렬 작업 | [병렬 작업 지침](.agents/team/BRIEF.md) · [조정자 안내](.agents/team/COORDINATOR.md) | 작업 폴더·담당 파일·배포 순서, 배포 보류·코스 등록·운영 DB 변경, 배포 크기 상한 |

스킬은 `.agents/skills/<이름>/SKILL.md`에 두고 `.claude/skills/<이름>`이 같은 폴더를 가리킨다. 지도 스킬은 코스·장소 자료 → 지도 자료 → 지도 화면 품질 순서로 이어진다. 쓰는 때 칸은 각 스킬·에이전트 머리말의 `description`을 그대로 옮긴다. 설명을 바꿀 때는 그 파일을 먼저 고치고 이 표를 맞춘다. [문서·코드 연결 검사](verification/check-doc-links.mjs)가 둘이 같은지 본다.

## 안내와 기록 문서

| 등급 | 문서 | 읽을 내용 |
| --- | --- | --- |
| 안내 | [README](README.md) · [게임 지도](game-map/README.md) · [디자인 검토](design-review/index.html) · [운영자 안내서](OPERATOR-GUIDE.md) · [운영 인수인계서](OPERATIONS-HANDOVER.md) · [고객 시연 순서](DEMO-SCRIPT.md) · [실기기 리허설 순서](DEVICE-REHEARSAL.md) · [참가자 AI 연결 안내](AI-CONNECT-GUIDE.md) | 실행 주소와 제작 기록, 역할별 운영 화면 사용법, 고객 운영 담당의 매일 할 일·사고 대응·백업, 10분 시연 흐름과 시연 기록 넣기·지우기, 시연 휴대폰으로 30분 동안 실기기 항목을 확인하는 순서, 참가자가 Claude·ChatGPT에 연결하는 순서와 출처 |
| 안내 | [트러블슈팅](TROUBLESHOOTING.md) | 겪은 고장을 증상, 원인, 고친 것, 다시 확인하는 방법으로 찾는 순서 |
| 안내 | [SaaS 집필 자료](sass/README.md) | 대외 보고와 제안서를 쓸 때 근거를 읽는 순서 |
| 기록 | [고객 발언](records/CUSTOMER-REQUIREMENTS-20261202.md) · [제공 화면](records/FIELD-QUEST-REVIEW-20261202.md) | 전달받은 요구와 제공 자료에서 직접 관측한 동작 |
| 기록 | [개발 가능성 검토](records/FEASIBILITY-PLAN-20261202.md) · [PRD 전 기술 진단](records/PRE-PRD-TECHNICAL-REVIEW-20261202.md) · [구현 방식 비교](records/IMPLEMENTATION-OPTIONS-20261202.md) · [평가 기준](records/ASSESSMENT-GUIDE-20261202.md) | 기획을 만든 근거와 당시 검토한 대안 |
| 기록 | [게임 프로젝트 조사](records/PROJECT-REVIEW-20261202.md) · [자료 색인](SOURCE-INDEX.md) · [연구](research/) | 게임·거지맵·공공데이터·화면과 그래픽의 출처 |
| 기록 | [실행 과제](AUDIT-BACKLOG.md) · [추가 과제](AUDIT-EXPANSION.md) | 1,100개 과제의 실행 순서와 통과 조건 |
| 기록 | [2026년 12월 21일 인계 진단](records/LQ-FULL-AUDIT-20261221.md) · [지도 전투 기록](records/BATTLE-DOC-AUDIT-20261221.md) | 코드·문서 대조와 항목별 조치, 검증 범위 |
| 기록 | [전수진단 2026-12-03](records/REPOSITORY-AUDIT-20261203.md) · [후속 기록](AUDIT-FOLLOWUP.md) · [그래픽 검사 기록](evidence/verification.md) · [서버 작업 기록](evidence/server-record.md) · [CMS 작업 기록](evidence/cms-record.md) · [CMS 납품 기능 기록](evidence/cms-delivery-record.md) | 판본별 차이, 실제 관측, 남은 검증 |
| 기록 | [SaaS 진척](sass/PROGRESS.md) · [원문·출처](sass/SOURCES.md) | 대외 보고와 제안서에 인용할 실행 근거 |
| 기록 | [2026-12-04 인계](records/HANDOVER-CLAUDE-20261204.md) | 그때의 판본·남은 검증. 작업 위치, Safari 직접 확인, main 판본은 현행이 아니다. 현행 작업은 [작업 진입](AGENTS.md)과 [병렬 작업 지침](.agents/team/BRIEF.md)을 따른다. |
| 등급 밖 | [비교용 사본](references/) | 다른 저장소의 보존 사본. 출처는 [자료 색인](SOURCE-INDEX.md) |

폴더의 README(예: [scripts](scripts/README.md), [마이그레이션](db/migrations/README.md))는 그 폴더의 파일과 담당 정본을 잇는 목록이다. 규칙은 정본에 둔다.

## 문서와 코드의 연결 검사

`npm run check:docs`가 네 검사를 실행한다. [문서 권한](verification/document-authority.mjs)은 모든 문서가 PRD를 직접 가리키는지, 모든 `.md` 문서의 [위계 줄](#위계-줄)이 `[등급](CANONICAL.md#문서-등급)`로 시작하고 PRD를 링크하는지, 파일 이름·위치로 정해진 등급과 맞는지, 정본 등급 문서가 이 관계도에 링크돼 있는지 본다. [글쓰기 검사](verification/check_writing.py)는 정본·안내 문서와 화면 문구에서 [금지 표현](.agents/skills/write-locationquest-text/references/banned-phrases.md)을 찾고, 그 목록의 바꿔 쓰기 표로 검사 자신을 시험한다. 꼭 둘 문장은 [예외 목록](verification/writing-exceptions.tsv)에 파일·문장·쓰임·이유로 둔다. [문서·코드 연결](verification/check-doc-links.mjs)은 다음을 본다. 루트의 `references/`는 보존 사본이라 아래 링크 검사에서 건너뛰고, 스킬 안의 `references/` 문서는 검사한다.

- 문서의 상대 링크가 있는 파일·폴더를 가리키고, `#절`이 그 문서의 제목에 있다. `#L12`와 `#L12-L18`은 지정한 모든 줄이 순서대로 있을 때 통과한다. 마크다운 안의 HTML과 참조식 링크도 확인한다.
- PRD와 이 관계도, 한국어·영어 README에서 문서 링크를 따라가며 어느 경로로도 닿지 않는 문서를 찾는다. 폴더 링크는 그 안의 README로 이어진다. 자동으로 읽는 지침과 별도로 여는 실행 화면은 기록과 구분한다.
- 관계도, 정본, `design/`, 스킬·에이전트 안내, README에 백틱으로 적은 저장소 경로가 있다. 저장소에 없는 첫 폴더로 시작하는 경로와 `<이름>`처럼 자리 표시가 든 경로는 건너뛴다.
- 모듈마다 진입 파일 하나 또는 폴더 README의 첫 12줄에 `정본: [이름](경로.md#절)` 링크가 있다. 모듈은 `src/features/*`, `src/entities/*`, `src/shared/*`, `src/app`, `game-map/src/*`, `game-map/tools/*`, `db/migrations`, `scripts`, `verification`이다.
- 이 관계도가 모든 `*-CANON.md`, `design/` 정본, 스킬, 에이전트, 병렬 작업 문서와 모듈을 링크한다.
- [스킬·에이전트 표](#스킬에이전트병렬-작업)의 쓰는 때 칸이 각 파일 머리말의 `description`과 같다.
- 문서와 `game-map/geodata/*.json`에 지워질 임시 작업 폴더 경로가 없다.

[지도 문서 값 검사](verification/check-map-doc-values.mjs)는 정본에 적힌 시작 시각, 첫 비행 주기, 웨이브 편성, 전투 첫 배율, 서울 경로별 정류장 수와 포성 음량을 실제 코드 값과 대조한다.

새 모듈을 만들면 진입 파일에 담당 정본 링크를 넣고 이 표의 해당 요구 행에 더한다.

문서 체계는 Grimoire의 `PLANNING_GRIMOIRE.md`와 `docs/AGENTS.md`에서 기획→규칙→명세→구현의 관계와 주제별 원본 위치를, Zenith의 `project-zenith-brief.md`와 `doc-pyramid.md`·`doc-registry.md`에서 상위부터 변경하는 순서와 문서별 책임 목록을 참고했다.
