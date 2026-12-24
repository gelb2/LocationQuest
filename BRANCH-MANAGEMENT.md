# 브랜치 관리 정본

[정본](CANONICAL.md#문서-등급) · [PRD 작업과 릴리스](PRD.md#작업과-릴리스)

**작업은 `develop`에서 시작해 `develop`으로 통합한다. 릴리스는 `develop`에서 `main`으로 한 방향으로 전달한다.**

| 동작 | 규칙 |
| --- | --- |
| 작업 시작 | 현재 `develop`에서 `feat/*`, `fix/*`, `docs/*`, `research/*`를 만든다. `main`에서 작업 브랜치를 만들지 않는다. 병렬 작업의 작업 브랜치는 `feat/<작업 폴더 이름>-N`이다. [배포 스크립트](.agents/team/ship.sh)가 이 이름만 받는다. |
| 배포용 임시 브랜치 | [배포 스크립트](.agents/team/ship.sh)는 작업 브랜치에 고정한 커밋에서 `ship/<역할>-<PID>` 브랜치와 별도 작업 트리를 만들어 `develop`을 합치고 시험한다. 원격에는 작업 브랜치 이름으로 올려 `develop` 대상 PR로 병합하고 `ship/*`는 올리지 않는다. 성공·실패·취소 때와 강제 종료 뒤 다음 실행 때 [배포 마감 절차](INFRASTRUCTURE-MIGRATION-CANON.md#개발운영-배포-마감)에 따라 변경과 점유, 커밋 보존 여부를 확인하고 지운다. 브랜치 훅은 `ship/*`의 시작점을 검사하지 않는다. |
| 개발 통합 | 작업 브랜치의 변경과 검사를 확인하고 `develop`으로 병합한다. 보호 브랜치에 직접 커밋하지 않는다. |
| 릴리스 | 확인한 `develop`을 `main`에 병합 커밋으로 병합한다. 기능·수정·문서 브랜치의 `main` 직접 병합을 금지한다. |
| 후속 수정·되돌리기 | 필요한 변경 또는 되돌리기 커밋을 `develop`에서 새 `fix/*`로 만들어 같은 경로로 전달한다. `main`을 `develop`으로 병합하거나 보호 브랜치의 이력을 강제로 덮어쓰지 않는다. |

**절대 규칙(2026-12-04 사용자 지시).** `develop`·`main` 병합과 배포가 끝나면 미커밋 변경과 작업 트리를 남기지 않는다. 남은 변경은 작업 브랜치에 커밋해 병합한다. `develop`과 `main`에는 직접 커밋하지 않는다. 병합된 브랜치와 작업 트리는 같은 작업에서 지운다. 원격에 없는 커밋은 먼저 원격에 올린다. 작업을 마치기 전에 `git status`, `git worktree list`, `git branch --no-merged develop`의 결과가 비었는지 확인한다.

새 작업은 `git switch -c feat/<이름> develop`로 시작한다. 로컬 통합과 릴리스에는 `git merge --no-ff <소스-브랜치>`를 사용한다. 원격을 연결한 뒤에는 PR의 같은 저장소·base·head를 확인한다. `main` 대상 PR의 head는 같은 저장소의 `develop`이어야 한다. `main`에서 `develop`으로 가는 PR과 보호 브랜치 직접 push를 금지하고, 원격 보호 설정을 적용한 뒤 실제 허용·차단 결과를 확인한다. 여러 브랜치를 한 묶음(`integrate/*`)으로 모을 때는 하나를 합칠 때마다 지도를 빌드해 [합친 화면 검사](verification/check-merge-flow.mjs)를 한 번 돌린다. 첫 화면, 탐색, 홍대, 투입 5초까지 오류가 없어야 다음 브랜치를 합친다.

로컬 검사 원본은 `.githooks/reference-transaction`이다. 현재 작업본의 `.git/hooks`에 실행 가능한 사본을 연결하고, 기존 Git LFS 훅 4개도 같은 디렉터리에서 호출하도록 했다. 새 checkout도 쓰고 있는 훅을 보존하면서 저장소별 훅 경로에 이 파일을 설치한다. 훅 원본을 바꾸면 설치본을 갱신한다. `python3 .githooks/test-branch-flow.py`는 임시 저장소에서 정상 분기·통합·릴리스와 금지 경로를 검사한다. 훅은 보호 브랜치의 직접 커밋·삭제·이력 덮어쓰기, 작업 브랜치의 다른 시작점, develop 계보에 없는 main 병합, main 전용 릴리스 커밋의 develop 유입을 확인한다. `git fetch`·`git pull` 뒤 자동 정리(`git pack-refs`)는 느슨한 ref를 packed-refs로 옮긴 다음 느슨한 파일을 지운다. 훅은 packed-refs가 잠겨 있지 않고 같은 커밋을 가리킬 때의 이 삭제만 통과시킨다. 실제 삭제는 packed-refs도 고치므로 Git이 잠근 상태에서 거절한다. 시험은 묶음 정리 뒤 main과 develop의 끝이 그대로인지, 묶인 main의 삭제·되감기를 계속 막는지 본다. Git은 커밋에 최초 브랜치 이름을 기록하지 않는다. 동일한 SHA를 가리키는 브랜치는 훅이 이름으로 구별할 수 없다. 작업 생성 명령과 PR에서 실제 소스 이름을 확인한다. 원격은 비공개 저장소 `gelb2/LocationQuest`다. 현재 GitHub 요금제에서는 비공개 저장소의 브랜치 보호를 켤 수 없다(2026-12-04, API 403). 보호 브랜치 규칙은 로컬 훅과 PR에서 지킨다. [Git 훅 문서](https://git-scm.com/docs/githooks)

LocationQuest는 위 브랜치 판정 뒤 루비얀카 정답지를 적용한다. 작업 브랜치에는 기능 후보를, develop과 main에는 통합 후보를 넣는다. 공식 패키지와 기존 훅을 연결하는 절차는 [루비얀카 실행 절차](LUBYANKA-ORACLE.md)에 있다.

검증을 마친 작업 단위마다 작업 브랜치에 커밋하고 판정 근거와 커밋을 연결한다. 다음 작업은 그 커밋에서 이어간다.
