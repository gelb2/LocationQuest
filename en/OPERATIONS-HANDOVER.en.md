# LocationQuest Operations Handover

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../OPERATIONS-HANDOVER.md)

[Guide](CANONICAL.en.md#document-tiers) · [PRD](PRD.en.md) · [Operator Guide](OPERATOR-GUIDE.en.md) · [CMS Delivery Checklist](DELIVERY-CHECKLIST-CMS.en.md) · [Admin CMS and Account Canonical Spec](OPERATOR-SECURITY-CANON.en.md) · [Infrastructure and Migration Canonical Spec](INFRASTRUCTURE-MIGRATION-CANON.en.md)

Sign in to the [admin interface](https://locationquest.rainmaker8492.workers.dev/admin) with your operator ID and password. The database owner can set or change an operator password. [Set Up the First Super Admin](#set-up-the-first-super-admin)

## Current Status

The `locationquest` Cloudflare Worker has served the production website and CMS since December 20, 2026. It connects to Neon PostgreSQL. The Worker serves the Seoul map as static assets and fetches map files missing from those assets from the `locationquest-maps` R2 bucket. Photos live in the private `locationquest-evidence` bucket. The old Vercel URL redirects each path to the Worker. The Vercel Neon integration still supplies the database owner connection. [Production infrastructure](INFRASTRUCTURE-MIGRATION-CANON.en.md#current-production-candidate) · [Worker configuration](../wrangler.jsonc) · [Legacy redirect configuration](../cloudflare/old-address/vercel.json)

GitHub Actions collects, translates, and publishes news from Seoul's 25 districts. The private R2 bucket `locationquest-districts-state` holds the SQLite collection state and weekly backups. The translation steps in the daily and recovery workflows call the Gemini API using the `GEMINI_API_KEY` repository secret. [District news collection](SOURCE-PIPELINE-CANON.en.md#collecting-district-news) · [Translation](SOURCE-PIPELINE-CANON.en.md#translating-district-news)

Public courses and photo submissions have been paused since December 12, 2026. Use a full-game test server to verify photo review. [Service direction](../PRD.md#서비스-방향)

### Production transition, December 6–7, 2026

Vercel hosted the production website at the time.

- On 2026-12-06, the team moved the production database to Vercel-managed Neon and re-registered 17 courses and their places under a single anonymous account used only for registration. Migration 055 separated operator accounts from participant accounts that same day. During the 22:00 hour that day, the coordinator checked the production database in a read-only session. It was running PostgreSQL 18.7 at schema version 55 and had two operator accounts. They were `admin` (superadmin, no password yet) and `op-e0ec472a` (place manager and quest publisher, migrated from the registration account by 055, no password). Participant accounts retained 0 operator roles. See [Migrated Account](OPERATOR-SECURITY-CANON.en.md#migrated-accounts) for how to handle `op-e0ec472a`. The CMS deployment applied 056 that day (release output `production database at 56`), and the deployment that switched sign-in to username and password only (PR #347·#348) applied 057. The coordinator then confirmed that the admin sign-in page had no authenticator app field. The 2026-12-07 CMS deployment (PR #405·#406, AI usage record) reported `production database at 61` in its release output.
- The team signed in to the admin screens on a Mac mini with a disposable PostgreSQL database and a local production build. The signed-out production check on December 6, 2026 returned HTTP 307 from `/admin` to `/admin/login`, HTTP 200 for the operator-only, non-indexed login page, and HTTP 404 for `/mcp`. The same day, `/api/health` returned `{"database":true,"storage":true,"schema":true,"photos":true}`.
- On December 5–6, 2026, the team captured the admin screens at mobile (390px) and desktop (1280px) widths. On December 6, `npm run check:web` took 165 seconds on a Mac mini with a disposable database. [Operator Guide](OPERATOR-GUIDE.en.md) · [Acceptance test](../verification/check_cms_acceptance.py)

## Prerequisites

Run manual administration commands from the repository directory on a Mac with the tools below installed. Check GitHub Actions for scheduled district workflow runs and failures. [Local Environment](ADR-001-MACOS-NATIVE.en.md)

| Prerequisite | Commands and Checks |
| --- | --- |
| Node.js 22 | The repository's `package.json` requires `"node": "22.x"`. The output of `node --version` must start with `v22`. |
| Repository | Run `git clone git@github.com:gelb2/LocationQuest.git`, then run `npm ci` in the cloned directory. |
| Cloudflare deployment access | Team releases use the Wrangler login configured for releases. For a direct deployment, sign in with `npx wrangler login` and check the production account with `npx wrangler whoami`. See the Worker name and R2 bindings in the [Worker configuration](../wrangler.jsonc). |
| Neon database owner connection | Use `vercel login` and `vercel link` to connect the Vercel CLI to the `locationquest` project with the Neon integration. Migrations, database backups, and operator password commands use `vercel env run -e production -- …` to receive `LQ_NEON_DATABASE_URL_UNPOOLED`, the direct owner connection. [Vercel-managed Neon](INFRASTRUCTURE-MIGRATION-CANON.en.md#vercel-managed-neon) |
| PostgreSQL 18 tools | Install them with `brew install postgresql@18`. The backup command looks for tools that match the database's major version and stops if they are missing. [Backup and restore](#backup-and-restore) |

## Daily Tasks

| Step | Who | Screen | Task | Verification |
| --- | --- | --- | --- | --- |
| 1. Today's Tasks | All operators | `대시보드` (Dashboard) (`/admin`) | Check pending tasks and their counts for your assigned roles. Select an item to open the screen where you can handle it. In `운영 현황` (Operations Overview) below, check counts for missions issued, submissions received, approvals, and course completions for today and the past 7 days. [Today's Tasks](OPERATOR-GUIDE.en.md#todays-tasks) | Guide screenshots 03·19·24·25, [Role Checks](../verification/check_operator_roles.py) |
| 2. Photo Review | Photo reviewer | `/admin/submissions` | For photos the server could not approve (missing location, more than 15m from the capture point, duplicate file, and so on), approve them, request a retake, or mark them as failed. Enter a reason that the participant will see. To apply the same decision to multiple photos, select them and submit the decision once. Photos submitted through the AI app or web AI chat always come here for manual review. Use `AI 앱 제출·위치 미확인 수락` (AI App Submissions and Acceptances with Unverified Locations) above the list to filter them. [Photo Review](OPERATOR-GUIDE.en.md#7-photo-review) | Guide screenshots 16~18, acceptance test step 7 |
| 3. Operations Check | Superadmin | `운영 점검` (Operations Check) (`/admin/system`) | Check `확인할 것 N개` (N Items to Check) at the top. If social sign-in is disabled, its row should show `참고` (Informational), and all other rows should show `정상` (Healthy). For each row marked `확인 필요` (Needs Attention), follow its `할 일` (Action). If `사진 검사 대기` (Photo Check Queue) shows `확인 필요` (Needs Attention), check the `사진 검사 DB 연결` (Photo Check Database Connection) row. [Operations Check](OPERATOR-GUIDE.en.md#17-operations-check) · [Scheduled Jobs](OPERATOR-GUIDE.en.md#11-scheduled-jobs-and-photo-rechecks) | Guide screenshot 34, acceptance test step 11 |
| 4. District news | Operations staff | GitHub Actions · `서울 자치구 소식` (Seoul District News) at `/admin/sources` | Review item counts and collection errors by district. If the public monitor reports a failure, check the workflow run and `/seoul-events/health.json`. | [Daily collection and publishing](../.github/workflows/seoul-districts-daily.yml) · [Recovery](../.github/workflows/seoul-districts-recover.yml) · [Weekly checks and backup](../.github/workflows/seoul-districts-maintenance.yml) · [Public monitor](../.github/workflows/seoul-districts-watch.yml) |

## Incident Response

Pausing blocks new mission issuance. Participants can still submit photos for missions they already accepted until the deadline. When pausing a place, you can also choose to cancel its in-progress missions. The superadmin's `변경·접속 기록` (Change and Access Log) (`/admin/audit`) records the reason, time, and operator for each place or course pause and resumption. `최근 변경` (Recent Changes) in `설정` (Settings) (`/admin/settings`) records the same details for changes to operations switches.

| Situation | Who | Screen and Controls | Reversal | Verification |
| --- | --- | --- | --- | --- |
| Pause new mission issuance across the service | Superadmin | In `/admin/settings`, select `새 미션 발급 중지` (Pause New Mission Issuance), enter a `변경 사유` (Reason for Change), and click `운영 스위치 저장` (Save Operations Switches). Participants see `지금은 새 미션을 받을 수 없습니다. 잠시 뒤 다시 누르세요.` (You can't accept a new mission right now. Try again in a moment.) [Operations Switches](OPERATOR-GUIDE.en.md#9-operations-switches) | Turn off the pause on the same screen and save. | Guide screenshots 50·51, acceptance test step 10 (acceptance returns 409 while paused, and the same request returns 201 after issuance resumes) |
| Pause new mission issuance for multiple places at once | Place manager | On the new source data version page `/admin/sources/{판본}`, select places under `공개 장소에 미치는 영향` (Impact on Published Places), enter a `중지 사유` (Reason for Pausing), and click `고른 장소 새 발급 중지` (Pause New Issuance for Selected Places). You can pause up to 50 places at a time. To cancel missions that participants have already accepted, select `진행 중 미션도 취소` (Also Cancel In-Progress Missions). [Pause Places Missing from a New Version](OPERATOR-GUIDE.en.md#12-pause-places-missing-from-a-new-version) | Click `새 발급 재개` (Resume New Issuance) on the place page `/admin/places/{장소}`. | Guide screenshots 53·54, [Batch Pause Check](../verification/check_place_batches.py) |
| Pause new mission issuance for one place | Place manager | Find and open the place in `/admin/places`, expand `새 발급 일시 중지` (Pause New Issuance), enter a `변경 사유` (Reason for Change), and click the pause button. To stop missions that participants have already accepted, select `진행 중인 미션도 중지하고 참가자에게 사유 표시` (Also Stop In-Progress Missions and Show Participants the Reason). [Find a Place](OPERATOR-GUIDE.en.md#finding-places) | Click `새 발급 재개` (Resume New Issuance) in the same section. | Acceptance test step 5 (uses the same request to verify the pause and resumption) |
| Pause new mission issuance for one course | Quest publisher | Under `게시한 코스` (Published Courses) in `/admin/quests`, expand `새 발급 중지` (Pause New Issuance) for the course, enter a `변경 사유` (Reason for Change), and click `새 발급 중지` (Pause New Issuance). [Pause New Issuance](OPERATOR-GUIDE.en.md#6-preview-publish-and-stop-new-issuance) | Click `새 발급 재개` (Resume New Issuance) in the same section. | Guide screenshot 15, acceptance test step 6 |
| Turn off automatic photo approval | Superadmin | In `/admin/settings`, turn off `사진 자동 승인` (Automatic Photo Approval), enter a reason, and click `운영 스위치 저장` (Save Operations Switches). Even photos taken within 15m of the capture point go to the photo review queue. | Turn it back on. The next check applies the same approval criteria to queued photos. | [Operations Switch Check](../verification/check_operations_settings.py) |

### Incident contacts

| Situation | First action | Who to notify |
| --- | --- | --- |
| The participant screen fails to open or photo submissions fail | Check the four values at `https://locationquest.rainmaker8492.workers.dev/api/health`. If `database` and `storage` are `false`, check [Cloudflare status](https://www.cloudflarestatus.com) and [Neon status](https://neonstatus.com). If the issue started right after a deployment, [roll back](#deployment-and-rollback). If you need to stop accepting submissions, pause new issuance as described in the table above. | Super admin → Person with deployment permissions |
| Participant information or photos are found outside the service | Pause new issuance and place reports. Change exposed secrets in the worker with `npx wrangler secret put <이름>`. In `변경·접속 기록` (Change and access record), filter for admin screen access and failed logins during that period. | Super admin → Person responsible for service operations |
| `변경·접속 기록` (Change and access record) shows admin logins or changes you did not make | The super admin revokes all roles for the account. The DB owner sets a new password using the password command (this closes all sessions for that account). | Super admin |

At handover, the customer team enters the names and contact details in this table. Contact Cloudflare for the Worker and R2, Neon for PostgreSQL, and Vercel for the legacy redirect and Neon integration.

## Backup and restore

The Worker reads and writes production photos through its `PHOTOS` binding to the private R2 bucket `locationquest-evidence`. The standalone `copy-evidence.mjs` command is for local files and Vercel Blob environments. Standalone CLI access to production R2 and production photo restore remain unverified. The simulated R2 check covered save, restore, reruns, and hash mismatches. Before closing a production recovery, check the DB backup point, the photo originals and previews referenced by that DB, runtime permissions, and administrator access. [Photo backup rules](INFRASTRUCTURE-MIGRATION-CANON.en.md#local-photo-backup-and-restore) · [Photo restore test](../verification/check_evidence_snapshot.py)

Back up the database first. Weekly district SQLite backups go to the separate R2 state bucket. Keep backup files and folders outside the repository with read access limited to the owner. Delete database backups, which contain nicknames and password hashes, within 30 days. [Local photo backup and restore](INFRASTRUCTURE-MIGRATION-CANON.en.md#local-photo-backup-and-restore) · [Weekly district backup](../.github/workflows/seoul-districts-maintenance.yml)

| Task | Command | Results verified on 2026-12-06 |
| --- | --- | --- |
| Back up the DB | Production: `vercel env run -e production -- python3 scripts/backup-database.py <파일.dump>`. Local: `DATABASE_URL=<DB 소유자의 직접 연결> python3 scripts/backup-database.py <파일.dump>` | On a disposable local DB with 17 registered courses, the tool reported `테이블 61개의 행 2245개와 제약·인덱스·함수 598개가 원본과 같습니다. 백업 506,983바이트, 1.2초.` (2245 rows across 61 tables and 598 constraints, indexes, and functions matched the source. Backup size 506,983 bytes, elapsed time 1.2 seconds.) These results came from restoring the backup to a disposable PostgreSQL instance and comparing it with the source. |
| Verify the backup again | Run `python3 scripts/backup-database.py <파일.dump>` with no database connection variables set. | Restoring the same file again gave the same result in 1.0 seconds. |
| Back up local photos | `DATABASE_URL=<DB 소유자의 직접 연결> LOCATIONQUEST_LOCAL_FILES=<사진 폴더> node scripts/copy-evidence.mjs save <백업 폴더의 절대 경로>` | Counts originals and previews for participant and field check photos (`place_feature_checks`). The local run with a DB that contained no photos returned `{"copied":0,"kept":0,"missing":0,"changed":0}`. The rehearsal below and the [photo restore test](../verification/check_evidence_snapshot.py) cover DBs that contain photos. |
| Restore local photos | With the same variables, run `node scripts/copy-evidence.mjs restore <백업 폴더의 절대 경로>`. | The same test setup gave the same result as above. |
| Verify the restored local photo folder | `DATABASE_URL=… LOCATIONQUEST_LOCAL_FILES=<절대 경로> node scripts/check-evidence-integrity.mjs` | `"examined":0`, `"fieldChecks":0`, `"issues":[]`. The command also checks field check photos and counts them in `fieldChecks`. It checks 200 records at a time. Pass the output's `nextAfter` value to `--after` for the next batch. |
| Restore to a new DB | Create two runtime roles in the new DB, then run `DATABASE_URL=<새 DB 소유자의 직접 연결> node scripts/apply-migrations.mjs --apply lq_web_cf lq_inspector_cf 0` followed by `DATABASE_URL=<같은 연결> python3 scripts/backup-database.py --into <파일.dump>`. Steps 2, 3, 8, and 10 cover roles, schema, data, and DB verification. [Move to new accounts](INFRASTRUCTURE-MIGRATION-CANON.en.md#migrating-to-new-accounts) | On the same day, the [account migration rehearsal](../verification/check_account_move.py) in the `check-web.py` web test used the same commands to transfer data to an empty new DB and a new photo folder. Rows, constraints, indexes, functions, runtime role permissions, Drizzle records, and hashes for 109 photos all matched. Writes paused for 1.8 seconds. |

To recover the production DB from a backup after an outage, follow the restore sequence in [Local photo backup and restore](INFRASTRUCTURE-MIGRATION-CANON.en.md#local-photo-backup-and-restore) in place of the `새 DB로 복원` (Restore to a new DB) account migration procedure above. Load the backup into an empty new DB with `backup-database.py --restore`. If the backup has no Drizzle records, write the baseline. Then apply the runtime roles and permissions and verify them with `apply-migrations.mjs --check`.

Production database backups use the direct owner connection in `LQ_NEON_DATABASE_URL_UNPOOLED`. The backup test checks that the tool selects the owner connection when the pooled web role's `DATABASE_URL` is also set. When restoring a backup from before migration 055, check for ID conflicts before running migrations. [Backup test](../verification/check_backup.py) · [ID conflict check](OPERATOR-SECURITY-CANON.en.md#restoring-a-backup-from-before-055)

On December 6, 2026, the first production DB dump was 559,672 bytes and restore verification stopped at `pg_attver`. After the backup tool was fixed, the coordinator took a new dump and verified the restored data against the source (coordinator record). That day the server team also aligned backup and migration commands with the [owner connection rules](../scripts/owner-connection.mjs).

## Production DB changes

When migrations or runtime grants change, the release script applies them to Neon first. On success it merges into main and deploys the Worker. The December 6, 2026 CMS release for migration 053 printed `production database 52 -> 53` and `production database at 53`. For manual changes, the database owner runs the commands below. [Release script](../.agents/team/release.sh) · [Production DB migration](INFRASTRUCTURE-MIGRATION-CANON.en.md#production-db-migrations) · [Apply production DB changes](agents/skills/apply-locationquest-migration/SKILL.en.md) · [Automatic execution during deployment](INFRASTRUCTURE-MIGRATION-CANON.en.md#automatic-execution-during-deployment)

```sh
vercel env run -e production -- node scripts/apply-migrations.mjs --check lq_web_cf lq_inspector_cf            # Read the version and runtime permissions without making changes
vercel env run -e production -- node scripts/apply-migrations.mjs --apply lq_web_cf lq_inspector_cf <지금 판본>  # Apply pending migrations and runtime permissions
```

- `--apply` makes no changes if the current version differs from the supplied value. Read the version from the `--check` output.
- Create new DB changes with `npm run db:new -- <이름>` and include only forward changes compatible with the currently deployed code. [Write a new migration](INFRASTRUCTURE-MIGRATION-CANON.en.md#writing-a-new-migration)

## Deployment and rollback

The repository team starts the release script through the command that lifts the hold. The release builds the Worker, updates map assets in R2, applies any required Neon changes, merges into main, and deploys with Wrangler. A failed database change stops the release before the merge to main. GitHub Actions handles district news publication and maintenance, and the manually started [code check](verification/README.en.md#test-groups-and-the-manual-code-check). [Hold release command](../.agents/team/unhold.sh) · [Release script](../.agents/team/release.sh) · [Coordinator deployment order](agents/team/COORDINATOR.en.md#deployment-order-and-worktrees) · [Deployment closeout](INFRASTRUCTURE-MIGRATION-CANON.en.md#closing-out-development-and-production-deployments)

When the customer team releases a new version directly, follow the steps below from the repository directory on a Mac that meets the [prerequisites](#prerequisites). Update the DB first, then deploy the code. Migrations contain only forward changes compatible with the previous code, so leave the DB at its current version when rolling back the code.

1. Get the version to deploy with `git switch main && git pull` and `npm ci`.
2. When CMS acceptance testing is requested, run `npm run check:web` against a disposable database. [CMS acceptance test](DELIVERY-CHECKLIST-CMS.en.md#end-to-end-acceptance-test)
3. Build the Worker with `npm run build:cloudflare`. If the map store is enabled, run `node scripts/upload-map-store.mjs` and record the reported `LQ_MAP_EDITION`. Run the production DB `--check` command for the version and runtime grants, then `--apply` for any pending migrations or changes to runtime grants. Stop the deployment if the build, upload, or database changes fail. [Map store configuration](../map-store.json) · [Production DB changes](#production-db-changes)
4. From the production Cloudflare account, deploy with `npx wrangler deploy --var LQ_MAP_EDITION:<map edition>`. If the map store is disabled, run `npx wrangler deploy`. Record the `Current Version ID` from the output.
5. Verify that all four values at `/api/health` are `true`. The super admin checks that `운영 점검` (Operations check) shows `확인할 것이 없습니다.` (Nothing to check.) (if social login is disabled, only that line shows `참고` (Info)).

If a problem occurs after deployment, go back to the worker’s previous version.

```sh
npx wrangler deployments list        # Find the previous Version ID
npx wrangler rollback <Version ID>   # Point production to that version
```

After rollback, verify the restored version, `/api/health`, and the administrator's Operations Check. Make any code revert commit on develop and use the release steps above to ship the fix. [Cloudflare rollbacks](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/) · [Branch management](BRANCH-MANAGEMENT.en.md)

## Set up the first super admin

The super admin account already exists with the username `admin`. The command that applies production database changes (`apply-migrations.mjs --apply`) created the account without a password after applying migration 055 (output `최고관리자 admin을 비밀번호 없이 만들었습니다`). Signing in requires a username and password (the authenticator app step was removed at the user's request on 2026-12-06). Operator accounts are separate from participant accounts and are created outside the game.

1. **First password (user).** Run the password command below with the ID `admin` to set a password (8~100 characters), then sign in at `https://locationquest.rainmaker8492.workers.dev/admin/login`. An account without a password cannot sign in. The database stores only the hash, and the account history in `계정·권한` (Accounts and Permissions) records `비밀번호 정함 · DB 소유자의 비밀번호 명령` (Password set · DB owner's password command). [Sign in](OPERATOR-GUIDE.en.md#1-login)
2. **Other staff (super admin).** In `계정·권한` (Accounts and Permissions), open `운영자 계정 만들기` (Create operator account) and enter a username, role, and reason. Have the staff member enter their initial password twice on the spot. They then use that username and password to sign in at `/admin/login`. [Operator accounts and roles](OPERATOR-GUIDE.en.md#2-operator-accounts-and-roles)
3. **Second super admin (super admin).** Follow step 2 to create another operator account and assign it the super admin role. This lets the other super admin create accounts and change permissions when one person is away.
4. The super admin opens `운영 점검` (Operations Check) and checks for items marked `확인 필요` (Needs review).

To reset a password, run the command below from the repository directory with the Neon owner connection configured. The command prompts twice for the password (8–100 characters) using hidden input and ends all operator sessions for that account. [Prerequisites](#prerequisites)

```sh
vercel env run -e production -- node scripts/set-operator-password.mjs <아이디>
```

On success, the command displays `<아이디> 비밀번호를 저장했습니다. 열려 있던 운영 로그인 N개를 닫았습니다. 연결: LQ_NEON_DATABASE_URL_UNPOOLED`. The [operator account test](../verification/check_operator_accounts.py) uses a disposable database to verify refusal of the passwordless `admin` → password command → sign-in → dashboard → sign-out → signing back in with the same password and rejecting a different password. It also verifies that after incorrect passwords a new browser is denied and a browser that has signed in before can sign in.

In `계정·권한` (Accounts and Permissions), `op-e0ec472a` is the operator account that migration 055 carried over from the course registration account. It cannot sign in because it has no password. The [course registration command](../scripts/register-area-course.mjs) uses this account for registration. Its roles were revoked on 2026-12-16 at the user's instruction. Grant the place administrator and quest publisher roles only while registering, with the user's approval, and revoke them afterward. Create a separate operator account for anyone who works on places or courses. Revoke all roles from this account once you designate another account for the registration command. [Migrated account](OPERATOR-SECURITY-CANON.en.md#migrated-accounts)

## Migrate to new accounts

Prepare the Cloudflare Worker and R2 buckets, Neon runtime roles and owner connection, and GitHub Actions secrets for district news in the destination accounts. Use the database steps in the infrastructure guide to move and verify the roles, schema, and rows. Configure the Worker and R2 for the current Cloudflare deployment. The Blob and Vercel web deployment steps describe the December 6, 2026 setup. [DB migration](INFRASTRUCTURE-MIGRATION-CANON.en.md#migrating-to-new-accounts) · [Worker configuration](INFRASTRUCTURE-MIGRATION-CANON.en.md#cloudflare-worker) · [CMS migration checks](DELIVERY-CHECKLIST-CMS.en.md#production-migration-tasks)

## External services

| Category | Services |
| --- | --- |
| Services with accounts | Cloudflare (Worker and R2 for maps, photos, and district state) · Neon (PostgreSQL) · GitHub (repository and district Actions) · Google Gemini API (district news translation) · Vercel (legacy URL redirect and Neon owner connection integration) |
| Source data providers | Public Data Portal · V-World (spatial data from the Ministry of Land, Infrastructure and Transport) |
| Only if registered | Social sign-in provider (Google or Kakao) · Registrar for a domain you purchased directly |
