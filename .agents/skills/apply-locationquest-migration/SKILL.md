---
name: apply-locationquest-migration
description: LocationQuest develop의 마이그레이션을 운영 DB에 적용한다. 배포가 드리즐 작업 실패(MIGRATION FAILED)나 비밀값 없음(HELD)으로 멈췄을 때 원인을 읽고, 비밀값이 없으면 사용자가 로그인해 둔 Neon SQL 편집기에서 드리즐 기준선과 마이그레이션을 단계별로 적용·확인한 뒤 main 배포 보류를 푼다.
---

# 운영 DB 변경 적용

[LocationQuest PRD LQ-06](../../../PRD.md#첫-시험-범위) · 규칙: [운영 DB 마이그레이션](../../../INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션) · [DB 연결 권한](../../../OPERATOR-SECURITY-CANON.md#db-연결과-운영-출시) · [조정자 안내](../../team/COORDINATOR.md)

조정자가 한다. 작업 에이전트는 `npm run db:new -- <이름>`으로 마이그레이션을 만들어 코드에 넣는다. 접속 주소, 비밀번호, 토큰을 꺼내거나 저장하지 않는다. 명령은 기준 폴더에서 실행하고 SQL 파일은 저장소 밖에 둔다.

## 0. 배포 출력을 읽는다

| 출력 | 상태 | 할 일 |
| --- | --- | --- |
| `production database at <N> (run <번호>)` | 드리즐 작업이 적용했고 main까지 배포했다. | 6의 3·4만 한다. |
| `MIGRATION FAILED` | 운영 DB와 main은 그대로다. 같은 실행의 파일은 모두 되돌려졌다. | `gh run view <번호> --log-failed`로 원인을 읽고 작성자에게 돌려보낸다. |
| `HELD: … no NEON_OWNER_DATABASE_URL secret` | 비밀값이 없어 작업이 바로 끝났다. | 1~6을 한다. 사용자에게 [비밀값 등록](../../../INFRASTRUCTURE-MIGRATION-CANON.md#비밀값-등록)을 한 줄로 알린다. |

## 1. 바뀐 SQL을 읽는다

```sh
git fetch -q && git diff origin/main origin/develop -- db/migrations db/runtime-grants.sql
```

- [새 마이그레이션 작성](../../../INFRASTRUCTURE-MIGRATION-CANON.md#새-마이그레이션-작성) 규칙을 지켰는지 본다. 어긴 파일이 있으면 적용 명령이 SQL을 만들지 않는다.
- 지금 배포된 코드가 새 스키마에서 그대로 도는지 본다. 이전 코드가 읽는 열·함수를 지우거나 이름을 바꾸면 멈추고 작성자에게 돌려보낸다.
- `DELETE`, `UPDATE`, `DROP`, `TRUNCATE`처럼 기존 행을 지우거나 고치는 문장이 있으면 사용자에게 먼저 묻는다.

## 2. 적용 전 판본과 영향 행을 조회한다

읽기만 하는 조회문을 파일로 만든다. 1의 `UPDATE`·`DELETE`마다 같은 조건의 `count(*)`를 넣는다.

```sql
SELECT max(version) AS version, to_regclass('drizzle.__drizzle_migrations') IS NOT NULL AS baseline FROM schema_migrations;
-- SELECT count(*) FROM <테이블> WHERE <마이그레이션과 같은 조건>;
```

```sh
LQ_NEON_EDITOR=<사용자가 로그인해 둔 SQL 편집기 주소> python3 .agents/team/tools/neon_sql.py <조회.sql> --run
```

결과에 실행되지 않은 문장(`…`)이나 오류가 보이면 도구가 실패로 끝난다. 판본, 기준선 유무, 행 수를 적어 둔다.

## 3. 기준선을 넣는다 (한 번만)

2에서 `baseline`이 `f`면 넣는다. 파일은 실행하지 않고, 그 판본까지의 파일을 드리즐이 적용한 것으로 기록한다.

```sh
node scripts/apply-migrations.mjs --baseline <2에서 읽은 판본> > <저장소 밖>/baseline.sql
LQ_NEON_EDITOR=<SQL 편집기 주소> python3 .agents/team/tools/neon_sql.py <저장소 밖>/baseline.sql --run
```

`[전체] 통과`와 끝 행 `LQ_DONE_BASELINE_V<판본>`을 확인한다. `드리즐 기록이 이미 있습니다`가 나오면 이미 넣은 것이다.

## 4. 적용한다

```sh
node scripts/apply-migrations.mjs --sql lq_web lq_inspector <2에서 읽은 판본> > <저장소 밖>/migrate.sql
LQ_NEON_EDITOR=<SQL 편집기 주소> python3 .agents/team/tools/neon_sql.py <저장소 밖>/migrate.sql --run --split
```

파일마다 한 단계, 끝에 실행 권한 단계가 있다. 단계마다 `[<번호>] 통과`가 나와야 한다. 도구가 `실패`로 멈추면 그 단계는 커밋되지 않았다. 2부터 다시 조회해 판본을 확인하고, 그 판본으로 SQL을 다시 만들어 남은 단계만 실행한다. 이미 커밋된 단계를 다시 실행하면 `적용된 판본이 …이 아닙니다`로 거절되고 바뀌는 것은 없다.

## 5. 확인한다

```sql
SELECT max(version) AS version FROM schema_migrations;
SELECT count(*) AS drizzle, max(created_at) AS last FROM drizzle.__drizzle_migrations;
SELECT rolname, rolconfig FROM pg_roles WHERE rolname IN ('lq_web', 'lq_inspector');
-- 새 테이블이 있으면
-- SELECT grantee, privilege_type FROM information_schema.role_table_grants WHERE table_name = '<새 테이블>' AND grantee IN ('lq_web', 'lq_inspector');
```

`version`은 develop의 마지막 번호, `drizzle`은 저널 항목 수와 같아야 한다. 2의 행 수 조회를 다시 실행해 바뀐 행이 마이그레이션의 의도와 같은지 비교한다.

## 6. 배포 보류를 푼다

1. 조정자가 다른 이유로 걸어 둔 보류 파일(`<git 공통 폴더>/team/hold-release`, `LQ_TEAM_STATE`를 쓰면 그 폴더)이 있으면 사유가 끝났는지 확인하고 지운다.
2. `bash .agents/team/unhold.sh <적용한 판본> "<제목>"`을 실행한다. 비밀값을 등록한 뒤라면 판본 없이 `unhold.sh "<제목>"`로 드리즐 작업을 불러 배포한다. `develop needs migration`이나 더 큰 판본이 나오면 그사이 새 마이그레이션이 들어온 것이다. 1부터 다시 한다.
3. 운영 주소의 `/api/health`가 200이고 응답의 `schema`가 `true`인지 본다. 운영 주소가 Vercel 로그인으로 보호된 동안에는 [Safari 도구](../../team/tools/safari.py)로 새 창을 열어 보고 그 창만 닫는다.
4. 적용한 판본, 드리즐 기록 수, 영향 행 수, 확인 결과를 [서버 작업 기록](../../../evidence/server-record.md)에 남긴다.
