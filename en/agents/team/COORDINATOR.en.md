## Manual tests only · 2026-12-29

Run tests only when the user requests them. Commits, pushes, merges and builds do not trigger tests. Keep branch protection, Git LFS transfers and release permissions. Merging to `develop` does not deploy the game.

# Coordinator Guide

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../.agents/team/COORDINATOR.md)

[Guide](../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../../PRD.en.md) · [Parallel Work Instructions](BRIEF.en.md) · [Document Relationship Diagram](../../CANONICAL.en.md#skills-agents-and-parallel-work)

Read this guide if your session launches agents and manages deployment holds, course registration, and production DB changes. Run commands from the base directory (the original repository directory on `develop`). The scripts do not use paths in the user's home directory. Locks, per-session records, and hold files go in `<git 공통 폴더>/team`. Teams that already keep locks and hold files in another directory can keep using it by setting `LQ_TEAM_STATE=<그 폴더>`.

## Getting Started
1. Run `LQ_TEAM_DIR=<팀 상태 폴더>/wt bash .agents/team/setup.sh`. It prints each role's worktree (`<팀 상태 폴더>/wt/<역할>`), branch (`feat/<역할>-<월일시분>`), and port. To include the CMS role, append `server product graphics cms`. The cms port is 43940.
2. Launch the `lq-server`, `lq-product`, and `lq-graphics` agents. Assign production CMS and source data pipeline work to `lq-cms`. For each agent, specify its tasks, what is already complete, and which files to leave alone.
3. Run at most three agents at a time. The Mac mini has 24GB of memory.
4. Record completed commits separately from unfinished work.
5. `bash .agents/team/snapshot.sh` saves uncommitted files from each worktree to `refs/wip/<폴더 이름>`. It leaves the worktrees and index untouched.

## Deployment Order and Worktrees

Authors commit their changes on their own branches. The coordinator matches commits to their scope and follows [branch management](../../BRANCH-MANAGEMENT.en.md) to integrate through a PR to `develop`. Remove a worktree only after the remote includes the commits, the author is done, and no unsaved or unpushed changes remain. The `ship.sh` command has been retired. Production releases require separate authorization.

### How to reduce wait times further

When a comparison is requested, group related changes. Freeze the commits in A during testing and accept new work in B. Move an item to C after three failures with a confirmed cause. When A has fewer than ten items, give priority to C items with an alternative fix. Each buffer holds at most twenty items. Exclude resource contention and cancellations from failure counts. [Repeat the comparison](../../../verification/regression/README.md) when the combination changes.

## 1. Deployment hold file
Create this file before starting production work if the production URL must keep serving the current code until the work is complete. This applies while registering a course or waiting for a production change that the DB version does not reflect.

```sh
echo "<사유 한 줄>" > "${LQ_TEAM_STATE:-$(git rev-parse --path-format=absolute --git-common-dir)/team}/hold-release"
```

While the file exists, the release script displays `RELEASE HELD by the coordinator: <사유>` (the placeholder is the reason for the hold). When the work is done, delete the file and deploy with `bash .agents/team/unhold.sh <운영 DB 판본> "<제목>"`.

### R2 map storage (since 2026-12-12)
The infrastructure has three layers, with Vercel for the web app, Neon for the DB, and Cloudflare R2 for map data. [Cloudflare R2 map storage](../../INFRASTRUCTURE-MIGRATION-CANON.en.md#cloudflare-r2-map-storage) lists the account, bucket, and public URL and explains how to turn off access during a production shutdown. Only the coordinator opens the Cloudflare dashboard, using Safari.

### Batch deployments (since 2026-12-12)
Keep development integration separate from production. Check the hold file and database version and proceed only with explicit release authorization.

Building on the Mac and uploading only the build output (`vercel build --prod` followed by `vercel deploy --prebuilt --prod`) failed in the 2026-12-12 test build. The Mac build packages the macOS sharp binary (`@img/sharp-darwin-arm64`) into the functions, so photo processing fails in Vercel’s Linux functions. Test this again after removing the photo features (task G). [To-do list](../../records/PAUSE-TODO-PLAN-20261207.en.md#g-remove-photo-records-and-photo-verification)

## 2. Course registration
Add courses from `db/places/*.json` on main to the production DB. Follow the [course registration skill](../skills/register-locationquest-course/SKILL.en.md) and use `vercel env run` from the reference folder to run the registration command. Preview without `--publish`, save with `--publish`, and repeat until every place reports `kept` and the course reports `existing`. Register courses that are only on develop after deploying main.

## 3. Production DB changes
Since 2026-12-06, the production DB has been a Vercel-managed Neon database (`locationquest-db`). The Neon integration stored the owner’s direct connection URL in the production variable `LQ_NEON_DATABASE_URL_UNPOOLED`. [Vercel-managed Neon](../../INFRASTRUCTURE-MIGRATION-CANON.en.md#vercel-managed-neon)

If the last journal number on develop is greater than the one on main, or if `db/runtime-grants.sql` has changed, the [release script](../../../.agents/team/release.sh) runs `vercel env run -e production -- node scripts/apply-migrations.mjs --apply lq_web_cf lq_inspector_cf <last-migration-on-main>` on this Mac before merging into main. If the command succeeds, the script merges into main and deploys. If it fails, the script prints `MIGRATION FAILED` and the last line of output from the apply command, then stops before merging into main. If the owner’s direct connection is unavailable in the production variables, the script stops with `HELD: ... version <N>`. In that case, follow the [production DB change skill](../skills/apply-locationquest-migration/SKILL.en.md). Read the SQL, use `--check` to inspect the version and affected rows, apply and verify the changes, then deploy with `bash .agents/team/unhold.sh <N> "<제목>"`. If you call `unhold.sh "<제목>"` without a version, the release script also applies the migrations. The script that lifts the hold waits for any deployment in progress, then syncs the reference folder to develop. If you supply a version, it deploys only when the last migration on develop is `<N>`. For files that delete or update existing rows, put the conditions that identify the affected rows and the reason for the change in the header comment. The release script applies these files without prompting. The apply command first runs the changes as a dry run, rolls them back, and reports the number of rows changed per file as `<번호>_<이름> 시험 실행: …` (dry run for the migration number and name, followed by the row count). This line stays in the release output. The coordinator compares the count with the comment. [Production DB migrations](../../INFRASTRUCTURE-MIGRATION-CANON.en.md#production-db-migrations) covers the rules for writing new migrations and the security requirements for the owner connection. The workflow uses neither GitHub secrets and Actions jobs nor the SQL editor. [Previous workflow](../../records/INFRA-RECORD-20261207.en.md#previous-methods-through-2026-12-06)

## Deployment size
[Map tile delivery in the infrastructure canonical spec](../../INFRASTRUCTURE-MIGRATION-CANON.en.md#serving-map-tiles) lists the upload size and file count limits, estimates for Gwangju map tiles, and limits by plan. If an upload exceeds a limit, the release script stops before merging into main and shows the five largest folders with their sizes and file counts. The Vercel CLI uses only `.vercelignore` and its own defaults to decide what to upload and ignores `.gitignore`. Add the folder to `.vercelignore` and deploy again.

## Local artifacts and test browsers
The [Mac Storage Guardian cleanup list](../../INFRASTRUCTURE-MIGRATION-CANON.en.md#mac-storage-guardian-cleanup-list) lists what Mac Storage Guardian can delete and what it must keep.
Each deployment and hold release creates a run folder under `<팀 상태 폴더>/runs/` and deletes it when the run ends. Each role keeps only its latest success and failure logs. At the end of each run, the script prints the sizes in bytes of reports, verification artifacts, and builds. For each category that exceeds 1GB, the script deletes items that can be regenerated first. If the output includes `still running from this run` or `kept …`, a process started by that run is still present. Check and clean up only that PID. [Local artifact retention](../../INFRASTRUCTURE-MIGRATION-CANON.en.md#local-artifact-retention) covers the rules and what to keep. [Test browsers](../../INFRASTRUCTURE-MIGRATION-CANON.en.md#browsers-used-for-checks) covers the browser rules.

## Production UI and commands
- Run commands that read or modify the production database from the main checkout with `vercel env run -e production -- <명령>`. The database owner's connection URL is available only in the child command's environment. The [migration command](../../../scripts/apply-migrations.mjs) and [course registration command](../../../scripts/register-area-course.mjs) print only variable names and error codes in place of the URL. Do not download the URL to a file with `vercel env pull`.
- Use the Neon console's SQL editor and the [editor tool](../../../.agents/team/tools/neon_sql.py) only when inspecting the previous Neon project.
- After deployment, run `LQ_LIVE_URL=<운영 주소> python3 .agents/team/tools/live.py` to check the responses from `/api/health`, the home screen, the leaderboard, and the game map.
- Both tools use the [Safari tool](../../../.agents/team/tools/safari.py) to open a new window and close only that window. They leave the user's windows and tabs open.

## Manual testing
Use the [manual procedure](../../../verification/regression/README.md) for the requested scope. Do not install test hooks or deploy after each change.

## Worktree plan

Follow the [end-of-work cleanup rules](../../AGENTS.en.md) and record when each worktree will be removed as you create it. Keep one worktree per role and continue working on the same branch after deployment. The deployment process leaves only commits already merged into develop on that branch, so the branch does not appear in `git branch --no-merged develop`.

| Path | Branch | Removal condition | Planned removal time |
| --- | --- | --- | --- |
| `<팀 상태 폴더>/wt/server` | `feat/server-N` | After the assigned agent stops and its last branch has been merged into develop and main | When the user asks to stop parallel work or before the coordination session ends |
| `<팀 상태 폴더>/wt/product` | `feat/product-N` | Same | Same |
| `<팀 상태 폴더>/wt/graphics` | `feat/graphics-N` | Same | Same |
| `<팀 상태 폴더>/wt/cms` | `feat/cms-N` | Same | Same |
| `<팀 상태 폴더>/wt/cms2` | `feat/cms2-N` | After CMS deliverables 3·4·5·6·10 have been merged into develop and main and the assigned agent has stopped | Immediately after that deployment reaches READY or before the team finishes its work |
| `<팀 상태 폴더>/wt/coordinator` | `feat/coordinator-N` | After the coordinator's documentation changes have been merged into develop and main | Immediately after that deployment reaches READY |
| `<팀 상태 폴더>/runs/<역할>-<시각>-<PID>/ship` | `ship/<역할>-<PID>` | When the deployment succeeds, fails, or is canceled | Remove the worktree as soon as the deployment script exits. At the start of the next deployment, remove any worktree left by a forced termination if its PID is no longer running |

The team state directory is `LQ_TEAM_STATE` (or `<git 공통 폴더>/team` if unset). When the team finishes its work, check each worktree for uncommitted changes and remove each one with `git worktree remove <경로>`. Report the commit hash along with the final counts (0 uncommitted changes, 0 unmerged local branches, and 0 worktrees excluding the main checkout).
