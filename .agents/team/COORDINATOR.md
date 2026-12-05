# 조정자 안내

[LocationQuest PRD](../../PRD.md) · [병렬 작업 지침](BRIEF.md) · [문서 관계도](../../CANONICAL.md#스킬에이전트병렬-작업)

에이전트를 띄우고 배포 보류, 코스 등록, 운영 DB 변경을 맡는 세션이 읽는다. 명령은 기준 폴더(원래 저장소 폴더, `develop`)에서 실행한다. 스크립트는 사용자 폴더 경로를 쓰지 않는다. 잠금, 세션별 기록과 보류 파일은 `<git 공통 폴더>/team`에 둔다. 이미 다른 폴더에 잠금과 보류 파일을 두고 일하던 팀은 `LQ_TEAM_STATE=<그 폴더>`로 같은 곳을 쓴다.

## 시작
1. `bash .agents/team/setup.sh`를 실행한다. 역할별 작업 폴더와 포트가 나온다. CMS 담당까지 띄우면 `bash .agents/team/setup.sh server product graphics cms`이고 cms 포트는 43940이다.
2. `lq-server`, `lq-product`, `lq-graphics` 에이전트를 띄운다. 운영 CMS·원천 자료 파이프라인 일은 `lq-cms`에 맡긴다. 각자 할 일, 이미 끝난 일, 건드리지 않을 파일을 적는다.
3. 한 번에 세 개까지만 띄운다. 맥미니의 메모리는 24GB다.
4. 끝난 에이전트의 결과는 화면을 직접 찍어 확인한 뒤 다음 일을 맡긴다.
5. `bash .agents/team/snapshot.sh`는 작업 폴더마다 커밋하지 않은 파일을 `refs/wip/<폴더 이름>`에 보관한다. 작업 폴더와 인덱스는 건드리지 않는다.

에이전트의 [배포 스크립트](ship.sh)는 develop 병합과 전체 시험 뒤 [릴리스 스크립트](release.sh)를 부른다. 릴리스 스크립트는 아래 1~3에 걸리면 develop 병합까지만 하고 멈춘다. 걸리지 않으면 develop을 main에 병합하고 `vercel deploy --prod`로 배포한다. 배포 스크립트끼리, 그리고 [보류 해제 스크립트](unhold.sh)와는 잠금으로 한 번에 하나씩 돈다.

두 스크립트는 작업 폴더와 기준 폴더를 develop으로 옮길 때 `git pull`·`git merge` 대신 [`common.sh`](common.sh)의 `fast_forward`를 쓴다. 브랜치 검사 훅은 브랜치가 움직이는 동안 새 커밋을 판정하는데, `git pull`은 그 전에 파일부터 옮긴다. 그래서 검사 중에 멈추면 파일만 새 커밋이고 브랜치는 이전에 남았다. 2026-12-05 기준 폴더에서 HEAD `1a591bd`·색인 `6e72725`로 남았고, server 작업 폴더에서는 배포를 멈춰 같은 상태가 됐다. `fast_forward`는 파일이 따라갈 수 있는지 먼저 확인하고, 브랜치를 옮긴 다음 파일을 옮긴다. 검사가 거절하거나 멈추면 아무것도 바뀌지 않는다. 브랜치와 파일 사이에서 멈추면 팀 상태 폴더에 `fast-forward-…` 파일이 남고, 다음 배포나 보류 해제가 파일을 마저 옮긴다. 파일만 앞서 있는 폴더는 다음 실행이 브랜치를 파일에 맞춘다. 커밋들이 건드리지 않은 파일의 로컬 수정은 그대로 두고, 겹치는 수정이 있으면 움직이지 않는다.

## 1. 배포 보류 파일
운영 작업이 끝나기 전에 운영 주소가 새 코드로 바뀌면 안 될 때 먼저 만든다. 코스 등록 중이거나 DB 판본으로 드러나지 않는 운영 변경을 기다릴 때다.

```sh
echo "<사유 한 줄>" > "${LQ_TEAM_STATE:-$(git rev-parse --path-format=absolute --git-common-dir)/team}/hold-release"
```

파일이 있는 동안 릴리스 스크립트는 `RELEASE HELD by the coordinator: <사유>`를 표시한다. 일이 끝나면 파일을 지우고 `bash .agents/team/unhold.sh <운영 DB 판본> "<제목>"`으로 배포한다.

## 2. 코스 등록
main에 들어간 `db/places/*.json` 코스를 운영 DB에 넣는다. [코스 등록 스킬](../skills/register-locationquest-course/SKILL.md)의 순서로 상태를 조회하고, `--state`로 미리 보고, 저장한다. 다시 조회해 `바뀐 내용이 없습니다`가 나올 때까지 반복한다. develop에만 있는 코스는 main 배포 뒤에 등록한다.

## 3. 운영 DB 변경
develop 저널의 마지막 번호가 main보다 크거나 `db/runtime-grants.sql`이 바뀌면 릴리스 스크립트가 [드리즐 마이그레이션 작업](../../.github/workflows/migrate.yml)을 develop에서 부르고 기다린다. 성공하면 main에 병합하고 배포한다. 실패하면 `MIGRATION FAILED`로 main 전에 멈춘다. GitHub 비밀값 `NEON_OWNER_DATABASE_URL`이 없으면 `HELD: ... version <N>`으로 멈춘다. 그때는 [운영 DB 변경 스킬](../skills/apply-locationquest-migration/SKILL.md)의 순서로 읽고, 영향 행을 조회하고, 드리즐 기준선을 한 번 넣고, SQL 편집기에서 단계별로 적용하고, 확인한 뒤 `bash .agents/team/unhold.sh <N> "<제목>"`으로 배포한다. 사용자가 비밀값을 등록하면 먼저 `gh workflow run migrate.yml --ref develop -f check_only=true`로 연결·판본·드리즐 기록·권한만 읽어 확인한다([스킬](../skills/apply-locationquest-migration/SKILL.md)의 7). 비밀값을 등록한 뒤에는 `bash .agents/team/unhold.sh "<제목>"`이 작업을 불러 배포한다. 보류 해제 스크립트는 진행 중인 배포를 기다리고, 기준 폴더를 develop에 맞춘 뒤, 판본을 주면 develop의 마지막 마이그레이션이 `<N>`일 때만 배포한다. 기존 행을 지우거나 고치는 SQL은 사용자에게 먼저 묻는다. 비밀값 등록 방법과 새 마이그레이션 작성 규칙은 [운영 DB 마이그레이션](../../INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션)에 있다.

## 배포 크기
올릴 파일이 `LQ_DEPLOY_LIMIT_MB`(기본 300MB)나 `LQ_DEPLOY_LIMIT_FILES`(기본 15,000개)를 넘으면 릴리스 스크립트가 main 병합 전에 멈추고 큰 폴더 다섯 곳을 크기·파일 수와 함께 보여 준다. 광주시 지도 조각의 추정과 요금제별 한도는 [지도 조각 전달](../../INFRASTRUCTURE-MIGRATION-CANON.md#지도-조각-전달)에 있다. Vercel CLI는 `.gitignore`가 아니라 `.vercelignore`와 자체 기본값만 보고 올린다. 그 폴더를 `.vercelignore`에 넣고 다시 배포한다. 2026-12-05 server 작업 폴더에서 같은 방법으로 잰 크기는 35MB, 1,489개 파일이었다.

## 로컬 산출물과 검사 브라우저
배포와 보류 해제는 실행마다 `<팀 상태 폴더>/runs/`에 실행 폴더를 만들고 끝나면 지운다. 역할마다 마지막 성공·실패 로그만 남고, 끝날 때 리포트·검증 자료와 빌드의 바이트를 출력한다. 각각 1GB를 넘으면 다시 만들 수 있는 것부터 지운다. 출력의 `still running from this run`이나 `kept …`는 그 실행이 띄운 프로세스가 남았다는 뜻이다. 그 PID만 확인해 정리한다. 규칙과 지우지 않는 것은 [로컬 산출물 보관](../../INFRASTRUCTURE-MIGRATION-CANON.md#로컬-산출물-보관), 브라우저 규칙은 [검사 브라우저](../../INFRASTRUCTURE-MIGRATION-CANON.md#검사-브라우저)에 있다.

## 운영 화면과 SQL 편집기
- SQL은 사용자가 로그인해 둔 Neon 콘솔의 SQL 편집기에서 실행한다. 접속 주소와 비밀번호를 꺼내지 않는다. 편집기 주소를 `LQ_NEON_EDITOR`에 넣고 `python3 .agents/team/tools/neon_sql.py <파일> --run`을 쓴다. 결과는 끝 2,500자만 출력하고 `--full`을 붙이면 전부 출력한다. 편집기는 문장 여러 개를 실행하면 문장마다 한 줄만 보여 주고 행을 보여 주지 않는다. 그래서 마이그레이션 단계는 실행한 뒤 같은 창에서 확인 조회(`-- lq:check`)를 따로 실행해 `LQ_DONE_…`을 읽는다. 결과에 실행되지 않은 문장(`…`)이나 오류가 보이거나 확인 조회에 `LQ_DONE_…`이 없으면 실패로 끝난다. 긴 SQL은 `--split`으로 트랜잭션 하나씩 실행하고, 통과한 단계 다음으로 넘어간다. 행을 봐야 하는 다른 조회도 SELECT 하나로 실행한다.
- 배포 뒤 `LQ_LIVE_URL=<운영 주소> python3 .agents/team/tools/live.py`로 `/api/health`, 첫 화면, 순위, 게임 지도의 응답을 본다.
- 두 도구는 [Safari 도구](tools/safari.py)로 새 창을 열고 그 창만 닫는다. 사용자의 창과 탭은 닫지 않는다.

## 루비얀카 갱신
작업 폴더의 훅은 기준 폴더의 훅도 부른다. 에이전트가 모두 멈췄을 때 기준 폴더에서 갱신하고, 작업 폴더마다 `npm install`과 `npm run workflow:install`을 먼저 실행한 뒤 `develop`을 합친다.

## 워크트리 계획

[작업 종료 위생](../../AGENTS.md)에 따라 워크트리를 만들 때 지울 계획을 적는다. 역할마다 작업 폴더 하나를 두고, 머지된 작업 브랜치는 다음 브랜치를 만들 때 지운다.

| 경로 | 브랜치 | 지울 조건 | 지울 예정 시점 |
| --- | --- | --- | --- |
| `<팀 상태 폴더>/wt/server` | `feat/server-N` | 담당 에이전트가 멈추고 마지막 브랜치가 develop·main에 머지된 뒤 | 사용자가 병렬 작업을 멈추라고 하거나 조정 세션이 끝나기 전 |
| `<팀 상태 폴더>/wt/product` | `feat/product-N` | 같음 | 같음 |
| `<팀 상태 폴더>/wt/graphics` | `feat/graphics-N` | 같음 | 같음 |
| `<팀 상태 폴더>/wt/cms` | `feat/cms-N` | 같음 | 같음 |
| `<팀 상태 폴더>/wt/cms2` | `feat/cms2-N` | CMS 납품 기능 3·4·5·6·10번이 develop·main에 머지되고 담당 에이전트가 멈춘 뒤 | 그 배포가 READY가 된 직후 또는 팀 작업을 끝내기 전 |
| `<팀 상태 폴더>/wt/coordinator` | `feat/coordinator-N` | 조정자 문서 변경이 develop·main에 머지된 뒤 | 그 배포가 READY가 된 직후 |

팀 상태 폴더는 `LQ_TEAM_STATE`(없으면 `<git 공통 폴더>/team`)다. 팀 작업을 끝낼 때 각 폴더에서 미커밋 변경이 없는지 보고 `git worktree remove <경로>`로 지운 뒤, 미커밋 0·머지 안 된 로컬 브랜치 0·워크트리 0(기준 폴더 제외)을 커밋 해시와 함께 보고한다.
