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
# 3. Tests before the turn (2026-12-13, the line took 15 to 20 minutes a ship). The pinned commit is merged with what develop will be when
#    its turn comes: the commit the ship ahead tested, or develop when none is ahead. Only the two ships right behind the head do this.
#    Merge, map tests, build and check:web then run outside the lock. At the turn, when merging the tested commit with develop leaves
#    exactly its tree, that result counts; otherwise the ship tests again inside the lock as before. No check is left out.
#    $TEAM/spec/<place in line> holds "<commit> ok|deferred|fail|conflict" for the ships behind. [조정자 안내](COORDINATOR.md#배포-순서와-작업-폴더)
SPECS=$TEAM/spec; mkdir -p "$SPECS"; MINE=${TICKET##*/}; at_exit 'rm -f "$SPECS/$MINE"'
mark_deferred() {
  mkdir -p "$TEAM/frames-pending"; echo "$(date '+%F %T') $ROLE $B" > "$TEAM/frames-pending/$(git rev-parse HEAD)"
  why="맥이 바빠 3D 지도 프레임을 재지 못했다"; [ -e "$TEAM/frames-off" ] && why="frames-off(사용자 지시로 측정 중지)라 3D 지도 프레임을 재지 않았다"
  echo "프레임 측정 미룸: $why. $(git rev-parse --short HEAD)를 frames-pending에 남기고 병합한다."; stamp "frames deferred"
}
# Merges $1 into the pinned commit when it is not in it yet. STATE: merged, or conflict with the merge undone.
# Back to the pinned commit with nothing else in the tree: index flags cleared, tracked files rewritten, stray files removed (ignored ones
# such as node_modules stay).
clean_to_pin() {
  [ -f "$(git rev-parse --git-path MERGE_HEAD)" ] && git merge --abort 2>> "$LOG/merge"
  # One flag per call: update-index applies only the last of several mark options.
  git ls-files -v | awk '/^S / { sub(/^. /, ""); print }' | tr '\n' '\0' | xargs -0 git update-index --no-skip-worktree -- 2>> "$LOG/merge"
  git ls-files -v | awk '/^[a-z] / { sub(/^. /, ""); print }' | tr '\n' '\0' | xargs -0 git update-index --no-assume-unchanged -- 2>> "$LOG/merge"
  git checkout -q -f -B "$SB" "$PIN" 2>> "$LOG/merge"; git reset -q --hard "$PIN" 2>> "$LOG/merge"; git clean -fdq 2>> "$LOG/merge"
}
merge_onto() {
  clean_to_pin; STATE=merged
  git merge-base --is-ancestor "$1" HEAD && return
  if ! git merge --no-edit "$1" > "$LOG/merge" 2>&1; then
    CONFLICT=$(git diff --name-only --diff-filter=U)
    if [ -n "$CONFLICT" ]; then git merge --abort; clean_to_pin; STATE=conflict; return; fi
    # 2026-12-13 a merge was refused for "local changes" in a folder only ship.sh writes: anything but a conflict is this folder's, not
    # the author's. Clean once more and merge again before calling it.
    { echo; echo "merge refused without a conflict; cleaning the ship folder and merging again"; git status --short | head -20; } >> "$LOG/merge-retry"
    cat "$LOG/merge" >> "$LOG/merge-retry"; clean_to_pin
    if ! git merge --no-edit "$1" > "$LOG/merge" 2>&1; then
      CONFLICT=$(git diff --name-only --diff-filter=U)
      [ -f "$(git rev-parse --git-path MERGE_HEAD)" ] && git merge --abort
      clean_to_pin; [ -n "$CONFLICT" ] && STATE=conflict || STATE=mergefail; return
    fi
  fi
  git diff --quiet "$PIN" HEAD -- package-lock.json || npm install --silent --ignore-scripts > "$LOG/npm" 2>&1
  npm test --workspace game-map > "$LOG/map" 2>&1 || STATE=map
}
# Exit 75 from check:web: every other check passed and the 3D frames were not judged (a busy Mac, a lock kept, or frames-off). The ship
# goes on and the commit waits in $TEAM/frames-pending (2026-12-13 사용자 승인). A slower map measured on a quiet Mac still fails.
# [프레임 측정 미룸](../../INFRASTRUCTURE-MIGRATION-CANON.md#프레임-측정-미룸)
run_tests() {
  [ "$STATE" = merged ] || return
  npm run -s build > "$LOG/build" 2>&1 || { STATE=build; return; }
  LOCATIONQUEST_TEST_BROWSER=1 npm run -s check:web > "$LOG/web" 2>&1; case $? in 0) STATE=ok ;; 75) STATE=deferred ;; *) STATE=fail ;; esac
}
# The commit to test on: the latest the ships ahead tested with success, "wait" while the one right ahead is still testing.
expected_base() {
  local place ahead=()
  for place in $(ls "$TEAM/queue" | sort); do [ "$place" = "$MINE" ] && break; kill -0 "${place##*-}" 2>/dev/null && ahead+=("$place"); done
  [ ${#ahead[@]} -le 2 ] || { echo wait; return; }
  for (( i = ${#ahead[@]} - 1; i >= 0; i-- )); do
    case "$(cat "$SPECS/${ahead[$i]}" 2>/dev/null)" in
      *" ok"|*" deferred") cut -d' ' -f1 "$SPECS/${ahead[$i]}"; return ;;
      *" fail"|*" conflict"|*" mergefail"|*" map"|*" build") ;;
      *) echo wait; return ;;
    esac
  done
  echo origin/develop
}
# One test ahead at a time on this Mac, and none while the load average is above the core count (2026-12-13: three at once with a map
# build reached load 35-38 and another ship's MCP requests timed out). The ship whose turn it is waits for neither.
AHEAD=$TEAM/ahead-test
ahead_slot() {
  local owner load limit=${LQ_LOAD_LIMIT:-$(sysctl -n hw.ncpu)}
  load=${LQ_FAKE_LOAD:-$(sysctl -n vm.loadavg | awk '{ print $2 }')}
  if [ "$head" != "$MINE" ] && [ "$(awk -v l="$load" -v c="$limit" 'BEGIN { print (l > c) }')" = 1 ]; then
    [ "$GATED" = load ] || { GATED=load; stamp "load $load over $limit cores: not testing ahead"; echo "부하 평균 ${load}가 코어 ${limit}개를 넘어 미리 시험을 기다린다."; }
    return 1
  fi
  if mkdir "$AHEAD" 2>/dev/null; then echo $$ > "$AHEAD/pid"; GATED=""; return 0; fi
  owner=$(cat "$AHEAD/pid" 2>/dev/null)
  # A dead owner's slot, or one left without a pid for over a minute, is freed for the next pass.
  if { [ -n "$owner" ] && ! kill -0 "$owner" 2>/dev/null; } || { [ -z "$owner" ] && [ -n "$(find "$AHEAD" -maxdepth 0 -mmin +1)" ]; }; then rm -rf "$AHEAD"; fi
  [ "$GATED" = slot ] || { GATED=slot; stamp "another ship ($owner) is testing ahead: waiting"; }
  return 1
}
GATED=""
at_exit '[ "$(cat "$AHEAD/pid" 2>/dev/null)" = "$$" ] && rm -rf "$AHEAD"'
SPEC=""; SPEC_BASE=""; SHOWN=""; FETCHED=-60
while :; do
  head=$(ls "$TEAM/queue" | sort | while read -r place; do kill -0 "${place##*-}" 2>/dev/null && { echo "$place"; break; }; done)
  if [ "$head" != "$SHOWN" ] && [ "$head" != "$MINE" ]; then
    SHOWN=$head; echo "waiting: $(ls "$TEAM/queue" | sort | sed -n "/^${MINE}\$/=") in line, $(cat "$TEAM/queue/$head" 2>/dev/null) first"
  fi
  base=$(expected_base)
  if [ "$base" = origin/develop ] && [ $((SECONDS - FETCHED)) -ge 20 ]; then git fetch -q --prune; FETCHED=$SECONDS; fi
  if [ "$base" != wait ] && [ "$(git rev-parse "$base^{tree}")" != "$SPEC_BASE" ] && ahead_slot; then
    SPEC_BASE=$(git rev-parse "$base^{tree}"); stamp "testing on $(git rev-parse --short "$base")"
    merge_onto "$base"; run_tests; SPEC=$(git rev-parse HEAD); echo "$SPEC $STATE" > "$SPECS/$MINE"; stamp "tested ahead: $STATE"
    rm -rf "$AHEAD"
    continue
  fi
  [ "$head" = "$MINE" ] && [ ! -d "$TEAM/lock" ] && [ "$base" = origin/develop ] && break
  sleep 3
done
take_lock "$ROLE" || fail "lock: the line did not move for $(( ${LQ_LOCK_PATIENCE:-5400} / 60 )) minutes; $(cat "$TEAM/lock/who" 2>/dev/null) holds it"
git fetch -q --prune
if [ -n "$SPEC" ] && [ "$STATE" != conflict ] && [ "$(git merge-tree --write-tree "$SPEC" origin/develop 2>/dev/null | head -1)" = "$(git rev-parse "$SPEC^{tree}")" ]; then
  echo "앞서 시험한 트리 $(git rev-parse --short "$SPEC^{tree}")가 develop과 합친 트리와 같아 그 결과를 쓴다."; stamp "reused"
else
  # develop moved past what was tested: merge and test again inside the lock, as before. Develop comes first, because the hook checks
  # a commit against everything develop already requires.
  merge_onto origin/develop
  [ "$STATE" = conflict ] && { echo "$CONFLICT"; fail "develop changed the same lines. In $WT: git merge origin/develop, resolve the marked files, then ship again"; }
  [ "$STATE" = mergefail ] && fail "merging develop failed in the ship folder" "$LOG/merge"
  stamp merged; run_tests
fi
case $STATE in
  map) grep -E "^not ok|  error:" "$LOG/map" | head; fail "map tests after merging develop" ;;
  build) fail build "$LOG/build" ;;
  fail) fail check:web "$LOG/web" ;;
  deferred) mark_deferred ;;
esac
[ -z "$(git status --porcelain)" ] || { git status --short | head; fail "tests left changes in the ship folder"; }
LEFT=$(running_from "$TMPDIR"); PROFILES=$(ls -d "$TMPDIR"/playwright_* 2>/dev/null | wc -l | tr -d ' ')
echo "tests ok; browsers or databases still running from the tests: ${LEFT:-none}, browser profiles left: $PROFILES"; stamp tested
node verification/namsan/check.mjs release "$ROOT/game-map/.terrain-cache" > "$LOG/namsan" 2>&1 || fail "남산 미완료" "$LOG/namsan"
# The pull request comes from your branch name. A ship that failed after pushing left an older merge there, so this replaces it.
git push -q -f origin "HEAD:refs/heads/$B" 2> "$LOG/push" || fail push "$LOG/push"
U=$(gh pr list --head "$B" --base develop --state open --json url --jq '.[0].url // empty')
[ -n "$U" ] || U=$(gh pr create --base develop --head "$B" --title "$1" --body "$2

🤖 Generated with [Claude Code](https://claude.com/claude-code)" | tail -1)
gh pr merge "$U" --merge --match-head-commit "$(git rev-parse HEAD)" > "$LOG/pr" 2>&1; [ "$(gh pr view "$U" --json state --jq .state)" = MERGED ] || fail "PR not merged $U" "$LOG/pr"
echo "develop: $U"; git push -q origin --delete "$B" 2>/dev/null; git fetch -q --prune; stamp "develop merged"
# the main checkout follows develop; its installed checks are refreshed from this merged, tested version first
D=$COMMON/locationquest-workflow/checks
for f in verify-tree.mjs native-postgres.mjs workflow-observations.mjs document-authority.mjs check-postgres.py check_runtime_roles.py check-map-data.mjs reference-gate.py; do cp "verification/$f" "$D/$f"; done
cp -R verification/fixtures/. "$D/fixtures/"; cp lubyanka-oracle.json "$D/lubyanka-oracle.json"
( cd "$ROOT" && OLD=$(git rev-parse HEAD) && [ "$(git branch --show-current)" = develop ] && fast_forward refs/heads/develop origin/develop > "$LOG/pull" 2>&1 && { git diff --quiet "$OLD" HEAD -- package-lock.json || npm install --silent --ignore-scripts > /dev/null 2>&1; } ) || fail "main checkout could not follow develop" "$LOG/pull"
$HERE/release.sh "$1" || fail release
stamp released
echo "develop has ${PIN:0:7}. $WT stays on $B; git merge --ff-only origin/develop there (or your next ship) brings in the others' work."
