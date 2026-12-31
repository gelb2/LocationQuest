# 자료 색인

[기록](CANONICAL.md#문서-등급) · 2026-12-02 · [PRD 문서 권한과 변경 순서](PRD.md#문서-권한과-변경-순서)

2026-12-02에 로컬 Git 객체에서 선택 보존한 자료다. 세 복원 게임은 로컬 main, 연구는 당시 HEAD, Unity는 복구 브랜치를 사용했다. 원격 최신 여부는 재조회하지 않았다.

외부 문서 사본의 원문과 해시는 보존한다. 이 색인에서 [LocationQuest PRD](PRD.md)와 외부 출처를 연결한다. 원문의 상대 링크는 원래 저장소 문맥이며, 선택 사본에 대상이 없을 수 있다. 전체 경로 목록과 source-manifest.json의 저장소·커밋·경로로 원문을 찾는다. 과거 문서의 작업 지시는 LocationQuest의 실행 지시가 아니다.

`references/`는 비교용 사본이며 실행 가능한 게임 프로젝트나 LocationQuest의 구현이 아니다. 파일별 원래 저장소·커밋·경로·SHA-256은 [출처 목록](evidence/source-manifest.json)에 있다. 기존 게임·연구 원본·저장 데이터는 변경하지 않았다. IPA, 게임 에셋 묶음, 설치 패키지와 Candidate 비공개 원문은 복사하지 않았다. 연구 자료의 공개나 외부 게시도 하지 않았다.

## LocationQuest 성능 진단

- [트러블슈팅의 재사용 경로](TROUBLESHOOTING.md#재사용-경로) · [좌표 배열과 바이트 대조](TROUBLESHOOTING.md#좌표-배열을-만들던-경로와-바이트-대조)
- [프레임 인계](records/FRAME-HANDOVER-20261228.md) · [엔진 진단의 후속 GPU 기록](records/ENGINE-DIAGNOSIS-20261227.md#2026-12-29-정정)

## 서울 명소 사진

[이미지 보관 기준](design/TERRAIN-DATA-CANON.md#사진과-이미지-보관) · [사진 주소·크기·SHA-256 목록](game-map/tools/factory/landmarks/photo-sources.jsonl) · [복구 명령과 표본 대조](records/LANDMARK-PHOTO-SOURCES-20261221.md#다시-받는-명령)

## Gemini

- [ht_03_3_3d.html](references/Gemini/ht_03_3_3d.html): 사용자가 Gemini와 만든 HT-03 3연장 초중전차 시안의 원본. 2026-12-19에 받은 그대로이며 고치지 않는다. SHA-256 `5aeeea03bd982aa6745ed0eb641ab33b71fed1497def96edfc2f8d5b419c1d65`
- [ht_01_molot_3d.html](references/Gemini/ht_01_molot_3d.html): 사용자가 Gemini와 만든 HT-01 호위전차와 몰로트 강하 컨테이너의 통합 시안 원본(`ht_03_ht_01_3d.html`). 2026-12-24에 받은 그대로이며 고치지 않는다. SHA-256 `bbde761e3facc9c655ba292ceb58b408b147afc0aeba2a7abc34aef0341dc769`

- [argos_ci_3_6.html](references/Gemini/argos_ci_3_6.html) · 사용자가 Gemini에서 가져온 아르고스 광고 원본. 2026-12-29에 받은 HTML 그대로 보존했다. SHA-256 `6d7f0c48bc0eef9f54249380c366bb41d5ecb7d09f3d1f704d20e0f468f803a2`

## Hub

- [AGENTS.md](references/Hub/AGENTS.md)
- [docs/project-workspace.md](references/Hub/docs/project-workspace.md)
- [HANDOVER-FIRST-FUNCTIONAL-CHANGE.md](references/Hub/HANDOVER-FIRST-FUNCTIONAL-CHANGE.md)

## HeavyMach

- [docs/public/architecture.md](references/HeavyMach/docs/public/architecture.md)
- [docs/public/validation.md](references/HeavyMach/docs/public/validation.md)
- [docs/public/build-and-install.md](references/HeavyMach/docs/public/build-and-install.md)
- [docs/usability-todo.md](references/HeavyMach/docs/usability-todo.md)
- [LICENSE-SCOPE.md](references/HeavyMach/LICENSE-SCOPE.md)
- [ASSET-LICENSES.md](references/HeavyMach/ASSET-LICENSES.md)
- [CMakeLists.txt](references/HeavyMach/CMakeLists.txt)
- [Sources/Core/GameSession.hpp](references/HeavyMach/Sources/Core/GameSession.hpp)
- [docs/current-status.md](references/HeavyMach/docs/current-status.md)
- [Sources/Core/GameSession.cpp](references/HeavyMach/Sources/Core/GameSession.cpp)
- [docs/reviews/kamov-armament-hotfix-20261109.md](references/HeavyMach/docs/reviews/kamov-armament-hotfix-20261109.md)
- [tools/prepare_unit_data.md](references/HeavyMach/tools/prepare_unit_data.md)
- [docs/rendering-policy.md](references/HeavyMach/docs/rendering-policy.md)
- [docs/reviews/new-unit-resource-hotfix-20261109.md](references/HeavyMach/docs/reviews/new-unit-resource-hotfix-20261109.md)

## HeavyMach2

- [docs/public/architecture.md](references/HeavyMach2/docs/public/architecture.md)
- [docs/feature-verification.md](references/HeavyMach2/docs/feature-verification.md)
- [docs/technology-and-assets.md](references/HeavyMach2/docs/technology-and-assets.md)
- [docs/todo.md](references/HeavyMach2/docs/todo.md)
- [docs/public/build-and-install.md](references/HeavyMach2/docs/public/build-and-install.md)
- [LICENSE-SCOPE.md](references/HeavyMach2/LICENSE-SCOPE.md)
- [CMakeLists.txt](references/HeavyMach2/CMakeLists.txt)
- [Sources/Core/Session/GameSession.hpp](references/HeavyMach2/Sources/Core/Session/GameSession.hpp)
- [Sources/Core/Session/GameSession.cpp](references/HeavyMach2/Sources/Core/Session/GameSession.cpp)
- [tests/SaveTests.cpp](references/HeavyMach2/tests/SaveTests.cpp)
- [docs/design-and-asset-rules.md](references/HeavyMach2/docs/design-and-asset-rules.md)

## MachDefense

- [docs/design.md](references/MachDefense/docs/design.md)
- [docs/current-status.md](references/MachDefense/docs/current-status.md)
- [docs/usability-todo.md](references/MachDefense/docs/usability-todo.md)
- [docs/module-audit-20261105.md](references/MachDefense/docs/module-audit-20261105.md)
- [docs/public/architecture.md](references/MachDefense/docs/public/architecture.md)
- [LICENSE-SCOPE.md](references/MachDefense/LICENSE-SCOPE.md)
- [CMakeLists.txt](references/MachDefense/CMakeLists.txt)
- [Modules/core-sources.cmake](references/MachDefense/Modules/core-sources.cmake)
- [Sources/Core/Session/GameSession.cpp](references/MachDefense/Sources/Core/Session/GameSession.cpp)
- [docs/evidence/crossfire-lockon-20261127.md](references/MachDefense/docs/evidence/crossfire-lockon-20261127.md)
- [docs/evidence/su33-laser-width-20261129.md](references/MachDefense/docs/evidence/su33-laser-width-20261129.md)
- [docs/rendering-policy.md](references/MachDefense/docs/rendering-policy.md)
- [docs/evidence/new-unit-art-errors-20261108.md](references/MachDefense/docs/evidence/new-unit-art-errors-20261108.md)

## Unity

- [README.md](references/Unity/README.md)
- [docs/current-work.md](references/Unity/docs/current-work.md)
- [HANDOVER-FIRST-FUNCTIONAL-CHANGE.md](references/Unity/HANDOVER-FIRST-FUNCTIONAL-CHANGE.md)
- [game/Packages/manifest.json](references/Unity/game/Packages/manifest.json)
- [game/ProjectSettings/ProjectVersion.txt](references/Unity/game/ProjectSettings/ProjectVersion.txt)
- [art/production/current.json](references/Unity/art/production/current.json)
- [docs/art-production.md](references/Unity/docs/art-production.md)
- [docs/next-art-production-plan.md](references/Unity/docs/next-art-production-plan.md)

## GameDevResearch

- [README.md](references/GameDevResearch/README.md)
- [docs/readiness.md](references/GameDevResearch/docs/readiness.md)
- [docs/evidence/readiness-20261109.json](references/GameDevResearch/docs/evidence/readiness-20261109.json)
- [docs/boat-reproduction-plan.md](references/GameDevResearch/docs/boat-reproduction-plan.md)
- [docs/autonomous-graphics-plan.md](references/GameDevResearch/docs/autonomous-graphics-plan.md)
- [research/TODO.md](references/GameDevResearch/research/TODO.md)
- [research/analysis/open-crab-graphics-20261109.md](references/GameDevResearch/research/analysis/open-crab-graphics-20261109.md)
- [research/analysis/sakura-crossing-20261114.md](references/GameDevResearch/research/analysis/sakura-crossing-20261114.md)
- [research/analysis/sakura-crossing-runtime-20261114.json](references/GameDevResearch/research/analysis/sakura-crossing-runtime-20261114.json)
- [prototypes/harbor-scene/package.json](references/GameDevResearch/prototypes/harbor-scene/package.json)
- [prototypes/harbor-scene/src/simulation.ts](references/GameDevResearch/prototypes/harbor-scene/src/simulation.ts)
- [prototypes/harbor-scene/src/main.ts](references/GameDevResearch/prototypes/harbor-scene/src/main.ts)
- [tools/build_boat.py](references/GameDevResearch/tools/build_boat.py)
- [research/external-webgames-20261108/report.md](references/GameDevResearch/research/external-webgames-20261108/report.md)
- [research/external-webgames-20261108/resumed-findings.md](references/GameDevResearch/research/external-webgames-20261108/resumed-findings.md)
- [research/external-webgames-20261108/sources.md](references/GameDevResearch/research/external-webgames-20261108/sources.md)
- [research/analysis/open-crab-graphics-evidence-20261109.json](references/GameDevResearch/research/analysis/open-crab-graphics-evidence-20261109.json)

## Zenith 거지맵 자료

- [마스터 플랜 원문 전체](references/Zenith/research/canonical/RESEARCH_MASTER_PLAN.md)
- [경쟁 조사 중 거지맵 관련 원문](references/Zenith/research/live/RESEARCH_COMPETITIVE_LANDSCAPE-lines-1044-1048.md)
- [원본·사본 확인 기록](evidence/zenith-reference-20261202.json)
- [공식 자료 재분석](research/PLACE-DATA-REVIEW.md)
