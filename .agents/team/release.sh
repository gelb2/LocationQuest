#!/bin/bash
# release.sh "<제목>" [applied version] — merge the verified develop into main, update the local main and deploy.
# ship.sh and unhold.sh call it while they hold the team lock. Run unhold.sh rather than this by hand.
# A newer migration in develop, or changed runtime grants, goes to production's database first: this Mac applies it with drizzle and
# the grants through `vercel env run -e production`, with the owner's direct connection the Vercel Neon integration keeps in production's
# variables, and main follows only when that succeeded. Without that variable the release stops at develop (HELD).
# [운영 DB 마이그레이션](../../INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션)
# A coordinator hold ($TEAM/hold-release holding the reason) keeps production where it is; develop still takes merges.
# Production is the Cloudflare worker `locationquest` (wrangler.jsonc); its database owner's address still comes from Vercel's Neon integration.
# The old vercel.app address only redirects here (cloudflare/old-address).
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
# With the map store on (map-store.json), its cities' map files go to Cloudflare R2 before main moves and stay out of the worker's files.
# Hashed files go first; the lists and manifests go under a new edition that only this release's deployment reads (LQ_MAP_EDITION). A
# release that stops after the upload leaves production reading its own edition. [Cloudflare R2 지도 저장소](../../INFRASTRUCTURE-MIGRATION-CANON.md#cloudflare-r2-지도-저장소)
STORED=$([ -f map-store.json ] && node -e "const s = require('./map-store.json'); if (s.enabled) console.log(s.cities.map(c => '/game-map/public/cities/' + c).join(' '))")
# The worker's whole build first: a build that fails leaves main, the database and production as they are. It packs Gwangju's map layers,
# leaves the store's cities out and refuses more files than the free plan takes (cloudflare/build.mjs).
BUILT=$(mktemp) || exit 1
at_exit 'rm -f "$BUILT"'
npm run -s build:cloudflare > "$BUILT" 2>&1 || { echo "DEPLOY STOPPED before main: the worker's build failed."; tail -8 "$BUILT" | cut -c1-300; exit 1; }
grep -a '^정적 파일' "$BUILT"
# The game just built must not draw more triangles or draw calls than the version in production at the recorded places.
# [새 그래픽을 넣는 조건](../../design/RENDERING-STRATEGY-CANON.md#새-그래픽을-넣는-조건)
npm run -s check:draw-budget > "$BUILT" 2>&1 || { echo "DEPLOY STOPPED before main: the new build draws more than production, or could not be counted."; tail -40 "$BUILT" | cut -c1-300; exit 1; }
# Deploying needs this Mac's own sign-in (wrangler login in this folder); CLOUDFLARE_API_TOKEN in the shell only reaches the map bucket.
CF_HOME=${LQ_CLOUDFLARE_HOME:-$HOME/.local/share/locationquest-cloudflare}
cloudflare() { env -u CLOUDFLARE_API_TOKEN -u CF_API_TOKEN HOME="$CF_HOME" XDG_CONFIG_HOME="$CF_HOME/.config" WRANGLER_HIDE_BANNER=true WRANGLER_SEND_METRICS=false CI=1 node_modules/.bin/wrangler "$@"; }
cloudflare whoami 2>&1 | grep -q 'logged in' || { echo "DEPLOY STOPPED before main: not signed in to Cloudflare. Run $CF_HOME/login.sh"; exit 1; }
if [ -n "$STORED" ]; then
  UPLOADED=$(mktemp) || exit 1
  at_exit 'rm -f "$UPLOADED"'
  node scripts/upload-map-store.mjs | tee "$UPLOADED"; UPLOAD_EXIT=${PIPESTATUS[0]}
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
    node scripts/apply-migrations.mjs --apply lq_web_cf lq_inspector_cf "$1"; echo "LQ_MIGRATE_EXIT=$?"' sh "$APPLIED" 2>&1)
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
# The worker was built from this folder's files. They must be main's files: this folder's develop at main's tree, nothing changed.
if [ "$(git rev-parse 'HEAD^{tree}')" != "$(git rev-parse 'origin/main^{tree}')" ] || [ -n "$(git status --porcelain)" ]; then
  echo "DEPLOY STOPPED: this folder ($(git rev-parse --short HEAD)) is not main's tree ($(git rev-parse --short origin/main)). main moved, production did not."
  git status --short | head -5; exit 1
fi
OUT=$(cloudflare deploy ${EDITION:+--var LQ_MAP_EDITION:$EDITION} 2>&1) || { echo "DEPLOY FAILED: production still runs the previous version."; echo "$OUT" | grep -iE 'error|denied' | head -5 | cut -c1-300; exit 1; }
echo "$OUT" | grep -oE 'Current Version ID: .*'
ORIGIN=$(node -e "const s = require('fs').readFileSync('wrangler.jsonc', 'utf8'); console.log(s.match(/LOCATIONQUEST_WEB_ORIGIN\": \"([^\"]+)/)[1])")
for try in 1 2 3 4 5 6; do sleep "${LQ_HEALTH_WAIT:-5}"; HEALTH=$(curl -s -m 30 -o /dev/null -w '%{http_code}' "$ORIGIN/api/health"); [ "$HEALTH" = 200 ] && break; done
[ "$HEALTH" = 200 ] || { echo "DEPLOYED, BUT /api/health ANSWERS $HEALTH. Back to the previous version: wrangler rollback (COORDINATOR.md)"; exit 1; }
echo "$ORIGIN healthy"
[ -z "$EDITION" ] || echo "map edition $EDITION"
# Every production deployment gets the next patch tag (v1.0.1, v1.0.2, ...) on main's commit, with the release title.
# A failed tag leaves the deployment as it is and says so.
git fetch -q --tags origin; LAST=$(git tag -l 'v1.0.*' | sed 's/^v1\.0\.//' | grep -E '^[0-9]+$' | sort -n | tail -1); TAG=v1.0.$(( ${LAST:-0} + 1 ))
git tag -a "$TAG" -m "$1" origin/main && git push -q origin "refs/tags/$TAG" && echo "tag $TAG" || echo "TAG FAILED: $TAG is not on GitHub"
# Older builds go once production runs the new one (scripts/clean-builds). A failure is shown and leaves the release as it is.
CLEAN="$HERE/../../scripts/clean-builds.mjs"
[ -f "$CLEAN" ] && { node "$CLEAN" --apply --why="운영 배포 $TAG" || echo "빌드 정리를 끝내지 못했다. 배포는 끝났다. 다시 하려면 node scripts/clean-builds.mjs --apply"; }
# What this release left on this Mac, to be cleaned up now (AGENTS.md).
bash "$HERE/tools/leftovers.sh"; exit 0
