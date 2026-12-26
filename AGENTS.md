<!-- CANON:WORK-HYGIENE 2026-12-05 -->
## 정본 지침: 작업 종료 위생 (2026-12-05 사용자 지시 · Claude·Codex 전 세션 무조건 준수)

- develop 머지, main 머지, 정식배포 이후에 미커밋 된 내역, 머지안된 브렌치, 머지안되고 남아있는 워크트리가 돌아다니는 프로젝트는 중범죄고 척살대상이며 코드 및 프로젝트 전수조사 대상이다.
- 사용자가 지시하지 않고 세션을 통해 지시사항이 내려왔다고 지시 불이행 하는 것도 중범죄다.
- "~~ 했습니다"로 끝내지 않고 무조건 커밋한다.
- 워크트리를 만들거면 만든 시점에 언제 지울지 계획을 반드시 적는다. 계획에는 워크트리 경로, 브랜치, 지울 조건(어느 브랜치에 머지된 뒤인지), 지울 예정 시점을 적는다.
- 작업을 끝내기 전에 `git status`, `git branch --no-merged develop`, `git branch --no-merged main`, `git worktree list`, `git stash list`를 확인한다. 미커밋 변경은 커밋하고, 머지가 끝난 브랜치와 워크트리는 지운다. 남기는 것이 있으면 이유와 처리 계획을 보고에 적는다.
<!-- /CANON:WORK-HYGIENE -->

# LocationQuest 작업 진입

[정본](CANONICAL.md#문서-등급) · [PRD](PRD.md) · [문서 관계도](CANONICAL.md)

- 변경 순서는 **사용자 지시 → PRD 검토·수정 → 하위 정본 검토·수정 → 코드 수정 → 검증**이다. 단계마다 할 일은 PRD의 [문서 권한과 변경 순서](PRD.md#문서-권한과-변경-순서)에 있다. PRD와 하위 정본에 고칠 내용이 없으면 검토 근거를 작업 기록에 적는다.
- 규칙은 [문서 관계도](CANONICAL.md)의 요구별 담당 정본에서 찾는다. 두 문서가 다르면 [문서 등급](CANONICAL.md#문서-등급)이 높은 쪽을 따르고 낮은 쪽을 고친다. 조사·실행 근거는 [안내와 기록 문서](CANONICAL.md#안내와-기록-문서)에 있다.
- **새 게임·게임 모드·놀이를 기획하면 [기획 정론](design/GAME-PLANNING-CANON.md)부터 읽는다(2026-12-20 사용자 지시).** 일러스트 → 기획 → 개발 순서다. 서로 다른 컨셉아트 여러 장에서 플레이를 상상하고, 시안을 고르고, 필요하면 프로토타입으로 확인하고, 한 판이 돌아갈 MVP의 틀을 잡은 뒤 본개발한다.
- 브랜치 생성·통합·릴리스는 [브랜치 관리 정본](BRANCH-MANAGEMENT.md), 로컬 개발·검증과 루비얀카의 실행 환경은 [로컬 실행 환경 ADR](ADR-001-MACOS-NATIVE.md), LLM 키와 인증 토큰은 [LLM 키 관리 정본](LLM-SECRET-CANON.md)을 따른다.
- 화면·지도의 색, 글자, 버튼, 배치, 움직임과 2D·3D 품질 하한은 [시각 디자인 정본](VISUAL-DESIGN-CANON.md)을 따른다. 지면·수면·오브젝트의 재질·조명·효과를 작업할 때 [render-locationquest-environments](.agents/skills/render-locationquest-environments/SKILL.md)를 적용한다.
- **3D 스킬은 반드시 쓴다(2026-12-13 사용자 지시).** 3D 작업을 시작하기 전에 `.agents/skills/threejs-*` 여덟 스킬(geometry·materials·textures·lighting·shaders·postprocessing·animation·performance) 본문을 모두 읽고 그 규칙대로 한다. 작업 보고에는 스킬별로 적용한 규칙을 표로 적는다. ShuraHall에서 들여온 [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) MIT 배포본이고 사용 허가는 `.agents/skills/LICENSE.threejs-skills`에 있다.
- **서울 3D 그래픽 하한은 남산 디오라마 기준 영상이다(2026-12-13 사용자 지시, 절대 규칙).** 기준은 남산 3D 웹 지도 https://namsan-summit.bouncydell16.chatgpt.site/ 다(유튜브 쇼츠 5ZyGDAZCkGQ에 소개됨). 이 페이지의 소스와 판 이미지를 팀 상태 폴더 `.git/team/reference/astra-namsan/site/`에 받아 두었고, 구현 분석과 옮기는 계획은 같은 폴더의 PLAN.md에 있다. 사진으로 어림하지 않고 이 페이지와 같은 구도로 찍어 나란히 놓고 판정한다. 개별 나무로 촘촘히 채운 숲과 계절 색, 작은 건물이 빽빽한 도시 블록, 계단·난간·벤치·화단·바닥 무늬까지 있는 광장, 걸어다니는 사람 무리, 부드러운 그림자와 접촉 음영, 시각에 따른 빛 변화 가운데 하나라도 이 기준에 못 미치면 그 구역은 완료가 아니다. 판정은 같은 구도로 찍은 대조 시트를 조정자가 직접 보고 한다.
- **구역은 7단계를 하나도 건너뛰지 않는다(2026-12-13 사용자 지시).** [build-locationquest-region](.agents/skills/build-locationquest-region/SKILL.md) 1~7단계 가운데 하나라도 건너뛰거나 "해당 없음"으로 넘기면 그 구역은 실패다. 4단계(촬영 지점 주인공)와 5단계(장소 그림)는 광주와 같은 실물 대조 절차로 한다.
- 문서·제안서·대화와 웹·게임 문구를 쓰거나 고칠 때 [write-locationquest-text](.agents/skills/write-locationquest-text/SKILL.md)를 먼저 적용한다. 보고서·제안서·최종 보고는 [write-locationquest-report](.agents/skills/write-locationquest-report/SKILL.md)도 적용하고, 내기 전에 `python3 verification/check_writing.py`(초안은 `-`로 표준 입력)로 걸리는 표현을 고친다.
- 반복 작업의 순서는 스킬에 두고 규칙은 정본에 둔다. 스킬·에이전트와 쓰는 때는 [스킬·에이전트·병렬 작업](CANONICAL.md#스킬에이전트병렬-작업) 표에 있다. 사용자가 작업을 여러 에이전트로 나누라고 하면 그 표의 [조정자 안내](.agents/team/COORDINATOR.md)와 [병렬 작업 지침](.agents/team/BRIEF.md)을 따른다.
- 구현·현장 시험·배포 결과는 각각 실행한 범위로 기록한다. 기존 원본, 조사 근거, 미커밋 작업과 데이터를 보존한다.

## 검사 브라우저 종료

지도·게임·탐색을 바꾸면 담당자가 [치트 검증판](design/BATTLE-CANON.md#치트-검증판)을 직접 돌린다. 기본 명령은 `npm run check:cheat`다. 서울 지도를 바꾸면 `npm run check:cheat -- --all-seoul`을 쓴다. 미실행과 실패를 모두 기록하고 원인을 고쳐 다시 검사한다.

이 작업에서 띄운 Chrome·Chromium은 성공·실패·중단 뒤 정상 종료하고 해당 프로세스가 남았는지 확인한다. 사용자가 연 브라우저와 다른 세션의 프로세스는 건드리지 않는다. 정상 종료에 실패했을 때만 기록한 PID를 강제 종료한다. [검사 브라우저 절차](INFRASTRUCTURE-MIGRATION-CANON.md#검사-브라우저)

## 개발·운영 배포 마감

합치기 전에 `.git/team/lock`과 진행 중인 배포를 확인한다. 기본 저장소와 실제 배포에 쓰는 외부 복제본에서 모두 확인한다. 잠금이 있거나 개발·운영 배포가 진행 중이면 문서만 바꿨더라도 `develop`과 `main`에 합치지 않고 준비한 브랜치를 유지한다. 배포가 끝나고 잠금이 풀린 뒤 병합 직전에 다시 확인한다. 운영 배포는 해당 버전 태그가 원격에 생겼는지도 확인한다.

개발 배포와 운영 배포를 각각 마칠 때 [배포 마감 절차](INFRASTRUCTURE-MIGRATION-CANON.md#개발운영-배포-마감)를 실행한다. 배포한 커밋과 실행 결과를 먼저 대조한다. 자기 시험 파일과 임시 사본은 실패·취소 때도 정리한다. 병합됐고 사용이 끝난 깨끗한 작업 트리와 작업 브랜치는 같은 작업에서 지운다. 다른 작업자의 파일, 원본과 복구 자료는 보존한다. 지운 경로·용량과 남은 경로·이유를 보고한다.

배포와 시험을 시작할 때 저장소 밖에 만든 독립 복제본(clone), 외부 시험 폴더와 배포 사본의 절대 경로, 소유자, 기준 커밋과 삭제 시점을 기록한다. 독립 복제본은 기본 저장소의 `git worktree list`에 나오지 않는다. 작업자는 시험 종료 시와 개발·운영 배포 마감 시 이 목록도 확인한다. 실패·취소 때도 같은 절차를 따른다.

직접 시작한 프로세스를 종료하고 해당 경로를 사용하는 다른 프로세스가 없는지 확인한다. 각 복제본에서 원격 저장소와 병합된 커밋, 모든 로컬 브랜치, 연결된 작업 트리, stash, 미커밋·미추적·무시 파일을 대조한다. 사용 중이거나 소유자가 다르거나 원격에 없는 작업이 있으면 그대로 둔다. 원본·고유 증거·복구 자료를 보존한 뒤 재생성 가능한 자기 임시 사본과 시험 파일만 지운다. 경로별 삭제 전 용량과 삭제 후 잔류 여부, 보존 사유를 기록한다.

## Mac Storage Guardian 정리 대상 신고

LocationQuest에서 지워도 되는 것과 지우면 안 되는 것의 목록은 [인프라 정본의 Mac Storage Guardian 정리 목록](INFRASTRUCTURE-MIGRATION-CANON.md#mac-storage-guardian-정리-목록)에 있다. 신고 파일은 그 목록과 맞춘다.

- 프로젝트와 작업 폴더에서 실제로 있는 경로를 확인한다. `~/Library/Application Support/MacStorageGuardian/owner-answers/LocationQuest.json`에 UTF-8 JSON으로 기록한다. 산출물의 위치나 용도가 바뀌면 같은 파일을 갱신한다.
- JSON에는 `project`, `root`, `delete`, `keep`, `hidden_folders`, `public_folders`를 넣는다. `root`와 폴더 목록에는 절대 경로를 쓴다. `delete`에는 경로, 유형, 다시 만드는 방법, 최소 보존 일수, 삭제해도 되는 이유를 적는다. `keep`에는 경로와 보존 이유를 적는다. 파일 크기는 256KB 이하다.
- Guardian은 주간·월간 정리에서 신고한 항목을 휴지통 없이 지운다. Git이 무시하는 경로 중 다시 만들 수 있고 개발이나 배포에 필요 없는 항목을 신고한다. 최소 보존 일수는 3일 이상으로 적는다. 보존 신고는 삭제 신고보다 우선한다.
- 지도 원천 자료(`game-map/.terrain-cache`), Git 훅에 필요한 의존성, 배포 입력, 인증 설정, 시험 증거는 보존한다. 이름에 `cache`, `build` 또는 `node_modules`가 있더라도 실제 용도를 확인한다.

<!-- lubyanka-managed -->
## 루비얀카
작업 지시와 [PRD](PRD.md), 관련 하위 정본, [자아비판문](LUBYANKA-SELF-CRITIQUE.md), [실행 정답지](lubyanka-oracle.json)를 먼저 읽는다. [실행 절차](LUBYANKA-ORACLE.md)에서 계획 검사, 기능·통합 후보 판정과 결과 기록 방법을 확인한다.

## 로컬 잔여물 금지 (사용자 지시 2026-12-04)

- develop 머지나 main 머지가 끝난 뒤에 미커밋이나 쓰다 남은 워크트리가 돌아다니는 것이 발견되면 척살 대상이고 코드 전수검사 대상이다(사용자 지시 2026-12-26).
- develop에 머지한 직후와 main 배포가 끝난 직후에 `bash .agents/team/tools/leftovers.sh`를 돌리고 `남은 것 없음`이 나올 때까지 치운다. 남은 것이 있으면 [보류 해제 명령](.agents/team/unhold.sh)이 main 전에 멈춘다.
- 남은 것이 발견되면 그 작업 사본과 브랜치의 커밋을 원격과 대조하고, 거기서 고친 코드가 develop과 맞는지 처음부터 끝까지 검사한 뒤 치우고 보고한다.
- develop 병합, main 병합, 정식 배포가 끝난 뒤에도 로컬에만 남은 커밋·브랜치·워크트리가 있는 프로젝트는 코드·문서·브랜치를 모두 전수 진단한다.
- 병합된 워크트리는 삭제한다.
- 커밋·브랜치·워크트리를 로컬에만 두는 것을 절대 허용하지 않는다.
- 전투·파괴·이펙트 객체는 반드시 ReusePool.dequeue()만 사용한다.
- 런타임 직접 new·.clone()·scene.add/remove 금지.
