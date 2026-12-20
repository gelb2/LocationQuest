---
name: apply-locationquest-migration
description: LocationQuest develop의 마이그레이션을 운영 DB(Vercel이 관리하는 Neon)에 적용한다. 배포가 MIGRATION FAILED나 HELD로 멈췄거나 직접 적용해야 할 때, 조정자의 맥에서 vercel env run으로 읽기 확인·적용·확인을 하고 main 배포 보류를 푼다.
---

# 운영 DB 변경 적용

[안내](../../../CANONICAL.md#문서-등급) · [LocationQuest PRD LQ-06](../../../PRD.md#첫-시험-범위) · 규칙: [운영 DB 마이그레이션](../../../INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션) · [Vercel이 관리하는 Neon](../../../INFRASTRUCTURE-MIGRATION-CANON.md#vercel이-관리하는-neon) · [DB 연결 권한](../../../OPERATOR-SECURITY-CANON.md#db-연결과-운영-출시) · [조정자 안내](../../team/COORDINATOR.md)

조정자가 기준 폴더(Vercel 프로젝트에 연결된 폴더)에서 한다. 작업 에이전트는 `npm run db:new -- <이름>`으로 마이그레이션을 만들어 코드에 넣는다. 소유자 주소는 `vercel env run`이 자식 명령에만 넘긴다. 주소를 출력하거나 파일·대화에 옮기지 않는다(`vercel env pull`로 내려받지 않는다). 2026-12-06까지 쓴 SQL 편집기와 GitHub 비밀값 경로는 쓰지 않는다. [이전 경로](../../../records/INFRA-RECORD-20261207.md#이전-경로-2026-12-06까지)

## 0. 배포 출력을 읽는다

| 출력 | 상태 | 할 일 |
| --- | --- | --- |
| `production database at <N>` | 릴리스가 이 맥에서 적용했고 main까지 배포했다. 바로 위에 파일마다 `<번호>_<이름> 시험 실행: …`(바꾼 행 수)과 `적용` 줄이 있다. | 1의 셋째 항목, 4, 5의 3·4를 한다. |
| `MIGRATION FAILED` | 운영 DB와 main은 그대로다. 같은 실행의 파일은 모두 되돌려졌다. 적용 명령의 마지막 줄이 함께 나온다. `시험 실행에서 … 실패했습니다`면 드리즐을 부르기 전에 멈춘 것이다. | 1부터 원인을 읽고 작성자에게 돌려보낸다. 판본이 기대와 달라 거절됐으면 2의 판본으로 3을 한다. |
| `HELD: … no LQ_NEON_DATABASE_URL_UNPOOLED` | production 변수에 소유자 직접 연결이 없다. | `vercel env ls production`에 `LQ_NEON_DATABASE_URL_UNPOOLED`가 있는지 이름만 본다. 없으면 사용자에게 Neon 통합 상태를 묻는다. |

## 1. 바뀐 SQL을 읽는다

```sh
git fetch -q && git diff origin/main origin/develop -- db/migrations db/runtime-grants.sql
```

- [새 마이그레이션 작성](../../../INFRASTRUCTURE-MIGRATION-CANON.md#새-마이그레이션-작성) 규칙을 지켰는지 본다. 어긴 파일이 있으면 적용 명령이 아무것도 실행하지 않는다.
- 지금 배포된 코드가 새 스키마에서 그대로 도는지 본다. 이전 코드가 읽는 열·함수를 지우거나 이름을 바꾸면 멈추고 작성자에게 돌려보낸다.
- `DELETE`·`UPDATE`·`TRUNCATE`나 행을 옮기는 `DO` 블록처럼 기존 행을 지우거나 고치는 파일은 머리 주석에 바뀔 행의 조건과 이유가 있어야 한다. 없으면 작성자에게 돌려보낸다. 릴리스와 3의 적용 명령은 같은 규칙으로 움직인다. 묻지 않고 적용하되, 먼저 남은 파일을 트랜잭션 하나에서 시험 실행하고 되돌려 `<번호>_<이름> 시험 실행: INSERT n행, UPDATE n행, DELETE n행. 행 수: <표> 전→후, <표> n행 내용 바뀜. 되돌렸습니다.`를 출력한다. `DO` 블록이 바꾼 행은 표 목록으로만 보인다. 이 줄은 릴리스 출력에 남는다. 4에서 그 수를 머리 주석의 조건과 비교한다. [새 마이그레이션 작성](../../../INFRASTRUCTURE-MIGRATION-CANON.md#새-마이그레이션-작성)

## 2. 적용 전 판본과 영향 행을 읽는다

```sh
vercel env run -e production -- node scripts/apply-migrations.mjs --check lq_web_cf lq_inspector_cf
```

세션을 읽기 전용으로 열고 판본, 드리즐 기록 수, 남은 파일, 실행 역할의 권한 수와 실행 권한 주석을 출력한다. `연결: LQ_NEON_DATABASE_URL_UNPOOLED`가 나와야 한다. 1의 `UPDATE`·`DELETE`가 건드릴 행 수는 같은 조건의 `count(*)`를 읽기 전용 세션으로 센다.

```sh
vercel env run -e production -- sh -c 'PGOPTIONS="-c default_transaction_read_only=on" psql "$LQ_NEON_DATABASE_URL_UNPOOLED" -XAt -c "SELECT count(*) FROM <테이블> WHERE <마이그레이션과 같은 조건>"'
```

## 3. 적용한다

```sh
vercel env run -e production -- node scripts/apply-migrations.mjs --apply lq_web_cf lq_inspector_cf <2에서 읽은 판본>
```

판본이 다르면 아무것도 바꾸지 않는다. 남은 파일을 시험 실행하고 되돌린 뒤, 트랜잭션 하나로 적용하고 같은 연결에서 실행 권한을 적용한다. 하나라도 실패하면 모두 되돌린다. `<번호>_<이름> 시험 실행: …`, `<번호>_<이름> 적용`, `실행 권한 적용`이 나와야 한다. 그 뒤 `ensure_admin_operator()`가 `최고관리자 admin이 있습니다`(빈 DB면 `최고관리자 admin을 비밀번호 없이 만들었습니다`)를 출력한다. [최고관리자 admin](../../../OPERATOR-SECURITY-CANON.md#최고관리자-계정)

## 4. 확인한다

2의 `--check`를 다시 실행한다. `확인: 판본 <develop의 마지막 번호>, 드리즐 기록 <저널 항목 수>개, 남은 파일 0개`와 실행 권한 주석 `db/runtime-grants.sql과 같음`이 나와야 한다. `시험 실행` 줄의 행 수가 머리 주석의 조건과 같은지 비교한다. 직접 적용했으면 2의 행 수를 다시 세어 함께 비교한다. 다르면 다음 마이그레이션으로 바로잡는다(적용한 파일은 고치지 않는다).

## 5. 배포 보류를 푼다

1. 조정자가 다른 이유로 걸어 둔 보류 파일(`<팀 상태 폴더>/hold-release`)이 있으면 사유가 끝났는지 확인하고 지운다.
2. `bash .agents/team/unhold.sh <적용한 판본> "<제목>"`을 실행한다. 판본 없이 `unhold.sh "<제목>"`을 부르면 릴리스가 3을 대신 한다. `develop needs migration`이나 더 큰 판본이 나오면 그사이 새 마이그레이션이 들어온 것이다. 1부터 다시 한다.
3. 운영 도메인의 `/api/health`가 200이고 응답의 `schema`가 `true`인지 본다. 운영 도메인은 2026-12-06부터 로그인 없이 열리므로 `curl -s https://locationquest.rainmaker8492.workers.dev/api/health`로 읽는다. 로그인 보호가 있는 배포 주소를 볼 때만 [Safari 도구](../../team/tools/safari.py)로 새 창을 열어 보고 그 창만 닫는다.
4. 적용한 판본, 드리즐 기록 수, 영향 행 수, 확인 결과를 [서버 작업 기록](../../../evidence/server-record.md)에 남긴다.
