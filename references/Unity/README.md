# GameDev Unity 게임

독립 저장소 `gelb2/ProjectGameDevUnity`다. `AGENTS.md`와 `docs/current-work.md`에서 시작한다. Unity Hub에서 `game/`을 연다. 아트 원본은 `art/`, 도구는 `tools/`이며 기존 경로 관계를 유지했다.

Git LFS가 필요하다. clone 후 `git config core.hooksPath .githooks`와 `git lfs pull`을 실행한다. 브랜치는 작업 브랜치→develop→main 순서로 통합한다. HeavyMach v0.9 태그는 이 저장소에 적용하지 않는다.

분리 전 커밋과 대응 이력은 `docs/migration/commit-map.txt`에 있다. 기존 `/Users/sokol/Git/ProjectGameDev` 작업 폴더는 원본·미커밋 작업·Unity 캐시·빌드·검사 증거로 보존했다. 새 checkout의 미커밋 작업은 원본에서 복사한 것이며 추가 구현이나 검사 통과로 세지 않는다.
