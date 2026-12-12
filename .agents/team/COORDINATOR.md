# 조정자 안내

[안내](../../CANONICAL.md#문서-등급) · [LocationQuest PRD](../../PRD.md) · [병렬 작업 지침](BRIEF.md) · [문서 관계도](../../CANONICAL.md#스킬에이전트병렬-작업)

에이전트를 띄우고 배포 보류, 코스 등록, 운영 DB 변경을 맡는 세션이 읽는다. 명령은 기준 폴더(원래 저장소 폴더, `develop`)에서 실행한다. 스크립트는 사용자 폴더 경로를 쓰지 않는다. 잠금, 세션별 기록과 보류 파일은 `<git 공통 폴더>/team`에 둔다. 이미 다른 폴더에 잠금과 보류 파일을 두고 일하던 팀은 `LQ_TEAM_STATE=<그 폴더>`로 같은 곳을 쓴다.

## 시작
1. `LQ_TEAM_DIR=<팀 상태 폴더>/wt bash .agents/team/setup.sh`를 실행한다. 역할별 작업 폴더(`<팀 상태 폴더>/wt/<역할>`), 브랜치(`feat/<역할>-<월일시분>`)와 포트가 나온다. CMS 담당까지 띄우면 끝에 `server product graphics cms`를 붙이고 cms 포트는 43940이다.
2. `lq-server`, `lq-product`, `lq-graphics` 에이전트를 띄운다. 운영 CMS·원천 자료 파이프라인 일은 `lq-cms`에 맡긴다. 각자 할 일, 이미 끝난 일, 건드리지 않을 파일을 적는다.
3. 한 번에 세 개까지만 띄운다. 맥미니의 메모리는 24GB다.
4. 끝난 에이전트의 결과는 화면을 직접 찍어 확인한 뒤 다음 일을 맡긴다.
5. `bash .agents/team/snapshot.sh`는 작업 폴더마다 커밋하지 않은 파일을 `refs/wip/<폴더 이름>`에 보관한다. 작업 폴더와 인덱스는 건드리지 않는다.

에이전트의 [배포 스크립트](ship.sh)는 부른 순간 작업 폴더를 커밋하고, 그 커밋을 별도 폴더에서 develop과 합쳐 전체 시험한 뒤 [릴리스 스크립트](release.sh)를 부른다. 릴리스 스크립트는 아래 1~3에 걸리면 develop 병합까지만 하고 멈춘다. 걸리지 않으면 develop을 main에 병합하고 `vercel deploy --prod`로 배포한다. 배포 스크립트끼리, 그리고 [보류 해제 스크립트](unhold.sh)와는 부른 순서대로 잠금을 받아 한 번에 하나씩 돈다. [배포 순서와 작업 폴더](#배포-순서와-작업-폴더)

두 스크립트는 기준 폴더를 develop으로 옮길 때 `git pull`·`git merge` 대신 [`common.sh`](common.sh)의 `fast_forward`를 쓴다. 브랜치 검사 훅은 브랜치가 움직이는 동안 새 커밋을 판정하는데, `git pull`은 그 전에 파일부터 옮긴다. 그래서 검사 중에 멈추면 파일만 새 커밋이고 브랜치는 이전에 남았다. 2026-12-05 기준 폴더에서 HEAD `1a591bd`·색인 `6e72725`로 남았고, server 작업 폴더에서는 배포를 멈춰 같은 상태가 됐다. `fast_forward`는 파일이 따라갈 수 있는지 먼저 확인하고, 브랜치를 옮긴 다음 파일을 옮긴다. 검사가 거절하거나 멈추면 아무것도 바뀌지 않는다. 브랜치와 파일 사이에서 멈추면 팀 상태 폴더에 `fast-forward-…` 파일이 남고, 다음 배포나 보류 해제가 파일을 마저 옮긴다. 파일만 앞서 있는 폴더는 다음 실행이 브랜치를 파일에 맞춘다. 커밋들이 건드리지 않은 파일의 로컬 수정은 그대로 두고, 겹치는 수정이 있으면 움직이지 않는다.

## 배포 순서와 작업 폴더

2026-12-05 조정자 요청. product가 21:01부터 기다리는 동안 21:13의 조정자와 21:24의 cms가 먼저 잠금을 받았다. 이전 잠금은 5초마다 `mkdir`을 시도해 먼저 시도한 쪽이 가져갔다. 또 배포가 잠금을 기다리는 동안 작업 폴더를 커밋하지 않아, 기다리는 동안 그 폴더에서 다음 일을 할 수 없었다.

- **순서.** [`common.sh`](common.sh)의 `queue`가 스크립트를 부른 순간 `<팀 상태 폴더>/queue/<나노초>-<PID>`에 자리를 만든다. `take_lock`은 앞 자리가 모두 없어져야 잠금을 잡는다. [배포 스크립트](ship.sh)와 [보류 해제 스크립트](unhold.sh)가 같은 줄에 선다. 프로세스가 끝난 자리는 건너뛴다. 맨 앞 자리가 90분 동안 바뀌지 않으면 포기한다(`LQ_LOCK_PATIENCE`, 초. 배포 하나의 프레임 검사가 GPU 측정 잠금을 30분까지 기다릴 수 있어 2026-12-12에 45분에서 늘렸다). 맨 앞 배포가 커밋과 값싼 검사를 하는 동안(지난 기록에서 1~2분) 잠금은 비어 있고 뒤 배포는 기다린다.
- **커밋 고정.** 배포 스크립트는 자리를 잡자마자 작업 폴더의 변경을 지금 브랜치에 커밋하고 `pinned <커밋> on <브랜치>`를 출력한다. 브랜치 검사 훅은 이 커밋을 잠금 밖에서 판정한다. 이 줄이 나온 뒤에는 작업 폴더에서 다음 일을 해도 된다. 배포는 그 커밋만 쓴다.
- **배포 폴더.** 고정한 커밋으로 `<실행 폴더>/ship`에 워크트리를 만들고(브랜치 `ship/<역할>-<PID>`) 작업 폴더의 `node_modules`와 `.next/cache`를 APFS 복제로 가져온다(2026-12-05 540MB·20,333개 파일 5.5초). 훅 설치와 값싼 검사(tsc, 문서, 구조, 지도 시험)를 잠금 밖에서 하고, 잠금을 받으면 develop을 합친다. 합친 커밋은 이 브랜치에서 훅이 판정한다. 빌드, 전체 시험, PR, 기준 폴더 따라가기, 릴리스가 뒤따른다. PR은 작업 브랜치 이름으로 낸다. 실패한 배포가 같은 이름에 올린 이전 커밋은 덮어쓴다.
- **작업 폴더와 브랜치는 배포가 건드리지 않는다.** 다음 브랜치를 만들지 않으므로 같은 브랜치에서 계속 일한다. 다른 세션의 변경은 `git merge --ff-only origin/develop` 또는 다음 배포가 가져온다. develop과 같은 줄을 고쳤으면 배포가 멈추고, 작업 폴더에서 `git merge origin/develop`으로 해결한 뒤 다시 부른다.
- **걸린 시간.** 실행 로그의 `times`에 물은 시각, 고정, 값싼 검사 끝, 잠금, 병합, 시험 끝, develop 병합, 릴리스 끝을 남긴다. 이전 방식의 마지막 성공 로그 다섯 개에서 잠금 안의 커밋 단계(훅 판정)는 53~110초였다. 새 방식에서는 이 판정과 훅 설치가 잠금 밖으로 나간다.

[시험](../../verification/check_team_queue.py)은 일회용 저장소에서 잠금을 쥔 채 요청 네 개를 차례로 넣고 하나를 강제로 죽였다. 나머지 셋은 요청한 순서대로 잠금을 받았다. 이어 server·product 작업 폴더에서 차례로 배포를 불렀다. 각 배포가 커밋을 고정한 뒤 server 폴더에서 파일을 고치고 새 파일을 만들었다. 두 배포는 요청한 순서대로 develop에 들어갔다. develop에는 고정한 내용만 들어갔고 server 폴더의 나중 변경은 커밋되지 않은 채 남았다. 각 배포가 시험한 트리는 develop에 들어간 트리와 같았다. 배포 폴더, `ship/` 브랜치, 줄 자리, 잠금, 실행 폴더는 남지 않았다. 이전 `common.sh`로 같은 시험을 돌리면 줄 자리가 생기지 않아 실패한다.

- **프레임 측정 중지(frames-off).** 2026-12-13 사용자 지시("내가 말 할때까진 프레임 재지마", "앞으로 48시간동안 프레임 재지 말고 배포해")로 2026-12-15 00:50 KST까지 프레임 측정을 멈췄다. `<팀 상태 폴더>/frames-off`가 있는 동안 전체 시험은 3D 지도 프레임 검사를 아예 돌리지 않고 잠금도 기다리지 않으며, 배포는 그 커밋을 `frames-pending`에 남기고 develop까지 간다. `measure-pending-frames.sh`도 돌지 않는다. 기한이 지나면 조정자가 파일을 지운다.
- **프레임 측정 미룸(2026-12-13 사용자 승인).** 배포의 전체 시험이 3D 지도 프레임만 재지 못하고 75로 끝나면(맥이 바쁨, 다른 프레임 검사나 다른 프로젝트의 GPU 측정 잠금을 오래 기다림) 배포는 develop까지 간다. 그 커밋은 `<팀 상태 폴더>/frames-pending/<커밋>`에 남는다. 조정자는 맥이 조용할 때 [`tools/measure-pending-frames.sh`](tools/measure-pending-frames.sh)를 돌린다. develop 최신 커밋을 따로 빌드해 프레임 검사만 하고, 기준 안이면 잰 커밋에 든 미룬 커밋을 지운다. 기준을 넘으면 `<팀 상태 폴더>/frames-regressed`에 커밋과 값을 남기고 1로 끝난다. 그때는 미룬 커밋 가운데 원인을 찾아 고친다. 실제로 잰 값이 기준을 넘는 배포는 지금처럼 실패한다. [프레임 측정 미룸](../../INFRASTRUCTURE-MIGRATION-CANON.md#프레임-측정-미룸)

### 기다림을 더 줄이는 방법

잠금 안에 남은 일은 develop 병합과 훅 판정(약 1분), 빌드, 전체 시험(4~6분), PR, 기준 폴더 따라가기(훅 판정 약 40초), 릴리스다. 시험 범위를 줄이지 않고 더 줄이려면 앞 배포가 시험 중인 병합 커밋 위에 내 커밋을 미리 합쳐 잠금 밖에서 시험해 두고, 내 차례에 develop이 그 커밋과 같은 트리면 그 결과를 쓴다(병합 대기열 방식). 같은 맥미니에서 전체 시험 두 벌이 겹치면 3D 지도 프레임 회귀 검사처럼 시간에 민감한 검사가 서로를 느리게 한다. 2026-12-06 잠금 없이 프레임 검사 두 개를 겹치자 둘 다 기준을 넘었다. 그래서 프레임 검사는 이 맥 전체의 잠금을 잡고, 다른 프로그램이 GPU를 쓴 측정은 조용해진 뒤 다시 잰다. [프레임 회귀 검사](../../FIELD-CHECK-GUIDE.md#프레임-회귀-검사) 병합 대기열 방식은 지금은 넣지 않았다.

## 1. 배포 보류 파일
운영 작업이 끝나기 전에 운영 주소가 새 코드로 바뀌면 안 될 때 먼저 만든다. 코스 등록 중이거나 DB 판본으로 드러나지 않는 운영 변경을 기다릴 때다.

```sh
echo "<사유 한 줄>" > "${LQ_TEAM_STATE:-$(git rev-parse --path-format=absolute --git-common-dir)/team}/hold-release"
```

파일이 있는 동안 릴리스 스크립트는 `RELEASE HELD by the coordinator: <사유>`를 표시한다. 일이 끝나면 파일을 지우고 `bash .agents/team/unhold.sh <운영 DB 판본> "<제목>"`으로 배포한다.

### R2 지도 저장소 (2026-12-12부터)
인프라는 Vercel(웹)·Neon(DB)·Cloudflare R2(지도 자료) 세 겹이다. 계정·버킷·공개 주소·운영 정지 때 끄는 방법은 [Cloudflare R2 지도 저장소](../../INFRASTRUCTURE-MIGRATION-CANON.md#cloudflare-r2-지도-저장소)에 있다. Cloudflare 대시보드는 조정자만 Safari로 연다.

### 모아서 배포 (2026-12-12부터)
사용자 지시: "데브에 머지하고 메인에 머지하기 전에 로컬호스트로 검증하고, 문제 생기면 다시 디버깅 하고, 문제 없으면 메인까지 올려서 배포하는 식으로 하면, 실제 버셀 사용량도 줄일 수 있는거 아닌가?" · "그렇게 바꾸고 계속 진행해". 운영 배포마다 Vercel 빌드가 한 번 돈다(2026-12-01~07 LocationQuest 사용량 $3.56 중 빌드 CPU $3.47). 그래서 보류 파일을 늘 둔다. ship은 로컬 전체 시험을 통과하면 develop까지만 병합한다. 조정자는 여러 변경이 develop에 모이면 보류 파일을 잠시 지우고 `unhold.sh`로 한 번 배포한 뒤 다시 만든다. Git 자동 배포가 연결돼 있지 않아 develop·main 병합만으로는 Vercel 빌드가 돌지 않는다.

맥에서 빌드해 결과만 올리는 방식(`vercel build --prod` 뒤 `vercel deploy --prebuilt --prod`)은 2026-12-12 시험 빌드에서 막혔다. 맥 빌드가 함수에 macOS용 sharp 바이너리(`@img/sharp-darwin-arm64`)를 넣어 Vercel의 Linux 함수에서 사진 처리가 돌지 않는다. 사진 기능을 걷어 내면(할 일 G) 다시 시험한다. [할 일](../../records/PAUSE-TODO-PLAN-20261207.md#g-사진-기록사진-검증-걷어-내기)

## 2. 코스 등록
main에 들어간 `db/places/*.json` 코스를 운영 DB에 넣는다. [코스 등록 스킬](../skills/register-locationquest-course/SKILL.md)의 순서대로 기준 폴더에서 `vercel env run`으로 등록 명령을 실행해 미리 보고(`--publish` 없이), 저장하고(`--publish`), 모든 장소가 `kept`이고 코스가 `existing`으로 나올 때까지 반복한다. develop에만 있는 코스는 main 배포 뒤에 등록한다.

## 3. 운영 DB 변경
운영 DB는 2026-12-06부터 Vercel이 관리하는 Neon(`locationquest-db`)이다. 소유자 직접 연결은 Neon 통합이 production 변수 `LQ_NEON_DATABASE_URL_UNPOOLED`에 넣었다. [Vercel이 관리하는 Neon](../../INFRASTRUCTURE-MIGRATION-CANON.md#vercel이-관리하는-neon)

develop 저널의 마지막 번호가 main보다 크거나 `db/runtime-grants.sql`이 바뀌면 [릴리스 스크립트](release.sh)가 main에 병합하기 전에 이 맥에서 `vercel env run -e production -- node scripts/apply-migrations.mjs --apply lq_web lq_inspector <main의 마지막 번호>`를 실행한다. 성공하면 main에 병합하고 배포한다. 실패하면 `MIGRATION FAILED`와 적용 명령의 마지막 줄을 출력하고 main 전에 멈춘다. production 변수에 소유자 직접 연결이 없으면 `HELD: ... version <N>`으로 멈춘다. 그때는 [운영 DB 변경 스킬](../skills/apply-locationquest-migration/SKILL.md)의 순서로 SQL을 읽고, `--check`로 판본과 영향 행을 읽고, 적용하고, 확인한 뒤 `bash .agents/team/unhold.sh <N> "<제목>"`으로 배포한다. 판본 없이 `unhold.sh "<제목>"`을 부르면 릴리스가 적용까지 한다. 보류 해제 스크립트는 진행 중인 배포를 기다리고, 기준 폴더를 develop에 맞춘 뒤, 판본을 주면 develop의 마지막 마이그레이션이 `<N>`일 때만 배포한다. 기존 행을 지우거나 고치는 파일은 머리 주석에 바뀔 행의 조건과 이유를 적고, 릴리스는 묻지 않고 적용한다. 적용 명령이 먼저 시험 실행하고 되돌려 파일마다 바꾼 행 수를 `<번호>_<이름> 시험 실행: …`으로 출력하고, 이 줄이 릴리스 출력에 남는다. 조정자는 그 수를 주석과 비교한다. 새 마이그레이션 작성 규칙과 소유자 연결의 보안 조건은 [운영 DB 마이그레이션](../../INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션)에 있다. GitHub 비밀값·Actions 작업과 SQL 편집기 경로는 쓰지 않는다. [이전 경로](../../records/INFRA-RECORD-20261207.md#이전-경로-2026-12-06까지)

## 배포 크기
올릴 파일의 크기·개수 상한, 광주시 지도 조각의 추정과 요금제별 한도는 [인프라 정본의 지도 조각 전달](../../INFRASTRUCTURE-MIGRATION-CANON.md#지도-조각-전달)에 있다. 상한을 넘으면 릴리스 스크립트가 main 병합 전에 멈추고 큰 폴더 다섯 곳을 크기·파일 수와 함께 보여 준다. Vercel CLI는 `.gitignore`가 아니라 `.vercelignore`와 자체 기본값만 보고 올린다. 그 폴더를 `.vercelignore`에 넣고 다시 배포한다.

## 로컬 산출물과 검사 브라우저
Mac Storage Guardian이 지워도 되는 것과 지우면 안 되는 것은 [Mac Storage Guardian 정리 목록](../../INFRASTRUCTURE-MIGRATION-CANON.md#mac-storage-guardian-정리-목록)에 있다.
배포와 보류 해제는 실행마다 `<팀 상태 폴더>/runs/`에 실행 폴더를 만들고 끝나면 지운다. 역할마다 마지막 성공·실패 로그만 남고, 끝날 때 리포트·검증 자료와 빌드의 바이트를 출력한다. 각각 1GB를 넘으면 다시 만들 수 있는 것부터 지운다. 출력의 `still running from this run`이나 `kept …`는 그 실행이 띄운 프로세스가 남았다는 뜻이다. 그 PID만 확인해 정리한다. 규칙과 지우지 않는 것은 [로컬 산출물 보관](../../INFRASTRUCTURE-MIGRATION-CANON.md#로컬-산출물-보관), 브라우저 규칙은 [검사 브라우저](../../INFRASTRUCTURE-MIGRATION-CANON.md#검사-브라우저)에 있다.

## 운영 화면과 운영 명령
- 운영 DB를 읽거나 바꾸는 명령은 기준 폴더에서 `vercel env run -e production -- <명령>`으로 실행한다. 소유자 주소는 그 자식 명령의 환경에만 있고, [적용 명령](../../scripts/apply-migrations.mjs)과 [코스 등록](../../scripts/register-area-course.mjs)은 주소 대신 변수 이름과 오류 코드만 출력한다. `vercel env pull`로 주소를 파일에 내려받지 않는다.
- Neon 콘솔의 SQL 편집기와 [편집기 도구](tools/neon_sql.py)는 이전 Neon 프로젝트를 볼 때만 쓴다.
- 배포 뒤 `LQ_LIVE_URL=<운영 주소> python3 .agents/team/tools/live.py`로 `/api/health`, 첫 화면, 순위, 게임 지도의 응답을 본다.
- 두 도구는 [Safari 도구](tools/safari.py)로 새 창을 열고 그 창만 닫는다. 사용자의 창과 탭은 닫지 않는다.

## 루비얀카 갱신
작업 폴더의 훅은 기준 폴더의 훅도 부른다. 에이전트가 모두 멈췄을 때 기준 폴더에서 갱신하고, 작업 폴더마다 `npm install`과 `npm run workflow:install`을 먼저 실행한 뒤 `develop`을 합친다.

## 워크트리 계획

[작업 종료 위생](../../AGENTS.md)에 따라 워크트리를 만들 때 지울 계획을 적는다. 역할마다 작업 폴더 하나를 두고 배포 뒤에도 같은 작업 브랜치에서 일한다. 배포는 develop에 들어간 커밋만 그 브랜치에 남기므로 `git branch --no-merged develop`에 나오지 않는다.

| 경로 | 브랜치 | 지울 조건 | 지울 예정 시점 |
| --- | --- | --- | --- |
| `<팀 상태 폴더>/wt/server` | `feat/server-N` | 담당 에이전트가 멈추고 마지막 브랜치가 develop·main에 머지된 뒤 | 사용자가 병렬 작업을 멈추라고 하거나 조정 세션이 끝나기 전 |
| `<팀 상태 폴더>/wt/product` | `feat/product-N` | 같음 | 같음 |
| `<팀 상태 폴더>/wt/graphics` | `feat/graphics-N` | 같음 | 같음 |
| `<팀 상태 폴더>/wt/cms` | `feat/cms-N` | 같음 | 같음 |
| `<팀 상태 폴더>/wt/cms2` | `feat/cms2-N` | CMS 납품 기능 3·4·5·6·10번이 develop·main에 머지되고 담당 에이전트가 멈춘 뒤 | 그 배포가 READY가 된 직후 또는 팀 작업을 끝내기 전 |
| `<팀 상태 폴더>/wt/coordinator` | `feat/coordinator-N` | 조정자 문서 변경이 develop·main에 머지된 뒤 | 그 배포가 READY가 된 직후 |
| `<팀 상태 폴더>/runs/<역할>-<시각>-<PID>/ship` | `ship/<역할>-<PID>` | 그 배포가 성공·실패·취소로 끝날 때 | 배포 스크립트가 끝나면서 바로 지운다. 강제 종료로 남은 것은 다음 배포가 시작할 때 PID가 없는 것을 지운다 |

팀 상태 폴더는 `LQ_TEAM_STATE`(없으면 `<git 공통 폴더>/team`)다. 팀 작업을 끝낼 때 각 폴더에서 미커밋 변경이 없는지 보고 `git worktree remove <경로>`로 지운 뒤, 미커밋 0·머지 안 된 로컬 브랜치 0·워크트리 0(기준 폴더 제외)을 커밋 해시와 함께 보고한다.
