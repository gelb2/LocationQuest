# 검사

[안내](../CANONICAL.md#문서-등급) · [LocationQuest PRD](../PRD.md#검증-범위) · 정본: [요구별 검사](../CANONICAL.md#prd-요구별-정본코드검사)

> 2026-12-29 · 사용자가 요청한 경우에만 [수동 통합 검사](../verification/regression/README.md)를 실행한다. 자동 검사 훅을 설치하지 않는다.

`npm run check:docs`, `check:fsd`, `check:names`, `check:map`, `check:web`, `check:leaks`, `check:photos`, `check:audit`, `workflow:db`, `workflow:test`가 아래 검사를 부른다. 나머지 명령은 [package.json](../package.json)의 `scripts`에 있다. 웹 통합 검사는 일회용 PostgreSQL과 루프백 주소만 쓴다.

## 테스트 묶음과 수동 코드 검사

| 명령 | 돌리는 테스트 |
| --- | --- |
| `npm test` | 게임, 치트, 측정 도구, 앱 진입 |
| `npm run test:server` | Cloudflare 워커, 서버 모듈, 자치구 Cloud Run 대본, 지도 저장소 |
| `npm run test:factory` | 지도 공장과 유닛 공장 |
| `npm run test:tools` | 데스크톱·타우리, 통합 측정 도구, 광고 시제품, 테스트 연결 검사 |
| `npm run test:all` | 위 네 묶음을 차례로 |

[코드 검사 워크플로](../.github/workflows/checks.yml)는 네 묶음과 `check:fsd`, `check:names`, `check:hotpaths`, `check:docs`를 GitHub의 macOS 실행기에서 돌린다. 손으로 부를 때만 돈다: `gh workflow run checks.yml --ref <브랜치>`.

새 테스트 파일이 어느 스크립트에도 없으면 [테스트 연결 검사](wired-tests.test.mjs)가 실패한다. 예외는 두 파일이다.

- `game-mode/tools/unit-factory/tests/air.test.mjs`: 중간·먼 모형의 삼각형이 상한을 넘어 56개 중 10개가 실패한다.
- `game-map/tools/factory/revive/restore/seoul-subjects.test.js`: 가져다 쓰는 모듈이 없는 복원 자료다.

워크플로의 `npm test` 칸은 실패하는 시험 2개를 건너뛴다. `호위전차의 부품이 적어 둔 모양과 같다`, `극단시험이 도는 동안 치트 단추를 치우고 끝나면 되돌린다`이다. 손으로 `npm test`를 돌리면 이 둘은 실패로 나온다.

## 문서 변경 확인

수정한 파일을 `python3 verification/check_writing.py <파일> ...`로 확인한다. 보고 초안은 `python3 verification/check_writing.py -`의 표준 입력으로 넣는다. 글쓰기 검사는 반복해서 나온 표현을 줄 번호와 함께 표시한다. 해당 문단을 읽고 수치·인용·버튼 이름·상태를 원문과 대조한다. 조건을 설명하는 문장은 독자에게 필요한 행동과 결과로 쓴다. [글쓰기 기준](../.agents/skills/write-locationquest-text/SKILL.md#github-문서)

`npm run check:docs`는 글쓰기, 링크와 정본 참조를 함께 검사한다. 글쓰기 검사는 한국어 README·사용 안내, 설계 정본·하위 명소 정본, 지도 제작과 모듈 안내, 연구 문서와 화면 문구를 읽는다. 플레이 화면 소스의 지도·코스 출처 제목과 자료명, 편집 메타카피와 면책은 한국어·영어·일본어·독일어의 알려진 표현을 찾는다. 주석, 시험 파일, 별도 라이선스 경로와 저장한 원문 자료는 이 화면 검사 범위에서 뺀다. 매 실행에서 검사 예제도 함께 확인한다. [글쓰기 스킬의 화면 기준](../.agents/skills/write-locationquest-text/SKILL.md#화면퀘스트)

기본 목록에 없는 문서는 경로를 직접 지정한다. 제목을 바꾸면 기존 절 링크와 한·영 문서의 사실·명령·결과를 대조한다. 화면 문구는 검출 줄이 실제로 어느 화면과 상태에 쓰이는지 확인하고 네 언어의 접근성 이름과 오류도 읽는다. [문서와 코드의 연결 검사](../CANONICAL.md#문서와-코드의-연결-검사)

## 커밋·병합 전 수동 검사

커밋 전 빠른 검사는 `npm run check:fast-commit` (`node verification/check-fast-commit.mjs`)으로 직접 실행한다.

병합·출시 전 통합 측정은 `npm run check:finish` (`node verification/check-finish.mjs`)로 직접 실행한다. 차례로 `fast-commit`, `draw-scene`, `leaks`, 선택적 `sim-round`를 돌리고 `항목 | 상태 | 소요 시간 | 핵심 수치` 표와 `PASS` / `FAIL` 줄을 출력한다.

| 플래그 | 동작 |
| --- | --- |
| `--skip-fast` | `fast-commit` 단계를 건너뛴다. |
| `--skip-draw` | `draw-scene` 단계를 건너뛴다. |
| `--skip-leaks` | `leaks` 단계를 건너뛴다. |
| `--sim=<대상> --build=<판>` | 두 값을 함께 주면 `node ios/scripts/round.mjs <대상> --build=<판>`을 실행하고 회차 폴더의 `floor-*.json`, `run.json`, `sheet.md`에서 CPU·GPU·FPS·드로우콜·트리스와 물리 메모리 값(`memory`, `footprint`, `webMb`, `gpuMb`, `appMb`)을 읽는다. 미지정이면 `SKIP (시뮬레이터 대상 미지정)`으로 표시한다. |
| `--fail-fast` | 실패한 단계 뒤의 남은 단계를 건너뛴다. |
| `--dry-run` | 명령을 실행하지 않고 예정 단계와 건너뜀 사유만 출력한다. |
| `--json` | 표 대신 JSON 객체(`mode`, `pass`, `exitCode`, `totalMs`, `steps`)를 출력한다. |

실행한 단계가 모두 통과하면 `0`, 하나라도 실패하면 `1`, 인자가 잘못되면 `2`로 종료한다. [성능 예산과 시뮬레이터 회차](../design/RENDERING-STRATEGY-CANON.md#성능-예산과-시뮬레이터-회차)

| 묶음 | 파일 | 근거 문서 |
| --- | --- | --- |
| 문서와 Git 후보 | [document-authority.mjs](document-authority.mjs) · [check-doc-links.mjs](check-doc-links.mjs) · [doc-rank.mjs](doc-rank.mjs) · [doc-links.test.mjs](doc-links.test.mjs) · [check-map-doc-values.mjs](check-map-doc-values.mjs) · [check_writing.py](check_writing.py) · [writing-exceptions.tsv](writing-exceptions.tsv) · [install-git-workflow.py](install-git-workflow.py) · [test-git-workflow.py](test-git-workflow.py) · [native-postgres.mjs](native-postgres.mjs) · [check-native-postgres.test.mjs](check-native-postgres.test.mjs) · [fixtures](fixtures/) | [문서와 코드의 연결 검사](../CANONICAL.md#문서와-코드의-연결-검사) · [글쓰기](../.agents/skills/write-locationquest-text/SKILL.md) · [브랜치 관리](../BRANCH-MANAGEMENT.md) |
| 과제 판정 | [check-audit-goal.mjs](check-audit-goal.mjs) · [audit-cases.tsv](audit-cases.tsv) | 기록: [추가 과제](../AUDIT-EXPANSION.md) |
| 코드 경계 | [check-fsd.mjs](check-fsd.mjs) · [map-structure/check-names.mjs](map-structure/check-names.mjs) · [check-app-name.mjs](check-app-name.mjs) · [check-private-build.mjs](check-private-build.mjs) | [구현 검사](../WEB-ARCHITECTURE-CANON.md#구현-검사) · [앱 이름](../AGENTS.md#앱-이름) · [키 노출 대응](../LLM-SECRET-CANON.md#검증과-노출-대응) |
| DB·부하·복구 | [check-postgres.py](check-postgres.py) · [check_runtime_roles.py](check_runtime_roles.py) · [check-quest-load.py](check-quest-load.py) · [quest-load.mjs](quest-load.mjs) · [measure-scale.py](measure-scale.py) · [measure-event.mjs](measure-event.mjs) · [measure-api-load.mjs](measure-api-load.mjs) · [measure-db-growth.mjs](measure-db-growth.mjs) · [measure-visitor-home.mjs](measure-visitor-home.mjs) · [check_service_health.py](check_service_health.py) · [check_migration_tool.py](check_migration_tool.py) · [check_team_release.py](check_team_release.py) · [check_team_artifacts.py](check_team_artifacts.py) · [check_team_queue.py](check_team_queue.py) · [check_backup.py](check_backup.py) · [check_account_move.py](check_account_move.py) · [check_evidence_snapshot.py](check_evidence_snapshot.py) · [check_worker_recovery.py](check_worker_recovery.py) | [DB 연결과 운영 출시](../OPERATOR-SECURITY-CANON.md#db-연결과-운영-출시) · [운영 DB 마이그레이션](../INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션) · [DB 부하 시험](../INFRASTRUCTURE-MIGRATION-CANON.md#제한된-로컬-db-부하-시험) · [참가자 동시 접속](../INFRASTRUCTURE-MIGRATION-CANON.md#참가자-동시-접속) · [DB 크기 전망](../INFRASTRUCTURE-MIGRATION-CANON.md#db-크기-전망) · [방문자 첫 화면](../INFRASTRUCTURE-MIGRATION-CANON.md#방문자-첫-화면) · [백업과 복원](../INFRASTRUCTURE-MIGRATION-CANON.md#로컬-사진-백업과-복원) · [새 계정으로 옮기기](../INFRASTRUCTURE-MIGRATION-CANON.md#새-계정으로-옮기기) |
| 웹 통합의 진입과 고정 장치 | [check-web.py](check-web.py) · [loopback-only.cjs](loopback-only.cjs) · [evidence-finish-fixture.cjs](evidence-finish-fixture.cjs) · [oidc-fixture.mjs](oidc-fixture.mjs) | [로컬 검증에서 수집하는 값](../INFRASTRUCTURE-MIGRATION-CANON.md#로컬-검증에서-수집하는-값) |
| 미션과 코스 | [check_journey.py](check_journey.py) · [check_second_chance.py](check_second_chance.py) · [check-far-offer.mjs](check-far-offer.mjs) · [check_hosted_offer.py](check_hosted_offer.py) · [check_area_course.py](check_area_course.py) · [check_course_edition.py](check_course_edition.py) · [check_ranking.py](check_ranking.py) · [check_visitor_reads.py](check_visitor_reads.py) | [퀘스트 발급](../QUEST-SYSTEM-CANON.md) · [코스 작성](../QUEST-COURSE-CANON.md) |
| 사진과 심사 | [check_participant_evidence.py](check_participant_evidence.py) · [check_evidence_review.py](check_evidence_review.py) · [check_location_approval.py](check_location_approval.py) · [check_photo_holds.py](check_photo_holds.py) · [check_changed_records.py](check_changed_records.py) · [check-photo-evidence.mjs](check-photo-evidence.mjs) · [check-evidence-image.mjs](check-evidence-image.mjs) · [probe-spoofing.mjs](probe-spoofing.mjs) | [시간 제한·사진 접수](../TIMED-QUEST-EVIDENCE-CANON.md) · [위치·사진의 판정](../QUEST-SYSTEM-CANON.md#4-사진위치마감-판정) · [위치 조작 방어 검토](../research/SPOOFING-DEFENSE-REVIEW.md) |
| 장소 | [check_place_api.py](check_place_api.py) | [장소 데이터](../PLACE-DATA-CANON.md#첫-시험-api와-검증) |
| 운영 CMS | [check_quest_cms.py](check_quest_cms.py) · [check_program_admin.py](check_program_admin.py) · [check_operator_headers.py](check_operator_headers.py) · [check_access.py](check_access.py) · [check_operator_roles.py](check_operator_roles.py) | [운영 CMS와 접근 제어](../OPERATOR-SECURITY-CANON.md) |
| 계정과 본인 정보 | [check_anonymous_accounts.py](check_anonymous_accounts.py) · [check_web_oidc.py](check_web_oidc.py) · [check_own_data.py](check_own_data.py) · [check-legal-pages.mjs](check-legal-pages.mjs) | [익명 계정](../WEB-ARCHITECTURE-CANON.md#익명-계정) · [개인정보와 위치정보](../PRIVACY-CANON.md) |
| 휴대폰 점검과 현장 오류 | [check_phone.py](check_phone.py) · [check-phone.mjs](check-phone.mjs) · [check_failures.py](check_failures.py) | [휴대폰 점검과 현장 시험](../FIELD-CHECK-GUIDE.md) |
| 참가자·운영자 AI | [check_mcp_lab.py](check_mcp_lab.py) · [check_mcp_courses.py](check_mcp_courses.py) · [check_mcp_personal.py](check_mcp_personal.py) · [check_mcp_review.py](check_mcp_review.py) · [check_mcp_operator.py](check_mcp_operator.py) · [check_hosted_server.py](check_hosted_server.py) · [check-mcp-deployment.mjs](check-mcp-deployment.mjs) · [check-client-metadata.mjs](check-client-metadata.mjs) | [참가자 AI](../USER-LLM-CANON.md) · [운영 MCP](../USER-LLM-CANON.md#운영-mcp) |
| 브라우저 화면과 소리 | [browser.mjs](browser.mjs) · [check-browser.mjs](check-browser.mjs) · [check-taps.mjs](check-taps.mjs) · [check-a11y.mjs](check-a11y.mjs) · [check-sound.mjs](check-sound.mjs) · [check-sound-moments.mjs](check-sound-moments.mjs) | [UI](../design/UI-CANON.md) · [소리와 진동](../design/UI-CANON.md#소리와-진동) · [검사 브라우저](../INFRASTRUCTURE-MIGRATION-CANON.md#검사-브라우저) |
| 지도 | [check-leaks.mjs](check-leaks.mjs) · [check-map-data.mjs](check-map-data.mjs) · [audit-map-features.mjs](audit-map-features.mjs) · [check_map_bundle.py](check_map_bundle.py) · [check-map-browser.mjs](check-map-browser.mjs) · [read-osm-way.py](read-osm-way.py) · [measure-map-size.mjs](measure-map-size.mjs) | [지형 데이터와 렌더러 인계](../design/TERRAIN-DATA-CANON.md) · [탐색 지도](../WEB-ARCHITECTURE-CANON.md#탐색-지도) · [지도 조각 전달](../INFRASTRUCTURE-MIGRATION-CANON.md#지도-조각-전달) |
