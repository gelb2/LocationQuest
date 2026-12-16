# DB Migrations

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../db/migrations/README.md)

[Guide](../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD LQ-06](../../PRD.en.md#first-trial-scope) · Canonical spec: [Current production infrastructure candidate](../../INFRASTRUCTURE-MIGRATION-CANON.en.md#current-production-candidate) · [DB connections and production launch](../../OPERATOR-SECURITY-CANON.en.md#database-connections-and-production-release)

Drizzle applies these PostgreSQL 18 SQL migrations in [journal](../../../db/migrations/meta/_journal.json) order (Neon 18.7 in production, PostgreSQL 18 for local testing). Starting with 025, each migration file records its own number in `schema_migrations`. Include only forward changes that work with the previous version of the code. Do not use `BEGIN` or `COMMIT`. Define runtime role permissions in [`db/runtime-grants.sql`](../../../db/runtime-grants.sql). Create new files with `npm run db:new -- <이름>`. [Migration authoring rules](../../INFRASTRUCTURE-MIGRATION-CANON.en.md#writing-a-new-migration)

- Apply and verify migrations on a disposable DB: [PostgreSQL tests](../../../verification/check-postgres.py) · [Runtime role tests](../../../verification/check_runtime_roles.py)
- Apply migrations to the production DB: [Migration command](../../../scripts/apply-migrations.mjs) · [Drizzle configuration](../../../drizzle.config.ts) · [Release script](../../../.agents/team/release.sh) · [Production DB change skill](../../agents/skills/apply-locationquest-migration/SKILL.en.md)
- Test migration methods: [Drizzle, baseline, and SQL editor](../../../verification/check_migration_tool.py)
- Requirements by file: [Document relationship map](../../CANONICAL.en.md#canonical-specs-code-and-checks-by-prd-requirement)
