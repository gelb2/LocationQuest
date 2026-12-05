# common.sh — sourced by the team scripts. Run them from a worktree of this repository or from its main checkout.
# COMMON is the shared .git folder, ROOT the main checkout that follows develop, TEAM the folder for the lock, logs and holds.
# LQ_TEAM_STATE puts TEAM elsewhere, for a team that already keeps its lock and holds in another folder.
COMMON=$(git rev-parse --path-format=absolute --git-common-dir) || exit 1
ROOT=$(dirname "$COMMON"); TEAM=${LQ_TEAM_STATE:-$COMMON/team}; mkdir -p "$TEAM"

# take_lock <who> — one ship or release at a time across all worktrees. Gives up after about half an hour.
take_lock() {
  local i holder
  for i in $(seq 1 400); do
    if mkdir "$TEAM/lock" 2>/dev/null; then
      echo $$ > "$TEAM/lock/pid"; echo "$1" > "$TEAM/lock/who"; trap 'rm -rf "$TEAM/lock"' EXIT; return 0
    fi
    # A holder that has ended leaves its lock behind.
    holder=$(cat "$TEAM/lock/pid" 2>/dev/null)
    if [ -n "$holder" ] && ! kill -0 "$holder" 2>/dev/null; then rm -rf "$TEAM/lock"; continue; fi
    [ "$i" = 1 ] && echo "waiting for $(cat "$TEAM/lock/who" 2>/dev/null)"
    sleep 5
  done
  return 1
}

# latest_migration <ref> — the number of the last file in the drizzle journal, which is what drizzle applies.
# A ref from before the journal gives the highest numbered .sql in db/migrations.
latest_migration() {
  local last; last=$(git show "$1:db/migrations/meta/_journal.json" 2>/dev/null | sed -nE 's/^ *"tag": *"0*([0-9]+)_.*/\1/p' | tail -1)
  [ -n "$last" ] && echo "$last" || git ls-tree --name-only "$1" db/migrations/ | sed -nE 's#^db/migrations/0*([0-9]+)_[^/]*\.sql$#\1#p' | sort -n | tail -1
}
