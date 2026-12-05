#!/bin/bash
# ship.sh "<제목>" "<본문>" — run inside your own worktree. One ship at a time across all sessions.
# Merges the latest develop, commits, tests the result, merges to develop, releases main, deploys, then opens a fresh branch.
HERE=$(cd "$(dirname "$0")" && pwd); . "$HERE/common.sh"
WT=$(git rev-parse --show-toplevel) || exit 1; cd "$WT" || exit 1; ROLE=$(basename "$WT"); B=$(git branch --show-current); start_run "$ROLE"
[ "$(git rev-parse --absolute-git-dir)" != "$COMMON" ] || { echo "run this in your own worktree, not in the main checkout"; exit 1; }
case "$B" in feat/$ROLE-*) ;; *) echo "unexpected branch $B"; exit 1;; esac
[ -n "$1" ] || { echo "title required"; exit 1; }
fail() { echo "FAILED: $1"; [ -n "$2" ] && tail -${3:-25} "$2" | cut -c1-300; exit 1; }
# cheap checks before taking the lock
npx tsc --noEmit --incremental false > "$LOG/tsc" 2>&1 || fail tsc "$LOG/tsc"
npm run -s check:docs > "$LOG/docs" 2>&1 || fail docs "$LOG/docs"; npm run -s check:fsd > "$LOG/fsd" 2>&1 || fail fsd "$LOG/fsd"
npm test --workspace game-map > "$LOG/map" 2>&1 || { grep -E "^not ok|  error:" "$LOG/map" | head -20; fail "map tests"; }
take_lock "$ROLE" || fail "lock: $(cat "$TEAM/lock/who" 2>/dev/null) held it for half an hour"
npm run -s workflow:install > "$LOG/install" 2>&1 || fail install "$LOG/install"
git fetch -q --prune; BEFORE=$(git rev-parse HEAD)
[ -z "$(git diff --name-only --diff-filter=U)" ] || fail "resolve the conflict and git add the files, then ship again"
# A ship stopped between moving the branch and its files left a note; this finishes the files first.
fast_forward "$(git symbolic-ref HEAD)" HEAD > "$LOG/merge" 2>&1 || fail "the branch and its files differ since a stopped ship" "$LOG/merge"
git add -A
# develop comes first, because the hook checks a commit against everything develop already requires
if ! git merge-base --is-ancestor origin/develop HEAD; then
  # Usually nothing is committed yet, so the branch only moves ahead; files changed on both sides go through the merge.
  if git merge-base --is-ancestor HEAD origin/develop && fast_forward "$(git symbolic-ref HEAD)" origin/develop > "$LOG/merge" 2>&1; then :
  elif [ "$(git rev-parse HEAD)" != "$BEFORE" ]; then fail "the branch reached develop but its files did not; the next ship finishes them" "$LOG/merge"
  else git merge --no-edit --autostash origin/develop > "$LOG/merge" 2>&1 || { git diff --name-only --diff-filter=U; git merge --abort; fail "conflict with develop. Resolve with: git merge origin/develop, then ship again"; }; fi
  [ -z "$(git diff --name-only --diff-filter=U)" ] || { git diff --name-only --diff-filter=U; fail "develop changed the same lines. Resolve the marked files, git add them, then ship again"; }
  git diff --quiet "$BEFORE" HEAD -- package-lock.json || npm install --silent --ignore-scripts > "$LOG/npm" 2>&1
  npm test --workspace game-map > "$LOG/map" 2>&1 || { grep -E "^not ok|  error:" "$LOG/map" | head; fail "map tests after merging develop"; }
fi
git add -A
if ! git diff --cached --quiet; then git commit -m "$1

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" > "$LOG/commit" 2>&1 || fail commit "$LOG/commit" 12; fi
[ "$(git rev-list --count origin/develop..HEAD)" = 0 ] && fail "nothing to ship"
npm run -s build > "$LOG/build" 2>&1 || fail build "$LOG/build"
LOCATIONQUEST_TEST_BROWSER=1 npm run -s check:web > "$LOG/web" 2>&1 || fail check:web "$LOG/web"
[ -z "$(git status --porcelain)" ] || { git status --short | head; fail "tests left changes in the worktree"; }
LEFT=$(running_from "$TMPDIR"); PROFILES=$(ls -d "$TMPDIR"/playwright_* 2>/dev/null | wc -l | tr -d ' ')
echo "tests ok; browsers or databases still running from the tests: ${LEFT:-none}, browser profiles left: $PROFILES"
git push -q -u origin "$B" 2> "$LOG/push" || fail push "$LOG/push"
U=$(gh pr create --base develop --head "$B" --title "$1" --body "$2

🤖 Generated with [Claude Code](https://claude.com/claude-code)" | tail -1)
gh pr merge "$U" --merge > "$LOG/pr" 2>&1; [ "$(gh pr view "$U" --json state --jq .state)" = MERGED ] || fail "PR not merged $U" "$LOG/pr"
echo "develop: $U"; git push -q origin --delete "$B" 2>/dev/null; git fetch -q --prune
# the main checkout follows develop; its installed checks are refreshed from this merged, tested version first
D=$COMMON/locationquest-workflow/checks
for f in verify-tree.mjs native-postgres.mjs workflow-observations.mjs document-authority.mjs check-postgres.py check_runtime_roles.py check-map-data.mjs reference-gate.py; do cp "verification/$f" "$D/$f"; done
cp -R verification/fixtures/. "$D/fixtures/"; cp lubyanka-oracle.json "$D/lubyanka-oracle.json"
( cd "$ROOT" && OLD=$(git rev-parse HEAD) && [ "$(git branch --show-current)" = develop ] && fast_forward refs/heads/develop origin/develop > "$LOG/pull" 2>&1 && { git diff --quiet "$OLD" HEAD -- package-lock.json || npm install --silent --ignore-scripts > /dev/null 2>&1; } ) || fail "main checkout could not follow develop" "$LOG/pull"
$HERE/release.sh "$1" || fail release
N=$(( ${B##*-} + 1 )); git switch -q --no-track -c "feat/$ROLE-$N" origin/develop && git branch -q -D "$B"; echo "next branch feat/$ROLE-$N"
