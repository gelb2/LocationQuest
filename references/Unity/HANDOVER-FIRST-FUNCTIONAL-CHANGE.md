# 다음 작업 인계: 최초 핵심 기능 변경 커밋 필수 검사

기록일: 2026-10-14. 대상: GameDev.

## 최신 후속 인계 — 2026-10-14 재검사까지

다음 작업은 [기능 복구·재검사 인계](docs/handoff-20261014-functional-recheck.md)를 함께 읽는다. 아래 본문은 최초 복구 당시 기록으로 보존한다. 후속 조사·수정 결과가 있는 항목은 연결 문서가 최신이다.

최종 차체·외형 PlayMode 22개와 이동/외형 EditMode 127개는 통과했다. 앞선 전체 PlayMode는 481개 중 471통과·2실패·8건너뜀이며 최종 차체 수정 전 결과다. 전체 정상화는 미완료다. 리플레이와 할당 예산의 간헐 실패, C1/Rover/Sentry 증거, 메시 예산 문제가 남았다. Rover/Sentry는 macOS에서도 importer 차이로 실패했으므로 아래의 대상 차이만으로 설명하지 않는다. 제품 수정 15파일은 미커밋이며 기존 복구를 다시 실행하지 않는다.

사용자 원문: “4프로젝트에 핸드오버 남겨서, 다음 작업 시작할때 기능 변경 생긴 가장 첫 커밋이 뭔지 반드시 검사하게끔 명시해놔”

## 다음 작업 시작 시 반드시 수행

1. 아래 완료 조사·복구·검증 증거를 먼저 읽고 현재 HEAD·브랜치·dirty 상태와 대조한다. 실제 제품 저장소는 `/Users/sokol/Git/ProjectGameDev`다. 로컬 제작 브랜치와 원격 develop/main을 혼동하지 않는다.
2. 최초 핵심 기능 변경 커밋의 기존 조사에서 SHA·부모·동작 차이·귀속 근거·로컬/원격/운영 반영 구분을 확인한다. 유효한 원본 증거를 재사용하고 현재 상태와 달라진 부분만 기록한다. 전체 조사를 처음부터 반복하라는 지시가 아니다.
3. 완료한 13경로 복구와 원격 6파일 역적용을 다시 revert/reset하거나 기능을 다시 수정하지 않는다. 원본·기존 작업·DB·실패 증거·테스트 기준을 보존한다.
4. 새 증거, 복구 뒤의 후속 변경, 구체적인 실패가 있을 때만 관련 범위를 추가 조사한다. 날짜·작성자·제목만으로 귀책을 정하지 않는다. 이미 남겨 둔 32개 실패는 아래 분류와 비교해 좁혀 조사한다.
5. 부모 커밋을 마지막 정상 배포로 추정하지 않는다. 증거를 찾지 못하면 해당 항목을 미확정으로 기록한다. 증거 부재만으로 완료한 복구를 재실행하지 않는다. 이 진입 검사는 자동 롤백·신규 기능·배포 지시가 아니다.

## 완료한 조사 — 현재 상태와 대조할 기준

- 기존 기록의 최초 연결 커밋(firstLinkedCommit): `d495d8aa8177a529d20b77974a8f96ced01e8e32`.
- 당시 개입 전 부모(preInterventionParent): `6935c919fcd120295e02ac6944290653dd70ed3f`.
- 위 부모는 **정상 운영 배포가 증명된 커밋이라는 뜻이 아니다**. 다음 작업에서는 이 조사 근거를 현재 상태와 대조한다. 더 이른 변경을 보여 주는 새 증거가 있을 때만 해당 귀속을 추가 조사한다.
- 현재 Git 객체에서 읽은 메타데이터(전체 SHA / 부모 / 작성 시각 / 커밋 시각 / 제목):

```text
d495d8aa8177a529d20b77974a8f96ced01e8e32
6935c919fcd120295e02ac6944290653dd70ed3f
2026-10-12T22:36:53+09:00
2026-10-12T22:36:53+09:00
수정: 게임 캡처 실패 복구와 베이크 사전검사 경계 보강
```

원본 조사 근거: `/Users/sokol/Documents/Codex/2026-10-13/harness-scheduler-continuation/outputs/rollback-scope-20261014/scope.json`, 같은 디렉터리의 `report.md`, `verification.json`. 원본 증거를 덮어쓰지 말고 새 검사 결과를 별도 파일에 저장하고 이 문서에 그 위치를 연결한다. 증거 파일을 찾지 못하면 확인한 것으로 처리하지 않는다.

## 완료한 복구와 검증

- 로컬 제작 브랜치 `feat/playable-game-20260908`에서 7개 개입 커밋의 선택 13경로를 복구했다. 복구 커밋은 `678266df1679931d45c9639d757d6751b08dffe3`다. 13경로 모두 개입 전 `6935c919`의 blob 또는 파일 없음과 일치한다. 이 브랜치 전체는 원격에 push하지 않았다.
- 원격 develop에 별도로 추가했던 `ed396439`의 4파일과 `daf87358`의 2파일은 해당 추가분만 역적용했다. [PR 36](https://github.com/gelb2/ProjectGameDev/pull/36), 병합 `b018a04428545a841948337531d56d5cf2942ac3`. 로컬에서 원래 존재했던 파일의 복구와 원격 신규 파일 6개 제거를 구분한다.
- `game/Assets` 전체(제품·테스트·메타데이터), `game/ProjectSettings`, `tools/blender`의 Git 트리와 작업 파일이 개입 전과 같음을 확인했다. 근거 `baseline-tree-proof.json`. 이 범위의 복구를 다시 실행하지 않는다.
- Python 16개, 직접 영향 EditMode 10개, Campaign PlayMode 1개를 통과했다. 실제 벽 차폐·점프 추적·발사·피격·일시정지와 재개를 확인했다.
- 최초 광범위 실행의 JSON은 실패 목록이 잘렸지만 후속 실행의 고유 XML을 보존했다. UTC 2026-10-14 03:51:29–03:52:12 재검증은 **총 800, 통과 768, 실패 32, 건너뜀 0**이다. 전체 정상화 완료가 아니다.
- 복구 당시 기존 dirty 29개와 사용자 문서 6개를 보존했다. 후속 검사에서도 해당 29개와 추가 보호한 clean EditorSettings.asset의 해시·상태가 유지됐다. 문서 인계 변경은 이 제품 복구와 별도다.

복구 근거: `/Users/sokol/Documents/Codex/2026-10-13/harness-scheduler-continuation/outputs/game-restore-preparation/RESULT.md`, 같은 디렉터리 `restored-blob-proof.json`, `final-preservation.json`.
재검증 근거: `/Users/sokol/Documents/Codex/2026-10-13/harness-scheduler-continuation/outputs/game-failure-recheck-20261014/RESULT.md`, 같은 디렉터리 `baseline-tree-proof.json`, `broad-edf14f7d.xml`, `broad-failures.json`, `runtime-diagnostics.json`, `preservation-final.json`.

## 배포 상태

핵심 기능 개입 변경의 APK 운영 배포 기록은 발견하지 못했다. 이번 복구에서 새 APK를 배포하지 않았다. PR 병합과 로컬 Unity 검사를 APK 배포 완료로 보고하지 않는다. 운영 APK의 정상 상태를 이번 검사로 확인했다고 주장하지 않는다.

## 남은 실패와 미확정 범위

| 남은 실패 | 수 | 확인한 원인과 한계 |
|---|---:|---|
| C1 surface receipt | 2 | 기대 producer SHA `2a07856d…`와 현재/개입 전 producer `da945e88…` 불일치. 원본 receipt SHA는 고정 기대값과 같다. 이번 복구가 만든 producer 변경은 아니다. |
| Rover publication | 25 | 원본 StandaloneOSX 캡처와 현재 iOS 대상이 다르다. |
| Sentry publication | 2 | 원본 StandaloneOSX 캡처와 현재 iOS 대상이 다르다. |
| Sentry normal transfer | 2 | 실제 iOS 텍스처는 ASTC_4x4지만 원본 검사는 RGBA32 및 SetPixels32를 요구한다. importer 설정은 개입 전과 동일하다. |
| Cat03 descriptor | 1 | Unity Material/PropertyBlock 색상 왕복에서 0.3이 0.299999952로 바뀌어 완전 일치 비교에 실패한다. 제품을 호출하지 않은 최소 왕복에서도 재현했다. 기준은 변경하지 않았다. |

현재 실패가 우리 제품 변경 때문에 생겼다는 귀책은 입증되지 않았다. 개입 전과 같은 파일을 현재 iOS 환경에서 재검증한 결과이며, 최초 개입 당시 환경에서도 동일하게 실패했다는 뜻은 아니다. iOS 상태는 한국 시각 10월 13일 08:57 기록에도 있지만 전환 행위자·최초 시점은 미확정이다. 사용자 제작 설정일 수 있어 현재 대상을 바꾸지 않았다. macOS 환경 재검증과 운영 APK 실기기 정상 여부는 미확인이다. 이후 작업은 이 남은 범위와 새 지시에 한정하며 원본 증거나 테스트 기준을 바꿔 통과시키지 않는다.
