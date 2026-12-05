#!/bin/bash
# snapshot.sh — saves the current files of every linked worktree as refs/wip/<folder name>. Never touches a worktree or its index.
COMMON=$(git rev-parse --path-format=absolute --git-common-dir) || exit 1
git worktree list --porcelain | sed -n 's/^worktree //p' | while read -r wt; do
  [ "$wt" = "$(dirname "$COMMON")" ] && continue
  r=$(basename "$wt"); cd "$wt" || continue; X=$(mktemp -u); cp "$(git rev-parse --absolute-git-dir)/index" "$X" 2>/dev/null
  GIT_INDEX_FILE=$X git add -A 2>/dev/null; t=$(GIT_INDEX_FILE=$X git write-tree 2>/dev/null); rm -f "$X"
  [ -n "$t" ] && [ "$t" != "$(git rev-parse -q --verify "refs/wip/$r^{tree}" 2>/dev/null)" ] &&
    git update-ref "refs/wip/$r" "$(git commit-tree "$t" -p HEAD -m "자동 보관 $r $(date '+%F %T')")" && echo "$r 보관"
done
