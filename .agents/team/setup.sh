#!/bin/bash
# setup.sh — run in the main checkout. Creates or refreshes one worktree for each role and prints its ports.
ROOT=$(git rev-parse --show-toplevel) || exit 1; FOLDERS=${LQ_TEAM_DIR:-$HOME/.locationquest-team}; mkdir -p "$FOLDERS"; cd "$ROOT" && git fetch -q --prune
PORT=43910
for role in ${@:-server product graphics}; do
  if [ ! -d "$FOLDERS/$role" ]; then
    git worktree add -q --no-track -b "feat/$role-$(date +%m%d%H%M)" "$FOLDERS/$role" origin/develop || exit 1
    cp -Rc node_modules "$FOLDERS/$role/node_modules"
    (cd "$FOLDERS/$role" && npm run -s workflow:install >/dev/null)
  fi
  echo "$role  $FOLDERS/$role  $(git -C "$FOLDERS/$role" branch --show-current)  LQ_PORT=$PORT LQ_MAP_PORT=$((PORT + 1))"
  PORT=$((PORT + 10))
done
