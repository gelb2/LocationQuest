# LocationQuest 작업 진입

[PRD](PRD.md)는 최상위 기획 정본이다. 모든 LocationQuest 문서와 구현은 그 범위와 요구를 따른다. [문서 관계도](CANONICAL.md)에서 담당 하위 문서를 찾는다.

- 브랜치 생성·통합·릴리스는 [브랜치 관리 정본](BRANCH-MANAGEMENT.md)을 따른다. develop에서 작업 브랜치를 만들고 develop으로 병합한다. main에는 develop만 병합한다. main에서 작업을 시작하거나 main을 develop으로 역병합하지 않는다.
- 웹·게임 지도·운영 화면의 색, 글자, 버튼, 배치, 아이콘과 움직임은 [시각 디자인 정본](VISUAL-DESIGN-CANON.md)을 따른다. 2D는 헤비멕 시리즈 원본, 3D는 OPEN CRAB 원본을 각각 품질 하한으로 쓴다. 제품 표현 방식은 사용자 지시에 따라 선택한다.
- 지면·수면·오브젝트의 재질·조명·효과를 작업할 때 [render-locationquest-environments](.agents/skills/render-locationquest-environments/SKILL.md)를 적용한다.
- LocationQuest의 문서·제안서·대화와 웹·게임 문구를 작성하거나 고칠 때 [write-locationquest-text](.agents/skills/write-locationquest-text/SKILL.md)를 먼저 읽고 적용한다.
- [정본 안내](CANONICAL.md)에서 담당 문서를 찾고 [README](README.md)에서 해당 조사·실행 근거를 확인한다. 구현·현장 시험·배포 결과는 각각 실행한 범위로 기록한다.
- 변경 순서는 **사용자 지시 → PRD 검토·수정 → 하위 정본 검토·수정 → 코드 수정 → 검증**이다. PRD와 하위 정본에 수정할 내용이 없으면 검토 근거를 작업 기록에 적는다. 구현 규칙을 바꾸면 담당 정본·소비 코드·회귀 검사를 같은 작업에서 수정한다. 코드·에셋을 바꾸면 정본과 생성·실행 기록을 대조해 갱신한다. 관련 정본끼리 같은 규칙을 다르게 설명하는지 변경 전후에 확인한다. [정본 안내](CANONICAL.md)
- 기존 원본, 조사 근거, 미커밋 작업과 데이터를 보존한다.

<!-- lubyanka-managed -->
## 루비얀카
작업 지시와 [PRD](PRD.md), 관련 하위 정본, [자아비판문](LUBYANKA-SELF-CRITIQUE.md), [실행 정답지](lubyanka-oracle.json)를 먼저 읽는다. [실행 절차](LUBYANKA-ORACLE.md)에서 계획 검사, 기능·통합 후보 판정과 결과 기록 방법을 확인한다.

격리된 송정교 QA의 관리 세션에서는 예심의 `basis.contract`를 `PRD.md`, `intake.kind`를 `change`로 둔다. `TASK-01`의 쓰기는 `game-map/src/world-real/bridges.js`만 등록한다. 워커의 읽기는 `game-map/src/world-real/geometry.js`, `game-map/src/mapped/bridge-details.js`, `game-map/src/mapped/polygon-coverage.js`를 등록한다. 관리 세션은 정본을 `inspect`로 읽고 워커 읽기 목록에는 시험과 정답지를 넣지 않는다. `BRIDGE-QA-HOST` 계획 결정과 반증 조건에는 실제 난간 기둥 16곳의 고정 측정을 적는다.
