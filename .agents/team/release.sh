#!/bin/bash
# release.sh "<제목>" [applied version] — merge the verified develop into main, update the local main and deploy.
# ship.sh and unhold.sh call it while they hold the team lock. Run unhold.sh rather than this by hand.
# A newer migration in develop, or changed runtime grants, goes to production's database first: this Mac applies it with drizzle and
# the grants through `vercel env run -e production`, with the owner's direct connection the Vercel Neon integration keeps in production's
# variables, and main follows only when that succeeded. Without that variable the release stops at develop (HELD).
# [운영 DB 마이그레이션](../../INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션)
# A coordinator hold ($TEAM/hold-release holding the reason) keeps production where it is; develop still takes merges.
# LQ_DEPLOY_LIMIT_MB (default 300) is the most the deployment may upload, LQ_DEPLOY_LIMIT_FILES (default 15000, the CLI's own limit) the most files.
HERE=$(cd "$(dirname "$0")" && pwd); . "$HERE/common.sh"
# Only under the team lock, held by this run's ship.sh or unhold.sh (an ancestor of this process). Run directly, it would race a ship.
owns_lock() {
  local pid=$$ holder; holder=$(cat "$TEAM/lock/pid" 2>/dev/null) || return 1
  while [ -n "$pid" ] && [ "$pid" -gt 1 ]; do [ "$pid" = "$holder" ] && return 0; pid=$(ps -o ppid= -p "$pid" | tr -d ' '); done
  return 1
}
owns_lock || { echo "release.sh runs only under the team lock, from ship.sh or unhold.sh. By hand: bash .agents/team/unhold.sh [<applied version>] \"<title>\""; exit 1; }
if [ -f "$TEAM/hold-release" ]; then echo "RELEASE HELD by the coordinator: $(cat "$TEAM/hold-release"). Merged to develop only."; exit 0; fi
cd "$ROOT" || exit 1
[ "$(git branch --show-current)" = develop ] && [ -z "$(git status --porcelain)" ] || { echo "develop must be clean"; git status --short | head -5; exit 1; }
git fetch -q --prune || exit 1
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/develop)" ] || { echo "DEPLOY STOPPED: this folder differs from origin/develop"; exit 1; }
# With the map store on (map-store.json), its cities' map files go to Cloudflare R2 before main moves and stay out of the Vercel upload.
# Hashed files go first; the lists and manifests go under a new edition that only this release's deployment reads (LQ_MAP_EDITION). A
# release that stops after the upload leaves production reading its own edition. [Cloudflare R2 지도 저장소](../../INFRASTRUCTURE-MIGRATION-CANON.md#cloudflare-r2-지도-저장소)
STORED=$([ -f map-store.json ] && node -e "const s = require('./map-store.json'); if (s.enabled) console.log(s.cities.map(c => '/game-map/public/cities/' + c).join(' '))")
KEEP_OUT=(); for path in $STORED; do KEEP_OUT+=(--exclude="$path"); done
# The CLI uploads every file .vercelignore leaves, whether git ignores it or not. A forgotten data folder once made that 5.5GB.
# This lists the same files: an empty index makes every file untracked, and only .vercelignore and the CLI's own defaults exclude.
# Gwangju's map layers go up gzip-packed, their plain files stay out (scripts/pack-deploy.mjs). The packed copies are git-ignored and go at the end.
PLAIN=$(mktemp)
if [ -f scripts/pack-deploy.mjs ]; then
  at_exit "node '$ROOT/scripts/pack-deploy.mjs' --clean"
  node scripts/pack-deploy.mjs > "$PLAIN" || { echo "DEPLOY STOPPED before main: packing the map layers failed"; exit 1; }
  KEEP_OUT+=(--exclude-from="$PLAIN")
fi
LIMIT=${LQ_DEPLOY_LIMIT_MB:-300}; MAXFILES=${LQ_DEPLOY_LIMIT_FILES:-15000}
SIZES=$(GIT_INDEX_FILE=$(mktemp -u) git ls-files -z --others --exclude-from=.vercelignore --exclude=node_modules --exclude=.git \
  --exclude=.next --exclude=.vercel --exclude=.cache --exclude=.venv --exclude=__pycache__ --exclude=.DS_Store "${KEEP_OUT[@]}" | xargs -0 stat -f '%z %N')
MB=$(echo "$SIZES" | awk '{ total += $1 } END { printf "%d", total / 1e6 }'); FILES=$(echo "$SIZES" | grep -c .)
if [ "$MB" -gt "$LIMIT" ] || [ "$FILES" -gt "$MAXFILES" ]; then
  echo "DEPLOY STOPPED before main: the upload would be ${MB}MB in ${FILES} files, over ${LIMIT}MB or ${MAXFILES} files. Largest folders, to add to .vercelignore:"
  echo "$SIZES" | awk '{ n = split($2, part, "/"); key = n > 2 ? part[1] "/" part[2] : part[1]; size[key] += $1; count[key]++ } END { for (k in size) printf "%8.1fMB %6d files %s\n", size[k] / 1e6, count[k], k }' | sort -rn | head -5
  exit 1
fi
if [ -n "$STORED" ]; then
  BUILT=$(mktemp)
  npm run -s build:map > "$BUILT" 2>&1 || { echo "MAP STORE: the map build failed. main and production are unchanged."; tail -5 "$BUILT" | cut -c1-300; exit 1; }
  UPLOADED=$(mktemp); node scripts/upload-map-store.mjs | tee "$UPLOADED"; UPLOAD_EXIT=${PIPESTATUS[0]}
  EDITION=$(sed -n 's/^LQ_MAP_EDITION=\([0-9a-f]\{12\}\)$/\1/p' "$UPLOADED")
  [ "$UPLOAD_EXIT" = 0 ] && [ -n "$EDITION" ] || { echo "MAP STORE UPLOAD FAILED: main, production and the map edition production reads are unchanged. Hashed files that went up stay unused."; exit 1; }
fi
# Production runs main, so its database stands at main's last migration. The database goes first; old code keeps working on it.
APPLIED=$(latest_migration origin/main); LATEST=$(latest_migration origin/develop)
GRANTS=$(git diff --name-only origin/main origin/develop -- db/runtime-grants.sql)
if { [ "$APPLIED" != "$LATEST" ] || [ -n "$GRANTS" ]; } && [ "$2" != "$LATEST" ]; then
  echo "production database $APPLIED -> $LATEST: applying from this Mac (vercel env run -e production)"
  # The address stays in the child's environment: only the variable's presence, the tool's own lines and its exit code come back.
  # apply-migrations refuses unless production stands at $APPLIED, and rolls every file of the run back when one fails.
  OUT=$(vercel env run -e production -- sh -c '[ -n "$LQ_NEON_DATABASE_URL_UNPOOLED" ] || { echo LQ_NO_OWNER; exit 64; }
    node scripts/apply-migrations.mjs --apply lq_web lq_inspector "$1"; echo "LQ_MIGRATE_EXIT=$?"' sh "$APPLIED" 2>&1)
  if echo "$OUT" | grep -qx LQ_NO_OWNER; then
    echo "HELD: merged to develop, but production needs database version $LATEST first, and production's variables have no LQ_NEON_DATABASE_URL_UNPOOLED. The coordinator applies it as INFRASTRUCTURE-MIGRATION-CANON.md says and runs unhold.sh $LATEST \"$1\""; exit 0
  fi
  if ! echo "$OUT" | grep -qx 'LQ_MIGRATE_EXIT=0'; then
    echo "MIGRATION FAILED: main and production are unchanged."; echo "$OUT" | grep -v '^LQ_' | tail -8 | cut -c1-300; exit 1
  fi
  # The tool's own lines: the connection, each file's rehearsal (rows it changed, rolled back) and application, the grants, `admin`.
  echo "$OUT" | grep -E '^(연결|[0-9]{3}_[a-z0-9_]+ (시험 실행|적용)|실행 권한 적용|판본 |최고관리자 )' | cut -c1-600
  echo "production database at $LATEST"
fi
if ! git diff --quiet origin/main origin/develop; then
  U=$(gh pr create --base main --head develop --title "릴리스: $1" --body "검증한 \`develop\`을 \`main\`에 병합합니다.

🤖 Generated with [Claude Code](https://claude.com/claude-code)" | tail -1)
  gh pr merge "$U" --merge --match-head-commit "$(git rev-parse HEAD)" >/dev/null 2>&1; echo "$U $(gh pr view "$U" --json state --jq .state)"
  git fetch -q --prune; git fetch origin main:main >/dev/null 2>&1
fi
git diff --quiet origin/main origin/develop && echo "main = develop" || { echo "main differs from develop"; exit 1; }
# The CLI uploads the files of this folder, not main. They must be main's files: this folder's develop at main's tree, nothing changed.
if [ "$(git rev-parse 'HEAD^{tree}')" != "$(git rev-parse 'origin/main^{tree}')" ] || [ -n "$(git status --porcelain)" ]; then
  echo "DEPLOY STOPPED: this folder ($(git rev-parse --short HEAD)) is not main's tree ($(git rev-parse --short origin/main)). main moved, production did not."
  git status --short | head -5; exit 1
fi
echo "upload ${MB}MB, ${FILES} files"
if [ -n "$STORED" ] || [ -s "$PLAIN" ]; then
  # Only for the upload: the CLI reads .vercelignore, and the store's cities are not in it while the store is off.
  IGNORED=$(mktemp); cp .vercelignore "$IGNORED"; at_exit "cp '$IGNORED' '$ROOT/.vercelignore'"
  { for path in $STORED; do echo "$path"; done; cat "$PLAIN"; } >> .vercelignore
fi
OUT=$(vercel deploy --prod --yes ${EDITION:+--build-env LQ_MAP_EDITION=$EDITION} 2>&1); echo "$OUT" | grep -E 'readyState|rror' | head -3
echo "$OUT" | grep -qE '"readyState": *"READY"' || { echo "DEPLOY FAILED: production still runs the previous version and its map edition. See: vercel inspect <url> --logs"; exit 1; }
[ -z "$EDITION" ] || echo "map edition $EDITION"
# Every production deployment gets the next patch tag (v1.0.1, v1.0.2, ...) on main's commit, with the release title.
# A failed tag leaves the deployment as it is and says so.
git fetch -q --tags origin; LAST=$(git tag -l 'v1.0.*' | sed 's/^v1\.0\.//' | grep -E '^[0-9]+$' | sort -n | tail -1); TAG=v1.0.$(( ${LAST:-0} + 1 ))
git tag -a "$TAG" -m "$1" origin/main && git push -q origin "refs/tags/$TAG" && echo "tag $TAG" || echo "TAG FAILED: $TAG is not on GitHub"
