#!/bin/bash
# ship.sh "<제목>" "<본문>" — run inside your own worktree. One ship at a time across all sessions.
# Merges the latest develop, commits, tests the result, merges to develop, releases main, deploys, then opens a fresh branch.
HERE=$(cd "$(dirname "$0")" && pwd); COMMON=$(git rev-parse --path-format=absolute --git-common-dir) || exit 1
ROOT=$(dirname "$COMMON"); TEAM=$COMMON/team; LOCK=$TEAM/lock; FOLDERS=${LQ_TEAM_DIR:-$HOME/.locationquest-team}; mkdir -p "$TEAM"
WT=$(git rev-parse --show-toplevel) || exit 1; cd "$WT" || exit 1; ROLE=$(basename "$WT"); B=$(git branch --show-current); LOG=$TEAM/log-$ROLE; mkdir -p "$LOG"
case "$WT" in "$FOLDERS"/*) ;; *) echo "run this in your own worktree"; exit 1;; esac
case "$B" in feat/$ROLE-*) ;; *) echo "unexpected branch $B"; exit 1;; esac
[ -n "$1" ] || { echo "title required"; exit 1; }
fail() { echo "FAILED: $1"; [ -n "$2" ] && tail -${3:-25} "$2" | cut -c1-300; exit 1; }
# cheap checks before taking the lock
npx tsc --noEmit --incremental false > "$LOG/tsc" 2>&1 || fail tsc "$LOG/tsc"
npm run -s check:docs > "$LOG/docs" 2>&1 || fail docs "$LOG/docs"; npm run -s check:fsd > "$LOG/fsd" 2>&1 || fail fsd "$LOG/fsd"
npm test --workspace game-map > "$LOG/map" 2>&1 || { grep -E "^not ok|  error:" "$LOG/map" | head -20; fail "map tests"; }
for i in $(seq 1 400); do mkdir "$LOCK" 2>/dev/null && break; H=$(cat "$LOCK/pid" 2>/dev/null); [ -n "$H" ] && ! kill -0 "$H" 2>/dev/null && rm -rf "$COMMON/team/lock"; [ "$i" = 1 ] && echo "waiting for $(cat $LOCK/who 2>/dev/null)"; sleep 5; done
[ -d "$LOCK" ] || fail "lock"; echo $$ > "$LOCK/pid"; echo "$ROLE" > "$LOCK/who"; [ "$(cat $LOCK/pid)" = $$ ] || fail "lock lost"; trap 'rm -rf "$COMMON/team/lock"' EXIT
npm run -s workflow:install > "$LOG/install" 2>&1 || fail install "$LOG/install"
git fetch -q --prune; BEFORE=$(git rev-parse HEAD)
[ -z "$(git diff --name-only --diff-filter=U)" ] || fail "resolve the conflict and git add the files, then ship again"
git add -A
# develop comes first, because the hook checks a commit against everything develop already requires
if ! git merge-base --is-ancestor origin/develop HEAD; then
  git merge --no-edit --autostash origin/develop > "$LOG/merge" 2>&1 || { git diff --name-only --diff-filter=U; git merge --abort; fail "conflict with develop. Resolve with: git merge origin/develop, then ship again"; }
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
echo "tests ok"
git push -q -u origin "$B" 2> "$LOG/push" || fail push "$LOG/push"
U=$(gh pr create --base develop --head "$B" --title "$1" --body "$2

🤖 Generated with [Claude Code](https://claude.com/claude-code)" | tail -1)
gh pr merge "$U" --merge > "$LOG/pr" 2>&1; [ "$(gh pr view "$U" --json state --jq .state)" = MERGED ] || fail "PR not merged $U" "$LOG/pr"
echo "develop: $U"; git push -q origin --delete "$B" 2>/dev/null; git fetch -q --prune
# the main checkout follows develop; its installed checks are refreshed from this merged, tested version first
D=$ROOT/.git/locationquest-workflow/checks
for f in verify-tree.mjs native-postgres.mjs workflow-observations.mjs document-authority.mjs check-postgres.py check_runtime_roles.py check-map-data.mjs reference-gate.py; do cp "verification/$f" "$D/$f"; done
cp -R verification/fixtures/. "$D/fixtures/"; cp lubyanka-oracle.json "$D/lubyanka-oracle.json"
( cd "$ROOT" && OLD=$(git rev-parse HEAD) && git pull --ff-only > "$LOG/pull" 2>&1 && { git diff --quiet "$OLD" HEAD -- package-lock.json || npm install --silent --ignore-scripts > /dev/null 2>&1; } ) || fail "main checkout could not follow develop" "$LOG/pull"
$HERE/release.sh "$1" || fail release
N=$(( ${B##*-} + 1 )); git switch -q --no-track -c "feat/$ROLE-$N" origin/develop && git branch -q -D "$B"; echo "next branch feat/$ROLE-$N"
