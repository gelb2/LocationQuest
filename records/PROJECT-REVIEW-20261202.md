# 허브 하위 프로젝트 조사

[기록](../CANONICAL.md#문서-등급) · 2026-12-02 · [LocationQuest PRD](../PRD.md)

2026-12-02 로컬 기준이다. 허브 루트의 독립 Git 저장소, 허브 Git 연결, 각 저장소의 worktree 목록을 대조했다. 게임·연구 대상은 HeavyMach, HeavyMach2, MachDefense, Unity, GameDevResearch다. LocationQuest는 이번 자료 수집 대상이다. Compatibility는 원본 비교용 실행기이며 별도 신작 게임으로 세지 않는다.

## 저장소와 판본

| 대상 | 이번 자료 기준 | 기본 작업 폴더와 차이 |
|---|---|---|
| HeavyMach | 로컬 main `1e220c1a` | 기본 HEAD `df603d01`, feat/ground-aa. 기본 폴더의 10월 문서만으로 11월 구현을 판단할 수 없음 |
| HeavyMach2 | 로컬 main `806c9e7e` | 기본 HEAD `10ff0660`, 문서 작업 브랜치와 미커밋 변경 존재 |
| MachDefense | 로컬 main `450b4487` | 기본 HEAD `410fdb86`, 과거 HUD 작업과 문서 수정 보존. main에는 후속 공습·배포 내용 존재 |
| Unity | 복구 브랜치 `e7e5f57d` | 허브 아래 작업 checkout 없음. Documents/Codex의 bare Git 저장소에서 조회 |
| GameDevResearch | HEAD `ff3ee8af` | 조사 시작 시 clean. 자체 시제품과 외부 사례 연구 보유 |

전체 SHA·브랜치·dirty 상태·worktree는 [관측값](../evidence/repositories.json)에 있다. 로컬 main과 실제 원격 최신·설치된 앱의 버전은 같은 것으로 간주하지 않는다.

## HeavyMach 1

횡스크롤 2D 게임이다. C++20의 GameSession·전투·월드·저장과 Apple·Android·Web/Wasm·Tauri 연결이 있다. CMake의 실제 소스·검사 등록과 GameSession의 start/tick/touch를 대조했다. 기존 원작뿐 아니라 신규 항공기·지상 유닛을 추가한 경험이 있다.

재사용 판단에 유용한 것은 파츠·무기·맵 데이터 연결, 작은 이미지의 조립·포구·회전, 터치·기울기·키보드, 일반/치트 구성 분리, 저장과 배포 검증 방식이다. 현행 exporter는 원본 RawData와 authoring JSON을 읽어 RuntimeData를 만든다. 과거 C++ 전용 유닛 등록 감사와 그 후 데이터 경로 수정 기록을 구분해야 한다.

원작 소스를 확보한 사례로 쓰지 않는다. 호환 실행기와 새 C++ 복원 제품도 구분한다. 원작 수치와 데이터에 결합된 게임 코드를 범용 2D 엔진으로 바로 옮길 수 있다고 단정하지 않는다.

근거: [구조](../references/HeavyMach/docs/public/architecture.md), [GameSession](../references/HeavyMach/Sources/Core/GameSession.cpp), [유닛 제작](../references/HeavyMach/tools/prepare_unit_data.md), [후속 자원 수정](../references/HeavyMach/docs/reviews/new-unit-resource-hotfix-20261109.md), [검증 범위](../references/HeavyMach/docs/public/validation.md).

## HeavyMach 2

2D 월드 이동·전투에 장비·상점·기지·포털·임무·보상을 연결한 사례다. GameSession의 enterField/acceptMission/claimMission/equip/save와 공통 코어 빌드 등록을 확인했다. UI 배치·입력·파츠 표현도 공통 코어에 두고 Apple·Android·웹·Tauri에서 소비한다.

새 요청에 탐색·장비 조립·인벤토리·임무 상태가 있으면 우선 참고할 자료다. 일반판과 HD 자원의 대응, 표시 크기와 게임 좌표 분리, 저장 왕복·복구코드도 검토 근거다. 이것은 위치 기반 서비스·서버 퀘스트 시스템을 구현했다는 뜻이 아니다.

기능별 근거에는 모든 공격 분기·BOT 획득/복귀·일부 시설 출입과 장시간 기기 실행의 남은 범위가 명시돼 있다. 공통 코드 검사와 전체 원작 동등성은 별개다.

근거: [구조](../references/HeavyMach2/docs/public/architecture.md), [GameSession](../references/HeavyMach2/Sources/Core/Session/GameSession.cpp), [기능별 근거](../references/HeavyMach2/docs/feature-verification.md), [디자인·에셋](../references/HeavyMach2/docs/design-and-asset-rules.md), [저장 검사](../references/HeavyMach2/tests/SaveTests.cpp).

## MachDefense

2D 전장에서 유닛 생산·배치·교전·강화·미션 진행을 다루는 사례다. 공통 코어·음향 모듈, 플랫폼 호스트, GameSession의 tick/touch/scrollProduction/setActive/resize를 확인했다. 후속 main에는 크로스파이어 락온과 적 공습이 포함된다.

다수 유닛·방어·생산 대기열·HUD·자원 소비를 요구하는 새 게임의 구조와 검증 항목에 참고할 수 있다. v0.8.6 문서에는 웹 갱신·오프라인과 플랫폼별 시작/빌드 확인 범위를 따로 적었다. 전체 스테이지 공습·화면 가독성 검사는 남아 있다.

기본 checkout의 ‘Android 미구현’ 문구를 현행 제품 상태로 옮기면 오류가 된다. main 문서와 실제 소스·빌드 등록을 기준으로 비교해야 한다.

근거: [구조](../references/MachDefense/docs/public/architecture.md), [GameSession](../references/MachDefense/Sources/Core/Session/GameSession.cpp), [상태](../references/MachDefense/docs/current-status.md), [TODO](../references/MachDefense/docs/usability-todo.md), [신규 미술 오류 사례](../references/MachDefense/docs/evidence/new-unit-art-errors-20261108.md).

## Unity

고정된 횡스크롤 전투 화면에 3D 유닛·지형·재질·조명을 넣은 제작 기반이다. 자유 시점 3D 게임 전체를 완성한 근거로 확대하지 않는다. Blender 원본→UV/PBR 베이크→Unity GUID·재질·카탈로그→실제 Campaign 소비로 이어지는 제작 규칙과 현재 자산 목록이 남아 있다.

전투·캠페인·보스·저장·모바일 실행의 과거 기록을 보유한다. 최신 복구 커밋의 문서는 그래픽 목표 미달, 일부 유닛 비례와 자산 제작 미완료를 명시한다. 10월 복구 검증은 800개 중 768 통과·32 실패다. 이번에 재실행한 결과가 아니다.

기존 연구는 당시 checkout에서 베이크 출력 213개가 없고 보존 사본은 해시가 일치했다고 기록했다. 현재는 checkout 자체가 제거됐다. Git 객체 존재만으로 LFS·베이크 입력까지 완전하게 복원된다고 결론 내릴 수 없다. 새 요청이 Unity를 요구하면 해당 자원과 최소 장면 재실행을 먼저 검증할 근거다.

근거: [현재 작업 기록](../references/Unity/docs/current-work.md), [아트 제작 경로](../references/Unity/docs/art-production.md), [자산 목록](../references/Unity/art/production/current.json), [복구 및 남은 실패](../references/Unity/HANDOVER-FIRST-FUNCTIONAL-CHANGE.md).

## GameDevResearch

| 자료 | 확보한 능력·관측 | 미완료·한계 |
|---|---|---|
| harbor-scene | 자체 Blender 어선 생성·GLB·Three.js 장면, 자동항해·정지·초기화·수동 전환. 이번 타입 검사·동작 4개 통과 | 작은 준비 장면. 완결된 게임·정교한 어선·모바일 성능 근거가 아님 |
| OPEN CRAB | 배포 코드·모델·물·협곡·선원·갈매기·후처리 분석과 과거 실행 | 외부 사례의 분석. 제작자의 시간·AI 기여 미확인. 우리 재현 구현 완료가 아님 |
| 전용 어선 계획 | 원본/제작본 전환, 재질·노드·시간·고정 카메라 비교 설계 | boat-study 구현 폴더 없음. 첫 전용 뷰어는 TODO |
| Sakura Crossing | 재사용 건물·소품·재질·배치, 고정 카메라·시간 제어 연구. 과거 빌드와 첫 화면 확인 | 이동 입력 미검증, 색 보정 토글 결함·재질 경고·종료 시 정리 누락 기록 |
| Unity·웹 제작 비교 | UV·Boolean·출력 연결·실제 게임 크기 문제와 기술 대안 비교 | 과거 관측이다. 새 게임 일정이나 생산성 수치를 보장하지 않음 |
| Candidate 분석 보존본 | 세션·사례·모델 비교 실험 계획의 비공개 연구 자료로 등록 | 게임 구현 근거가 아님. 비교 실험 미실행. 이 폴더로 원문을 복사하지 않음 |

근거: [준비 점검](../references/GameDevResearch/docs/readiness.md), [harbor-scene 소스](../references/GameDevResearch/prototypes/harbor-scene/src/main.ts), [Blender 생성 도구](../references/GameDevResearch/tools/build_boat.py), [외부 사례 후속 관측](../references/GameDevResearch/research/external-webgames-20261108/resumed-findings.md), [Sakura 분석](../references/GameDevResearch/research/analysis/sakura-crossing-20261114.md).

허브의 Builds·Media·Measurements·Recovery·Toolchains는 산출물·증거·도구 보관 위치다. prompt-engineering은 기획·작업 지침이다. 이를 별도 구현 게임이나 검증된 제작 능력으로 세지 않았다. 각 게임의 추가 worktree는 같은 제품의 후속·미완료 작업이며 목록에 보존했다. 모든 작업 사본의 미커밋 코드를 전수 감사한 것은 아니다.
