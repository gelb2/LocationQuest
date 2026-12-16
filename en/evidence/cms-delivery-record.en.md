# CMS Delivery Work Record

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../evidence/cms-delivery-record.md)

[Record](../CANONICAL.en.md#document-tiers) · [PRD LQ-07](../PRD.en.md#first-trial-scope) · [Operations CMS Canonical Spec](../OPERATOR-SECURITY-CANON.en.md) · [Source Data Pipeline](../SOURCE-PIPELINE-CANON.en.md) · [Operator Guide](../OPERATOR-GUIDE.en.md)

This record covers work starting on 2026-12-05 to implement recommendations 3·4·5·6·10 from the Candidate CMS review (scheduled job records, operations switches, operations reports, invite codes, and source data version impact and bulk pausing), plus C1·C3 from the operations MCP plan ([Participant and Operator AI Proposal](../research/USER-LLM-QUEST-REVIEW.en.md#9-development-plan-by-team)) (the table of place features and behavior patterns and the course builder). For each feature, it lists what changed, the test conditions and results, and the order for applying changes to the production DB.

## Operations Switches (Migration 039)

- Changes: Added `/admin/settings` and `PATCH /api/admin/settings`. Superadmins can change three settings and must provide a reason: pause new mission issuance, pause place report submissions, and automatically approve photos. See [Operations Switches](../OPERATOR-SECURITY-CANON.en.md#operations-switches) for the rules.
- DB: Added the `operations_settings` table (one row, with issuance, report submissions, and automatic approval enabled by default), the `operations_settings_audit` table, and the `change_operations_settings` function. Added switch checks to `issue_next_quest` and `submit_place` and redefined `approve_located_evidence`. No statements delete or update existing rows. The defaults match current behavior, so the migration works with the previous code.
- Tests (disposable PostgreSQL 16 on a Mac mini and local Next.js, [check](../../verification/check_operations_settings.py)): Two concurrent saves with the same version returned one 200 and one 409. A blank reason returned 400, and a request from a different origin returned 403. Accepting a mission while issuance was paused returned 409 `ISSUANCE_PAUSED` and created 0 issuance rows. After issuance resumed, accepting with the same request key returned 201. After issuance was paused again, fetching an already issued mission and replaying the request returned 200, and creating a photo capture session returned 201. A save waited until `lock_timeout` while another connection held the shared issuance lock. While reports were paused, submitting a new report returned 409 `REPORTS_PAUSED`, replaying an earlier report returned 200, and direct publication by a place admin returned 201. With automatic approval off, 0 photos taken within 15m were approved. Approval succeeded after the switch was turned back on. Direct changes to settings and audit records by the web runtime role were denied.
- UI: Across 4 screenshots at 390px and 1280px, horizontal overflow was 0px. When a participant tapped `미션 수락` (Accept mission) while issuance was paused, the screen showed `지금은 새 미션을 받을 수 없습니다. 잠시 뒤 다시 누르세요.` (You can’t accept a new mission right now. Try again in a moment.)

Query before applying to the production DB:

```sql
SELECT (SELECT max(version) FROM schema_migrations) AS version, to_regclass('operations_settings') IS NULL AS not_yet;
```

Apply 039 together with `db/runtime-grants.sql` using step 4 of the [Production DB Migration Skill](../agents/skills/apply-locationquest-migration/SKILL.en.md) (`node scripts/apply-migrations.mjs --sql lq_web lq_inspector <판본>`). Query after applying:

```sql
SELECT s.issuance_paused, s.reports_paused, s.auto_approve, s.revision,
  strpos(pg_get_functiondef('issue_next_quest(uuid,uuid,text,bytea)'::regprocedure), 'issuance_paused') > 0 AS issue_reads,
  strpos(pg_get_functiondef('submit_place(uuid,text,uuid,uuid,jsonb,text)'::regprocedure), 'reports_paused') > 0 AS report_reads,
  strpos(pg_get_functiondef('approve_located_evidence(integer)'::regprocedure), 'auto_approve') > 0 AS approval_reads,
  has_function_privilege('lq_web', 'change_operations_settings(uuid,integer,boolean,boolean,boolean,text)', 'EXECUTE') AS web_may_change,
  has_table_privilege('lq_web', 'operations_settings', 'UPDATE') AS web_may_write,
  (SELECT max(version) FROM schema_migrations) AS version
FROM operations_settings s;
```

The expected result is `f | f | t | 1 | t | t | t | t | f | 39`.

## Scheduled Job Records and Photo Reinspection (Migration 044)

- Changes: On every run, the hourly job (`/api/jobs/evidence`) records the start time, end time, outcome, counts, error code, and deployment version in `job_runs`. A 5-minute lease lets only one run at a time. Added `/admin/jobs` (superadmins and photo reviewers) and `POST /api/admin/submissions/<사진>/inspection` (photo reviewers, `Idempotency-Key`). See [Scheduled Job Records](../OPERATOR-SECURITY-CANON.en.md#scheduled-job-records) for the rules.
- DB: Added the `job_runs` and `evidence_job_retries` tables and the `begin_job_run` and `finish_job_run` functions (photo inspection worker role only) and `retry_evidence_inspection` function (web role). No statements modify existing rows.
- Tests ([check](../../verification/check_job_runs.py)): Verified the run record and 12-character deployment version. A run with an unreadable photo recorded `partial`, and a run with no work recorded `succeeded`. A second invocation during an active lease returned `{"skipped": true}` and left 1 in-progress row. A run whose lease expired recorded `failed`/`lease_expired`. Revoking the worker’s permission produced `failed`/`42501`. Two concurrent requests with different keys for a photo past its retry limit returned one 200 and one 409. Resending the winning key returned `replay`. Users with no role and superadmins received 403. Writes to `job_runs` by the web role were denied.

Query before applying to the production DB:

```sql
SELECT (SELECT max(version) FROM schema_migrations) AS version, to_regclass('job_runs') IS NULL AS not_yet,
  (SELECT count(*) FROM evidence_jobs WHERE state = 'failed') AS failed_jobs;
```

Query after applying (expected result `t | t | t | f | 0 | 45`, with the final value shown for migrations through 045):

```sql
SELECT has_function_privilege('lq_inspector', 'begin_job_run(text,text,integer)', 'EXECUTE') AS worker_may_begin,
  has_function_privilege('lq_web', 'retry_evidence_inspection(uuid,uuid,text)', 'EXECUTE') AS web_may_retry,
  has_table_privilege('lq_web', 'job_runs', 'SELECT') AS web_may_read,
  has_table_privilege('lq_web', 'job_runs', 'INSERT') AS web_may_write,
  (SELECT count(*) FROM job_runs) AS runs, (SELECT max(version) FROM schema_migrations) AS version;
```

After deployment, once the next hourly run at 17 minutes past the hour finishes, use `SELECT status, processed, failed, deployment FROM job_runs ORDER BY started_at DESC LIMIT 1;` to check that it created a row.

## Source Data Version Impact and Bulk Pause of New Mission Issuance (Migration 045)

- Changes: Added `공개 장소에 미치는 영향` (Impact on published places) to the version screen and added `POST /api/admin/places/availability-batch` (place admins, up to 50 places). When pausing a single place (`PATCH /api/admin/places/<장소>/availability`), the same function now pauses the place and cancels in-progress missions. See [Impact of a New Version](../SOURCE-PIPELINE-CANON.en.md#impact-of-a-new-version-and-bulk-pause-of-new-issuance) for the rules.
- DB: Added `set_place_availability` and `pause_places`. The existing `change_place_availability` and `cancel_place_missions` functions remain in place for compatibility with the previous code.
- Tests ([check](../../verification/check_place_batches.py)): When one of two places had a version mismatch, the request returned 409 and that place’s ID, and both places stayed unchanged. Pausing three places together produced 3 record rows. Resending the request returned `unchanged`. With writes to `quest_events` blocked, a pause that also canceled missions returned 503, leaving the place `active` and the mission `issued`. A bulk pause canceled at least 1 in-progress mission (the transaction was rolled back).

Query after applying (expected result `t | t | f`):

```sql
SELECT has_function_privilege('lq_web', 'set_place_availability(uuid,uuid,boolean,text,boolean)', 'EXECUTE'),
  has_function_privilege('lq_web', 'pause_places(uuid,uuid[],uuid[],text,boolean)', 'EXECUTE'),
  has_function_privilege('lq_inspector', 'pause_places(uuid,uuid[],uuid[],text,boolean)', 'EXECUTE');
```

## Program Operations Report and CSV (No DB Changes)

- Changes: Added `/admin/reports` and `GET /api/admin/reports/program?programId&from&to[&format=csv]` (publishers and superadmins). See [Program Operations Report](../OPERATOR-SECURITY-CANON.en.md#program-operations-reports) for the rules. The report reads only tables the web runtime role already has access to.
- Tests ([check](../../verification/check_program_reports.py)): Compared the report for three of four participants with direct SQL counts under the same conditions. They received 3 missions in the period, with 1 approved, 1 skipped, and 1 timed out. The report excluded a mission received at hour 0 the following day (Korea time). Extending the period through that day brought the total to 4. The report excluded missions from other programs. The JSON and CSV contained none of the 4 participant account IDs or their nicknames. In the CSV, the program name `=HYPERLINK(...)` was changed to `'=HYPERLINK`, and no cells started with `=`·`+`·`-`·`@`. The CSV used a BOM and CRLF line endings, the response used `private, no-store`, and 1 download was recorded in `operator_access`. Photo reviewers received 403, and superadmins received 200.

## Program invite codes (migration 046)

- Changes include listing, creating, and revoking invite codes at `/admin/programs` (super admins), `POST /api/admin/programs/<프로그램>/invites`, `DELETE …/invites/<코드>`, and the participant join page at `/account/join` and endpoint `POST /api/programs/join`. See [Invite codes](../OPERATOR-SECURITY-CANON.en.md#invite-codes) for the rules.
- The database adds the tables `program_invites` (stores invite codes only as HMAC-SHA256 digests), `program_invite_redemptions`, and `program_invite_failures`, and the functions `create_program_invite`, `revoke_program_invite`, `redeem_program_invite`, and `program_invite_state`. The web runtime role cannot read the hash column in `program_invites`.
- Tests ([check script](../../verification/check_program_invites.py)) verify that the database contains no plaintext codes and that stored digests differ from SHA-256 hashes of the plaintext codes. Reusing the same request number returns 409. An invalid code from a visitor without a session creates 0 accounts, and a valid code joins with an anonymous account and returns the course URL. Reusing a code with the same account returns 200 and leaves the use count unchanged. When 2 people try to claim the last 1 spot at the same time, one gets 201 and the other gets 409, with a final use count of 2/2. Expired or revoked codes return 410. After 10 invalid attempts, the response is 429. The join page response includes a script nonce.

Run this query after applying the migration to the production database (expected result: `t | f | t | 0 | 46`):

```sql
SELECT has_function_privilege('lq_web', 'redeem_program_invite(uuid,bytea)', 'EXECUTE'),
  has_column_privilege('lq_web', 'program_invites', 'code_digest', 'SELECT'),
  has_column_privilege('lq_web', 'program_invites', 'used_count', 'SELECT'),
  (SELECT count(*) FROM program_invites), (SELECT max(version) FROM schema_migrations);
```

## Place features and action templates (migration 047) and the course composer

- Changes implement items C1 and C3 of the operations MCP plan assigned by the coordinator. They add the `place_features` and `action_templates` tables (6 templates, 4 active), a trigger that creates facility features on candidate approval, a backfill for previously approved candidates, and controls on the place page for place admins to list, verify on site, and add features. They also add `/admin/quests/compose`, `POST /api/admin/sources/compose` (preview), and `…/compose/draft` (save a draft, for quest editors). See [Place features and action templates](../SOURCE-PIPELINE-CANON.en.md#place-features-and-action-templates) and the [Course composer](../SOURCE-PIPELINE-CANON.en.md#course-composer) for the rules.
- The migration leaves existing rows unchanged. It inserts facilities from already published candidates into the new table (`SELECT candidate_features(...)`).
- Tests ([check script](../../verification/check_features_composer.py)) verify that facility features for the park approved by the source data test are created with `자료만` (source data only) and their original IDs. A route for a different place returns 404. Of 2 concurrent on-site verifications, only one takes effect and the version increases by 1. The tests also cover adding on-site features, duplicate additions, and rejection of direct changes by the web role. With 132 `gyeongan` places across 17 registered courses and a 60-minute budget, identical requests produce the same hash. Transit stops make up at most half the course, the first place is never a transit stop, and places do not repeat. The tests also cover a 0% transit stop setting and filtering out one type. Previewing leaves the draft count unchanged. Saving with a different hash returns 409. Saving returns 201 and retrying returns 200. The places and time limits in draft missions match the preview. The local app returned preview responses in 117~187ms.

Run this query after applying the migration to the production database (expected result: `4 | t | f | <승인 후보에서 만든 시설 수> | 47`):

```sql
SELECT (SELECT count(*) FROM action_templates WHERE active), has_function_privilege('lq_web', 'check_place_feature(uuid,uuid,integer,text)', 'EXECUTE'),
  has_table_privilege('lq_web', 'place_features', 'INSERT'), (SELECT count(*) FROM place_features), (SELECT max(version) FROM schema_migrations);
```
