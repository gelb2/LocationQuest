---
name: apply-locationquest-migration
description: Apply migrations from LocationQuest's develop branch to the production database (Neon managed by Vercel). When deployment stops with MIGRATION FAILED or HELD, or when you need to apply migrations directly, use vercel env run on the coordinator's Mac to run read-only checks, apply the migrations, verify the result, and lift the main deployment hold.
---


# Apply production database changes

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · English translation · [한국어 원문](../../../../.agents/skills/apply-locationquest-migration/SKILL.md)

[Guide](../../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD LQ-06](../../../PRD.en.md#first-trial-scope) · Rules: [Production database migrations](../../../INFRASTRUCTURE-MIGRATION-CANON.en.md#production-db-migrations) · [Neon managed by Vercel](../../../INFRASTRUCTURE-MIGRATION-CANON.en.md#vercel-managed-neon) · [Database connection permissions](../../../OPERATOR-SECURITY-CANON.en.md#database-connections-and-production-release) · [Coordinator guide](../../team/COORDINATOR.en.md)

The coordinator runs these steps from the folder linked to the Vercel project. Work agents use `npm run db:new -- <이름>` to create migrations and add them to the codebase. `vercel env run` passes the owner connection URL only to the child command. Do not print the URL, copy it into files or chats, or download it with `vercel env pull`. Do not use the SQL editor or GitHub secrets workflow used through 2026-12-06. [Previous workflow](../../../records/INFRA-RECORD-20261207.en.md#previous-methods-through-2026-12-06)

## 0. Read the deployment output

| Output | Status | Action |
| --- | --- | --- |
| `production database at <N>` | The release applied the migrations on this Mac and deployed main. Immediately above this message, each file has a `<번호>_<이름> 시험 실행: …` (dry run for <number>_<name>: …) line with the number of changed rows and an `적용` (applied) line. | Follow the third bullet in section 1, section 4, and steps 3 and 4 in section 5. |
| `MIGRATION FAILED` | The production database and main are unchanged. All changes from files in the same run were rolled back. The output includes the last line from the apply command. `시험 실행에서 … 실패했습니다` (… failed during the dry run) means the command stopped before invoking Drizzle. | Start at section 1, identify the cause, and send it back to the author. If the command rejected the version because it differed from the expected version, run section 3 with the version from section 2. |
| `HELD: … no LQ_NEON_DATABASE_URL_UNPOOLED` | The production environment variables lack a direct connection URL for the owner. | Use `vercel env ls production` to check only whether the name `LQ_NEON_DATABASE_URL_UNPOOLED` is listed. If it is missing, ask the user about the status of the Neon integration. |

## 1. Review the SQL changes

```sh
git fetch -q && git diff origin/main origin/develop -- db/migrations db/runtime-grants.sql
```

- Check that the files follow the [rules for writing a new migration](../../../INFRASTRUCTURE-MIGRATION-CANON.en.md#writing-a-new-migration). The apply command runs nothing if any file breaks these rules.
- Check that the currently deployed code still works with the new schema. If a migration removes or renames a column or function the older code uses, stop and send it back to the author.
- Files that delete or modify existing rows, such as those using `DELETE`, `UPDATE`, `TRUNCATE`, or a `DO` block that moves rows, must state in their header comment which rows will change and why. If the comment omits this information, send the file back to the author. The release and the apply command in section 3 follow the same rules. Apply without prompting. The command first runs the pending files in a single transaction, rolls it back, and prints `<번호>_<이름> 시험 실행: INSERT n행, UPDATE n행, DELETE n행. 행 수: <표> 전→후, <표> n행 내용 바뀜. 되돌렸습니다.` (Dry run for <number>_<name>: INSERT n rows, UPDATE n rows, DELETE n rows. Row counts: <table> before→after, <table> n rows changed. Rolled back.). Rows changed by `DO` blocks appear only in the table list. This line stays in the release output. In section 4, compare the counts with the criteria in the header comment. [Writing a new migration](../../../INFRASTRUCTURE-MIGRATION-CANON.en.md#writing-a-new-migration)

## 2. Check the version and affected rows before applying

```sh
vercel env run -e production -- node scripts/apply-migrations.mjs --check lq_web_cf lq_inspector_cf
```

The command opens a read-only session and prints the version, the Drizzle record count, the pending files, the number of privileges for the runtime roles, and a note about runtime privileges. The output should include `연결: LQ_NEON_DATABASE_URL_UNPOOLED` (Connection: LQ_NEON_DATABASE_URL_UNPOOLED). To count the rows that the `UPDATE` or `DELETE` statements in section 1 will affect, run `count(*)` with the same conditions in a read-only session.

```sh
vercel env run -e production -- sh -c 'PGOPTIONS="-c default_transaction_read_only=on" psql "$LQ_NEON_DATABASE_URL_UNPOOLED" -XAt -c "SELECT count(*) FROM <테이블> WHERE <마이그레이션과 같은 조건>"'
```

## 3. Apply the migrations

```sh
vercel env run -e production -- node scripts/apply-migrations.mjs --apply lq_web_cf lq_inspector_cf <2에서 읽은 판본>
```

If the version differs, the command changes nothing. It runs the pending files as a dry run and rolls back the changes, then applies the migrations in a single transaction and applies the runtime grants on the same connection. If any step fails, it rolls back all changes. The output should include `<번호>_<이름> 시험 실행: …` (dry run for <number>_<name>: …), `<번호>_<이름> 적용` (applied <number>_<name>), and `실행 권한 적용` (runtime grants applied). Then `ensure_admin_operator()` prints `최고관리자 admin이 있습니다` (Super administrator admin exists), or `최고관리자 admin을 비밀번호 없이 만들었습니다` (Created super administrator admin without a password) if the database was empty. [Super administrator admin](../../../OPERATOR-SECURITY-CANON.en.md#super-admin-account)

## 4. Verify the result

Run `--check` from section 2 again. The output should include `확인: 판본 <develop의 마지막 번호>, 드리즐 기록 <저널 항목 수>개, 남은 파일 0개` (Verified: version <latest number on develop>, <number of journal entries> Drizzle records, 0 pending files) and the runtime privileges note `db/runtime-grants.sql과 같음` (Matches db/runtime-grants.sql). Check that the row counts in the `시험 실행` (dry run) lines match the criteria in the header comments. If you applied the migrations directly, recount the rows as in section 2 and include those counts in the comparison. If the counts differ, correct the discrepancy in the next migration and leave the applied files unchanged.

## 5. Lift the deployment hold

1. If the coordinator created a hold file (`<팀 상태 폴더>/hold-release`) for another reason, verify that the reason no longer applies and delete the file.
2. Run `bash .agents/team/unhold.sh <적용한 판본> "<제목>"`. If you call `unhold.sh "<제목>"` without a version, the release performs section 3 for you. If the output shows `develop needs migration` or a higher version, a new migration was added in the meantime. Start again at section 1.
3. Check that `/api/health` on the production domain returns 200 and that `schema` is `true` in the response. The production domain has been accessible without signing in since 2026-12-06, so use `curl -s https://locationquest.rainmaker8492.workers.dev/api/health`. Use the [Safari tool](../../../../.agents/team/tools/safari.py) only for deployment URLs that require sign-in. Open a new window, check the URL, and close only that window.
4. Log the applied version, Drizzle record count, affected row count, and verification results in the [server operations record](../../../evidence/server-record.en.md).
