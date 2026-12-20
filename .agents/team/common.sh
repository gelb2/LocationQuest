# common.sh — sourced by the team scripts. Run them from a worktree of this repository or from its main checkout.
# COMMON is the shared .git folder, ROOT the main checkout that follows develop, TEAM the folder for the lock, logs and holds.
# LQ_TEAM_STATE puts TEAM elsewhere, for a team that already keeps its lock and holds in another folder.
COMMON=$(git rev-parse --path-format=absolute --git-common-dir) || exit 1
ROOT=$(dirname "$COMMON"); TEAM=${LQ_TEAM_STATE:-$COMMON/team}; mkdir -p "$TEAM"
# git lists worktrees by their physical path (/private/var/… for macOS's /var/…), so TEAM is physical too: a dead ship's folder
# under TEAM/runs is then found in that list and removed.
TEAM=$(cd "$TEAM" && pwd -P) || exit 1

# at_exit <command> — run when the script ends, newest first, with EXIT_CODE set. Ctrl-C and SIGTERM end the script the same way;
# a SIGTERM that arrives during a step takes effect when that step returns.
EXIT_TASKS=()
at_exit() { EXIT_TASKS=("$1" "${EXIT_TASKS[@]}"); }
trap 'EXIT_CODE=$?; for task in "${EXIT_TASKS[@]}"; do eval "$task"; done' EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

# queue <who> — take a place in line now: TEAM/queue/<nanoseconds>-<pid> (the coordinator's 0-<nanoseconds>-<pid>, ahead of every ship).
# The place goes when the script ends.
# take_lock <who> — wait until every earlier place has gone, then hold the lock: one ship or release at a time across all worktrees,
# first asked first served. A place without its process (killed, crashed) is passed over. Gives up when the head of the line has not
# changed for LQ_LOCK_PATIENCE seconds (90 minutes: a ship's frame check may wait 30 for the GPU measuring lock); LQ_LOCK_POLL is how often it looks.
queue() {
  [ -n "$TICKET" ] && return 0
  # The coordinator's release only merges and deploys: its place sorts before every ship's, so it goes as soon as the lock is free.
  local first=""; [ "$1" = coordinator ] && first=0-
  mkdir -p "$TEAM/queue"; TICKET=$TEAM/queue/$first$(python3 -c 'import time; print(time.time_ns())')-$$
  echo "$1" > "$TICKET"; at_exit 'rm -f "$TICKET"'
}
take_lock() {
  local place head last="" since=$SECONDS holder
  queue "$1"
  while :; do
    for place in "$TEAM"/queue/*-*; do [ -e "$place" ] && ! kill -0 "${place##*-}" 2>/dev/null && rm -f "$place"; done
    head=$(ls "$TEAM/queue" | sort | head -1)
    if [ "$TEAM/queue/$head" = "$TICKET" ] && mkdir "$TEAM/lock" 2>/dev/null; then
      echo $$ > "$TEAM/lock/pid"; echo "$1" > "$TEAM/lock/who"; at_exit 'rm -rf "$TEAM/lock"'
      [ -z "$LOG" ] || echo "$(date +%T) lock taken" >> "$LOG/times"; return 0
    fi
    # A holder that has ended leaves its lock behind.
    holder=$(cat "$TEAM/lock/pid" 2>/dev/null)
    if [ -n "$holder" ] && ! kill -0 "$holder" 2>/dev/null; then rm -rf "$TEAM/lock"; continue; fi
    if [ "$head" != "$last" ]; then
      last=$head; since=$SECONDS
      echo "waiting: $(ls "$TEAM/queue" | sort | sed -n "/^${TICKET##*/}\$/=") in line, $(cat "$TEAM/queue/$head" 2>/dev/null) first"
    fi
    [ $((SECONDS - since)) -lt "${LQ_LOCK_PATIENCE:-5400}" ] || return 1
    sleep "${LQ_LOCK_POLL:-3}"
  done
}

# fast_forward <branch ref> <commit> — move the checked-out branch of the current folder to <commit>, a descendant, and its files
# with it. The branch hooks judge the new commit while the ref moves, which takes a while; `git pull` and `git merge` move the files
# first, so a run stopped during that check left the files at the new commit and the branch at the old one. Here a dry run first
# shows the files can follow, then the ref moves, then the files: a refused or stopped check changes nothing. Changes to files the
# commits do not touch stay. A stop between the last two steps leaves both commits in $TEAM and the next call finishes the files.
fast_forward() {
  local new old from to mark
  mark=$TEAM/fast-forward$(git rev-parse --show-toplevel | tr / -)
  new=$(git rev-parse --verify --quiet "$2^{commit}") || { echo "no commit $2"; return 1; }
  if [ -f "$mark" ]; then
    read -r from to < "$mark"
    if [ "$(git rev-parse HEAD)" = "$to" ]; then git update-index -q --refresh; git read-tree -m -u "$from" "$to" || return 1; fi
    rm -f "$mark"
  fi
  old=$(git rev-parse HEAD)
  [ "$old" = "$new" ] && return 0
  git merge-base --is-ancestor "$old" "$new" || { echo "$1 cannot fast-forward to $2"; return 1; }
  git update-index -q --refresh
  git read-tree -n -m -u "$old" "$new" || return 1
  echo "$old $new" > "$mark"
  git update-ref -m "fast-forward to $2" "$1" "$new" "$old" || { rm -f "$mark"; return 1; }
  git read-tree -m -u "$old" "$new" && rm -f "$mark" && echo "fast-forward ${old:0:7}..${new:0:7}"
}

# latest_migration <ref> — the number of the last file in the drizzle journal, which is what drizzle applies.
# A ref from before the journal gives the highest numbered .sql in db/migrations.
latest_migration() {
  local last; last=$(git show "$1:db/migrations/meta/_journal.json" 2>/dev/null | sed -nE 's/^ *"tag": *"0*([0-9]+)_.*/\1/p' | tail -1)
  [ -n "$last" ] && echo "$last" || git ls-tree --name-only "$1" db/migrations/ | sed -nE 's#^db/migrations/0*([0-9]+)_[^/]*\.sql$#\1#p' | sort -n | tail -1
}

# start_run <role> — a folder of this run's own for its logs (LOG) and temporary files (TMPDIR for every program it starts:
# browser profiles, disposable databases, build scratch). When the script ends the logs become the role's last success or last
# failure, the folder goes once nothing started from it still runs, and the local output limits are applied.
# [로컬 산출물 보관](../../INFRASTRUCTURE-MIGRATION-CANON.md#로컬-산출물-보관)
start_run() {
  RUN_ROLE=$1; RUN=$TEAM/runs/$1-$(date +%Y%m%d-%H%M%S)-$$; LOG=$RUN/logs
  mkdir -p "$LOG" "$RUN/tmp" && export TMPDIR=$RUN/tmp
  # tsc and vite turn on Node's compile cache, which goes to TMPDIR unless told otherwise: one folder for every run instead.
  export NODE_COMPILE_CACHE=$TEAM/cache/node-compile-cache
  at_exit end_run
}

# running_from <folder> — PIDs of processes whose arguments name the folder, such as a browser profile or a database. Only reads.
running_from() { pgrep -f "$1/" | tr '\n' ' ' | sed 's/ $//'; }

end_run() {
  local keep alive left
  keep=$TEAM/log-$RUN_ROLE/last-$([ "$EXIT_CODE" = 0 ] && echo success || echo failure)
  rm -rf "$keep" && mkdir -p "$TEAM/log-$RUN_ROLE" && mv "$LOG" "$keep"
  # the loose logs earlier versions kept
  (cd "$TEAM/log-$RUN_ROLE" && rm -f tsc docs fsd map install merge npm commit build web push pr pull)
  alive=$(running_from "$RUN"); left=$(ls -A "$RUN/tmp" 2>/dev/null | head -5 | tr '\n' ' ' | sed 's/ $//')
  echo "run end: exit $EXIT_CODE, logs in $keep, still running from this run: ${alive:-none}, left in its temporary folder: ${left:-nothing}"
  if [ -z "$alive" ] && [ ! -L "$RUN/tmp" ] && command -v lsof >/dev/null &&
     ! lsof -t +D "$RUN/tmp" 2>/dev/null | grep -q .; then
    du -sk "$RUN/tmp" >> "$TEAM/close.log"
    rm -rf "$RUN/tmp"
    rmdir "$RUN" 2>/dev/null || echo "kept unexpected files in $RUN"
  else
    echo "kept $RUN for review"
  fi
  python3 "$HERE/tools/retention.py" "$TEAM" "$ROOT" ${WT:+--own "$WT"} | tail -6
  echo "exit=$EXIT_CODE run=$RUN remaining=$([ -e "$RUN" ] && echo yes || echo no)" | tee -a "$TEAM/close.log"
  git -C "$ROOT" worktree list
  git -C "$ROOT" branch --list 'ship/*'
  git -C "$ROOT" status --short --branch
  git -C "$ROOT" stash list
  git -C "$ROOT" branch --no-merged develop
  git -C "$ROOT" branch --no-merged main
}

# Remove only this team's disposable checkout when another checkout contains its commit.
close_ship() {
  local folder=$1 branch=$2 pid tip base ignored dirty role candidate
  pid=${branch##*-}
  [[ "$branch" == ship/* && "$pid" =~ ^[0-9]+$ && "$folder" == "$TEAM"/runs/*-"$pid"/ship ]] || return 1
  [ "$pid" = "$$" ] || ! kill -0 "$pid" 2>/dev/null || return 1
  [ -f "$folder/.git" ] && [ ! -L "$folder" ] || return 1
  [ "$(git -C "$folder" rev-parse --path-format=absolute --git-common-dir)" = "$COMMON" ] || return 1
  [ "$(git -C "$folder" branch --show-current)" = "$branch" ] || return 1
  [ -z "$(running_from "$folder")" ] || return 1
  dirty=$(git -C "$folder" status --porcelain --untracked-files=all) || return 1
  [ -z "$dirty" ] || return 1
  ignored=$(git -C "$folder" ls-files --others --ignored --exclude-standard --directory) || return 1
  if printf '%s\n' "$ignored" | grep -Ev '^($|node_modules/|[.]next/|[.]open-next/|public/game-(map|mode)/|game-map/[.]bake/|next-env[.]d[.]ts$|tsconfig[.]tsbuildinfo$|(.*/)?__pycache__/)' | grep -q .; then return 1; fi
  tip=$(git -C "$folder" rev-parse HEAD) || return 1
  base=$ROOT
  if ! git -C "$base" merge-base --is-ancestor "$tip" HEAD; then
    role=${branch#ship/}; role=${role%-*}
    base=
    while IFS= read -r candidate; do
      [[ "$candidate" == "worktree "* ]] || continue
      candidate=${candidate#worktree }
      [[ "$(git -C "$candidate" branch --show-current)" == feat/"$role"-* ]] || continue
      if git -C "$candidate" merge-base --is-ancestor "$tip" HEAD; then base=$candidate; break; fi
    done < <(git -C "$ROOT" worktree list --porcelain)
    [ -n "$base" ] || return 1
  fi
  command -v lsof >/dev/null || return 1
  if lsof -t +D "$folder" 2>/dev/null | grep -q .; then return 1; fi
  du -sk "$folder" >> "$TEAM/close.log"
  git -C "$base" worktree remove "$folder" || return 1
  [ ! -e "$folder" ] && [ "$(git -C "$base" rev-parse "refs/heads/$branch")" = "$tip" ] || return 1
  git -C "$base" branch -q -d "$branch" || return 1
  echo "removed $branch $tip $folder" >> "$TEAM/close.log"
}
