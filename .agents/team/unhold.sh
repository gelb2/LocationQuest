#!/bin/bash
# unhold.sh [<applied version>] "<제목>" — run in the main checkout. Waits for a running ship and follows develop.
# With a version: the coordinator brought production's database there by hand; releases only when develop needs nothing newer.
# Without: the release applies what develop needs from this Mac (vercel env run -e production), as a ship does.
HERE=$(cd "$(dirname "$0")" && pwd); . "$HERE/common.sh"
if [ -n "$2" ]; then VERSION=$1 TITLE=$2; else VERSION="" TITLE=$1; fi
[ -n "$TITLE" ] && { [ -z "$VERSION" ] || [[ "$VERSION" =~ ^[0-9]+$ ]]; } || { echo 'usage: unhold.sh [<applied version>] "<title>"'; exit 1; }
take_lock coordinator || { echo "lock: $(cat "$TEAM/lock/who" 2>/dev/null) held it for half an hour"; exit 1; }
start_run coordinator
cd "$ROOT" && [ "$(git branch --show-current)" = develop ] && git fetch -q && fast_forward refs/heads/develop origin/develop || exit 1
LATEST=$(latest_migration origin/develop)
[ -z "$VERSION" ] || [ "$LATEST" = "$VERSION" ] || { echo "develop needs migration $LATEST; production is at $VERSION. Still held."; exit 1; }
# A develop merge leaves nothing behind before production moves: no merged worktree or branch, no commit that is only on this Mac.
bash "$HERE/tools/leftovers.sh" || { echo "DEPLOY STOPPED: clean up what the develop merge left (above), then run this again. main and production are unchanged."; exit 1; }
bash "$HERE/release.sh" "$TITLE" $VERSION
