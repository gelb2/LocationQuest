# Checks

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../verification/README.md)

> 2026-12-29 · Use the [manual regression procedure](../../verification/regression/README.md) only when requested. Do not install automatic test hooks.

[Guide](../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../PRD.en.md#verification-scope) · Canonical spec: [Checks by requirement](../../CANONICAL.md#prd-요구별-정본코드검사)

`npm run check:docs`, `check:fsd`, `check:names`, `check:map`, `check:web`, `check:leaks`, `check:photos`, `check:audit`, `workflow:db`, and `workflow:test` run the checks below. The other commands are in `scripts` in [package.json](../../package.json). Web integration checks use only a disposable PostgreSQL instance and loopback addresses.

## Test groups and the manual code check

| Command | Tests it runs |
| --- | --- |
| `npm test` | Game, cheat build, measurement tools, app entry points |
| `npm run test:server` | Cloudflare Worker, server modules, district Cloud Run script, map store |
| `npm run test:factory` | Map factory and unit factory |
| `npm run test:tools` | Desktop and Tauri, integrated measurement tools, ad prototype, test wiring check |
| `npm run test:all` | The four groups above, in order |

The [code check workflow](../../.github/workflows/checks.yml) runs the four groups plus `check:fsd`, `check:names`, `check:hotpaths`, and `check:docs` on GitHub's macOS runner. It runs only when started by hand: `gh workflow run checks.yml --ref <branch>`.

The [test wiring check](../../verification/wired-tests.test.mjs) fails when a test file is in no script. Two files are exempt.

- `game-mode/tools/unit-factory/tests/air.test.mjs`: 10 of 56 tests fail because the middle and far models exceed the triangle limits.
- `game-map/tools/factory/revive/restore/seoul-subjects.test.js`: restore material that imports a missing module.

The workflow's `npm test` job skips two failing tests: `호위전차의 부품이 적어 둔 모양과 같다` and `극단시험이 도는 동안 치트 단추를 치우고 끝나면 되돌린다`. Running `npm test` by hand reports both as failures.

## Documentation changes

Run `python3 verification/check_writing.py <file> ...` on the files you edited. Pipe draft reports to `python3 verification/check_writing.py -`. The checker lists common wording problems by line number. Read the paragraph and check figures, quotations, button names, and status against the source. Express actual limits in terms of conditions and actions. [GitHub documentation rules](../agents/skills/write-locationquest-text/SKILL.en.md#github-documentation)

`npm run check:docs` checks writing, links, and canonical references. The writing check scans Korean READMEs, guides, design and landmark specifications, map production and module documentation, research, and user-facing strings. In play-screen sources it also looks for known Korean, English, Japanese, and German wording for map and course credits, editorial metacopy, and disclaimers. Comments, test files, dedicated license files, and stored originals sit outside this play-screen check. The command checks its own examples on each run. [Writing rules for screens](../agents/skills/write-locationquest-text/SKILL.en.md#screens-and-quests)

Pass files outside the default list by name. When changing a heading, check links to the old section and match facts, commands, and results in Korean and English. For UI copy, check which screen and state display the wording, including accessible names and errors in all four languages. [Documentation and code links](../CANONICAL.en.md#checking-links-between-documentation-and-code)

## Manual pre-commit and pre-merge checks

Run the fast pre-commit static check manually with `npm run check:fast-commit` (`node verification/check-fast-commit.mjs`).

Run the combined pre-merge / pre-release measurement manually with `npm run check:finish` (`node verification/check-finish.mjs`). It runs `fast-commit`, `draw-scene`, `leaks`, and optional `sim-round`, printing a summary table and a `PASS` / `FAIL` verdict.

| Flag | Behavior |
| --- | --- |
| `--skip-fast` | Skips the `fast-commit` step. |
| `--skip-draw` | Skips the `draw-scene` step. |
| `--skip-leaks` | Skips the `leaks` step. |
| `--sim=<target> --build=<name>` | When both are provided, runs `node ios/scripts/round.mjs <target> --build=<name>` and reads CPU, GPU, FPS, draw-call, triangle, and physical memory fields (`memory`, `footprint`, `webMb`, `gpuMb`, `appMb`) from `floor-*.json`, `run.json`, and `sheet.md`. Otherwise marks `SKIP`. |
| `--fail-fast` | Skips remaining steps after the first failure. |
| `--dry-run` | Prints planned steps and skip reasons without executing commands. |
| `--json` | Prints a JSON object (`mode`, `pass`, `exitCode`, `totalMs`, `steps`) instead of a table. |

Exits `0` if all executed steps pass, `1` if any fails, or `2` on invalid arguments. [Performance budgets and simulator rounds](../design/RENDERING-STRATEGY-CANON.en.md#performance-budget-and-simulator-rounds)

| Group | Files | Reference documents |
| --- | --- | --- |
| Documentation and Git candidates | [document-authority.mjs](../../verification/document-authority.mjs) · [check-doc-links.mjs](../../verification/check-doc-links.mjs) · [doc-rank.mjs](../../verification/doc-rank.mjs) · [doc-links.test.mjs](../../verification/doc-links.test.mjs) · [check-map-doc-values.mjs](../../verification/check-map-doc-values.mjs) · [check_writing.py](../../verification/check_writing.py) · [writing-exceptions.tsv](../../verification/writing-exceptions.tsv) · [install-git-workflow.py](../../verification/install-git-workflow.py) · [test-git-workflow.py](../../verification/test-git-workflow.py) · [native-postgres.mjs](../../verification/native-postgres.mjs) · [check-native-postgres.test.mjs](../../verification/check-native-postgres.test.mjs) · [fixtures](../../verification/fixtures/) | [Checks for links between documentation and code](../CANONICAL.en.md#checking-links-between-documentation-and-code) · [Writing](../agents/skills/write-locationquest-text/SKILL.en.md) · [Branch management](../BRANCH-MANAGEMENT.en.md) |
| Task evaluation | [check-audit-goal.mjs](../../verification/check-audit-goal.mjs) · [audit-cases.tsv](../../verification/audit-cases.tsv) | Record: [Additional tasks](../AUDIT-EXPANSION.en.md) |
| Code boundaries | [check-fsd.mjs](../../verification/check-fsd.mjs) · [map-structure/check-names.mjs](../../verification/map-structure/check-names.mjs) · [check-app-name.mjs](../../verification/check-app-name.mjs) · [check-private-build.mjs](../../verification/check-private-build.mjs) | [Implementation checks](../WEB-ARCHITECTURE-CANON.en.md#implementation-checks) · [App name](../AGENTS.en.md#app-name) · [Response to key exposure](../LLM-SECRET-CANON.en.md#verification-and-exposure-response) |
| Database, load, and recovery | [check-postgres.py](../../verification/check-postgres.py) · [check_runtime_roles.py](../../verification/check_runtime_roles.py) · [check-quest-load.py](../../verification/check-quest-load.py) · [quest-load.mjs](../../verification/quest-load.mjs) · [measure-scale.py](../../verification/measure-scale.py) · [measure-event.mjs](../../verification/measure-event.mjs) · [measure-api-load.mjs](../../verification/measure-api-load.mjs) · [measure-db-growth.mjs](../../verification/measure-db-growth.mjs) · [measure-visitor-home.mjs](../../verification/measure-visitor-home.mjs) · [check_service_health.py](../../verification/check_service_health.py) · [check_migration_tool.py](../../verification/check_migration_tool.py) · [check_team_release.py](../../verification/check_team_release.py) · [check_team_artifacts.py](../../verification/check_team_artifacts.py) · [check_team_queue.py](../../verification/check_team_queue.py) · [check_backup.py](../../verification/check_backup.py) · [check_account_move.py](../../verification/check_account_move.py) · [check_evidence_snapshot.py](../../verification/check_evidence_snapshot.py) · [check_worker_recovery.py](../../verification/check_worker_recovery.py) | [Database connectivity and production release](../OPERATOR-SECURITY-CANON.en.md#database-connections-and-production-release) · [Production database migration](../INFRASTRUCTURE-MIGRATION-CANON.en.md#production-db-migrations) · [Database load testing](../INFRASTRUCTURE-MIGRATION-CANON.en.md#limited-local-db-load-test) · [Concurrent participant access](../INFRASTRUCTURE-MIGRATION-CANON.en.md#concurrent-participant-access) · [Database size projections](../INFRASTRUCTURE-MIGRATION-CANON.en.md#projected-db-size) · [Visitor landing screen](../INFRASTRUCTURE-MIGRATION-CANON.en.md#visitor-home-screen) · [Backup and restore](../INFRASTRUCTURE-MIGRATION-CANON.en.md#local-photo-backup-and-restore) · [Moving to a new account](../INFRASTRUCTURE-MIGRATION-CANON.en.md#migrating-to-new-accounts) |
| Web integration test entry point and fixtures | [check-web.py](../../verification/check-web.py) · [loopback-only.cjs](../../verification/loopback-only.cjs) · [evidence-finish-fixture.cjs](../../verification/evidence-finish-fixture.cjs) · [oidc-fixture.mjs](../../verification/oidc-fixture.mjs) | [Values collected during local verification](../INFRASTRUCTURE-MIGRATION-CANON.en.md#metrics-collected-during-local-verification) |
| Missions and courses | [check_journey.py](../../verification/check_journey.py) · [check_second_chance.py](../../verification/check_second_chance.py) · [check-far-offer.mjs](../../verification/check-far-offer.mjs) · [check_hosted_offer.py](../../verification/check_hosted_offer.py) · [check_area_course.py](../../verification/check_area_course.py) · [check_course_edition.py](../../verification/check_course_edition.py) · [check_ranking.py](../../verification/check_ranking.py) · [check_visitor_reads.py](../../verification/check_visitor_reads.py) | [Quest issuance](../QUEST-SYSTEM-CANON.en.md) · [Course authoring](../QUEST-COURSE-CANON.en.md) |
| Photos and review | [check_participant_evidence.py](../../verification/check_participant_evidence.py) · [check_evidence_review.py](../../verification/check_evidence_review.py) · [check_location_approval.py](../../verification/check_location_approval.py) · [check_photo_holds.py](../../verification/check_photo_holds.py) · [check_changed_records.py](../../verification/check_changed_records.py) · [check-photo-evidence.mjs](../../verification/check-photo-evidence.mjs) · [check-evidence-image.mjs](../../verification/check-evidence-image.mjs) · [probe-spoofing.mjs](../../verification/probe-spoofing.mjs) | [Time limits and photo submission](../TIMED-QUEST-EVIDENCE-CANON.en.md) · [Location and photo evaluation](../QUEST-SYSTEM-CANON.en.md#4-photo-location-and-deadline-checks) · [Review of location spoofing defenses](../research/SPOOFING-DEFENSE-REVIEW.en.md) |
| Places | [check_place_api.py](../../verification/check_place_api.py) | [Place data](../PLACE-DATA-CANON.en.md#initial-test-api-and-verification) |
| Operator CMS | [check_quest_cms.py](../../verification/check_quest_cms.py) · [check_program_admin.py](../../verification/check_program_admin.py) · [check_operator_headers.py](../../verification/check_operator_headers.py) · [check_access.py](../../verification/check_access.py) · [check_operator_roles.py](../../verification/check_operator_roles.py) | [Operator CMS and access control](../OPERATOR-SECURITY-CANON.en.md) |
| Accounts and access to your own data | [check_anonymous_accounts.py](../../verification/check_anonymous_accounts.py) · [check_web_oidc.py](../../verification/check_web_oidc.py) · [check_own_data.py](../../verification/check_own_data.py) · [check-legal-pages.mjs](../../verification/check-legal-pages.mjs) | [Anonymous accounts](../WEB-ARCHITECTURE-CANON.en.md#anonymous-accounts) · [Personal and location data](../PRIVACY-CANON.en.md) |
| Phone checks and field failures | [check_phone.py](../../verification/check_phone.py) · [check-phone.mjs](../../verification/check-phone.mjs) · [check_failures.py](../../verification/check_failures.py) | [Phone checks and field testing](../FIELD-CHECK-GUIDE.en.md) |
| AI for participants and operators | [check_mcp_lab.py](../../verification/check_mcp_lab.py) · [check_mcp_courses.py](../../verification/check_mcp_courses.py) · [check_mcp_personal.py](../../verification/check_mcp_personal.py) · [check_mcp_review.py](../../verification/check_mcp_review.py) · [check_mcp_operator.py](../../verification/check_mcp_operator.py) · [check_hosted_server.py](../../verification/check_hosted_server.py) · [check-mcp-deployment.mjs](../../verification/check-mcp-deployment.mjs) · [check-client-metadata.mjs](../../verification/check-client-metadata.mjs) | [Participant AI](../USER-LLM-CANON.en.md) · [Operator MCP](../USER-LLM-CANON.en.md#operator-mcp) |
| Browser UI and sound | [browser.mjs](../../verification/browser.mjs) · [check-browser.mjs](../../verification/check-browser.mjs) · [check-taps.mjs](../../verification/check-taps.mjs) · [check-a11y.mjs](../../verification/check-a11y.mjs) · [check-sound.mjs](../../verification/check-sound.mjs) · [check-sound-moments.mjs](../../verification/check-sound-moments.mjs) | [UI](../design/UI-CANON.en.md) · [Sound and vibration](../design/UI-CANON.en.md#sound-and-vibration) · [Test browser](../INFRASTRUCTURE-MIGRATION-CANON.en.md#browsers-used-for-checks) |
| Maps | [check-map-data.mjs](../../verification/check-map-data.mjs) · [audit-map-features.mjs](../../verification/audit-map-features.mjs) · [check_map_bundle.py](../../verification/check_map_bundle.py) · [check-map-browser.mjs](../../verification/check-map-browser.mjs) · [read-osm-way.py](../../verification/read-osm-way.py) · [measure-map-size.mjs](../../verification/measure-map-size.mjs) | [Terrain data and handoff to the renderer](../design/TERRAIN-DATA-CANON.en.md) · [Exploration map](../WEB-ARCHITECTURE-CANON.en.md#exploration-map) · [Map tile delivery](../INFRASTRUCTURE-MIGRATION-CANON.en.md#serving-map-tiles) |
