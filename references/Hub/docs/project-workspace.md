# GameDev 작업 위치

현행 허브는 ProjectGameDev 저장소이며 로컬 준비 경로는 `/Users/sokol/Git/ProjectGameDev-Hub`다.

- HeavyMach: `HeavyMach/` 독립 저장소. 해당 AGENTS·README·정본부터 읽는다.
- Unity: [독립 저장소](https://github.com/gelb2/ProjectGameDevUnity). 이 Mac의 작업본은 2026-11-27에 제거했다. 당시 변경은 로컬 복구 저장소의 `feat/continue-unity` 커밋 `e7e5f57d`에 있다. 복구 저장소는 `~/Documents/Codex/2026-11-27/unity-recovery/ProjectGameDevUnity.git`다.
- MachDefense: `MachDefense/` 독립 공개 저장소. [개발 진입](../MachDefense/AGENTS.md)과 [현재 인계](../MachDefense/HANDOVER-CURRENT.md)를 읽는다. HeavyMach 1의 원본 분석·호환 실행·소스 재구현 절차를 적용하며 기존 hm-defense 포크를 개발 기반으로 두지 않는다.
- 공통 지침·프로젝트 연결: 허브 루트.

HeavyMach 2는 [독립 공개 저장소](https://github.com/gelb2/HeavyMach2)다. 이 Mac의 checkout은 `/Users/sokol/Git/ProjectGameDev-Hub/HeavyMach2`에 있다. 해당 저장소의 `AGENTS.md`와 `docs/canonical.md`부터 읽는다. 허브의 `origin/main`은 HeavyMach 2 커밋을 서브모듈로 지정한다.

세 게임의 원본 IPA는 저장소 밖에 보관하며 GitHub·LFS·릴리스·보고 사이트·외부 분석 서비스에 올리지 않는다. 비공개 저장소도 예외가 아니다. [MachDefense 준비 결과](machdefense-setup-20261104.md)를 참고한다.

기존 `/Users/sokol/Git/ProjectGameDev`는 분리 전 제작 이력과 복구 자료를 보존한다. 이를 새 허브 main에 통째로 병합하지 않는다. 기존 기록의 절대 경로는 당시 증거 위치다. 분리 전 Unity 변경은 `9ae084c0`에 커밋한 뒤 Unity 작업 경로만 작업 트리에서 제거했다.

## 로컬 프로젝트와 최신 빌드

| 경로 | 내용 |
|---|---|
| `ProjectGameDev-Hub/HeavyMach/` | HeavyMach 1 소스 복원. `Compatibility/`는 원본 IPA의 동작을 비교하는 iOS 호환 실행기다. |
| `ProjectGameDev-Hub/HeavyMach2/` | HeavyMach 2 소스 복원. |
| `ProjectGameDev-Hub/MachDefense/` | MachDefense 소스 복원. |
| `ProjectGameDev-Hub/Builds/` | 세 게임의 최신 정식·치트 패키지와 현재 실행본 링크. |
| `ProjectGameDev-Hub/Media/` | 게임별 녹화·이미지·GIF. |
| `ProjectGameDev-Hub/Measurements/` | 게임별 Instruments 원시 계측과 검사 로그. |
| `ProjectGameDev-Hub/Toolchains/` | 빌드 도구와 SDK. |
| `ProjectGameDev-Hub/Recovery/` | 닫은 작업 사본의 고유 입력과 복구 기준. |
| `ProjectGameDev-Hub/GameDevResearch/` | 복원·배포 도구 조사와 프로토타입. |
| `ProjectGameDev` | 분리 전 Git 이력과 복구 자료. 중복된 `HeavyMach/` 및 이전 iOS 호환 실행용 `iOS Proj/` 작업 폴더는 이 Mac에서 제거했다. |

두 폴더의 허브 원격 주소는 `gelb2/ProjectGameDev`다. 각 게임은 허브 아래에 별도 Git 저장소를 둔다. Unity 작업본은 제거했고 기존 Git 커밋 연결과 복구 자료를 보존한다.

## 광고 표시 금지 — 2026-11-04

사용자 지시: HeavyMach 1·HeavyMach 2·MachDefense 모두 광고를 표시하지 않는다. 원본 호환판과 소스 재구현판, 모든 플랫폼에 적용한다. 광고 배너·전면 광고·보상형 광고를 추가하지 않고 광고를 요청하지 않는다. 원본에 광고 API 호출이 있으면 광고를 표시하지 않는 호환 처리를 마련한다. 원본 IPA는 수정하지 않는다.
