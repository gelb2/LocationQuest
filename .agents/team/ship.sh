#!/bin/bash
# ship.sh "<제목>" "<본문>" — run inside your own worktree. One ship at a time across all sessions, first asked first served.
# Commits what the folder holds now and ships that commit from a folder of its own: you can keep working in yours while it waits,
# tests, merges to develop, releases main and deploys. Your folder and branch stay as they are.
HERE=$(cd "$(dirname "$0")" && pwd); . "$HERE/common.sh"
WT=$(git rev-parse --show-toplevel) || exit 1; cd "$WT" || exit 1; ROLE=$(basename "$WT"); B=$(git branch --show-current); start_run "$ROLE"
[ "$(git rev-parse --absolute-git-dir)" != "$COMMON" ] || { echo "run this in your own worktree, not in the main checkout"; exit 1; }
case "$B" in feat/$ROLE-*) ;; *) echo "unexpected branch $B"; exit 1;; esac
[ -n "$1" ] || { echo "title required"; exit 1; }
fail() { echo "FAILED: $1"; [ -n "$2" ] && tail -${3:-25} "$2" | cut -c1-300; exit 1; }
stamp() { echo "$(date +%T) $1" >> "$LOG/times"; }
queue "$ROLE"; stamp asked
# 1. The commit to ship: what the folder holds at the moment of asking. The branch hooks judge it here, outside the lock.
[ -z "$(git diff --name-only --diff-filter=U)" ] || fail "resolve the conflict and git add the files, then ship again"
npm run -s workflow:install > "$LOG/install" 2>&1 || fail install "$LOG/install"
git add -A
if ! git diff --cached --quiet; then git commit -m "$1

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" > "$LOG/commit" 2>&1 || fail commit "$LOG/commit" 12; fi
PIN=$(git rev-parse HEAD); git fetch -q --prune
[ "$(git rev-list --count origin/develop.."$PIN")" = 0 ] && fail "nothing to ship"
echo "pinned ${PIN:0:7} on $B: keep working in $WT, this ship uses only that commit"; stamp pinned
# 2. A folder of the ship's own at that commit, on branch ship/<role>-<pid> so the branch hooks judge the merge with develop.
# It goes when this ship ends, however it ends; one left by a killed ship goes with the next ship.
git worktree list --porcelain | sed -n "s|^worktree \($TEAM/runs/.*-\([0-9]*\)/ship\)$|\2 \1|p" | while read -r pid folder; do
  kill -0 "$pid" 2>/dev/null || git worktree remove --force "$folder"
done
git worktree prune
git for-each-ref --format='%(refname:short)' 'refs/heads/ship/' | while read -r ship; do kill -0 "${ship##*-}" 2>/dev/null || git branch -q -D "$ship"; done
SHIP=$RUN/ship; SB=ship/$ROLE-$$
git worktree add -q -b "$SB" "$SHIP" "$PIN" > "$LOG/folder" 2>&1 || fail "could not make the ship folder" "$LOG/folder"
at_exit 'cd "$WT"; git worktree remove --force "$SHIP" 2>/dev/null; git worktree prune; git branch -q -D "$SB" 2>/dev/null'
# APFS clones: no copy of the bytes. The build cache keeps the build as quick as in your folder.
[ ! -d "$WT/node_modules" ] || cp -cR "$WT/node_modules" "$SHIP/node_modules"
[ ! -d "$WT/.next/cache" ] || { mkdir -p "$SHIP/.next" && cp -cR "$WT/.next/cache" "$SHIP/.next/cache"; }
cd "$SHIP" || exit 1
npm run -s workflow:install > "$LOG/install-ship" 2>&1 || fail install "$LOG/install-ship"
# cheap checks before taking the lock
npx tsc --noEmit --incremental false > "$LOG/tsc" 2>&1 || fail tsc "$LOG/tsc"
npm run -s check:docs > "$LOG/docs" 2>&1 || fail docs "$LOG/docs"; npm run -s check:fsd > "$LOG/fsd" 2>&1 || fail fsd "$LOG/fsd"
npm test --workspace game-map > "$LOG/map" 2>&1 || { grep -E "^not ok|  error:" "$LOG/map" | head -20; fail "map tests"; }
stamp checked
take_lock "$ROLE" || fail "lock: the line did not move for $(( ${LQ_LOCK_PATIENCE:-5400} / 60 )) minutes; $(cat "$TEAM/lock/who" 2>/dev/null) holds it"
git fetch -q --prune
# develop comes first, because the hook checks a commit against everything develop already requires
if ! git merge-base --is-ancestor origin/develop HEAD; then
  git merge --no-edit origin/develop > "$LOG/merge" 2>&1 || {
    git diff --name-only --diff-filter=U; git merge --abort
    fail "develop changed the same lines. In $WT: git merge origin/develop, resolve the marked files, then ship again"; }
  git diff --quiet "$PIN" HEAD -- package-lock.json || npm install --silent --ignore-scripts > "$LOG/npm" 2>&1
  npm test --workspace game-map > "$LOG/map" 2>&1 || { grep -E "^not ok|  error:" "$LOG/map" | head; fail "map tests after merging develop"; }
fi
stamp merged
npm run -s build > "$LOG/build" 2>&1 || fail build "$LOG/build"
# Exit 75 from check:web: every other check passed and the 3D frames were not judged, because the Mac stayed busy or another frame
# check kept the lock. The ship goes on and the commit waits in $TEAM/frames-pending for measure-pending-frames.sh (2026-12-13 사용자 승인).
# A slower map measured on a quiet Mac still fails here. [프레임 측정 미룸](../../INFRASTRUCTURE-MIGRATION-CANON.md#프레임-측정-미룸)
LOCATIONQUEST_TEST_BROWSER=1 npm run -s check:web > "$LOG/web" 2>&1; WEB=$?
if [ "$WEB" = 75 ]; then
  mkdir -p "$TEAM/frames-pending"; echo "$(date '+%F %T') $ROLE $B" > "$TEAM/frames-pending/$(git rev-parse HEAD)"
  why="맥이 바빠 3D 지도 프레임을 재지 못했다"; [ -e "$TEAM/frames-off" ] && why="frames-off(사용자 지시로 측정 중지)라 3D 지도 프레임을 재지 않았다"
  echo "프레임 측정 미룸: $why. $(git rev-parse --short HEAD)를 frames-pending에 남기고 병합한다."; stamp "frames deferred"
elif [ "$WEB" != 0 ]; then fail check:web "$LOG/web"; fi
[ -z "$(git status --porcelain)" ] || { git status --short | head; fail "tests left changes in the ship folder"; }
LEFT=$(running_from "$TMPDIR"); PROFILES=$(ls -d "$TMPDIR"/playwright_* 2>/dev/null | wc -l | tr -d ' ')
echo "tests ok; browsers or databases still running from the tests: ${LEFT:-none}, browser profiles left: $PROFILES"; stamp tested
# The pull request comes from your branch name. A ship that failed after pushing left an older merge there, so this replaces it.
git push -q -f origin "HEAD:refs/heads/$B" 2> "$LOG/push" || fail push "$LOG/push"
U=$(gh pr list --head "$B" --base develop --state open --json url --jq '.[0].url // empty')
[ -n "$U" ] || U=$(gh pr create --base develop --head "$B" --title "$1" --body "$2

🤖 Generated with [Claude Code](https://claude.com/claude-code)" | tail -1)
gh pr merge "$U" --merge > "$LOG/pr" 2>&1; [ "$(gh pr view "$U" --json state --jq .state)" = MERGED ] || fail "PR not merged $U" "$LOG/pr"
echo "develop: $U"; git push -q origin --delete "$B" 2>/dev/null; git fetch -q --prune; stamp "develop merged"
# the main checkout follows develop; its installed checks are refreshed from this merged, tested version first
D=$COMMON/locationquest-workflow/checks
for f in verify-tree.mjs native-postgres.mjs workflow-observations.mjs document-authority.mjs check-postgres.py check_runtime_roles.py check-map-data.mjs reference-gate.py; do cp "verification/$f" "$D/$f"; done
cp -R verification/fixtures/. "$D/fixtures/"; cp lubyanka-oracle.json "$D/lubyanka-oracle.json"
( cd "$ROOT" && OLD=$(git rev-parse HEAD) && [ "$(git branch --show-current)" = develop ] && fast_forward refs/heads/develop origin/develop > "$LOG/pull" 2>&1 && { git diff --quiet "$OLD" HEAD -- package-lock.json || npm install --silent --ignore-scripts > /dev/null 2>&1; } ) || fail "main checkout could not follow develop" "$LOG/pull"
$HERE/release.sh "$1" || fail release
stamp released
echo "develop has ${PIN:0:7}. $WT stays on $B; git merge --ff-only origin/develop there (or your next ship) brings in the others' work."
