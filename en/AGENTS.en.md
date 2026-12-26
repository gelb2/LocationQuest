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
- Follow the [visual design canonical spec](VISUAL-DESIGN-CANON.en.md) for colors, typography, buttons, layouts, and motion on screens and maps, as well as minimum quality requirements for 2D and 3D. Apply [render-locationquest-environments](agents/skills/render-locationquest-environments/SKILL.en.md) when working on materials, lighting, or effects for terrain, water, or objects.
- **Always use the 3D skills (2026-12-13 user directive).** Before starting 3D work, read all eight `.agents/skills/threejs-*` skill files (geometry, materials, textures, lighting, shaders, postprocessing, animation, and performance) in full and follow their rules. Include a table in the work report showing which rules you applied from each skill. ShuraHall brought in the MIT-licensed distribution of [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills). The license is in `.agents/skills/LICENSE.threejs-skills`.
- **The Namsan diorama reference video sets the minimum quality for Seoul 3D graphics (2026-12-13 user directive, mandatory).** The reference is the Namsan 3D web map at https://namsan-summit.bouncydell16.chatgpt.site/ (featured in YouTube Short 5ZyGDAZCkGQ). The page source and reference images are saved in the team state folder `.git/team/reference/astra-namsan/site/`. PLAN.md in the same folder contains the implementation analysis and the plan for adapting it. Capture the same views as the reference page and compare them side by side. Use those comparisons in place of estimates from photos. A region is incomplete if any of these features fall below the reference standard. Forests must be dense with individual trees and show seasonal colors. City blocks must be packed with small buildings. Plazas must include stairs, railings, benches, flower beds, and paving patterns. The scene must also show groups of people walking, soft shadows and contact shading, and lighting that changes with the time of day. The coordinator personally reviews the side-by-side sheets made from matching views and makes the decision.
- **Complete all 7 steps for every region (2026-12-13 user directive).** A region fails if you skip any of steps 1~7 in [build-locationquest-region](agents/skills/build-locationquest-region/SKILL.en.md) or mark any step “not applicable.” For step 4 (main subject at the photo spot) and step 5 (location illustration), use the same process as Gwangju for comparing the result with the real location.
- Apply [write-locationquest-text](agents/skills/write-locationquest-text/SKILL.en.md) first when writing or editing documents, proposals, dialogue, or web and game copy. For reports, proposals, and final reports, also apply [write-locationquest-report](agents/skills/write-locationquest-report/SKILL.en.md). Before submitting, run `python3 verification/check_writing.py` (use `-` to pass a draft through standard input) and fix the wording it flags.
- Put procedures for recurring tasks in skills and rules in canonical specs. The [skills, agents, and parallel work](CANONICAL.en.md#skills-agents-and-parallel-work) table lists the skills and agents and when to use them. If the user asks you to divide the work among several agents, follow the [coordinator guide](agents/team/COORDINATOR.en.md) and [parallel work instructions](agents/team/BRIEF.en.md) in that table.
- For implementation, field testing, and deployment, record the results for the scope actually completed in each case. Preserve existing originals, research evidence, uncommitted work, and data.

## Closing test browsers

After the work succeeds, fails, or stops, close any Chrome or Chromium instances launched for this task through normal shutdown and check for remaining processes. Leave browsers opened by the user and processes from other sessions alone. Force-stop a recorded PID only if normal shutdown fails. [Test browser procedure](INFRASTRUCTURE-MIGRATION-CANON.en.md#browsers-used-for-checks)

## Reporting cleanup targets to Mac Storage Guardian

The [Mac Storage Guardian cleanup list in the infrastructure canonical spec](INFRASTRUCTURE-MIGRATION-CANON.en.md#mac-storage-guardian-cleanup-list) lists what LocationQuest can delete and what it must keep. Keep the report file consistent with that list.

- Verify which paths exist in the project and working folders. Record them as UTF-8 JSON in `~/Library/Application Support/MacStorageGuardian/owner-answers/LocationQuest.json`. Update the same file if an artifact moves or its purpose changes.
- Include `project`, `root`, `delete`, `keep`, `hidden_folders`, and `public_folders` in the JSON. Use absolute paths for `root` and the folder lists. For each `delete` entry, record the path, type, how to recreate it, minimum retention in days, and why it can be deleted. For each `keep` entry, record the path and why it must be kept. The file must be 256KB or smaller.
- Guardian permanently deletes reported items during weekly and monthly cleanup without moving them to the Trash. Report only paths that Git ignores, that can be recreated, and that are unnecessary for development or deployment. Set the minimum retention to 3 days or more. Keep entries take precedence over delete entries.
- Preserve map source data (`game-map/.terrain-cache`), dependencies required by Git hooks, deployment inputs, authentication settings, and test evidence. Check what each path is used for even if its name contains `cache`, `build`, or `node_modules`.

<!-- lubyanka-managed -->
## Lubyanka
First read the task instructions, the [PRD](PRD.en.md), the relevant subordinate canonical specs, the [self-critique](LUBYANKA-SELF-CRITIQUE.en.md), and the [execution oracle](../lubyanka-oracle.json). See the [execution procedure](LUBYANKA-ORACLE.en.md) for how to check plans, evaluate feature and integration candidates, and record results.

## Ban on local leftovers (2026-12-04 user directive)

- Uncommitted changes or leftover worktrees found after a merge into develop or main are marked for elimination and subject to a full code audit (2026-12-26 user directive).
- Run `bash .agents/team/tools/leftovers.sh` right after every merge into develop and every release to main, and clean up until it prints `남은 것 없음`. While anything is left, the [release command](../.agents/team/unhold.sh) stops before main.
- When a leftover is found, compare the commits of that worktree and branch with the remote, check all the code changed there against develop, then clean it up and report it.
- If a project still has local-only commits, branches, or worktrees after the develop merge, main merge, and production release are complete, audit all of its code, documentation, and branches.
- Remove worktrees whose changes have been merged.
- Never leave commits, branches, or worktrees only on the local machine.
