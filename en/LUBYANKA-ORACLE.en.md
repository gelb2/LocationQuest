# LocationQuest Lubyanka Workflow

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../LUBYANKA-ORACLE.md)

> 2026-12-29 · The former automation is retained only for historical reference. Use the [manual regression procedure](../verification/regression/README.md) only when requested. Do not install automatic test hooks.

[Guide](CANONICAL.en.md#document-tiers) · [PRD Work and Releases](PRD.en.md#work-and-releases) · [Branch Management](BRANCH-MANAGEMENT.en.md)

Pin [`lubyanka-oracle-scaffold` 0.14.7](https://github.com/gelb2/ProjectLubyanka/releases/tag/v0.14.7) in the lockfile. Read the [top-level product canonical spec](PRD.en.md), [document relationship map](CANONICAL.en.md), [self-critique](LUBYANKA-SELF-CRITIQUE.en.md), and [workflow oracle](../lubyanka-oracle.json) together.

## When You Receive Instructions

1. Review the latest instructions to determine what needs updating. Check the [PRD](PRD.en.md) first, then the [subordinate canonical specs](CANONICAL.en.md), and update the documents as needed. Define the scope of the work and checks before editing code. Link each previous defect to its reproduction input, expected value, and the observation that would halt the work.
2. Run `npm run check:docs` to verify that every project document references the PRD directly. Run `npm run workflow:oracle` to check the oracle entries. Save the observations from `node verification/workflow-observations.mjs` to a file and run `npm exec -- lubyanka judge lubyanka-oracle.json plan <관측 파일>` to check the plan's canonical specs and branch configuration.
3. Update the relevant canonical specs, code, and checks in the same candidate. Record results for checks outside the workflow oracle, such as browser, on-site, and graphics checks, separately using the reproduction procedure in the relevant canonical spec.

## Connect to Git

Run `npm ci` to install the packages in the lockfile. Check that Node.js, Python 3, and PostgreSQL 18 (`/opt/homebrew/opt/postgresql@18`) are already installed on the Mac mini, then run `npm run workflow:install`. Follow the [local runtime environment ADR](ADR-001-MACOS-NATIVE.en.md) for the checks.

```sh
pg_config --version
npm run workflow:install
```

The installer chains the existing branch and LFS hooks and stores copies of the verification code and oracle in Git's internal storage. Changes to verification code in a commit candidate cannot change the verdict for that same commit. When changing the verification criteria, check how they work and explicitly reinstall them.

When a working branch moves, evaluate the candidate Git supplies as `feature`. For integration into `develop` and releases to `main`, evaluate the actual merge candidate as `merge`. Check the protected branch rules first. Verify the candidate's document links and top-level contract. For the Gyeongancheon Stream handoff, check the file bytes and hashes, data sources, coordinate bounds, and Songjeong Bridge marker. Run a disposable PostgreSQL instance over a Unix socket in the restricted macOS environment and pass the observations to the official package's `judge`. Abort the ref update if execution fails, a required observation is missing, or an observed value differs from the expected value. [Branch Management Canonical Spec](BRANCH-MANAGEMENT.en.md)

`npm run workflow:test` checks both valid and defective candidates using a temporary Git repository and a disposable PostgreSQL instance. For the candidate with the deadline defect, apply all migrations, then increase the time stored by the active issuance function by 1 second. The judge must reject this candidate at `QUEST-DEADLINE-STORED`.

Apply the candidate's `db/runtime-grants.sql` to a disposable PostgreSQL instance. Use separate logins for the web app and the checker to test capture session reads and check execution, verify that direct writes and account lookups are blocked, and check the parameter logging settings. Evaluate `RUNTIME-DB-ACCESS` by comparing the permissions SQL from the version used to install the verifier with the candidate's permissions SQL. Test two defective candidates, one that removes the web app's permission to read capture sessions and one that grants the checker permission to look up accounts. [Runtime Roles Canonical Spec](OPERATOR-SECURITY-CANON.en.md#database-connections-and-production-release)

## 0.13.1 Compatibility Scope

Installing the package's default hooks with `install-hooks` in a temporary clone causes ordinary work commits to be rejected if the work did not start with `begin` (verified on 2026-12-04). This repository does not install the default hooks. Version 0.12.2 also blocked a standard `develop → main` release. The release was not retested with `releaseBranch` in 0.13.1. LocationQuest's Git hooks run the existing branch policy checks and then call the package's `judge`. Automatic Codex session blocking, task dispatch, inspections, and ledger updates are outside the scope of this integration.

Git's feature and integration checks verify the candidate that will run the tasks. To determine whether the 1,100 targets are complete, run `npm run check:audit -- --complete` and verify the original results for each task ID. Keep the work in progress after integration passes if any Safari, physical device, on-site, or production results are still pending. [Additional Tasks and Execution Records](AUDIT-EXPANSION.en.md)
