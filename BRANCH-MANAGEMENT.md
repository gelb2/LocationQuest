# 브랜치 관리 정본

[정본](CANONICAL.md#문서-등급) · [PRD 작업과 릴리스](PRD.md#작업과-릴리스)

**작업은 `develop`에서 시작해 `develop`으로 통합한다. 릴리스는 `develop`에서 `main`으로 한 방향으로 전달한다.**

| 동작 | 규칙 |
| --- | --- |
| 작업 시작 | 현재 `develop`에서 `feat/*`, `fix/*`, `docs/*`, `research/*`를 만든다. `main`에서 작업 브랜치를 만들지 않는다. 병렬 작업의 작업 브랜치는 `feat/<작업 폴더 이름>-N`이다. [배포 스크립트](.agents/team/ship.sh)가 이 이름만 받는다. |
| 배포용 임시 브랜치 | [배포 스크립트](.agents/team/ship.sh)는 작업 브랜치에 고정한 커밋에서 `ship/<역할>-<PID>` 브랜치와 별도 작업 트리를 만들어 `develop`을 합치고 시험한다. 원격에는 작업 브랜치 이름으로 올려 `develop` 대상 PR로 병합하고 `ship/*`는 올리지 않는다. 성공·실패·취소 뒤 커밋을 보존했는지, 남은 변경과 사용 중인 작업이 있는지 확인하고 정리한다. 강제 종료 뒤에는 다음 실행 때 같은 확인을 한다. [배포 마감 절차](INFRASTRUCTURE-MIGRATION-CANON.md#개발운영-배포-마감) 브랜치 훅은 `ship/*`의 시작점을 검사하지 않는다. |
| 개발 통합 | 작업 브랜치의 변경과 검사를 확인하고 `develop`으로 병합한다. 보호 브랜치에 직접 커밋하지 않는다. |
| 릴리스 | 확인한 `develop`을 `main`에 병합 커밋으로 병합한다. 기능·수정·문서 브랜치의 `main` 직접 병합을 금지한다. |
| 후속 수정·되돌리기 | 필요한 변경 또는 되돌리기 커밋을 `develop`에서 새 `fix/*`로 만들어 같은 경로로 전달한다. `main`을 `develop`으로 병합하거나 보호 브랜치의 이력을 강제로 덮어쓰지 않는다. |

**절대 규칙(2026-12-04 사용자 지시).** `develop`·`main` 병합과 배포가 끝나면 미커밋 변경과 작업 트리를 남기지 않는다. 남은 변경은 작업 브랜치에 커밋해 병합한다. `develop`과 `main`에는 직접 커밋하지 않는다. 병합된 브랜치와 작업 트리는 같은 작업에서 지운다. 원격에 없는 커밋은 먼저 원격에 올린다. 작업을 마치기 전에 `git status`, `git worktree list`, `git branch --no-merged develop`의 결과가 비었는지 확인한다.

새 작업은 `git switch -c feat/<이름> develop`로 시작한다. 로컬 통합과 릴리스에는 `git merge --no-ff <소스-브랜치>`를 사용한다. 원격을 연결한 뒤에는 PR의 같은 저장소·base·head를 확인한다. `main` 대상 PR의 head는 같은 저장소의 `develop`이어야 한다. `main`에서 `develop`으로 가는 PR과 보호 브랜치 직접 push를 금지하고, 원격 보호 설정을 적용한 뒤 실제 허용·차단 결과를 확인한다. 여러 브랜치를 한 묶음(`integrate/*`)으로 모을 때는 하나를 합칠 때마다 지도를 빌드해 [합친 화면 검사](verification/check-merge-flow.mjs)를 한 번 돌린다. 첫 화면, 탐색, 홍대, 투입 5초, 건물을 무너뜨린 뒤 뒤로 두 번 눌러 첫 화면까지 오류가 없어야 다음 브랜치를 합친다. 묶음을 닫을 때는 휴대폰 크기 WebKit으로도 한 번 돌린다.

새 복제본에는 [.githooks/reference-transaction](.githooks/reference-transaction)을 저장소 훅 경로에 설치한다. 원본을 고치면 설치본을 갱신한다. 기존 Git LFS 훅 4개도 같은 경로에서 호출한다. [Git 훅 문서](https://git-scm.com/docs/githooks)

`python3 .githooks/test-branch-flow.py`는 임시 저장소에서 분기·통합·릴리스가 통과하고 보호 브랜치 직접 커밋·삭제·이력 덮어쓰기가 막히는지 확인한다. 작업 브랜치가 다른 시작점에서 만들어지거나 `develop` 계보에 없는 커밋을 `main`에서 합치거나 `main` 전용 커밋을 `develop`에 합치면 거절한다.

`git fetch`·`git pull` 뒤 `git pack-refs`는 느슨한 참조를 같은 커밋을 가리키는 `packed-refs`로 옮긴 뒤 원래 파일을 지운다. 훅은 `packed-refs`가 잠겨 있지 않고 같은 커밋을 가리킬 때 이 삭제를 통과시킨다. Git이 `packed-refs`를 잠그고 브랜치를 실제로 지우면 거절한다. 시험은 묶음 정리 뒤에도 `main`·`develop`의 끝이 그대로인지, `main` 삭제·되감기를 막는지 확인한다. 같은 커밋을 가리키는 브랜치는 작업 생성 명령과 PR에서 이름을 확인한다.

2026-12-26 확인 당시 원격 `gelb2/LocationQuest`는 공개 저장소였고 GitHub의 `main` 보호는 꺼져 있었다. 로컬 훅과 PR에서 보호 규칙을 적용하고 비밀값, 개인정보, 고객 누리집의 약점은 커밋에서 제외한다.

LocationQuest는 위 브랜치 판정 뒤 루비얀카 정답지를 적용한다. 작업 브랜치에는 기능 후보를, develop과 main에는 통합 후보를 넣는다. 공식 패키지와 기존 훅을 연결하는 절차는 [루비얀카 실행 절차](LUBYANKA-ORACLE.md)에 있다.

검증을 마친 작업 단위마다 작업 브랜치에 커밋하고 판정 근거와 커밋을 연결한다. 다음 작업은 그 커밋에서 이어간다.
