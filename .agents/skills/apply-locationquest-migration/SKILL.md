---
name: apply-locationquest-migration
description: LocationQuest 배포가 운영 DB 판본 때문에 HELD로 멈췄을 때, develop의 마이그레이션을 읽고 영향 행을 조회한 뒤 사용자가 로그인해 둔 Neon SQL 편집기에서 적용·확인하고 main 배포 보류를 푼다.
---

# 운영 DB 변경 적용

[LocationQuest PRD LQ-06](../../../PRD.md#첫-시험-범위) · 규칙: [마이그레이션과 SQL 편집기](../../../INFRASTRUCTURE-MIGRATION-CANON.md#현재-운영-후보) · [DB 연결 권한](../../../OPERATOR-SECURITY-CANON.md#db-연결과-운영-출시) · [조정자 안내](../../team/COORDINATOR.md)

조정자가 한다. 작업 에이전트는 마이그레이션을 코드에 넣고 배포 스크립트가 `HELD`를 표시하게 둔다. 접속 주소, 비밀번호, 토큰을 꺼내거나 저장하지 않는다. 명령은 기준 폴더에서 실행하고 SQL 파일은 저장소 밖에 둔다.

## 1. 바뀐 SQL을 읽는다

```sh
git fetch -q && git diff origin/main origin/develop -- db/migrations db/runtime-grants.sql
```

- 파일마다 끝에서 자기 번호를 `schema_migrations`에 적는지 본다.
- 지금 배포된 코드가 새 스키마에서 그대로 도는지 본다. 이전 코드가 읽는 열·함수를 지우거나 이름을 바꾸면 멈추고 작성자에게 돌려보낸다.
- `DELETE`, `UPDATE`, `DROP`, `TRUNCATE`처럼 기존 행을 지우거나 고치는 문장이 있으면 사용자에게 먼저 묻는다.

## 2. 적용 전 판본과 영향 행을 조회한다

읽기만 하는 조회문을 파일로 만든다. 1의 `UPDATE`·`DELETE`마다 같은 조건의 `count(*)`를 넣는다.

```sql
SELECT max(version) AS version FROM schema_migrations;
-- SELECT count(*) FROM <테이블> WHERE <마이그레이션과 같은 조건>;
```

```sh
LQ_NEON_EDITOR=<사용자가 로그인해 둔 SQL 편집기 주소> python3 .agents/team/tools/neon_sql.py <조회.sql> --run
```

`--run` 없이 실행하면 편집기에 SQL만 넣는다. 결과는 끝 2,500자만 출력하고 `--full`을 붙이면 전부 출력한다. 판본과 행 수를 적어 둔다.

## 3. 적용할 SQL을 만든다

```sh
node scripts/apply-migrations.mjs --sql lq_web lq_inspector <2에서 읽은 판본> > <저장소 밖>/migrate.sql
```

파일은 판본 확인, 남은 마이그레이션, 실행 권한, 적용한 판본 조회 순서다. 판본이 다르면 첫 문장에서 멈추고 아무것도 바꾸지 않는다. 같은 마이그레이션은 배포 스크립트의 전체 시험에서 일회용 DB에 적용됐고, SQL 출력 경로는 [DB 연결 끊김과 SQL 출력 시험](../../../verification/check_service_health.py)이 확인한다.

## 4. 적용한다

```sh
LQ_NEON_EDITOR=<SQL 편집기 주소> python3 .agents/team/tools/neon_sql.py <저장소 밖>/migrate.sql --run
```

출력의 마지막 `version`이 develop의 마지막 마이그레이션 번호인지 본다. `적용된 판본이 …이 아닙니다`가 나오면 바뀐 것은 없다. 2부터 다시 한다.

## 5. 확인한다

```sql
SELECT max(version) AS version FROM schema_migrations;
SELECT rolname, rolconfig FROM pg_roles WHERE rolname IN ('lq_web', 'lq_inspector');
-- 새 테이블이 있으면
-- SELECT grantee, privilege_type FROM information_schema.role_table_grants WHERE table_name = '<새 테이블>' AND grantee IN ('lq_web', 'lq_inspector');
```

2의 행 수 조회를 다시 실행해 바뀐 행이 마이그레이션의 의도와 같은지 비교한다.

## 6. 배포 보류를 푼다

1. 조정자가 다른 이유로 걸어 둔 보류 파일(`<git 공통 폴더>/team/hold-release`, `LQ_TEAM_STATE`를 쓰면 그 폴더)이 있으면 사유가 끝났는지 확인하고 지운다.
2. `bash .agents/team/unhold.sh <적용한 판본> "<제목>"`을 실행한다. 진행 중인 배포를 기다린 뒤 배포한다. `develop needs migration`이나 `HELD`와 더 큰 판본이 나오면 그사이 새 마이그레이션이 들어온 것이다. 1부터 다시 한다.
3. 운영 주소의 `/api/health`가 200이고 응답의 `schema`가 `true`인지 본다. 운영 주소가 Vercel 로그인으로 보호된 동안에는 [Safari 도구](../../team/tools/safari.py)로 새 창을 열어 보고 그 창만 닫는다.
4. 적용한 판본, 영향 행 수, 확인 결과를 [서버 작업 기록](../../../evidence/server-record.md)에 남긴다.
