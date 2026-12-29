## 검사 절차 폐지 · 2026-12-29

Claude와 Codex 모두 이전의 검사 의무보다 이 지시를 우선한다. 사용자가 명시적으로 요청할 때만 시험을 실행한다. 커밋·푸시·develop 병합·빌드에 자동 검사를 붙이지 않는다. 브랜치 보호와 Git LFS 전송, 출시 권한은 유지한다. develop 병합만으로 배포하지 않는다.

# 조정자 안내

[안내](../../CANONICAL.md#문서-등급) · [LocationQuest PRD](../../PRD.md) · [병렬 작업 지침](BRIEF.md) · [문서 관계도](../../CANONICAL.md#스킬에이전트병렬-작업)

에이전트를 띄우고 배포 보류, 코스 등록, 운영 DB 변경을 맡는 세션이 읽는다. 명령은 기준 폴더(원래 저장소 폴더, `develop`)에서 실행한다. 스크립트는 사용자 폴더 경로를 쓰지 않는다. 잠금, 세션별 기록과 보류 파일은 `<git 공통 폴더>/team`에 둔다. 이미 다른 폴더에 잠금과 보류 파일을 두고 일하던 팀은 `LQ_TEAM_STATE=<그 폴더>`로 같은 곳을 쓴다.

## 시작
1. `LQ_TEAM_DIR=<팀 상태 폴더>/wt bash .agents/team/setup.sh`를 실행한다. 역할별 작업 폴더(`<팀 상태 폴더>/wt/<역할>`), 브랜치(`feat/<역할>-<월일시분>`)와 포트가 나온다. CMS 담당까지 띄우면 끝에 `server product graphics cms`를 붙이고 cms 포트는 43940이다.
2. `lq-server`, `lq-product`, `lq-graphics` 에이전트를 띄운다. 운영 CMS·원천 자료 파이프라인 일은 `lq-cms`에 맡긴다. 각자 할 일, 이미 끝난 일, 건드리지 않을 파일을 적는다.
3. 한 번에 세 개까지만 띄운다. 맥미니의 메모리는 24GB다.
4. 담당자가 남긴 커밋과 남은 작업을 구분해 인계한다.
5. `bash .agents/team/snapshot.sh`는 작업 폴더마다 커밋하지 않은 파일을 `refs/wip/<폴더 이름>`에 보관한다. 작업 폴더와 인덱스는 건드리지 않는다.

## 배포 순서와 작업 폴더

작업자는 맡은 파일과 변경을 자기 브랜치에 커밋한다. 조정자는 커밋과 담당 범위를 대조하고 [브랜치 관리](../../BRANCH-MANAGEMENT.md)에 따라 `develop` 대상 PR로 합친다. 원격에 반영된 뒤 담당자가 사용을 마치고 미커밋·미전송 파일이 없는 작업 폴더만 정리한다. `ship.sh`는 종료된 명령이다. 운영 출시는 별도 지시가 있을 때만 진행한다.

### 기다림을 더 줄이는 방법

사용자가 통합 검사를 요청하면 관련 변경을 함께 비교한다. 검사 중에는 A의 커밋을 고정하고 새 변경을 B에 받는다. 같은 원인이 확인된 실패가 3회 쌓인 과제를 C로 분리한다. A가 10건 미만이면 다른 해결책을 준비한 C부터 채운다. 각 칸은 최대 20건이며 기기 경합·취소는 실패 횟수에 넣지 않는다. 대상이 바뀌면 [해당 조합을 다시 비교](../../verification/regression/README.md)한다.


## 1. 배포 보류 파일
운영 작업이 끝나기 전에 운영 주소가 새 코드로 바뀌면 안 될 때 먼저 만든다. 코스 등록 중이거나 DB 판본으로 드러나지 않는 운영 변경을 기다릴 때다.

```sh
echo "<사유 한 줄>" > "${LQ_TEAM_STATE:-$(git rev-parse --path-format=absolute --git-common-dir)/team}/hold-release"
```

파일이 있는 동안 릴리스 스크립트는 `RELEASE HELD by the coordinator: <사유>`를 표시한다. 일이 끝나면 파일을 지우고 `bash .agents/team/unhold.sh <운영 DB 판본> "<제목>"`으로 배포한다.

### R2 지도 저장소 (2026-12-12부터)
인프라는 클라우드플레어 워커(웹, 2026-12-20부터)·Neon(DB)·Cloudflare R2(지도 자료) 세 겹이다. Vercel에는 옛 주소를 새 주소로 넘기는 프로젝트와 운영 환경 변수가 남아 있고, DB 명령이 `vercel env run`으로 그 변수를 읽는다. 계정·버킷·공개 주소·운영 정지 때 끄는 방법은 [Cloudflare R2 지도 저장소](../../INFRASTRUCTURE-MIGRATION-CANON.md#cloudflare-r2-지도-저장소)에 있다. Cloudflare 대시보드는 조정자만 Safari로 연다.

### 모아서 배포 (2026-12-12부터)
개발 통합과 운영 출시를 분리한다. 보류 파일과 운영 DB 판본을 확인하고 별도 출시 지시가 있을 때만 운영 절차에 들어간다.

## 2. 코스 등록
main에 들어간 `db/places/*.json` 코스를 운영 DB에 넣는다. [코스 등록 스킬](../skills/register-locationquest-course/SKILL.md)의 순서대로 기준 폴더에서 `vercel env run`으로 등록 명령을 실행해 미리 보고(`--publish` 없이), 저장하고(`--publish`), 모든 장소가 `kept`이고 코스가 `existing`으로 나올 때까지 반복한다. develop에만 있는 코스는 main 배포 뒤에 등록한다.

## 3. 운영 DB 변경
운영 DB는 2026-12-06부터 Vercel이 관리하는 Neon(`locationquest-db`)이다. 소유자 직접 연결은 Neon 통합이 production 변수 `LQ_NEON_DATABASE_URL_UNPOOLED`에 넣었다. [Vercel이 관리하는 Neon](../../INFRASTRUCTURE-MIGRATION-CANON.md#vercel이-관리하는-neon)

develop 저널의 마지막 번호가 main보다 크거나 `db/runtime-grants.sql`이 바뀌면 [릴리스 스크립트](release.sh)가 main에 병합하기 전에 이 맥에서 `vercel env run -e production -- node scripts/apply-migrations.mjs --apply lq_web_cf lq_inspector_cf <main의 마지막 번호>`를 실행한다. 성공하면 main에 병합하고 배포한다. 실패하면 `MIGRATION FAILED`와 적용 명령의 마지막 줄을 출력하고 main 전에 멈춘다. production 변수에 소유자 직접 연결이 없으면 `HELD: ... version <N>`으로 멈춘다. 그때는 [운영 DB 변경 스킬](../skills/apply-locationquest-migration/SKILL.md)의 순서로 SQL을 읽고, `--check`로 판본과 영향 행을 읽고, 적용하고, 확인한 뒤 `bash .agents/team/unhold.sh <N> "<제목>"`으로 배포한다. 판본 없이 `unhold.sh "<제목>"`을 부르면 릴리스가 적용까지 한다. 보류 해제 스크립트는 진행 중인 배포를 기다리고, 기준 폴더를 develop에 맞춘 뒤, 판본을 주면 develop의 마지막 마이그레이션이 `<N>`일 때만 배포한다. 기존 행을 지우거나 고치는 파일은 머리 주석에 바뀔 행의 조건과 이유를 적고, 릴리스는 묻지 않고 적용한다. 적용 명령이 먼저 시험 실행하고 되돌려 파일마다 바꾼 행 수를 `<번호>_<이름> 시험 실행: …`으로 출력하고, 이 줄이 릴리스 출력에 남는다. 조정자는 그 수를 주석과 비교한다. 새 마이그레이션 작성 규칙과 소유자 연결의 보안 조건은 [운영 DB 마이그레이션](../../INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션)에 있다. GitHub 비밀값·Actions 작업과 SQL 편집기 경로는 쓰지 않는다. [이전 경로](../../records/INFRA-RECORD-20261207.md#이전-경로-2026-12-06까지)

## 배포 크기
올릴 파일의 크기·개수 상한, 광주시 지도 조각의 추정과 요금제별 한도는 [인프라 정본의 지도 조각 전달](../../INFRASTRUCTURE-MIGRATION-CANON.md#지도-조각-전달)에 있다. 워커의 정적 파일은 20,000개, 파일마다 25MiB까지이고 [빌드](../../cloudflare/build.mjs)가 넘으면 main 병합 전에 멈춘다.

## 로컬 산출물과 검사 브라우저
Mac Storage Guardian이 지워도 되는 것과 지우면 안 되는 것은 [Mac Storage Guardian 정리 목록](../../INFRASTRUCTURE-MIGRATION-CANON.md#mac-storage-guardian-정리-목록)에 있다.
배포와 보류 해제는 실행마다 `<팀 상태 폴더>/runs/`에 실행 폴더를 만들고 끝나면 지운다. 역할마다 마지막 성공·실패 로그만 남고, 끝날 때 리포트·검증 자료와 빌드의 바이트를 출력한다. 각각 1GB를 넘으면 다시 만들 수 있는 것부터 지운다. 출력의 `still running from this run`이나 `kept …`는 그 실행이 띄운 프로세스가 남았다는 뜻이다. 그 PID만 확인해 정리한다. 규칙과 지우지 않는 것은 [로컬 산출물 보관](../../INFRASTRUCTURE-MIGRATION-CANON.md#로컬-산출물-보관), 브라우저 규칙은 [검사 브라우저](../../INFRASTRUCTURE-MIGRATION-CANON.md#검사-브라우저)에 있다.

## 운영 화면과 운영 명령
- 운영 DB를 읽거나 바꾸는 명령은 기준 폴더에서 `vercel env run -e production -- <명령>`으로 실행한다. 소유자 주소는 그 자식 명령의 환경에만 있고, [적용 명령](../../scripts/apply-migrations.mjs)과 [코스 등록](../../scripts/register-area-course.mjs)은 주소 대신 변수 이름과 오류 코드만 출력한다. `vercel env pull`로 주소를 파일에 내려받지 않는다.
- Neon 콘솔의 SQL 편집기와 [편집기 도구](tools/neon_sql.py)는 이전 Neon 프로젝트를 볼 때만 쓴다.
- 배포 뒤 `LQ_LIVE_URL=<운영 주소> python3 .agents/team/tools/live.py`로 `/api/health`, 첫 화면, 순위, 게임 지도의 응답을 본다.
- 두 도구는 [Safari 도구](tools/safari.py)로 새 창을 열고 그 창만 닫는다. 사용자의 창과 탭은 닫지 않는다.

## 수동 검사
사용자가 요청한 범위에서 [현재 검사 절차](../../verification/regression/README.md)를 직접 실행한다. 변경마다 검사 훅을 설치하거나 배포를 반복하지 않는다.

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
