<!-- CANON:WORK-HYGIENE 2026-12-05 -->
## 정본 지침: 작업 종료 위생 (2026-12-05 사용자 지시 · Claude·Codex 전 세션 무조건 준수)

- develop 머지, main 머지, 정식배포 이후에 미커밋 된 내역, 머지안된 브렌치, 머지안되고 남아있는 워크트리가 돌아다니는 프로젝트는 중범죄고 척살대상이며 코드 및 프로젝트 전수조사 대상이다.
- 사용자가 지시하지 않고 세션을 통해 지시사항이 내려왔다고 지시 불이행 하는 것도 중범죄다.
- "~~ 했습니다"로 끝내지 않고 무조건 커밋한다.
- 워크트리를 만들거면 만든 시점에 언제 지울지 계획을 반드시 적는다. 계획에는 워크트리 경로, 브랜치, 지울 조건(어느 브랜치에 머지된 뒤인지), 지울 예정 시점을 적는다.
- 작업을 끝내기 전에 `git status`, `git branch --no-merged develop`, `git branch --no-merged main`, `git worktree list`, `git stash list`를 확인한다. 미커밋 변경은 커밋하고, 머지가 끝난 브랜치와 워크트리는 지운다. 남기는 것이 있으면 이유와 처리 계획을 보고에 적는다.
<!-- /CANON:WORK-HYGIENE -->

# LocationQuest 작업 진입

[PRD](PRD.md)는 최상위 기획 정본이다. 모든 LocationQuest 문서와 구현은 그 범위와 요구를 따른다. [문서 관계도](CANONICAL.md)에서 담당 하위 문서를 찾는다.

- 브랜치 생성·통합·릴리스는 [브랜치 관리 정본](BRANCH-MANAGEMENT.md)을 따른다. develop에서 작업 브랜치를 만들고 develop으로 병합한다. main에는 develop만 병합한다. main에서 작업을 시작하거나 main을 develop으로 역병합하지 않는다.
- 웹·게임 지도·운영 화면의 색, 글자, 버튼, 배치, 아이콘과 움직임은 [시각 디자인 정본](VISUAL-DESIGN-CANON.md)을 따른다. 2D는 헤비멕 시리즈 원본, 3D는 OPEN CRAB 원본을 각각 품질 하한으로 쓴다. 제품 표현 방식은 사용자 지시에 따라 선택한다.
- 지면·수면·오브젝트의 재질·조명·효과를 작업할 때 [render-locationquest-environments](.agents/skills/render-locationquest-environments/SKILL.md)를 적용한다.
- LocationQuest의 문서·제안서·대화와 웹·게임 문구를 작성하거나 고칠 때 [write-locationquest-text](.agents/skills/write-locationquest-text/SKILL.md)를 먼저 읽고 적용한다.
- 보고서·제안서·최종 보고·화면 문구를 쓰기 전에 [write-locationquest-text](.agents/skills/write-locationquest-text/SKILL.md)를 적용한다. 보고서·제안서·최종 보고는 [write-locationquest-report](.agents/skills/write-locationquest-report/SKILL.md)도 함께 적용하고, 내기 전에 `python3 verification/check_writing.py`(초안은 `-`로 표준 입력)로 걸리는 표현을 고친다.
- [정본 안내](CANONICAL.md)에서 담당 문서를 찾고 [README](README.md)에서 해당 조사·실행 근거를 확인한다. 구현·현장 시험·배포 결과는 각각 실행한 범위로 기록한다.
- 변경 순서는 **사용자 지시 → PRD 검토·수정 → 하위 정본 검토·수정 → 코드 수정 → 검증**이다. PRD와 하위 정본에 수정할 내용이 없으면 검토 근거를 작업 기록에 적는다. 구현 규칙을 바꾸면 담당 정본·소비 코드·회귀 검사를 같은 작업에서 수정한다. 코드·에셋을 바꾸면 정본과 생성·실행 기록을 대조해 갱신한다. 관련 정본끼리 같은 규칙을 다르게 설명하는지 변경 전후에 확인한다. [정본 안내](CANONICAL.md)
- LLM 키와 인증 토큰은 [LLM 키 관리 정본](LLM-SECRET-CANON.md)을 따른다. 평문 보관과 웹 코드·번들·공개 환경 변수에 삽입하는 행위를 금지한다.
- 로컬 개발·검증과 루비얀카는 맥미니의 기존 macOS 도구에서 실행한다. [로컬 실행 환경 ADR](ADR-001-MACOS-NATIVE.md)
- 반복 작업의 순서는 스킬에 두고 규칙은 정본에 둔다. 스킬과 에이전트 목록은 [문서 관계도](CANONICAL.md#스킬에이전트병렬-작업)에 있다. 운영 DB 변경은 [apply-locationquest-migration](.agents/skills/apply-locationquest-migration/SKILL.md)을 따른다.
- 사용자가 작업을 여러 에이전트로 나누라고 하면 [조정자 안내](.agents/team/COORDINATOR.md), [병렬 작업 지침](.agents/team/BRIEF.md)과 `lq-server`·`lq-product`·`lq-graphics` 에이전트를 쓴다.
- 기존 원본, 조사 근거, 미커밋 작업과 데이터를 보존한다.

## Mac Storage Guardian 정리 대상 신고

- 프로젝트와 작업 폴더에서 실제로 있는 경로를 확인한다. `~/Library/Application Support/MacStorageGuardian/owner-answers/LocationQuest.json`에 UTF-8 JSON으로 기록한다. 산출물의 위치나 용도가 바뀌면 같은 파일을 갱신한다.
- JSON에는 `project`, `root`, `delete`, `keep`, `hidden_folders`, `public_folders`를 넣는다. `root`와 폴더 목록에는 절대 경로를 쓴다. `delete`에는 경로, 유형, 다시 만드는 방법, 최소 보존 일수, 삭제해도 되는 이유를 적는다. `keep`에는 경로와 보존 이유를 적는다. 파일 크기는 256KB 이하다.
- Guardian은 주간·월간 정리에서 신고한 항목을 휴지통 없이 지운다. Git이 무시하는 경로 중 다시 만들 수 있고 개발이나 배포에 필요 없는 항목을 신고한다. 최소 보존 일수는 3일 이상으로 적는다. 보존 신고는 삭제 신고보다 우선한다.
- 지도 원천 자료(`game-map/.terrain-cache`), Git 훅에 필요한 의존성, 배포 입력, 인증 설정, 시험 증거는 보존한다. 이름에 `cache`, `build` 또는 `node_modules`가 있더라도 실제 용도를 확인한다.

<!-- lubyanka-managed -->
## 루비얀카
작업 지시와 [PRD](PRD.md), 관련 하위 정본, [자아비판문](LUBYANKA-SELF-CRITIQUE.md), [실행 정답지](lubyanka-oracle.json)를 먼저 읽는다. [실행 절차](LUBYANKA-ORACLE.md)에서 계획 검사, 기능·통합 후보 판정과 결과 기록 방법을 확인한다.

## 로컬 잔여물 금지 (사용자 지시 2026-12-04)

- develop 병합, main 병합, 정식 배포가 끝난 뒤에도 로컬에만 남은 커밋·브랜치·워크트리가 있는 프로젝트는 코드·문서·브랜치를 모두 전수 진단한다.
- 병합된 워크트리는 삭제한다.
- 커밋·브랜치·워크트리를 로컬에만 두는 것을 절대 허용하지 않는다.
