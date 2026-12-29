# Canonical Spec for Branch Management

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../BRANCH-MANAGEMENT.md)

[Canonical spec](CANONICAL.en.md#document-tiers) · [PRD work and releases](PRD.en.md#work-and-releases)

**Start work from `develop` and merge it back into `develop`. Releases move in one direction, from `develop` to `main`.**

| Action | Rule |
| --- | --- |
| Start work | Create `feat/*`, `fix/*`, `docs/*`, or `research/*` from the current `develop`. Do not branch from `main`. |
| Integrate several changes | Record the base, tip, and scope of each branch. Compare overlapping edits against their common ancestor and document how duplicates, reversions, and superseded versions were resolved. |
| Development | Open a PR to `develop` from the same repository. Check the target and approved commit before merging. Verify the remote parents and file contents afterwards. Do not commit directly to protected branches. |
| Release | Merge the verified `develop` into `main` with a merge commit. Direct merges from feature, fix, and docs branches into `main` are prohibited. |
| Follow-up fixes and reverts | Create a new `fix/*` branch from `develop`, make the required change or revert commit there, and follow the same path. Do not merge `main` into `develop` or force-overwrite the history of protected branches. |

**Absolute rules (user instructions dated 2026-12-04).** After merging into `develop` and `main` and completing deployment, leave no uncommitted changes or worktrees behind. Commit any remaining changes to the work branch and merge them. Do not commit directly to `develop` or `main`. Delete merged branches and their worktrees as part of the same task. Push any commits missing from the remote before cleanup. Before finishing, run `git status`, `git worktree list`, and `git branch --no-merged develop` and check that their results are empty.

Start new work with `git switch -c feat/<이름> develop`. Use `git merge --no-ff <소스-브랜치>` for local integration and releases. After connecting the remote, verify that the PR uses the same repository and has the correct base and head. The head of a PR targeting `main` must be `develop` in the same repository. Block PRs from `main` to `develop` and direct pushes to protected branches. Apply the remote branch protection settings and verify which operations the remote actually allows and blocks.

The source file for local checks is `.githooks/reference-transaction`. The current checkout has an executable copy linked in `.git/hooks` and is set up to invoke the 4 existing Git LFS hooks from the same directory. For each new checkout, install this file in the repository-specific hooks path and preserve the hooks already in use. Update the installed copy whenever the source file changes. `python3 .githooks/test-branch-flow.py` checks allowed branching, integration, and release operations, along with prohibited paths, in a temporary repository. The hook checks for direct commits to protected branches, deletion or history overwrites of protected branches, work branches created from a different starting point, merges into main from outside the develop lineage, and main-only release commits entering develop. After `git fetch` or `git pull`, automatic cleanup (`git pack-refs`) moves loose refs into packed-refs and then deletes the loose files. The hook allows such a deletion only when packed-refs is unlocked and points to the same commit. Deleting a ref also updates packed-refs, so the hook rejects the deletion while Git holds the lock. The tests verify that the tips of main and develop stay the same after ref packing and that deletion and rewinding of packed main are still blocked. Git does not record the original branch name in a commit. The hook cannot distinguish by name between branches that point to the same SHA. Check the actual source branch name in the branch creation command and in the PR. The remote is the public repository `gelb2/LocationQuest` (checked 2026-12-26). Do not commit secrets, personal data or weaknesses of a client's site. GitHub branch protection is off for `main` (checked 2026-12-26). Enforce the protected branch rules through local hooks and PRs. [Git hooks documentation](https://git-scm.com/docs/githooks)

On 2026-12-29 the user retired automatic tests and deployment on commit, push, merge, and build. When the user requests testing, compare two specified versions in one [manual regression run](../verification/regression/README.md). If the integrated changes differ, earlier results no longer apply. Keep the evidence for each failure. The author reproduces it, fixes it, and retests. Releases require separate authorization.

Commit each verified unit of work to the work branch and link the evidence for the verification result to the commit. Continue the next task from that commit.
