#!/bin/bash
# leftovers.sh — what a merge into develop or main, or a release, left on this Mac, older builds included. Read only.
# Prints one line per leftover and ends with 3 when there is any, 0 when there is none.
# [작업 종료 위생](../../../AGENTS.md#로컬-잔여물-금지-사용자-지시-2026-12-04)
COMMON=$(git rev-parse --path-format=absolute --git-common-dir) || exit 1
ROOT=$(cd "$(dirname "$COMMON")" && pwd -P); TEAM=${LQ_TEAM_STATE:-$COMMON/team}; TEAM=$(cd "$TEAM" 2>/dev/null && pwd -P)
FOUND=0
left() { echo "남은 것: $1"; FOUND=1; }
merged() { git merge-base --is-ancestor "$1" origin/develop 2>/dev/null || git merge-base --is-ancestor "$1" origin/main 2>/dev/null; }
remote() { [ -n "$(git for-each-ref --contains "$1" --count=1 --format=x refs/remotes)" ]; }

COUNT=$(git -C "$ROOT" status --porcelain | wc -l | tr -d ' ')
[ "$COUNT" = 0 ] || left "기본 저장소에 미커밋 ${COUNT}개"
COUNT=$(git stash list | wc -l | tr -d ' ')
[ "$COUNT" = 0 ] || left "보관(stash) ${COUNT}개"

while read -r TREE; do
  # The main checkout is counted above; a run's own copy under TEAM/runs is removed by the run itself (common.sh).
  [ "$TREE" = "$ROOT" ] && continue
  [ -n "$TEAM" ] && [ "${TREE#"$TEAM/runs/"}" != "$TREE" ] && continue
  NAME=${TREE#"$ROOT/"}
  [ -d "$TREE" ] || { left "$NAME: 폴더 없이 등록만 남은 작업 사본. git worktree prune"; continue; }
  HEAD=$(git -C "$TREE" rev-parse HEAD); COUNT=$(git -C "$TREE" status --porcelain | grep -vc ' WORKTREE\.md$')
  [ -f "$TREE/WORKTREE.md" ] || left "$NAME: 언제 지울지 적은 WORKTREE.md가 없다"
  remote "$HEAD" || left "$NAME: 원격에 없는 커밋 $(git rev-parse --short "$HEAD")"
  if [ "$COUNT" != 0 ]; then
    # With a plan and changes it is somebody's work in progress: shown, not counted.
    if [ -f "$TREE/WORKTREE.md" ]; then echo "작업 중: $NAME 미커밋 ${COUNT}개"; else left "$NAME: 미커밋 ${COUNT}개"; fi
  elif merged "$HEAD" && [ "$(git -C "$TREE" reflog --format=%h HEAD | wc -l | tr -d ' ')" -gt 1 ]; then
    # One reflog entry is a copy that was only just made; more means its work was committed or moved, and is now merged.
    left "$NAME: 머지가 끝난 작업 사본. git worktree remove"
  fi
done < <(git worktree list --porcelain | sed -n 's/^worktree //p')

while read -r BRANCH HEAD TREE; do
  case $BRANCH in develop | main) continue ;; esac
  remote "$HEAD" || left "브랜치 $BRANCH: 원격에 없는 커밋 $(git rev-parse --short "$HEAD")"
  [ -z "$TREE" ] && merged "$HEAD" && left "브랜치 $BRANCH: 머지가 끝났다. git branch -d"
done < <(git for-each-ref --format='%(refname:short) %(objectname) %(worktreepath)' refs/heads)

# The documents of the merged tree, and the documents its code names: integrate/* merges reach develop without ship.sh, which runs this check (2026-12-28).
HERE=$(cd "$(dirname "$0")/../../.." && pwd -P)
if [ -f "$HERE/verification/check-doc-links.mjs" ]; then
  if DOCS=$(cd "$HERE" && npm run -s check:docs 2>&1); then echo "$DOCS" | grep -E '^(번역이 밀린|en/)'
  else echo "$DOCS"; left "문서 검사에 걸린 곳. npm run check:docs"; fi
fi

# 앞선 치트·테스트·정식 빌드도 남은 것이다. 보존 목록에 있는 것, 쓰는 중인 것, 한 시간 안에 바뀐 것은 세지 않는다.
CLEAN="$(dirname "$0")/../../../scripts/clean-builds.mjs"
if [ -f "$CLEAN" ]; then
  BUILDS=$(node "$CLEAN" --left 2>&1)
  case $? in
    0) ;;
    3) while read -r LINE; do left "$LINE"; done <<< "$BUILDS" ;;
    *) echo "빌드를 살피지 못했다: $(tail -1 <<< "$BUILDS")" ;;
  esac
fi

[ $FOUND = 0 ] && { echo "남은 것 없음"; exit 0; }
exit 3
