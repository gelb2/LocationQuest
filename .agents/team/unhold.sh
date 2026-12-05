#!/bin/bash
# unhold.sh <applied version> "<제목>" — run in the main checkout once production's database is at <version>.
# Waits for a running ship, follows develop, and releases only when develop needs no newer migration.
HERE=$(cd "$(dirname "$0")" && pwd); . "$HERE/common.sh"
[ -n "$2" ] || { echo 'usage: unhold.sh <applied version> "<title>"'; exit 1; }
take_lock coordinator || { echo "lock: $(cat "$TEAM/lock/who" 2>/dev/null) held it for half an hour"; exit 1; }
cd "$ROOT" && git fetch -q && git pull -q --ff-only || exit 1
LATEST=$(latest_migration origin/develop)
[ "$LATEST" = "$1" ] || { echo "develop needs migration $LATEST; production is at $1. Still held."; exit 1; }
bash "$HERE/release.sh" "$2" "$1"
