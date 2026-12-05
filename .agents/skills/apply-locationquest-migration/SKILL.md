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
| `HELD: … no NEON_OWNER_DATABASE_URL secret` | 비밀값이 없어 작업이 바로 끝났다. | 1~6을 한다. 사용자에게 [비밀값 등록](../../../INFRASTRUCTURE-MIGRATION-CANON.md#비밀값-등록)을 한 줄로 알린다. 등록했다고 하면 7을 한다. |

## 1. 바뀐 SQL을 읽는다

```sh
git fetch -q && git diff origin/main origin/develop -- db/migrations db/runtime-grants.sql
```

- [새 마이그레이션 작성](../../../INFRASTRUCTURE-MIGRATION-CANON.md#새-마이그레이션-작성) 규칙을 지켰는지 본다. 어긴 파일이 있으면 적용 명령이 SQL을 만들지 않는다.
- 지금 배포된 코드가 새 스키마에서 그대로 도는지 본다. 이전 코드가 읽는 열·함수를 지우거나 이름을 바꾸면 멈추고 작성자에게 돌려보낸다.
- `DELETE`, `UPDATE`, `DROP`, `TRUNCATE`처럼 기존 행을 지우거나 고치는 문장이 있으면 사용자에게 먼저 묻는다.

## 2. 적용 전 판본과 영향 행을 조회한다

읽기만 하는 조회문을 파일로 만든다. 편집기는 문장 여러 개를 실행하면 문장마다 한 줄만 보여 주고 행을 보여 주지 않는다. 그래서 조회는 SELECT 하나로 만들고, 1의 `UPDATE`·`DELETE`마다 같은 조건의 `count(*)`를 열로 더한다.

```sql
SELECT (SELECT max(version) FROM schema_migrations) AS version, to_regclass('drizzle.__drizzle_migrations') IS NOT NULL AS baseline
  -- , (SELECT count(*) FROM <테이블> WHERE <마이그레이션과 같은 조건>) AS <이름>
;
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

`[전체] 통과`를 확인한다. 도구는 기준선을 실행한 뒤 파일 끝의 확인 조회(`-- lq:check BASELINE`)를 같은 창에서 따로 실행하고, 그 결과 표에 `LQ_DONE_BASELINE_V<판본>`이 있어야 통과로 본다. `드리즐 기록이 이미 있습니다`가 나오면 이미 넣은 것이다.

## 4. 적용한다

```sh
node scripts/apply-migrations.mjs --sql lq_web lq_inspector <2에서 읽은 판본> > <저장소 밖>/migrate.sql
LQ_NEON_EDITOR=<SQL 편집기 주소> python3 .agents/team/tools/neon_sql.py <저장소 밖>/migrate.sql --run --split
```

파일마다 한 단계, 끝에 실행 권한 단계가 있다. 도구는 단계를 실행하고 같은 창에서 그 단계의 확인 조회를 따로 실행한다. 그 창에 결과 행이 나오지 않으면 `새 창에서 다시 실행합니다`를 출력하고 새 창에서 한 번 더 실행한다. 확인 조회는 판본·드리즐 기록, 실행 권한 단계는 기록 표의 주석을 읽어 단계가 DB에 있을 때만 `LQ_DONE_…`을 보인다. 단계마다 `[<번호>] 통과`가 나와야 다음 단계로 간다. 도구가 `실패`로 멈추면 그 단계는 커밋되지 않았거나 확인 조회가 그 결과를 찾지 못했다. 2부터 다시 조회해 판본을 확인하고, 그 판본으로 SQL을 다시 만들어 남은 단계만 실행한다. 이미 커밋된 단계를 다시 실행하면 `적용된 판본이 …이 아닙니다`로 거절되고 바뀌는 것은 없다.

## 5. 확인한다

```sql
SELECT (SELECT max(version) FROM schema_migrations) AS version,
  (SELECT count(*) FROM drizzle.__drizzle_migrations) AS drizzle,
  (SELECT max(created_at) FROM drizzle.__drizzle_migrations) AS last,
  obj_description(to_regclass('drizzle.__drizzle_migrations'), 'pg_class') AS grants,
  (SELECT string_agg(rolname || ' ' || coalesce(array_to_string(rolconfig, ','), ''), '; ') FROM pg_roles WHERE rolname IN ('lq_web', 'lq_inspector')) AS roles
  -- 새 테이블이 있으면
  -- , (SELECT string_agg(grantee || ' ' || privilege_type, ', ') FROM information_schema.role_table_grants WHERE table_name = '<새 테이블>' AND grantee IN ('lq_web', 'lq_inspector')) AS new_table
;
```

`version`은 develop의 마지막 번호, `drizzle`은 저널 항목 수와 같아야 한다. `grants`는 `LQ grants V<version> …`이다. 2의 행 수 조회를 다시 실행해 바뀐 행이 마이그레이션의 의도와 같은지 비교한다.

## 6. 배포 보류를 푼다

1. 조정자가 다른 이유로 걸어 둔 보류 파일(`<git 공통 폴더>/team/hold-release`, `LQ_TEAM_STATE`를 쓰면 그 폴더)이 있으면 사유가 끝났는지 확인하고 지운다.
2. `bash .agents/team/unhold.sh <적용한 판본> "<제목>"`을 실행한다. 비밀값을 등록한 뒤라면 판본 없이 `unhold.sh "<제목>"`로 드리즐 작업을 불러 배포한다. `develop needs migration`이나 더 큰 판본이 나오면 그사이 새 마이그레이션이 들어온 것이다. 1부터 다시 한다.
3. 운영 주소의 `/api/health`가 200이고 응답의 `schema`가 `true`인지 본다. 운영 주소가 Vercel 로그인으로 보호된 동안에는 [Safari 도구](../../team/tools/safari.py)로 새 창을 열어 보고 그 창만 닫는다.
4. 적용한 판본, 드리즐 기록 수, 영향 행 수, 확인 결과를 [서버 작업 기록](../../../evidence/server-record.md)에 남긴다.

## 7. 비밀값 등록을 확인한다

사용자가 `NEON_OWNER_DATABASE_URL`을 등록했다고 하면 아무것도 바꾸지 않는 확인 실행을 부른다.

```sh
gh workflow run migrate.yml --ref develop -f check_only=true
gh run list --workflow migrate.yml --limit 1   # 번호를 읽는다
gh run watch <번호> && gh run view <번호> --log | grep -E '확인:|"지금"|"server"|::error'
```

`확인: 판본 <N>, 드리즐 기록 <N>개, 남은 파일 0개`가 나오면 다음 배포부터 작업이 적용한다. `NEON_OWNER_DATABASE_URL이 없습니다`는 비밀값 이름이나 위치가 다르다는 뜻이다. `DB 소유자의 연결이 아닙니다`나 `-pooler`가 나오면 사용자에게 [비밀값 등록](../../../INFRASTRUCTURE-MIGRATION-CANON.md#비밀값-등록)의 2를 다시 안내한다. `grants`가 `db/runtime-grants.sql과 같음`이 아니면 다음 배포의 작업이 실행 권한을 다시 적용한다.
