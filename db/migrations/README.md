# DB 마이그레이션

[안내](../../CANONICAL.md#문서-등급) · [LocationQuest PRD LQ-06](../../PRD.md#첫-시험-범위) · 정본: [인프라의 현재 운영 후보](../../INFRASTRUCTURE-MIGRATION-CANON.md#현재-운영-후보) · [DB 연결과 운영 출시](../../OPERATOR-SECURITY-CANON.md#db-연결과-운영-출시)

드리즐이 [저널](meta/_journal.json) 순서로 적용하는 PostgreSQL 18 SQL이다(운영 Neon 18.7, 로컬 시험 18). 025부터 파일에서 자기 번호를 `schema_migrations`에 적는다. 이전 코드와 함께 도는 순방향 변경만 넣고 `BEGIN`·`COMMIT`은 쓰지 않는다. 실행 역할의 권한은 [`db/runtime-grants.sql`](../runtime-grants.sql)에 둔다. 새 파일은 `npm run db:new -- <이름>`으로 만든다. [작성 규칙](../../INFRASTRUCTURE-MIGRATION-CANON.md#새-마이그레이션-작성)

- 일회용 DB 적용과 검사: [PostgreSQL 시험](../../verification/check-postgres.py) · [실행 역할 시험](../../verification/check_runtime_roles.py)
- 운영 DB 적용: [적용 명령](../../scripts/apply-migrations.mjs) · [드리즐 설정](../../drizzle.config.ts) · [릴리스 스크립트](../../.agents/team/release.sh) · [운영 DB 변경 스킬](../../.agents/skills/apply-locationquest-migration/SKILL.md)
- 적용 방식 시험: [드리즐·기준선·SQL 편집기](../../verification/check_migration_tool.py)
- 파일별로 따르는 요구: [문서 관계도](../../CANONICAL.md#prd-요구별-정본코드검사)
