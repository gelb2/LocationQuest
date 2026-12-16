# Agent setup, reducing work stoppages, and server technology decisions

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../records/briefing-20261209/agents-server.md)

[Record](../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [LocationQuest PRD](../../PRD.en.md) · [One-page technical briefing](summary.en.md)

[Record](../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [PRD](../../PRD.en.md) · Baseline commit on develop `9f5c65e8`(2026-12-09 13:39) · [Ledger for reported figures](LEDGER.en.md)

LocationQuest was built in two phases. From 12-02 20:35~12-04 12:42, a single Codex (gpt-6.2-sol) session implemented the game. After the handover to Claude at 12-04 12:42, a Claude Code (Opus 5.5) session took over. Starting on 12-05, one coordinator session ran four agents in parallel (server·product·graphics·cms). During this phase, Codex tested on physical phones and ran a comprehensive audit. Each agent had its own writable file paths, working directory, and branch. Deployments went through a single queue, one at a time. In the approximately 56 hours from 12-05 01:20 (merge of the first agent PR, #45) to 12-07 09:30 (#488), 220 agent PRs merged into develop, merged into main, and reached production (server 69, product 75, graphics 46, cms 27, second CMS directory 3). The web frontend and API share a single Next.js app that runs on Vercel (Singapore) and uses Neon PostgreSQL. DB functions enforce game rules such as deadline checks and automatic photo approval, keeping those decisions out of the browser and Node code.

All times are Korea Standard Time. PR counts are based on PRs from agent branches (`feat/<role>-N`) merged into develop as of the baseline commit. Commits are counted separately. Each PR number refers to the develop PR. The immediately following number is the main release PR for the same changes. Agent names (server·product·graphics·cms) and terminology are in [Chapter 0](prerequisites.en.md).

---

## 0. The two phases of development

| Item | Codex-only implementation | Claude coordinator session and agents |
| --- | --- | --- |
| Period | 12-02 20:35~12-04 12:42 | After the handover at 12-04 12:42. Four agents in parallel from 12-05 01:20 |
| Implemented by | One Codex session (gpt-6.2-sol, with gpt-6-astra used for the first conversation only, 1 time) | One Claude Code (Opus 5.5) coordinator session, with four agents and temporary directories (cms2·document structure) from 12-05 |
| Commits | 77 non-merge commits without a Claude trailer | 351 non-merge commits with a Claude trailer in 12-02~12-08 |
| Integration | Created a local branch for each feature and merged it directly into develop (42 merge commits, 0 GitHub PR merges) | Used a GitHub PR for each group of features. The solo Claude session produced 34 PRs in 12-04 12:43~12-05 01:23, followed by 220 agent PRs once parallel work began |
| Unit of work | Worked through one feature at a time. Each map commit refined a single scene around Gyeongancheon Stream and Cheongseok Park | Built multiple items from source data in one batch, then verified and deployed them together |
| Verification | Manually checked Safari on a Mac mini, ran 20 Lubyanka candidate checks, and ran 1,100 tasks (958 passed and 142 unverified at handover) | Each agent took headless browser captures and measurements. The deployment queue ran automated tests (disabled on the user's instructions on the night of 12-06, Section 3.6). Codex tested on physical devices |
| Codex's role | Implementation | Operated physical iPhone and Galaxy devices and ran a comprehensive audit (no code changes) |

In 12-02~12-08, there were 911 commits including merges and 429 excluding merges. Of the 429 non-merge commits, 351 had a Claude trailer and 78 had no Claude trailer. Those 78 include 77 Codex implementation commits and 1 storage cleanup commit on 12-07. Through baseline commit `9f5c65e8`(12-09 13:39), 368 commits had a Claude trailer, comprising 352 non-merge commits (including 1 commit on 12-09) and 16 merge commits.

[Model appendix](models-appendix.en.md) · [Claude handover record](../HANDOVER-CLAUDE-20261204.en.md) · [Commit counting criteria](LEDGER.en.md)

**Server foundations established during the Codex phase.** The core server rules took shape during this phase. Changes included removing locks on resubmission of photo receipts and confirmed quests (12-03 14:13·14:21), adding quest proposals and explicit acceptance (12-04 08:05), adding participant OIDC login (10:22), testing read-only MCP access (09:36), assigning separate PostgreSQL runtime roles to the web app and photo checker (12:08), and verifying database and photo restoration (12:36). At handover, tests using the two DB logins for the web app and photo checker confirmed that 17 prohibited operations were denied. The Claude phase extended three decisions from this phase that appear in Section 4: DB functions, request keys, and separate roles.

**Why the workflow changed.** The user relayed this quote in a conversation with the briefing audience: "Claude, if you keep chipping away at a single mesh like Codex did, I'll kill you today." The Claude conversation record contains only the quote the user relayed on 12-09, so the time of the original remark is unknown. The record shows three things.

- The Codex-era map consisted of one scene covering about 1.1×0.8km around Gyeongancheon Stream. In 12-03~12-04 11:16, successive commits refined the Songjeong Bridge approach, deck, railings, and roadway edges in that same scene. Its coverage stayed the same ([Chapter 2, Section 1](graphics.en.md)).
- On 12-04, the user instructed the team to find and remove leftover uncommitted changes and working directories in projects Codex had worked on and to "put it in the canonical spec." This became the end-of-work cleanup rule (0 uncommitted changes, branches, or working directories left after merge and deployment).
- In the 12-05 parallel work guide, the user instructed the team to "build multiple items from source data in one batch, then verify and deploy them together. Stop fixing them one at a time." After this instruction, the map expanded to 11 regions (12-05 05:55), 167 terrain tiles (22:27), and 556 tiles covering all of Gwangju (12-06 04:57).

---

## 1. Agent setup

### 1.1 Roles and responsibilities

Original user instruction (2026-12-05): "Run three sessions in parallel for DB and server, UI, game design, and features, and 2D and 3D graphics. Follow the develop → main → deployment process without conflicts." A fourth agent joined that evening to handle the operations CMS (first deployment at 18:05, #181). [Parallel work guide](../../agents/team/BRIEF.en.md)

| Name | What it was | Responsibilities | Writable files |
| --- | --- | --- | --- |
| Coordinator session | Claude Code session that interacted with the user | Launch agents and assign work, review the resulting screens, apply production DB changes and lift deployment holds, register courses for production use, and invoke Codex | Coordinator documents only, in the primary working directory (develop) |
| `lq-server` | Claude Code subagent ([definition](../../claude/agents/lq-server.en.md)) | DB, server, API, operations commands, performance, and deployment tools | `db/` (excluding course data), server code (`src/**/server`, `src/app/api`), `scripts/`, `verification/` |
| `lq-product` | Subagent ([definition](../../claude/agents/lq-product.en.md)) | Participant screens, buttons, game design rules, game features, and course data | Pages (`page.tsx`), UI components (`ui/`), styles, `db/places`, and the game design canonical spec |
| `lq-graphics` | Subagent ([definition](../../claude/agents/lq-graphics.en.md)) | Build and optimize 2D and 3D maps using real-world public and mapping data | `game-map/`, `public/places`, `design/` |
| `lq-cms` | Subagent ([definition](../../claude/agents/lq-cms.en.md)) | Operations admin site, superadmin accounts, source data collection and mapping pipeline, and review of another project (Candidate) | `src/app/admin`, operations API, and `manage-*`·`operator-*` features. DB changes go in new migration files |
| Codex | OpenAI Codex CLI (`codex exec`, gpt-6.2-sol) with computer-use permissions | Implementation through 12-04 (Section 0). During the parallel phase, operated an iPhone through screen mirroring and a Galaxy through adb, and tested every screen by tapping through it | No code changes during the parallel phase (audit-only directory) |
| Document structure agent | Subagent launched only for the 12-07 cleanup | Document classification, hierarchy lines at the top of documents, links between documents, and locations of records | Entry-point documents such as `CANONICAL.md`, `README.md`, and `AGENTS.md` |

Starting at 12-05 21:40, the second CMS directory (`cms2`) handled only delivery features 3·4·5·6·10 (#228·#243). [Working directory plan](../../agents/team/COORDINATOR.en.md#worktree-plan)

### 1.2 Why the work was split this way

The split followed **file ownership**. When four agents commit to the same repository at the same time, commits that edit the same lines can cause merge conflicts. Each directory therefore had an owner, and other agents had read-only access to it. This is similar to an iOS team with a designated owner for each module, where changes to another module go through a PR request.

| Option | Record | Result |
| --- | --- | --- |
| One session working sequentially | The Codex phase produced 77 non-merge commits in about 40 hours. The solo Claude session produced 34 PRs in about 12.7 hours during 12-04 12:43~12-05 01:23 | On 12-05, the user directed three sessions to work in parallel |
| Four agents split by directory rather than by feature | The user specified three areas: DB and server, UI, game design, and features, and 2D and 3D graphics. CMS delivery brought the total to four. A temporary fifth directory (cms2) handled a subset of the delivery features | 220 agent PRs in about 56 hours of parallel work |
| Five or more | The Mac mini has 24GB of memory. The coordinator guide allows up to three at a time | Kernel panic at 12-05 22:59 while four agents were running (item 4 in Section 3.7) |

The records do not tally merge conflicts or queue waits after the split. Section 3.2 gives the wait time for one deployment.

| Point of conflict | Rule |
| --- | --- |
| Everyone edits the top-level PRD `PRD.md` | Edit only the requirement rows you own (LQ-01~09). If you need changes in another agent's area, use a new file or include the request in your final report. |
| product needs to add a server query | Add it only as a new file under `src/entities/quest/server/`. |
| server owns the check suite `verification/check-web.py` | Other agents create a new check file and add only one line to `check-web.py` to call it. |
| DB schema changes | Only the coordinator applies changes to the production DB. Agents write only forward migrations that work with the previous code. |
| Local server ports | Use fixed ports for each agent: server 43910, product 43920, graphics 43930, cms 43940 (each map uses +1). |

These restrictions for agents came from actual incidents.

- **Do not stop processes by name.** At 12-05 02:16, the server agent tried to stop its server with `pkill` and also shut down Docker and Chrome on the Mac. Since then, agents stop only their own processes using the PID recorded with `command & PID=$!`.
- **Do not use `ps aux`·`pgrep -lf`.** These commands expose environment variables (secrets) from other processes.
- **Do not create subagents. Run at most three agents at a time.** The Mac mini has 24GB of memory ([Coordinator guide](../../agents/team/COORDINATOR.en.md#getting-started)). Four agents were running when the kernel panic occurred at 12-05 22:59 (Section 3.7 below).

### 1.3 Why Codex ran separately and how it was run

During parallel work, Codex handled verification only. Operating the user's iPhone required mouse clicks in the Mac's iPhone Mirroring window, and Codex used computer use to interact with that window. The user assigned this work. Original wording: “When I say have Codex run a full audit, I mean have Codex use computer use to click through everything and actually run it.” The other option was for Claude to operate the iOS simulator through XCUITest and the Galaxy through adb. Checking the account connection in the Claude app on the actual iPhone required mirroring because the simulator could not verify it.

The procedure was the same each time.

1. The coordinator session writes the brief (`brief.md`). It lists the tasks, prohibited actions (opening key screens, entering passwords, and closing the user's windows), the capture folder, and the status file path.
2. It runs `codex exec -C <진단 폴더> --add-dir <결과 폴더> -o last-message.md "<지시서>"` in the background.
3. Codex overwrites the single line in the `STATUS` file with its current status (`RUNNING: …`, `WAITING_FOR_USER: …` when the user needs to act, and `DONE` or `FAILED: <이유>` when the run ends).
4. The coordinator session uses the Monitor tool to receive a notification whenever `STATUS` changes (3.5).

| Time (12-07) | Task | Result |
| --- | --- | --- |
| 00:25 | First full audit. Read-only access to the production URL and a local production build backed by a disposable PostgreSQL instance. Chrome at 390px and 1280px | 0 high, 2 medium, and 2 low severity defects. Findings included the course becoming disconnected when switching regions on the 2D map |
| 01:04 | Second audit | 1 high, 2 medium, and 3 low severity defects, with 18 screenshots. In photo review at 390px, clicking the second photo saved the retake decision to the first photo |
| 03:11~ | Connect to the LocationQuest MCP server and run queries in the iPhone Claude app | Connected successfully, found courses, and retrieved missions in progress |
| 04:27 | Read workspace IDs in Claude Console using Safari (read-only) | Confirmed 2 active workspaces. Used this information to resolve the web chat outage (item 9 in 3.7) |
| 04:33 | Recheck 2 iPhone defects | Creating a personal course and opening its link passed. 1 permission display issue remained unverified |
| 04:39 | Test web chat and the AI app on the Galaxy using adb touch input and screenshots | Stopped. Codex opened a Gmail bug report compose window from the Galaxy app and closed it immediately. Nothing was sent |
| 04:59~05:12 | Final iPhone MCP verification (completed on the third run) | Section 4.4 |

The owners fixed the defects from the first and second audits that day. Keeping the course connected after a 2D region change, graphics #367 (01:06), fixing the photo review decision bar that covered the checkbox, cms #377 (02:01), and connecting the course to the 3D map, graphics #375 (02:00). Raw audit data (.local-data, outside the repository)

### 1.4 The 8 skills

A skill is a document that lists the **steps** for a recurring task. Rules live in canonical specs, and skills link to those specs. The files live at `.agents/skills/<이름>/SKILL.md`. The `.claude/skills/<이름>` link points to the same folder, so Claude and Codex read the same files. [Skills and agents table](../../CANONICAL.en.md#skills-agents-and-parallel-work)

| Skill | What it covers | Who uses it | When to use it |
| --- | --- | --- | --- |
| write-locationquest-text | Plain-language rules and prohibited wording in UI copy, docs, and reports (meta copy, disclaimers, vague wording, self-justification, stock AI phrases, and exaggeration). `verification/check_writing.py` checks against the same list | Everyone | Before writing UI copy, canonical specs, or reports |
| write-locationquest-report | Order for reports, work records, and final reports (conclusion → changes and results → evidence → what could not be verified → requests) | Everyone | Final reports and `evidence/*-record.md` |
| write-locationquest-quote | Quote format (one amount per line item, completed and unstarted work listed separately, and matching totals) | Coordinator session | Quotes |
| build-locationquest-course | Find candidate locations in public source data → create course files (`db/places`) → write the story for the success screen → check against the original sources | product, graphics | Courses for new areas and location replacements |
| build-locationquest-region | Crop the map region → check in 2D and 3D → add the main character at photo spots → create location images → measure performance → deploy | graphics | Map assets for new courses |
| render-locationquest-environments | Match the framing of the HeavyMech and OPEN CRAB originals to compare and adjust ground, water, lighting, shadows, and building surfaces | graphics | Map rendering quality |
| register-locationquest-course | Preview course files merged into main against the production DB → save → repeat until every location is `kept` | Coordinator session (also listed in the cms definition) | Registering courses after deploying main |
| apply-locationquest-migration | When deployment stops at `HELD` (paused before main while waiting for a production DB change) or `MIGRATION FAILED`, check the production DB with a read-only query → apply the migration → verify → release the hold | Coordinator session (also listed in the server and cms definitions) | Production DB changes |

The `skills:` lists in the agent definitions also name `engineering-browser`, `engineering-test`, and `engineering-debug` alongside these 8 skills. A check of the repository and this Mac's user skills folder on 2026-12-09 found none of the three.

### 1.5 Canonical specs and the document hierarchy

With four agents, each can write down the same rule separately, and the values can drift over time. To prevent this, the project uses four document levels and assigns each rule to a single document. [Document relationship diagram](../../CANONICAL.en.md)

| Level | Documents | Rules |
| --- | --- | --- |
| PRD | A single `PRD.md` | The highest authority for user requirements. When an instruction changes a requirement, update the PRD first. |
| Canonical spec | `*-CANON.md`, `AGENTS.md`, branch management, and the relationship diagram | The sole source of rules. Write each rule in one canonical spec and link to it from the other documents. |
| Guide | `*-GUIDE.md`, README, skills, agent definitions, and parallel work instructions | Explains how to follow the canonical specs. Guides add no rules. |
| Record | `records/`, `evidence/`, and documents with dates in their names | Captures facts at that point in time. Add new records and leave existing records intact. Use canonical specs for current rules. |

- **Order of changes.** User instruction → review and update the PRD → update the canonical spec that owns the rule → change the code → verify. If the code changes first and the docs catch up later, the next agent can read the stale canonical spec and revert the change.
- **Hierarchy line.** Every `.md` file has `[등급](../../CANONICAL.en.md#document-tiers) · [PRD](../../../records/briefing-20261209/PRD.md) · …` on the line immediately after its title. An agent opening the document can tell from that line whether to treat it as a rule or a record.
- **Checks.** `npm run check:docs` checks three things. It checks that every document links to the PRD and that its hierarchy line matches the level assigned to its file location, that no prohibited wording appears, and that linked files and `#절` anchors exist and every code module has a `정본: [이름](../../../records/briefing-20261209/경로.md#절)` link within the first 12 lines of its entry file. [Document and code link check](../../../verification/check-doc-links.mjs)
- **Cleanup (12-07, by PR merge time, 06:20 #442 ~ 06:54 #472).** The user asked to clean up “the code, what counts as a canonical spec and how documents reference each other, the document hierarchy, discrepancies between the explanations in the code and the docs, … and the messy setup of skills and agents.” The four owners and the document structure owner split the work into two rounds. The second brief assigned 14 discrepancies between canonical specs (for example, the PRD listed only 15m for automatic photo approval, while the canonical spec also specified accuracy of 30m and a time limit of 30 seconds), 9 sets of duplicated values (the request limits table appeared in four canonical specs), 2 contradictions within single canonical specs, and documents at the wrong level. Deployments covered #442~#473. Second cleanup brief (.local-data, outside the repository)

This structure came from other repositories (Grimoire's planning → rules → specifications → implementation sequence, and Zenith's document pyramid and list of responsibilities for each document).

---

## 2. Skills and techniques by role

Original wording of the user instruction (2026-12-09): “Those 4 agents did a lot of work in parallel, so it would be good to write down which skills and techniques they used to get it done.”

The four agents used the same setup: their own working directories (git worktree, section 3.1) and `feat/<폴더>-N` branches, the `ship.sh` deployment queue script, the writing skill and writing check, and checks for the document hierarchy and links.

| Role | Responsibilities | Skills used | Tools and techniques | Representative results |
| --- | --- | --- | --- | --- |
| server (PR 69) | DB functions, APIs, authorization server, deployment tools, load testing, and backups | Wrote migrations to fit the apply-locationquest-migration workflow, and used write-locationquest-text and write-locationquest-report | Reproduced concurrent SQL execution with a disposable PostgreSQL 18 instance (20 connections overlapping for 25 seconds), measured load with a Node tool (N participants following the actual API call sequence), counted SQL statements per request from DB logs, used `EXPLAIN` to separate planning and execution times, tested the deployment script with a mock `vercel` command, tested the queue in a disposable repository, searched 558 commits and 1,995 tracked files for secrets with regular expressions, and ran `npm audit` | Deployment queue #233, switch to Drizzle (the migration tool that applies SQL files in order, section 3.3) #194, Vercel-managed Neon #257, authorization server #235, load test with 1,000 participants #289, backups and column versions #271, links in every MCP response #391, chat response checks #403, rejection of anonymous AI connections #480 |
| product (PR 75) | Participant UI, product policies, course data, sign-up, AI connection UI, and web chat UI | build-locationquest-course, the register-locationquest-course workflow, and write-locationquest-text (also strengthened the skill itself, #333) | Used headless Chromium and WebKit for 390px screenshots and accessibility checks, compared before and after screenshots with matching framing, checked five device types on the phone diagnostics screen, wrote a rehearsal procedure for physical devices, and documented how to measure iPhone tab memory | Mission success and failure screens #56, course competition #108, skipping locations #174, sign-up #361, web chat UI #395, 13 new courses and 100 missions #379 |
| graphics (PR 46) | 2D game map (based on HeavyMech), 3D map, 556 Gwangju tiles, photo spots, and location images | build-locationquest-region, render-locationquest-environments, build-locationquest-course | Collected data from the Public Data Portal without signing in (`get_public_data.py`), used an offline Python generator (measured each worker's physical memory with `footprint` every 1 second and stopped it above 3,000MB), captured map images with a headless browser (`look.mjs` for four views and `stills.mjs` for location images), checked for 3D frame regressions, measured `phys_footprint` on physical devices, and used GPU compression for PBR textures (ETC2 and BC1) | 556 tiles #255, 96 photo spots #133, GPU compression #315, memory leak when switching regions #329, 100 new location images #431, map freezing while dragging #488 |
| cms (PR 27 + cms2 3) | Admin site, operator accounts, member management, source data pipeline, and draft operations MCP | apply-locationquest-migration, register-locationquest-course, write-locationquest-report | Audited another project's repository (Candidate) in read-only mode and adapted its structure, exhaustively tested access denials across 6 roles and the operator screens and APIs, checked source file SHA-256 hashes and cross-checked against a second source (different dataset, within 15m, matching name), and generated mission candidates with rules (same seed, same order) | Source data pipeline #181, exhaustive role-based denial tests #215, operations toggle #228, separate operator accounts #335, member management and suspensions #363, AI usage records #405 |
| Codex | Physical device verification and full audits | Wrote reports using the writing rules in the brief | Operated iPhone Mirroring through computer use, controlled the Galaxy using `adb shell input tap/swipe`, `uiautomator dump`, and `screencap`, used Chrome Incognito windows at 390 and 1280px, and reported progress in the `STATUS` file | 10 defects across the first and second audits, iPhone MCP verification (section 4.4) |
| Coordinator session | Task assignment, review, production DB, and Codex | apply-locationquest-migration, register-locationquest-course, write-locationquest-quote | Used Monitor to watch the deployment monitoring script and the Codex status file, ran production DB commands with `vercel env run`, and bumped the version of Rubyanka (a separate commit-checking tool built by the user) | Version bumps 0.14.3~0.14.7 (#277, #311, #317, #327, #353), exclusion of `.secrets` #399 |

The team used the gitleaks security scanner twice. The pre-commit check on 12-03 passed ([Full audit](../REPOSITORY-AUDIT-20261203.en.md)), and the 12-09 pre-handoff check scanned the full repository history again and found 103 matches. All were false positives, including 100 JSON `key` entries in course data (pre-handoff check, .local-data, outside the repository).

---

## 3. Reducing work interruptions

### 3.1 Working directories and branches by role

Git worktree lets you check out branches from one repository into separate directories. The coordination session uses `setup.sh` to create a `<팀 상태 폴더>/wt/<역할>` directory and a `feat/<역할>-<월일시분>` branch for each role. It uses APFS cloning (`cp -c`, without copying bytes) to put `node_modules` in each directory. Agents make changes only in their own directories. [Setup script](../../../.agents/team/setup.sh)

The deployment script accepts only `feat/<이름>-*` branches whose names match their working directories. During the 12-07 cleanup, all five branches created as `hygiene/<담당>-1` for server, product, cms, graphics, and docs had to be renamed to `feat/…` just before deployment. Worktree plan record (.local-data, outside the repository)

### 3.2 Deployment queue: One at a time, in request order

Deployment includes merging into main and deploying to Vercel, so two deployments cannot run at the same time. On iOS, this is like submitting deployment jobs to a serial `DispatchQueue`. The queueing method changed twice.

| When | Method | Problems |
| --- | --- | --- |
| Before 12-06 02:48 | Each request tried `mkdir lock` every 5 seconds. The first to succeed acquired the lock, then committed the working directory. | The coordinator at 21:13 and cms at 21:24 acquired the lock before product, which had been waiting since 21:01. Any changes made while waiting also went into the deployment, so agents could not work in that directory while they waited. The commit step under the lock, including commit hook checks, took 53~110 seconds. |
| From 12-06 02:48 (#233) | Create a `queue/<나노초>-<PID>` entry as soon as the script is called. Acquire the lock once all earlier entries are gone. Skip entries whose PIDs are no longer running. Give up if the entry at the front stays there for 45 minutes. | — |

The same PR added **commit pinning and a separate deployment directory**.

1. As soon as it is called, the script commits the working directory and prints `pinned <커밋>`. Once this line appears, the agent can immediately move on to the next task.
2. The script creates a temporary worktree at `runs/<역할>-<시각>-<PID>/ship` from the pinned commit and names the branch `ship/<역할>-<PID>`. It uses APFS cloning to bring over `node_modules` and `.next/cache` from the working directory (12-05 measurement, 540MB and 20,333 files in 5.5 seconds).
3. The script runs inexpensive checks such as type and documentation checks outside the lock. It holds the lock for the develop merge, build, full test suite, PR, and main release.
4. When the run ends, the script removes the temporary directory and the `ship/` branch whether it succeeds or fails. If a run is forcibly terminated, the next deployment removes leftovers whose PIDs are no longer running.

The [test](../../../verification/check_team_queue.py) held the lock in a disposable repository, queued four requests, and killed one. The other three acquired the lock in request order. [Coordinator guide](../../agents/team/COORDINATOR.en.md#deployment-order-and-worktrees)

The `times` run log records the timing of each deployment step.

| Deployment | Request → pinned commit | Lock wait | Merge → tests complete | Request → production deployment |
| --- | --- | --- | --- | --- |
| cms2, 12-06 04:11 (checks enabled) | 3 seconds | 6 minutes 11 seconds | 3 minutes 33 seconds | 12 minutes 59 seconds |
| server, 12-07 08:28 (checks disabled) | 2 seconds | 0 seconds | 15 seconds | 1 minute 43 seconds |

### 3.3 Production DB changes: Holding (HELD) and applying migrations

Deployment applies **DB changes first, then code**. Migrations therefore use only forward changes that work with the previous code, such as adding columns, tables, or functions. Files that delete or update rows state in the header comment which rows they affect and why. [Writing a new migration](../../INFRASTRUCTURE-MIGRATION-CANON.en.md#writing-a-new-migration)

| When | How migrations were applied | Problems and fixes |
| --- | --- | --- |
| 12-05 | If develop had a new migration, the release script stopped with `HELD`. The coordination session applied it in the Neon console SQL editor through Safari automation, then deployed with `unhold.sh <판본>`. | The editor showed only a summary of the results for multiple statements, so the tool reported committed steps as failures (035·037). The tool was changed to read the verification query results in a new window. Even a change to `db/migrations/README.md` alone triggered `HELD`. The script was changed to consider only numbered `.sql` files. When the script stored the hold flag in a file, an interrupted run could let the next deployment proceed without applying the DB changes. The script was changed to compare migration numbers on main and develop directly. |
| 12-05 19:20 (#194) | At the user's direction, switched to Drizzle (drizzle-orm 0.45.2 migrator). It applies the remaining files in a single transaction and rolls back all changes if any file fails. | The `BEGIN;` and `COMMIT;` lines in files 001~036 ended Drizzle's transaction early, so those lines were removed. A GitHub Actions workflow was also set up to apply migrations, but it was never used because the secret was never configured. |
| From 12-06 05:21 (#257) | Vercel-managed Neon. Before merging into main, the release script runs `vercel env run -e production -- node scripts/apply-migrations.mjs --apply …` on this Mac. It merges only if the command succeeds. | The migration command first runs the changes in a transaction, rolls them back, and prints the number of rows changed by each file. The coordination session compares those counts with the file header comments. The script stops with `HELD` only if the owner connection variable is missing. |

### 3.4 Deployment monitoring

Starting at 12-05 18:27, the coordination session ran `watch_team.sh` through the Monitor tool. The script checks the remote every 60 seconds and prints a line only when one of the four conditions below occurs. Monitor has a 30-minute limit, so the coordination session restarted it each time it ended.

| Alert | Condition |
| --- | --- |
| `HELD 후보` (HELD candidate) | The latest migration number on develop differs from main, or `db/runtime-grants.sql` differs between the branches. |
| `main 갱신` (main updated) | `origin/main` moves. |
| `잠금 25분째` (Lock held for 25 minutes) | The same role has held the lock for more than 25 minutes. |
| `운영 배포 실패` (Production deployment failed) | The latest deployment shown by `vercel ls --prod` has status Error or Canceled. |

### 3.5 Detecting and restarting stalled Codex runs

At first, the monitor sent alerts only when the contents of `STATUS` changed. During the final iPhone MCP check at 12-07 04:59, Codex stalled on the mirroring screen. `STATUS` stayed at `RUNNING`, so no alert appeared. When the coordination session restarted Codex at 05:05, it added stall detection to the monitor. If the Codex log file's modification time stays the same for more than 3 minutes, the monitor prints `정체: 3분 넘게 진행 없음` (Stalled: no progress for more than 3 minutes) once. The third run (05:12) finished the checks (see section 4.4 for the results).

During the Galaxy test (04:39), Codex opened the Gmail compose window for a bug report from the Galaxy app. The coordination session immediately terminated the process. No email was sent, and the test's status file is still at `RUNNING`.

### 3.6 Deployment check history

| When | Checks run during deployment |
| --- | --- |
| 12-05~12-06 evening | The Lubyanka commit hook checked branch rules and requirements on every commit. Outside the lock, the deployment script ran TypeScript type checks, documentation checks, code layering checks, and map unit tests. Under the lock, it ran the build and the full web test suite (local server, disposable DB, browser flows, and a 3D map frame regression check at the end that took about 40 seconds). |
| 12-06 | When two frame checks ran at the same time on the same Mac, both exceeded the threshold. The frame check was changed to acquire a system-wide lock and to repeat any measurement taken while another program was using the GPU once GPU activity subsided (#257). |
| 12-06 23:3x | Removed the full web test suite at the user's direction, "Remove the full test suite." |
| 12-06 23:4x | Following the user's instruction, "Remove all verification steps right now, no exceptions," removed the type, documentation, layering, and map checks, along with hook installation. Changed the repository's Git hooks path to an empty directory and added `--no-verify` to commits. While disabling the hooks, the coordination session also changed the hooks path in the global `~/.gitconfig`, then restored its original value. |
| Now | Deployments run through `ship-core.sh` in the team directory (checks disabled). The repository's `.agents/team/ship.sh` is the version with checks enabled. The user directed that checks stay disabled. |

Lubyanka upgrades also interrupted work. Hooks in each working directory call the answer file in the primary working directory, so other commits are blocked during an upgrade. Commits were paused at 12-06 04:22~04:56 for the upgrade to 0.14.2, followed by five more upgrades to 0.14.3~0.14.7 over 12-06~07.

### 3.7 Where Work Stalled and How We Fixed It

These incidents stalled team operations involving worktrees, queues, checks, or Codex. See the [troubleshooting chapter](troubleshooting.en.md) for the full list of bugs.

| # | Time | What stopped | Cause | Fix |
| --- | --- | --- | --- | --- |
| 1 | 12-05 02:16 | Docker and Chrome shut down on the Mac | The server agent ran `pkill` | Put the rule to terminate only recorded PIDs at the top of the instructions |
| 2 | 12-05 evening | The main worktree (develop) was out of sync, with HEAD at `1a591bd` and the index at `6e72725` | `git pull` updates the files first. If it stops while the branch check hook is running, the branch stays at its old commit | `fast_forward` first checks whether the files can be updated (`read-tree -n`), then moves the branch (which runs the hook), then updates the files. If interrupted, the next run finishes the update (#219) |
| 3 | 12-05 21:01~21:24 | Two later requests got ahead of the product deployment | A lock that polled every 5 seconds | The queue in section 3.2 (#233) |
| 4 | 12-05 22:59 | The Mac mini had a kernel panic and all sessions stopped | The graphics agent's full Gwangju map generator ran multiple Python workers. See the [incident section in chapter 2](graphics.en.md) and the [troubleshooting chapter](troubleshooting.en.md) for worker counts, memory figures, and the cause | Added instructions to measure peak memory with a small input first, keep each job at or below 8GB, and check `uptime` and panic logs first after a restart. The coordinator session now tells all agents when the machine restarts |
| 5 | Before 12-05 | Production deployment failed | A data directory was missing from `.vercelignore`, resulting in a 5.5GB upload | Before merging into main, the release script checks the upload size and file count. It stops if either exceeds 300MB or 15,000 files, respectively, and shows the five largest directories |
| 6 | 12-06 04:22~04:56 | All commits were blocked | The upgrade to Lubyanka 0.14.2 | Changed the reference check to verify that the release is pinned to the official release URL. Later versions no longer require updating the reference |
| 7 | 12-07 03:57 and 3 other cases | Deployment failed during the build with `vite: command not found` | The new worktree had no `node_modules` to copy because `npm ci` had not run (coordinator at 03:57, graphics in a new worktree on 12-07, and the second product cleanup at 06:43). graphics-27 stalled twice because its worktree lacked `@anthropic-ai/sdk`, which had just been added to develop | Ran `npm ci` and redeployed. Updated the cleanup instructions to run `npm ci` first after creating a worktree |
| 8 | 12-07 03:58 | Deployment reported `nothing to ship` | After failure 7, the worktree and branch were deleted and the changes were cherry-picked into a new worktree. The new branch had no commits ahead of develop | Committed the `.gitignore` and `.vercelignore` changes again in the new worktree and deployed (#399·#400, 04:00) |
| 9 | 12-07 during the 04:00 hour | Web AI chat returned an error for every reply | The Claude API key in production had no workspace binding, so the API rejected requests with 400 `…must include the anthropic-workspace-id header` | Codex read the workspace ID in Console, and the coordinator session set it in a production environment variable and redeployed. The server adds the header to every request (#409). If the variable is missing, it uses the same key to list workspaces and select the default workspace (#413) |
| 10 | 12-07 05:33 | The product agent's worktree disappeared | The coordinator session deleted four agent worktrees during final cleanup while the product agent was already working on its next task | At 05:4x, the product agent created a new worktree (`feat/product-52`), resumed work, and deployed (#439) |
| 11 | 12-07 04:59~05:12 | Codex stalled during iPhone Mirroring | The mirrored screen showed no progress and the status file stayed unchanged | The stall detection described in section 3.5 triggered, and the third run completed |
| 12 | 12-07 09:3x | The graphics deployment was put on hold | The coordinator session ordered a production shutdown and a deployment freeze | Pushed the commit to a remote branch and kept the worktree. Merged at the user's direction (#488) |

### 3.8 Team Directory Versions in Use and Repository Versions

The team scripts were first written and run in the coordinator session's temporary directory. They moved to `.agents/team/` in the repository on 12-05 at 17:28 (#175). The repository versions use no paths into the user's home directory. Deployments still ran through wrapper scripts in the team directory. Copies are in `.local-data/team-scripts/`.

| File | Version in use (`.local-data/team-scripts`) | Repository version (`.agents/team`) |
| --- | --- | --- |
| `ship.sh` | Three lines. Sets the team state directory in `LQ_TEAM_STATE` and calls `ship-core.sh` | Main deployment script (74 lines) |
| `ship-core.sh` (12-06 23:32) | Based on the repository's `ship.sh`. Replaces hook installation, type checks, docs checks, layer checks, map tests, and the full web test suite with `:`. Commits with `--no-verify` | All checks are enabled. Resolves the shared functions path relative to the script |
| `ship-core.with-checks.sh` | Original copy from before the checks were disabled. It differs from the repository version in two places. It uses an absolute path to the shared functions and already has the full web test suite disabled | — |
| `release.sh` (12-05 14:42) | Old version from before the move to the repository. Always returns `HELD` when there is a new migration, has no deployment size limit, and skips checking the main worktree's tree | Applies migrations automatically on this Mac, enforces limits of 300MB and 15,000 files, and checks that the main worktree matches the main branch's tree before deploying. `ship-core.sh` calls this repository version, so it handled the actual releases |
| `unhold.sh` (12-05 04:47) | `mkdir` lock with 5-second polling, `git pull` | Queue-based lock, `fast_forward`. If called without a version, the release runs through deployment |
| `watch_team.sh`, `HYGIENE-*.md`, `WORKTREE-PLAN.md`, `BRIEF.md` | Only in the team directory. `BRIEF.md` contains the instructions given to the agents, including coordinator notes absent from the repository version (memory limits, restart checks, how the checks came to be disabled, the list of Lubyanka versions, and PostgreSQL 18 tool paths) | — |
| `tools/` | Around 30 one-off measurement scripts (`bench.mjs`, `webkit.mjs`, `server-*.mjs`, and others) and per-port sockets | 18 tools retained. `live.py` (checks production responses), `retention.py` (caps local artifacts at 1GB), `safari.py` (controls Safari and closes only newly opened windows), and `neon_sql.py` are only in the repository |

---

## 4. Server Technology Decisions

### 4.1 Decision Summary

| Decision | Choice | Alternatives | Rationale | Measurements |
| --- | --- | --- | --- | --- |
| Web and API architecture | One Next.js App Router app for the UI, API, and MCP (`src/app`), TypeScript, and four layers (app, features, entities, shared) based on a simplified FSD structure that organizes frontend folders by feature | Separate API server and frontend | UI pages call server query functions directly. The API, MCP, and chat share those functions. The user's other projects (SaaS and Candidate) use the same architecture, so this project reused their code conventions | `check:fsd` uses the import graph to block layer violations |
| Hosting | Vercel (functions in Singapore, Node 22) | GCP Cloud Run, Cloudflare | The PRD calls for starting on managed hosting and moving recurring bottlenecks to GCP first. The Cloudflare evaluation was limited to a cost review on 12-07 (4.9) | — |
| Database | Neon PostgreSQL 18.7, using a database created through the Vercel integration (`sin1`) since 12-06 | Cloud SQL, free Neon organization | The user chose the Vercel–Neon setup. The system uses standard PostgreSQL constraints and transactions, so those can carry over unchanged in a migration | Production database 13MB (12-05) |
| Photo storage | Private Vercel Blob storage (Singapore) | Direct browser uploads | Captured photos are JPEGs with a long edge of 1280px and a per-file limit of 4MiB. They fit within Vercel's 4.5MB request limit, so the server verifies ownership before saving them | — |
| Rule enforcement | PostgreSQL functions (`SECURITY DEFINER`) and database role permissions | Evaluate rules in Node code | 4.2 | The web role can execute 80 functions and the photo check role can execute 10. The web role attempted 27 prohibited operations, and all were rejected (PoC record) |
| Migrations | Drizzle migrator and numbered SQL files | Previous in-house tool | User decision (12-05). A failure rolls back all migrations from that run | Three disposable databases (Drizzle, the previous tool with a baseline, and the SQL editor) matched across tables, functions, and permissions |

### 4.2 Why Game Rules Run in Database Functions

Database functions enforce the game rules that affect money or rankings. They check whether submissions met the deadline, determine eligibility for automatic approval, and prevent duplicate points.

- **The browser clock is untrusted.** The on-screen timer uses the server-provided `serverNow` and `deadlineAt` to display the time remaining. To decide whether to accept a submission, the database locks the issuance row and then the capture session row. Immediately afterward, it reads `clock_timestamp()` once and compares that value with both deadlines. Converting the timestamp to the app's `Date` type before comparing reduces precision. The same trust boundary applies when servers verify iOS in-app purchase receipts. [Submission finalization transaction](../../TIMED-QUEST-EVIDENCE-CANON.en.md#4-submission-finalization-transaction)
- **The server runs multiple instances.** Vercel scales function instances with incoming requests, and the instances have separate memory. If the same acceptance request reaches two instances at once, database locks and the request key ensure that only one record is created. On 12-02, a local PostgreSQL test recorded a single issuance when two requests used the same key and a single claim when two requests tried to claim the same reward. [Database experiment](../../../evidence/quest-concurrency-probe-20261202.json)
- **Three entry points share the same rules.** The game UI, the participant's AI app (MCP), and web chat call the same issuance and submission functions. New entry points reuse the rules in the database.
- **Roles have separate permissions.** The web runtime role (`lq_web`) can execute only designated functions. It has no permission to modify tables directly or read token and password hash columns. If the server code has a vulnerability, the role can still act only through the functions it has permission to execute.

See [section 3 of chapter 4](product-decisions.en.md) for the automatic approval criteria (distance, accuracy, location timestamp, and movement speed) and how they were chosen. The server-side approval function ([migration 062](../../../db/migrations/062_ai_app_play.sql)) uses only the distance to the capture point and the location accuracy to decide. It stores no coordinates. The browser supplies the location and photo, and the server cannot verify their authenticity. Local tests passed automatic approval with a location override, coordinates sent directly to the API, a gallery photo, and a virtual camera. [Location spoofing defense review](../../research/SPOOFING-DEFENSE-REVIEW.en.md)

### 4.3 Photo Submission Flow

| Step | What happens | Details |
| --- | --- | --- |
| Acceptance | The server validates the signed offer token and saves the issuance, start time, and deadline in one transaction. Retrying the same acceptance returns the existing issuance | — |
| Capture session | When the camera opens, the server creates a capture session for this user and issuance | Up to 120 seconds per session, within the deadline |
| Capture | A 1280×720 frame from the rear camera is encoded as JPEG using a canvas. File selection is unavailable | No EXIF location data is included |
| Upload | The client sends the file to the same-origin server, which stores it under a predetermined key in private storage | JPEG, PNG, WebP, 4MiB |
| Submission confirmation | The server checks the stored object's size, format, and SHA-256. The `finalize_evidence` database function then checks the deadline and saves the receipt. The UI shows `사진 접수 완료` (Photo submission complete) only after it receives the receipt | Upload complete and submission complete are shown as separate states |
| Validation | After the response is sent, a validation job rechecks the size and hash, decodes the image with a pixel count limit, and generates a preview with metadata removed. Workers claim jobs using `FOR UPDATE SKIP LOCKED` and a lease token, retry up to 4 times, and leave failed jobs for an hourly scheduled task to reprocess | 360px WebP preview, four jobs at a time |
| Decision | The server approves photos that meet the automatic approval criteria. Operators review the rest. Operators review every photo submitted through an AI app | — |

Request keys handle retries and dropped connections. When a request comes in again with the same key, the server compares its hash with the stored request hash and returns the existing receipt if they match. In local testing, resending a finalized request resulted in 0 additional rows written for issuance, submission, review, or collection. [Load test record](../../AUDIT-FOLLOWUP.en.md#quest-db-load-test)

### 4.4 Participant AI Integration (MCP)

MCP, a protocol that lets AI apps call external tools, lets participants find and join courses, get missions, and submit photos from their own Claude or ChatGPT accounts. Authentication uses an OAuth authorization server backed by the game's account database, with no external service (decision from the 12-06 coordination session). [Participant AI canonical spec](../../USER-LLM-CANON.en.md)

| Item | Decision |
| --- | --- |
| Authorization | OAuth 2.1 as specified by MCP. Authorization code + PKCE S256, public clients without secrets, protected resource metadata (RFC 9728), authorization server metadata (RFC 8414), dynamic client registration (RFC 7591), client ID metadata documents, and revocation (RFC 7009) |
| Scopes | Participant resource `/mcp` always includes `quest:read` and can include 0~3 additional scopes: `quest:join` (join a course), `course:personal` (courses visible only to the participant), and `quest:play` (accept missions and submit photos). Operator resource `/mcp/operator` has one scope, `cms:draft`. Tokens that mix the two sets of scopes receive 403 |
| Tokens | Authorization codes are single-use and valid for 10 minutes. Access tokens are valid for 1 hour. Refresh tokens are valid for 30 days and rotate on every use. Reuse of a code or refresh token revokes the connection. The database stores only SHA-256 hashes |
| Link in every response | User instruction (12-07) “Whenever MCP sends a response, always include a link so the user can open it on the web.” Every tool response includes `structuredContent.url`, and every text response ends with `열기: <주소>` (Open: <address>). Refusals also include a link to the connection guide (#391) |
| Values sent by AI | The server accepts only IDs from AI apps, excluding names and numbers. The number of places, distance, and estimated time come from the server's course data. The `check_plan` response includes an HMAC signature that binds the account, course, and minute. Pasting it into a different conversation is rejected |
| App differences | ChatGPT triggers reauthorization through `_meta["mcp/www_authenticate"]` in the tool result instead of HTTP 403 and requires `iss` in the authorization response. Claude Code ignores the port when matching loopback addresses |
| Testing | On 12-07, 10 of 11 checks passed using a real Claude account on an iPhone (Codex). A real ChatGPT account was not connected |

The latest MCP version (2026-07-28) includes the version in every request and removes sessions, but the latest official TypeScript SDK (1.32.2) supports server-side versions only through 2025-11-25. Apps that use only 2026-07-28 cannot connect yet.

### 4.5 In-Web AI Chat

For the participant-facing `/chat` page, the server calls the Claude API (`claude-opus-5-5`) and passes the participant MCP tool schemas directly as tools. Joining a course, creating a personal course, accepting a mission, and submitting a photo require the participant to click a card in the chat. The API key is stored only in a server environment variable and read from a single `server-only` file.

Original user instruction (12-07): “Chatbot on the server -- Claude API -- learn how the candidate and sass sides handle this so the API doesn't give stupid answers.” Responses go through four layers. [Response checks](../../USER-LLM-CANON.en.md#answer-checks)

| Layer | What it does |
| --- | --- |
| 1. Rejection before the model call | Returns a fixed response without calling the model for requests about how to falsify locations or photos, requests for other people's personal information, and clearly unrelated requests |
| 2. Instructions on allowed sources | For courses, places, and missions, use only values from tool results in the current conversation. If a value is missing, return `게임 화면에서 확인하세요.` (Check the game screen.) and the tool URL |
| 3. Response checks | Checks whether numbers with units (minutes, m, places, won, people) appear in the question or tool results, whether URLs came from a tool, whether the response claims an action ran even though the card was never clicked, and whether it contains prohibited wording |
| 4. Rewrite and filtering | If a check fails, identify the flagged text and request one rewrite. If the rewrite still fails, remove the flagged lines. If nothing remains, return a fixed response |

The 28 test cases covered 8 normal requests, 6 prompts that encouraged fabrication (prize money, time limits for nonexistent missions, step counts, and similar details), 5 unrelated requests, 5 requests for ways to manipulate the game, and 4 requests for personal information. On 12-07, all 28 passed when sent to the production endpoint using the production key. The grounding check covers only numbers and URLs, so fabricated place names without numbers rely on the instructions in layer 2.

### 4.6 Test with 1,000 Concurrent Users

All measurements used a single production-build process on a Mac mini (Apple M4 Pro) and a disposable PostgreSQL instance. The test did not measure Vercel function CPU usage or round-trip latency to Neon. [Concurrent participant access](../../INFRASTRUCTURE-MIGRATION-CANON.en.md#concurrent-participant-access)

The test followed the 12-06 PRD requirement as written: “Allow 1,000 participants sharing one carrier IP address to join in succession without blocking them.” All 1,000 participants used the same `X-Forwarded-For` and ran this sequence: landing page → join → course page → leaderboard → accept mission → submit photo → skip → resume.

| Request | Arrivals spread over 10 seconds, p50·p95 (ms) | Simultaneous arrivals, p50·p95 (ms) | DB statements per request |
| --- | --- | --- | --- |
| Landing page (visitor) | 11 · 33 | 484 · 1,006 | 0 |
| Join | 1,889 · 3,026 | 1,310 · 1,536 | 4 |
| Course page | 2,455 · 3,276 | 3,755 · 4,501 | 9~10 |
| Accept mission | 1,555 · 3,814 | 685 · 1,012 | 5 |
| Submit photo | 1,449 · 2,928 | 621 · 705 | 4 |
| Overall | 27.9 seconds, all 1,000 finished | 16.8 seconds, 918 finished | — |

- Both runs returned 0 non-2xx responses. In the simultaneous run, 82 participants got `ECONNRESET` on their initial connection because this Mac's TCP backlog (`somaxconn` 128) could not handle 1,000 connections at once. In production, Vercel's front end accepts the connections.
- The server process peaked at 1,004MB of memory (1,442MB with simultaneous arrivals) and 378% CPU. A build with 12 web connections was also tested. CPU saturated first, so the limit stayed at 4.
- There was no N+1 query growth as data accumulated. The number of statements per request was the same with 3 participants as it was after 1,000 participants had gone through the flow. The test did find a course query that read every participant's missions, which was fixed.

| Change | UIKit equivalent | Measurement |
| --- | --- | --- |
| One DB connection pool per server process, with 4 connections for web requests | Cap connections with `httpMaximumConnectionsPerHost` | Reducing connections from 8 to 4 left the total time for 100 participants at 1.7~2.3 seconds |
| Send frequently used queries as named prepared statements so each connection plans them only once | Reuse cells with `reuseIdentifier` | Planning time went from 0.8~1.5ms to below 0.01ms |
| Share cached query results across signed-out visitors for 30 minutes and prebuild the visitor landing page | Image cache (`NSCache`) | 0 DB statements for the visitor landing page |
| Prefetch only the next mission button | `prefetchDataSource` | — |

### 4.7 Backup and restore

| Task | Procedure |
| --- | --- |
| Back up the DB | `vercel env run -e production -- python3 scripts/backup-database.py <파일>`. Use `pg_dump` from the same major version as the server. Immediately restore the backup to a disposable PostgreSQL instance and compare rows, constraints, indexes, and functions. |
| Back up photos | `copy-evidence.mjs save` checks the hashes of originals and previews for submitted photos and on-site verification photos, and copies only missing files. |
| Restore to a new DB | Restore → baseline (only for old backups without Drizzle records) → create the runtime role → apply runtime permissions → verify the version, records, and permissions with `--check` |
| Retention | Delete backup files within 30 days. Check `removed_at` first to prevent a restore from an old backup from bringing back photos that participants deleted. |

Restoring the 12-06 production backup (559,672 bytes) stopped at `unrecognized parameter "pg_attver"`. PostgreSQL 18.7 stores an internal version value for each column. This Mac's 18.3 `pg_dump` wrote that value into the dump, and the restore server rejected it (433 columns). The failure came from a minor version mismatch between the server and the tool, independent of Neon. The backup command now extracts the schema as SQL during restoration, removes only that value, and loads the schema (#271). There is no record of restoring the production backup again with the fixed command. [Column version](../../INFRASTRUCTURE-MIGRATION-CANON.en.md#column-versions-pg_attver)

### 4.8 Data size projections

On 12-06, 1,000 participants completed 8,000 missions locally through the actual API, and we measured the size of each table. Each participant uses about 1,170 bytes, and each mission uses about 3,540 bytes (11 tables). With 1,000 participants each completing one 8-stop course, the DB uses 30MB. With 10,000 participants completing 40 stops each, it uses about 1.4GB, above Neon's 1GB free limit. The measurements exclude photo bytes stored in Blob. [DB size projections](../../INFRASTRUCTURE-MIGRATION-CANON.en.md#projected-db-size)

### 4.9 Hosting cost review

On 12-07, we combined read-only measurements of production usage with pricing research (server #476). [Hosting cost technical review](../HOSTING-COST-REVIEW-20261207.en.md)

| Monthly participants | Current (Vercel and Neon) | Move only static web and 3D assets to Cloudflare | Move the entire web app to Cloudflare |
| --- | --- | --- | --- |
| 30,000 | $218 | $138 | $52 |
| 300,000 | $1,329 | $1,129 | $351 |

- The 3D maps bring static requests to about 300 per participant per month. Moving just the static web and 3D assets drops Vercel CDN charges by one tier.
- Server requests average 136ms of CPU time, above the Cloudflare Workers free limit (10ms). One login password check (scrypt) uses 83ms of CPU time.
- The migration requires changes to the sharp photo processing library (it does not run on Workers), 2 places that fetch external addresses and pin connections to the verified IPs, the Node runtime proxy, `after()` and `unstable_cache`, Vercel Blob, and hourly jobs.
- The demo continues to use Vercel and Neon. Neon's free plan stops serving until the next month after 400 compute hours in a month, so we need to choose a plan before public launch (Launch costs about $19 to run the smallest DB for a full month).

### 4.10 Server troubleshooting

This section covers server-side causes and measurements. See the [troubleshooting chapter](troubleshooting.en.md) for the table covering all areas.

| Symptom | Cause | Fix | Before → After |
| --- | --- | --- | --- |
| About 240 log lines per dropped connection and an unhandled Node exception | The DB closed an idle connection, but the pool had no error handler. The logs included an object containing the DB address and account name. | Log only the error code on one line | All 6 requests succeeded after 4 connections were dropped |
| 503 immediately after an idle connection drops | The pool picked a dropped connection and sent it a query | Retry the single query sent over the dropped connection on a fresh connection | 251 failures out of 400 → 0 |
| Projected to exhaust Neon's free limit in 17 days | Every visit to the landing page by a visitor or search crawler queried the DB. One visit every 5 minutes was enough to keep Neon active. | Share visitor query results for 30 minutes and prebuild the visitor landing page | 3 course URLs → one query on the first visit |
| Public `/api/health` endpoint wakes the DB every time | The health check queried the DB on every request | Reuse the result for 60 seconds per process | 1 DB check across 60 calls |
| Slow photo auto-approval query | Missing index (disposable DB with 5,000 participants and 90,000 photos) | Migration 025 | 80ms → 8ms, production review list 7.6ms → under 0.4ms |
| Participant landing page is the slowest | Planning (0.8~1.5ms) took longer than query execution (0.1~1.3ms) | Use named statements. List selected columns explicitly instead of using `*` (adding a column causes the prepared statement to be rejected). | Planning under 0.01ms |
| Overlapping requests allow invalid approvals | Deleting an earlier photo or toggling location consent off and back on bypassed the travel-time check. An account could also be deleted during photo submission. | Change the lock order and conditions inside the function | All 5 photos implying instant travel were auto-approved → all but the first were held for review. Photos left behind for deleted accounts → 0 out of 120 attempts. |
| Production function environment contains the DB owner connection URL | The Neon integration put the owner URL in readable variables | The server startup hook removes `LQ_NEON_*` from the process environment before requests arrive. The build check assigns synthetic values to 13 server secrets and finds 0 occurrences across 299 browser files. | — |
| Chat engine returns 400 | Key not tied to the workspace | Item 9 in section 3.7 | 28 questions passed |
| Production backup restore fails | `pg_attver` | Section 4.7 | Disposable DB test passed |
| 4 development dependency vulnerabilities | esbuild 0.18.20 pulled in by drizzle-kit | Pin esbuild to 0.25.12 with `overrides` | `npm audit` found 0 vulnerabilities |

### 4.11 Does the web app use a simplified FSD structure?

Yes, it uses simplified FSD. FSD (Feature-Sliced Design) organizes frontend code into layers and slices and restricts imports to lower layers. LocationQuest uses four of the standard layers, omitting `pages` and `widgets`. [Web architecture canonical spec](../../WEB-ARCHITECTURE-CANON.en.md#lightweight-fsd-and-dependencies)

| Layer | Responsibilities | File count at the reference commit |
| --- | --- | --- |
| `src/app` | Next.js pages, layouts, Route Handlers, and MCP routes. Accepts authenticated requests, assembles screens, and produces HTTP responses. | 159 |
| `src/features/<행동>` | One user action, such as starting a mission, submitting a photo, or reviewing a photo. Contains `ui/` (browser), `server/` (server processing), `index.ts` (public UI entry point), and `web.server.ts` (Next.js server entry point). | 150, 24 features |
| `src/entities/<도메인>` | Domain types, state rules, and repositories (SQL). `account`, `evidence`, `program`, and `quest`. | 60, 4 domains |
| `src/shared` | Domain-independent code for buttons, links, sounds, DB connection pooling and transactions, session reads, photo storage, request limits, and HTTP responses. | 50 |

We counted files with `git ls-files src/<계층>` (including CSS and JSON). The check below reads 408 TypeScript and JS modules.

In UIKit terms, `app` corresponds to view controllers and routing that assemble screens, `features` to feature modules that contain both screens and services, `entities` to the model and repository layers, and `shared` to common UI components and networking and DB clients.

| Rule | Details |
| --- | --- |
| Dependency direction | Imports can only go down the chain `app → features → entities → shared`. The check rejects upward imports. |
| No direct imports between features | A feature cannot import another feature directly or through an intermediary file. The same rule applies between `entities` in the same layer. When a screen needs several features, such as photo submission and review, `app` assembles them. |
| No circular dependencies | The check rejects cycles in the import graph. |
| Public entry points | Use distinct names for entry points for read code, UI, and server code. Keep server repositories and browser hooks out of the same general-purpose `index.ts` exports. Put `import 'server-only'` on the first line of `web.server.ts` and Next.js-only server modules. |
| Block client access to the DB | The check rejects any dependency path from a `'use client'` file to a `server/` folder, `*.server.ts`, `pg`, `server-only`, `next/headers`, or a `node:` module. |

**Why we omit the `pages` and `widgets` layers.** The Next.js App Router already assembles the screen for each URL in `src/app`. A separate page layer would duplicate that work. `app` also handles the composition of widgets that combine multiple features.

**References.** We drew on two of the user's other projects. The SaaS web app (Sass) provided the four layers and explicit public entry points. Candidate provided the App Router, server-side repositories, and the rule that blocks client access to the DB.

**Checks.** `npm run check:fsd` ([layer check](../../../verification/check-fsd.mjs)) reads static and dynamic imports and re-exports in the TypeScript source and checks the five rules above. At the 2026-12-09 reference commit, it reported `FSD: 408 modules and 69 client entry points passed.` The deployment queue has skipped this check since deployment checks were disabled on the night of 12-06 (section 3.6). See section 7.2 for the layer dependency diagram.

---

## 5. Minimum server and operations baselines

All values are in the server table in the [minimum baselines chapter](baselines.en.md). This section explains how the server baseline values were chosen.

| Baseline | Rationale |
| --- | --- |
| Allow 1,000 participants on one network to join in succession without blocking them | User requirement in PRD LQ-07. Many phones share one carrier IP address, so a per-network limit must allow them to join. The test in Section 4.6 recorded 0 non-2xx responses |
| 4 web DB connections per server process | The Next.js build included the connection module in several bundles, creating multiple pools. The pools were consolidated into one process-wide pool. Going from 8 → 4 left the total time for 100 participants unchanged, while at 12 the CPU saturated first (Section 4.6). The Neon pool accepts up to 10,000 clients, so adding instances stays within the limit |
| Apply separate per-account and per-network request limits | Account-based actions (accepting, taking photos, and using AI tools) count against the account limit so participants on the same network do not block each other. Only actions without an account (joining and signing in) count against the network limit. The 1,000-participant test exceeded the `password` limit of 1,000, so the limit rose to 5,000 and a new limit of 20 per nickname was added ([background](../INFRA-RECORD-20261207.en.md#rate-limit-changes-for-users-on-the-same-network-coordinator-request-on-2026-12-06)) |
| Store operator accounts in a separate table from participant accounts | Prevents participant sessions and MCP tokens from granting operator privileges. Each request checks the current role in the DB |
| The server rejects AI connections from anonymous accounts (`403 SIGNUP_REQUIRED`) | Users cannot reopen an anonymous account once they leave that browser, so the AI app ends up tied to an empty record. The UI already blocked these connections, and the server now blocks them too (#480) |
| Remove the DB owner connection URL from the function environment | The Neon integration adds the owner URL to the production environment variables. A server startup hook removes it before any requests arrive to prevent a server-side code execution vulnerability from exposing owner privileges |
| Store only distance and accuracy, and delete them 30 days after the verdict | The verdict and any review require only the distance to the photo location and the margin of error. The system does not store names, phone numbers, email addresses, dates of birth, or coordinates ([stored fields](../../PRIVACY-CANON.en.md#stored-data)) |
| Delete backup files within 30 days | Keeps photos and information that participants deleted from persisting in old backups (Section 4.7) |

---

## 6. Items still to verify

| Item to verify | Owner | When to verify |
| --- | --- | --- |
| Production load including Vercel function CPU usage and round-trip time to Neon | server | In the test project after production resumes |
| Restore a production backup again using the corrected backup command | Coordination session | During the next production backup |
| MCP connection using a real ChatGPT account | Coordination session (Codex) | After the user decides on the ChatGPT account test |
| Web chat and AI app tests on Galaxy | Coordination session (Codex) | When the Galaxy test runs again |
| Compute size for the production DB `locationquest-db` | server | When selecting the Neon plan |
| The three `engineering-*` skills in the agent definitions | Coordination session | When revising the definitions (the skills are currently missing) |

---

## 7. Diagrams

### 7.1 Agent workflow diagram

Columns run from left (instructions) to right (production deployment), and rows run from top to bottom. Nodes of type `문제` (Issue) mark points where work actually stopped, and their outgoing edges show how each issue was fixed. The values match those in this chapter.

| id | Name | Type | Column | Row | Observed |
| --- | --- | --- | --- | --- | --- |
| codexera | Codex-only phase | Source | 0 | 0 | 77 commits |
| user | User instructions | Source | 0 | 1.5 | 12-05 three parallel sessions |
| coord | Coordination session | Process | 0 | 3 | Opus 5.5 |
| server | server owner | Process | 1 | 0 | PR 69 |
| product | product owner | Process | 1 | 1 | PR 75 |
| graphics | graphics owner | Process | 1 | 2 | PR 46 |
| cms | cms owner | Process | 1 | 3 | PR 27+3 |
| codex | Codex diagnostics | Process | 1 | 4.5 | 12-07 7 runs |
| npmci | Missing npm ci | Issue | 2 | 0.5 | 4 cases of missing vite |
| wt | Working directory | Process | 2 | 1.5 | feat/role-N |
| pin | Pin commit | Process | 2 | 2.5 | Pinned in 2~3 seconds |
| shipwt | Temporary ship directory | Process | 2 | 3.5 | Copied 540MB in 5.5 seconds |
| device | Physical device check | Check | 2 | 4.5 | iPhone and Galaxy |
| lockold | Polling lock | Issue | 3 | 0.5 | Order reversed at 21:01 |
| queue | ship queue | Check | 3 | 1.5 | One at a time |
| defects | Defects found in diagnostics | Issue | 3 | 4.5 | 10 across rounds 1 and 2 |
| develop | Merge into develop | Result | 4 | 1.5 | 220 PRs from assigned owners |
| migrate | Apply production DB migration | Process | 4 | 3 | Apply after a test run |
| main | Release on main | Result | 5 | 2 | Release PR pair |
| vercel | Production deployment | Result | 5 | 3.5 | Invocation to deployment in 1 minute 43 seconds |

| from | to | Label | Supporting data |
| --- | --- | --- | --- |
| codexera | coord | 12-04 handoff | 12-04 12:42 handoff record |
| user | coord | Instructions for parallel work | Original 12-05 instructions |
| coord | server | Assign work | Port 43910 |
| coord | product | Assign work | Port 43920 |
| coord | graphics | Assign work | Port 43930 |
| coord | cms | Assign work | Port 43940 |
| coord | codex | Instructions and status file | One STATUS line |
| server | wt | Own directory only | File ownership table |
| product | wt | Own directory only | File ownership table |
| graphics | wt | Own directory only | File ownership table |
| cms | wt | Own directory only | File ownership table |
| npmci | wt | Run npm ci first | 12-07 hygiene instructions |
| wt | pin | Invoke ship.sh | Invocation to pin in 2~3 seconds |
| pin | shipwt | Pinned commit only | ship/role-PID branch |
| shipwt | queue | Acquire lock | Wait time 0 seconds~6 minutes 11 seconds |
| lockold | queue | In invocation order | #233 |
| queue | develop | Merge PRs | 220 PRs from assigned owners |
| develop | migrate | New migration | HELD if the owner variable is missing |
| develop | main | No DB changes | Same tree on develop and main |
| migrate | main | Migration applied | Halt main release if migration fails |
| main | vercel | vercel deploy | Verify READY |
| codex | device | Mirroring and adb control | iPhone MCP, Section 4.4 |
| device | defects | Record defects | 1 high, 4 medium, 5 low |
| defects | develop | Owners fix defects | #367, #375, #377 |

### 7.2 Web layer dependency diagram

Columns run from left (higher layer) to right (lower layer), and edges show the direction of imports. `문제` (Issue) nodes represent imports that layer checks reject, and their outgoing edges point to the checks that block them.

| id | Name | Type | Column | Row | Observed |
| --- | --- | --- | --- | --- | --- |
| page | app pages and layouts | Process | 0 | 0 | 159 app files |
| route | app Route Handler | Process | 0 | 1.5 | src/app/api |
| mcpp | app MCP routes | Process | 0 | 3 | /mcp and /mcp/operator |
| fui | Feature UI | Process | 1 | 0 | 69 uses of use client |
| fidx | Feature public entry points | Process | 1 | 1 | index and web.server |
| fsrv | Feature server code | Process | 1 | 2.5 | 24 features, 150 files |
| econ | Domain contracts | Process | 2 | 0.5 | contract.ts |
| esrv | Domain repositories | Process | 2 | 2 | 4 domains, 60 files |
| sui | shared UI | Source | 3 | 0 | Buttons, links, and sounds |
| shttp | shared HTTP | Source | 3 | 1 | private, no-store |
| ssrv | shared server code | Source | 3 | 2.5 | 4 connections in the pool |
| cross | Cross-feature imports | Issue | 4 | 0 | Different slices in the same layer |
| cdb | Client access to the DB | Issue | 4 | 1 | server, pg, and node: |
| db | PostgreSQL functions | Result | 4 | 2.5 | 80 functions for the web role |
| cyc | Circular dependencies | Issue | 4 | 4 | Import cycles |
| check | check:fsd | Check | 5 | 2 | 408 modules passed |

| from | to | Label | Supporting data |
| --- | --- | --- | --- |
| page | fui | Compose screens | Browser events only |
| page | fidx | Public entry points only | Web architecture canonical spec |
| route | fidx | web.server.ts | server-only on the first line |
| mcpp | fsrv | Same server functions | Shared by the game, AI, and chat |
| fidx | fsrv | Server-side processing | Within the feature |
| fui | econ | Types only | Public DTOs |
| fui | sui | Shared UI | Buttons and links |
| fsrv | esrv | Domain repositories | SQL and locks |
| fsrv | shttp | Error responses | Defined reasons only |
| esrv | ssrv | Transactions | Process-wide pool |
| ssrv | db | lq_web role | Function execution only |
| cross | check | Reject | Imports from other slices |
| cdb | check | Reject | 69 client locations checked |
| cyc | check | Reject | 0 cycles |
