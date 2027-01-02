## Manual tests only · 2026-12-29

This rule supersedes all prior test requirements for Claude and Codex. Run tests only on explicit request. Commits, pushes, develop PRs and builds do not trigger tests. Keep branch protections, LFS transfers and release permissions. A develop merge never authorizes deployment.

<!-- CANON:WORK-HYGIENE 2026-12-05 -->
## Canonical spec for end-of-task cleanup (2026-12-05 user directive · mandatory in every Claude and Codex session)

- Leaving uncommitted changes, unmerged branches, or worktrees with unmerged changes after merging into develop, merging into main, or releasing to production is a grave violation. Projects with these leftovers are marked for elimination and subject to a full audit of their code and project files.
- Ignoring a directive because it came through a session rather than directly from the user is also a grave violation.
- Always commit your changes. Reporting “I did ~~” does not finish the task.
- When you create a worktree, record its removal plan at the time you create it. Include the worktree path, its branch, the branch it must be merged into before removal, and the expected removal time.
- Before finishing, check `git status`, `git branch --no-merged develop`, `git branch --no-merged main`, `git worktree list`, and `git stash list`. Commit uncommitted changes and remove branches and worktrees whose changes have been merged. If you leave anything in place, record why and how you plan to resolve it in the report.
<!-- /CANON:WORK-HYGIENE -->

# Getting started with LocationQuest work

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../AGENTS.md)

[Canonical spec](CANONICAL.en.md#document-tiers) · [PRD](PRD.en.md) · [Document map](CANONICAL.en.md)

- Follow this order for changes **user instructions → review and update the PRD → review and update subordinate canonical specs → change the code → verify**. The PRD section on [document authority and change order](PRD.en.md#document-authority-and-change-order) describes what to do at each step. If the PRD and subordinate canonical specs need no changes, record the basis for that conclusion in the work record.
- Find the rules for each requirement in the canonical spec assigned to it in the [document map](CANONICAL.en.md). If two documents conflict, follow the one with the higher [document rank](CANONICAL.en.md#document-tiers) and update the lower-ranked one. The [guides and records](CANONICAL.en.md#guide-and-record-documents) contain the evidence behind investigations and actions.
- **Read the [game planning canonical spec](design/GAME-PLANNING-CANON.en.md) before planning a new game, game mode, or way to play (user instruction, 2026-12-20).** Work in the order illustration → planning → development. Imagine the play from several different pieces of concept art, choose a draft, check it with a prototype if needed, work out the outline of an MVP in which one full round runs, and then start main development.
- Follow the [branch management canonical spec](BRANCH-MANAGEMENT.en.md) for branch creation, integration, and releases. Follow the [local runtime environment ADR](ADR-001-MACOS-NATIVE.en.md) for local development, verification, and the Lubyanka runtime environment. Follow the [LLM key management canonical spec](LLM-SECRET-CANON.en.md) for LLM keys and authentication tokens.
- **Update the 2D and 3D maps together.** When a building is added, remodeled, or removed, update both views in the same change. The same rule covers landmarks, materials, roads, terrain, trees, and street furniture. Share the source data and regenerate the affected pixel art, road layers, and distant views. Check the same coordinates in both maps, including cleared sites. Merge once both views reflect the change. [User directive, December 29, 2026](../AGENTS.md)
- Follow the [visual design canonical spec](VISUAL-DESIGN-CANON.en.md) for colors, typography, buttons, layouts, and motion on screens and maps, as well as minimum quality requirements for 2D and 3D. Apply [render-locationquest-environments](agents/skills/render-locationquest-environments/SKILL.en.md) when working on materials, lighting, or effects for terrain, water, or objects.
- **Always use the 3D skills (2026-12-13 user directive).** Before starting 3D work, read all eight `.agents/skills/threejs-*` skill files (geometry, materials, textures, lighting, shaders, postprocessing, animation, and performance) in full and follow their rules. Include a table in the work report showing which rules you applied from each skill. ShuraHall brought in the MIT-licensed distribution of [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills). The license is in `.agents/skills/LICENSE.threejs-skills`.
- **The Namsan diorama reference video sets the minimum quality for Seoul 3D graphics (2026-12-13 user directive, mandatory).** The reference is the Namsan 3D web map at https://namsan-summit.bouncydell16.chatgpt.site/ (featured in YouTube Short 5ZyGDAZCkGQ). The page source and reference images are saved in the team state folder `.git/team/reference/astra-namsan/site/`. PLAN.md in the same folder contains the implementation analysis and the plan for adapting it. Capture the same views as the reference page and compare them side by side. Use those comparisons in place of estimates from photos. A region is incomplete if any of these features fall below the reference standard. Forests must be dense with individual trees and show seasonal colors. City blocks must be packed with small buildings. Plazas must include stairs, railings, benches, flower beds, and paving patterns. The scene must also show soft shadows and contact shading, and lighting that changes with the time of day (walking crowds were removed from the standard by a 2027-01-02 user decision). The coordinator personally reviews the side-by-side sheets made from matching views and makes the decision.
- **Complete all 7 steps for every region (2026-12-13 user directive).** A region fails if you skip any of steps 1~7 in [build-locationquest-region](agents/skills/build-locationquest-region/SKILL.en.md) or mark any step “not applicable.” For step 4 (main subject at the photo spot) and step 5 (location illustration), use the same process as Gwangju for comparing the result with the real location.
- **Read and apply [write-locationquest-text](agents/skills/write-locationquest-text/SKILL.en.md) before every task involving wording or style.** This includes drafting, editing, translating, UI strings in code, reports, proposals, presentations, replies, and agent updates. [write-project-text](../.agents/skills/write-project-text/SKILL.md) points to the same rules. For reports, proposals, and final reports, also apply the [report format](agents/skills/write-locationquest-report/SKILL.en.md). [Documentation checks](verification/README.en.md#documentation-changes)
- Put procedures for recurring tasks in skills and rules in canonical specs. The [skills, agents, and parallel work](CANONICAL.en.md#skills-agents-and-parallel-work) table lists the skills and agents and when to use them. If the user asks you to divide the work among several agents, follow the [coordinator guide](agents/team/COORDINATOR.en.md) and [parallel work instructions](agents/team/BRIEF.en.md) in that table.
- For implementation, field testing, and deployment, record the results for the scope actually completed in each case. Preserve existing originals, research evidence, uncommitted work, and data.

## Manage instructions, skills, agents, and hooks in this repository (2026-12-26 user directive)

- User directive: "앞으로 전역에 지침, 스킬, 에이전트, 훅 등 그 어떤 것도 작성이나 추가하지 마라. 각 레포에서 관리해 그냥" (Do not write or add anything globally from now on: no instructions, skills, agents, or hooks. Just manage them in each repo.)
- LocationQuest's instructions live in this document and the canonical specs in the [document map](CANONICAL.en.md). Skills live in `.agents/skills/`, and agents live in `.claude/agents/`.
- The ban on safety theater and blame avoidance (2026-12-13 user directive) is in the [writing skill](agents/skills/write-locationquest-text/SKILL.en.md). It applies to all work, not only writing.

## Carrying out directives (written by a session on 2026-12-26, approved by the user)

- Do not shrink a user directive, add exceptions, or replace it with another method. If you run into a problem such as memory or time, first look for a way to solve it within the directive. If that fails, say which directive cannot be met and why before changing anything, and continue the rest of the work.
- When recording a user directive in a document, copy the user's words and the date exactly. Mark anything a session decided as "세션 판단" (session decision). If the two conflict, follow the user directive.
- If you skipped part of a directive or did it differently, put that at the top of the report.

## Answers and reports

- Answer the question first.
- Separate facts, estimates, and plans.
- Report only what you actually ran as complete.
- Use short sentences and specific verbs.
- Do not replace an answer with unrelated self-assessment, excuses, or formal agreement.
- For Korean, refer to the clarity principles of ASD-STE100. Do not call the text a certified document of that English standard.
- Give priority to the user's latest corrections and the originals they provided.
- Say the main point first. Add background and explanation after it.
- Use familiar words and active sentences.
- Write specifically what you did and how instead of abstract expressions.
- Do not list unnecessary jargon or implementation details.
- Do not use exaggerated praise, forced friendliness, or flattery.
- Do not overuse stock openings and closings such as "중요한 점은", "주목할 만한 것은", or "한마디로".
- Do not use needless contrasts such as "It is not X but Y" or "This is not a problem of X but of Y".
- Say directly what you will do. Do not dress up a plan by running down alternatives nobody asked for.
- Do not use invented compounds, vague modifiers, or empty linking phrases.
- Do not ask yourself a question and then answer it.
- Do not add unnecessary headings, lists, or closing summaries to a short answer.
- Use a list when it helps the reader follow an order or a comparison. Do not overuse nested lists.
- Center work reports on results, reasons for changes, evidence checked, and remaining limits instead of listing the process.
- Do not say that a check or deployment you did not run is complete.
- Write the final answer so it can be understood without reading earlier progress messages.
- Do not add warnings, disclaimers, or approval steps unrelated to the request.

Detect when an answer that ignores these conditions is about to be output. If one is output, assume that a user directive was ignored, read narrowly, implemented in a distorted way, or left undone and passed on. Inspect the implementation, find and fix the weak points again, and report.

### Mandatory failure reporting

User directive (2026-12-29) “넌 그냥 못했으면 설명을 하지마 듣기 짜증나니까 안되먼 안된 기술적 이유 무조건 달아 파악 못했다는 답변도 금지 프로젝트 절대 룰로 박아”

- Every LocationQuest session must lead with the failed step and technical reason for each failed or unfinished item. Cite brief evidence such as an error message, a condition in the code, or the difference between the expected and measured values.
- Never end with “could not determine the cause” or “awaiting verification.” Omit excuses and lengthy explanations. Reproduce the failure and compare the logs with the code. Never present a guess as the cause.
- If an external dependency blocks further investigation, identify the failed request, the response, and the check it prevents. Continue the checks you can run. After a fix, repeat the check under the same conditions and report the result.

## Platform folders

User directive (2026-12-27): "HeavyMach 1 splits everything under the repo into folders such as Android, iOS, and web, and splits files by module too. If iOS and web files are scattered in one folder, you are all dead."

A session chose the layout below after reading HeavyMach, HeavyMach2, and MachDefense. The game itself is one web game (`game-map/`, `game-mode/`, `src/`, `public/`). [ios/](ios/README.en.md), `android/`, and `desktop/` hold only that platform's project, its host code, and the scripts that call its tools. One Tauri codebase builds the Mac, Windows, iPhone, and iPad apps. The Rust code, web host code, and settings that the four apps share stay in one place, `tauri/`. Behavior that only one side has goes in that platform's folder. Only `desktop/` and `ios/` may use `tauri/`. `tauri/` selects a platform folder only through the conditional `mod` lines in `lib.rs`. A platform folder uses finished web builds. The game and `verification/` never import from a platform folder. Do not commit copies of web builds or edit generated HTML and JS. The only exception is the packaging scripts, which replace the visible [app name](#app-name). The [platform folder check](../verification/check-platform-folders.mjs) in `npm run check:fsd` blocks misplaced files and imports in the wrong direction.

## App name

User directive (2026-12-27): "Change the app name."

The repository, its folders, and internal code names stay LocationQuest. The service opened at the web address is also still called LocationQuest. Stores and apps use the names below.

| Place | Value |
| --- | --- |
| Stores, window title, name shown inside the app, Android app name | ARGOS: Seoul Breach |
| Desktop app file and executable | ARGOS Seoul Breach |
| iPhone and iPad release home screen | Seoul Atlas, Seoul Breach |
| iPhone and iPad development home screen | Seoul Atlas Dev, Seoul Breach Dev |
| Bundle ID of desktop and the Seoul Breach release, and Android package | `studio.sass.argos.seoulbreach` |
| iPhone and iPad test app | SB 치트, `studio.sass.argos.seoulbreach.validation` |

Session decision (2027-01-03). Mac, Windows, and Android are also built as two apps, Atlas and Breach. Breach keeps the names and ID in the table above.

| Place (session decision) | Value |
| --- | --- |
| Atlas app file, executable, and window title on Mac and Windows; Android Atlas app name | Seoul Atlas |
| Atlas release ID on Mac, Windows, and Android | `studio.sass.argos.seoulatlas` |
| Development builds on Mac, Windows, and Android | ` Dev` at the end of the name, `.dev` at the end of the ID |

A desktop build with no product named is the combined app. It has the same ID as the Breach release, so each replaces the other.

The desktop cheat and measurement builds add `.validation` to the end of the bundle ID, and the sandbox build adds `.sandbox` before it. The values are set only in [app-name.mjs](../scripts/app-name.mjs). The web and the apps share the game text, so write `LocationQuest` there. The packaging scripts replace it with the app name in the finished build. The [app name check](../verification/check-app-name.mjs) in `npm run check:fsd` fails if a value in a settings file differs or LocationQuest reappears in an app folder.

On iOS the Atlas release uses `studio.sass.argos.seoulatlas` and the Breach release uses `studio.sass.argos.seoulbreach`. Development builds add `.dev` to the end of each ID. The two apps are in one Xcode workspace, which bundles the Rust library and web files for the release and development configurations. The shared iOS host lives in the local Swift package [LQSharedHost](../ios/packages/LQSharedHost/Package.swift), which SB 치트 also uses. [Build and install](ios/README.en.md#seoul-atlas-and-seoul-breach)

## Frame rate work starts with a table (2026-12-27 user directive, absolute rule)

- **Absolute floor (user directive, 2026-12-28).** iPhone, iPad, and Galaxy: 40 frames per second. Mac and Windows: 60. If a phone or tablet falls below 40, discard the build, recheck the changed source, and implement it in a different way. Measure in the cheat build while using the top view, close view, camera turns, menus and buttons, and weapons. [Absolute frame rate floor](design/RENDERING-STRATEGY-CANON.en.md#absolute-frame-rate-floor)
- **Performance budget (user directive, 2026-12-28).** Each item has a limit in ms, draw calls, and triangles. New graphics fit in what is left of that item's budget, and a build over budget fails. Phone values come from Instruments on the iPhone Air and iPad Air simulators instead of physical devices, converted with device multipliers. [Performance budget and simulator rounds](design/RENDERING-STRATEGY-CANON.en.md#performance-budget-and-simulator-rounds)
- Do not write a single line of code meant to raise the frame rate before there is a table of what each item contributes. The order is **measure → get the ms of each item by regression → fix only the item at the top of the table → measure again**, repeated until the frame rate reaches 60. [Order of frame rate work](design/RENDERING-STRATEGY-CANON.en.md#order-of-frame-rate-work)
- Do not ask the user which item to fix. User directive (2026-12-27): "Don't hand work back to me. Analyze it yourselves with regression." Report only the table and the results.
- Antigravity (`agy`) decides what to fix, how to fix it, and the order of the checks (user directive, 2026-12-28). Sessions implement exactly that and read the values from Instruments recordings.
- **Every object has LOD, an impostor, off-screen culling, and occlusion culling (user directive, 2026-12-28).** If one is missing, the build fails. `frustumCulled` is only ever the literal `true`, with no exceptions. [Four conditions](design/RENDERING-STRATEGY-CANON.en.md#four-conditions-for-every-object)
- Undo any speedup that came from lowering resolution, textures, water rendering, or effects.
- This applies to every Claude and Codex session and every sub-agent. The commit hook blocks commits that break it. A commit made with `--no-verify` is blocked when it is pushed.

## Simulators and virtual devices (2026-12-05 user directive, based on Mac storage analysis)

- Reuse existing iOS simulators and Android virtual devices. Do not create a new device for each task.
- If you created a device for a task, delete only the device you created when the task ends, whether it succeeds, fails, or is canceled (`xcrun simctl delete <UDID>`, `avdmanager delete avd -n <name>`). First move test evidence and saved data that must be kept into the project.
- When testing ends, shut down the simulators and emulators you booted (`xcrun simctl shutdown <UDID>`).
- Do not delete or reset devices created by other sessions or projects, or devices the user uses.
- Evidence: on 2026-12-05, 35 iOS simulators took 99.2GB and 9 Android virtual devices took 48.0GB. One booted device takes 5~12GB, and macOS shows this space as system data.

## Build cleanup (2026-12-28 user directive)

- Keep only the newest working cheat, test, and release build for each platform, app identifier, and output format, counted across the main checkout and every worktree. An older build with the same sources as production is not kept as an extra. [Build cleanup](INFRASTRUCTURE-MIGRATION-CANON.en.md#build-cleanup)
- Right after any task that makes a build, every Claude and Codex session runs `npm run clean:builds` to see what would be deleted and kept. Delete with `npm run clean:builds -- --apply` once the new build has been seen running, right after a production release, and when closing out a task. If a check or the release command has already cleaned up, check its result.
- To keep one more build that is being compared now, write its path, the reason, and when to delete it in the [keep list](../scripts/clean-builds/README.md#하나를-더-남길-때).
- Whoever puts a build in a new place adds that place to the [table of places](../scripts/clean-builds/places.mjs). Places outside the table are not cleaned.

## Closing test browsers

Run map, game and exploration checks only on explicit request.

After the work succeeds, fails, or stops, close any Chrome or Chromium instances launched for this task through normal shutdown and check for remaining processes. Leave browsers opened by the user and processes from other sessions alone. Force-stop a recorded PID only if normal shutdown fails. [Test browser procedure](INFRASTRUCTURE-MIGRATION-CANON.en.md#browsers-used-for-checks)

## Closing out development and production deployments

Before merging, check `.git/team/lock` and any deployment in progress. Check both in the base repository and in the external clone used for the actual deployment. If there is a lock or a development or production deployment is running, do not merge into `develop` or `main`, even for documentation-only changes. Keep the prepared branch. After the deployment finishes and the lock is released, check again right before merging. For a production deployment, also check that its version tag exists on the remote.

Run the [deployment close-out procedure](INFRASTRUCTURE-MIGRATION-CANON.en.md#closing-out-development-and-production-deployments) after each development deployment and after each production deployment. First compare the deployed commit with the result of the run. Clean up your own test files and temporary copies after failures and cancellations too. Delete clean worktrees and work branches in the same task once they are merged and no longer in use. Preserve other workers' files, originals, and recovery data. Report the paths and sizes you deleted, and the paths you kept and why.

When you start a deployment or a test, record the absolute path, owner, base commit, and deletion time of every independent clone, external test folder, and deployment copy created outside the repository. Independent clones do not appear in the base repository's `git worktree list`. Check this list as well when testing ends and when you close out a development or production deployment. Follow the same procedure after failures and cancellations.

Stop the processes you started and confirm that no other process uses those paths. In each clone, compare the remote repository and merged commits, all local branches, linked worktrees, stashes, and uncommitted, untracked, and ignored files. Leave it alone if it is in use, belongs to someone else, or holds work that is not on the remote. Preserve originals, unique evidence, and recovery data, then delete only your own temporary copies and test files that can be recreated. For each path, record its size before deletion, whether anything remains after deletion, and why anything was kept.

## Reporting cleanup targets to Mac Storage Guardian

The [Mac Storage Guardian cleanup list in the infrastructure canonical spec](INFRASTRUCTURE-MIGRATION-CANON.en.md#mac-storage-guardian-cleanup-list) lists what LocationQuest can delete and what it must keep. Keep the report file consistent with that list.

- Verify which paths exist in the project and working folders. Record them as UTF-8 JSON in `~/Library/Application Support/MacStorageGuardian/owner-answers/LocationQuest.json`. Update the same file if an artifact moves or its purpose changes.
- Include `project`, `root`, `delete`, `keep`, `hidden_folders`, and `public_folders` in the JSON. Use absolute paths for `root` and the folder lists. For each `delete` entry, record the path, type, how to recreate it, minimum retention in days, and why it can be deleted. For each `keep` entry, record the path and why it must be kept. The file must be 256KB or smaller.
- Guardian permanently deletes reported items during weekly and monthly cleanup without moving them to the Trash. Report only paths that Git ignores, that can be recreated, and that are unnecessary for development or deployment. Set the minimum retention to 3 days or more. Keep entries take precedence over delete entries.
- Preserve map source data (`game-map/.terrain-cache`), dependencies required by Git hooks, deployment inputs, authentication settings, and test evidence. Check what each path is used for even if its name contains `cache`, `build`, or `node_modules`.

## Manual regression
Use the [current procedure](../verification/regression/README.md) only when requested.

## Ban on local leftovers (2026-12-04 user directive)

- Uncommitted changes or leftover worktrees found after a merge into develop or main are marked for elimination and subject to a full code audit (2026-12-26 user directive).
- Run `bash .agents/team/tools/leftovers.sh` right after every merge into develop and every release to main, and clean up until it prints `남은 것 없음`. The command also runs the [checks that link documents and code](CANONICAL.en.md#checking-links-between-documentation-and-code). While anything is left, the [release command](../.agents/team/unhold.sh) stops before main.
- When a leftover is found, compare the commits of that worktree and branch with the remote, check all the code changed there against develop, then clean it up and report it.
- If a project still has local-only commits, branches, or worktrees after the develop merge, main merge, and production release are complete, audit all of its code, documentation, and branches.
- Remove worktrees whose changes have been merged.
- Never leave commits, branches, or worktrees only on the local machine.
- Battle, destruction, and effect objects must come only from ReusePool.dequeue().
- Calling new, .clone(), or scene.add/remove directly at runtime is banned.
