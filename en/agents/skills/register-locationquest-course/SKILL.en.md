---
name: register-locationquest-course
description: Use this to load LocationQuest course files (db/places/*.json) that have been merged into develop or main into the production database (Vercel-managed Neon). On the coordinator's Mac, use vercel env run to run the registration command over a direct connection. Preview the changes, save them, and repeat until every place is kept and the course is existing.
---


# Register courses in production

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · English translation · [한국어 원문](../../../../.agents/skills/register-locationquest-course/SKILL.md)

[Guide](../../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD LQ-02](../../../PRD.en.md#first-trial-scope) · Rules: [Register multiple regions at once](../../../QUEST-COURSE-CANON.en.md#register-multiple-regions-at-once) · [Place data sources](../../../PLACE-DATA-CANON.en.md#sources-for-places-created-from-public-data) · [Database connection permissions](../../../OPERATOR-SECURITY-CANON.en.md#database-connections-and-production-release) · [Vercel-managed Neon](../../../INFRASTRUCTURE-MIGRATION-CANON.en.md#vercel-managed-neon) · [Coordinator guide](../../team/COORDINATOR.en.md)

After getting the user's confirmation, the coordinator runs these steps from the working directory containing the version to register, usually main. Work agents must leave the production database untouched. `vercel env run` passes the database owner's connection URL only to the child command. The registration command prints only variable names and error codes in place of the URL. The SQL editor workflow (`--sql`·`--state`) used through 2026-12-06 is no longer used in production.

`<등록 계정 ID>` (registration account ID) is the ID of an operator account with both the place management (`place_admin`) and publishing (`quest_publisher`) roles. On 2026-12-06, 17 courses and 132 places were registered in the production database using a dedicated anonymous registration account. That same day, 055 moved those roles to operator account `op-e0ec472a`. After 055, participant accounts have no operator roles. Find the registration account ID in a read-only session.

```sh
vercel env run -e production -- sh -c 'PGOPTIONS="-c default_transaction_read_only=on" psql "$LQ_NEON_DATABASE_URL_UNPOOLED" -XAt -c "SELECT o.account_id, o.username FROM operator_accounts o JOIN account_roles r USING (account_id) WHERE r.role IN ('\''place_admin'\'', '\''quest_publisher'\'') GROUP BY o.account_id, o.username HAVING count(*) = 2 ORDER BY o.username"'
```

The query returns one account per line in the format `<계정 ID>|op-e0ec472a` (account ID followed by the username). If it returns multiple lines, select the account of the operator responsible for registering the course. If it returns no lines, the super admin gives `op-e0ec472a` both roles with the user's approval and revokes them after the registration. [Operator account after the migration](../../../INFRASTRUCTURE-MIGRATION-CANON.en.md#operator-accounts-after-the-move)

## 1. Check the files to register

```sh
git fetch -q && git diff --stat origin/main -- db/places
python3 db/places/check_places.py
```

- Check that the course files to register are on main. If a course is only on develop, register it after deploying main. Deploy the map visuals and story together.
- `check_places.py` must exit with code 0. If any hash shows `다름` (Mismatch) or `확인 못함` (Could not verify), stop and send the course back to its author.

## 2. Preview the changes

```sh
vercel env run -e production -- node scripts/register-area-course.mjs db/places <등록 계정 ID>
```

Running without `--publish` applies the place changes and then rolls them back. The command prints one line per course. `places` lists new places (`created`), places to update (`updated`), unchanged places (`kept`), places edited in the admin UI that the file will leave untouched (`operatorEdited`), places excluded because they closed (`closed`), and places to pause or resume based on the file's `paused` flag (`paused`·`resumed`). `outcome` is `preview`. Compare the preview with the intended changes and stop if anything differs. If every place is `kept` and the course is already registered, go to step 5.

## 3. Save the changes

```sh
vercel env run -e production -- node scripts/register-area-course.mjs db/places <등록 계정 ID> --publish
```

The command saves the places, then saves the course in a new transaction. For each course, it prints `outcome` (`published` for a new course, `updated` for a new version, or `existing` for an unchanged course), `runPath`, and the mission count. If you see `조회한 뒤 장소나 코스가 바뀌었습니다` (A place or course changed after it was read), the operation did not save. Start again at step 2.

## 4. Run the command again

Repeat step 3 until every place is `kept` and the course's `outcome` is `existing` (the same version is already registered). `바뀐 내용이 없습니다` (No changes) appears only in the SQL editor workflow (`--state`) used through 2026-12-06.

If the command created any places, run the function once to add stop sign numbers and features of streams under bridges. It leaves existing features in place. [Place features](../../../SOURCE-PIPELINE-CANON.en.md#place-features-and-action-templates)

```sh
vercel env run -e production -- sh -c 'psql "$LQ_NEON_DATABASE_URL_UNPOOLED" -XAt -c "SELECT public_source_features()"'
```

## 5. Verify and record the results

1. Use `runPath` to check that the course page opens on the production site. For signed-out visitors, the first visit after the landing page is 30 minutes old triggers regeneration. The updated page appears from the next visit onward. Redeploying updates it immediately. [Visitor landing page](../../../INFRASTRUCTURE-MIGRATION-CANON.en.md#visitor-home-screen)
2. Record the number of new places, new courses, updated places, and save runs in the [server operations record](../../../evidence/server-record.en.md) and the [follow-up record](../../../AUDIT-FOLLOWUP.en.md).
