#!/bin/bash
# measure-pending-frames.sh — the 3D frame check that ships put off because the Mac was busy, measured once for the newest develop.
# Builds the map of origin/develop in a folder of its own and runs only verification/check-map-frames.mjs, which takes this Mac's frame
# lock and the shared GPU measuring lock (~/.gpu-measure.lock) first. 2026-12-13 사용자 승인.
#   0  measured within the baseline: $TEAM/frames-pending is emptied
#   1  slower than the baseline: $TEAM/frames-regressed holds the commits and the values
#   75 the Mac stayed busy again: frames-pending stays
# [프레임 측정 미룸](../../../INFRASTRUCTURE-MIGRATION-CANON.md#프레임-측정-미룸)
HERE=$(cd "$(dirname "$0")/.." && pwd); . "$HERE/common.sh"
cd "$ROOT" || exit 1
git fetch -q --prune
PENDING=$(ls "$TEAM/frames-pending" 2>/dev/null)
HEAD=$(git rev-parse origin/develop)
# Not while frames-off holds (user instruction 2026-12-13, until 2026-12-15 00:50 KST).
[ -e "$TEAM/frames-off" ] && { echo "frames-off가 있어 재지 않는다: $(cat "$TEAM/frames-off")"; exit 75; }
# --now measures even with nothing put off.
[ -n "$PENDING" ] || [ "$1" = --now ] || { echo "미룬 프레임 측정이 없습니다."; exit 0; }
DIR=$TEAM/runs/frames-$$
git worktree add -q --detach "$DIR" "$HEAD" || exit 1
at_exit 'cd "$ROOT"; git worktree remove --force "$DIR" 2>/dev/null; git worktree prune'
cp -cR "$ROOT/node_modules" "$DIR/node_modules"
cd "$DIR" || exit 1
OUT=$(mktemp)
npm run -s build:map > "$OUT" 2>&1 || { echo "지도 빌드 실패"; tail -5 "$OUT"; exit 1; }
node verification/check-map-frames.mjs 2>&1 | tee "$OUT"; CODE=${PIPESTATUS[0]}
case "$CODE" in
  0) # Only the commits the measured develop holds: a ship that put its frames off meanwhile stays for the next run.
     CLEARED=0; for commit in $PENDING; do git merge-base --is-ancestor "$commit" "$HEAD" 2>/dev/null && rm -f "$TEAM/frames-pending/$commit" && CLEARED=$((CLEARED + 1)); done
     echo "프레임 측정: develop $(git rev-parse --short HEAD)가 기준 안이다. 미룬 커밋 ${CLEARED}개를 비웠다." ;;
  75) echo "프레임 측정: 맥이 또 바빠 재지 못했다. frames-pending은 그대로다." ;;
  *) { echo "$(date '+%F %T') develop $HEAD"; echo "미룬 커밋: $(echo $PENDING)"; tail -20 "$OUT"; } > "$TEAM/frames-regressed"
     echo "프레임 측정: 기준보다 느리다. $TEAM/frames-regressed에 커밋과 값을 남겼다."; CODE=1 ;;
esac
exit "$CODE"
