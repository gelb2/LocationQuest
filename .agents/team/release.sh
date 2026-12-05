#!/bin/bash
# release.sh "<제목>" [applied version] — merge the verified develop into main, update the local main and deploy.
# ship.sh and unhold.sh call it while they hold the team lock. Run unhold.sh rather than this by hand.
# A newer migration in develop, or changed runtime grants, goes to production's database first: the migrate.yml workflow on develop
# applies it with drizzle and the grants, and main follows only when that succeeded. Without the owner secret the release stops
# at develop (HELD) until the coordinator applies the SQL in the editor and gives the version it reached.
# A coordinator hold ($TEAM/hold-release holding the reason) keeps production where it is; develop still takes merges.
# LQ_DEPLOY_LIMIT_MB (default 300) is the most the deployment may upload, LQ_DEPLOY_LIMIT_FILES (default 15000, the CLI's own limit) the most files.
HERE=$(cd "$(dirname "$0")" && pwd); . "$HERE/common.sh"
if [ -f "$TEAM/hold-release" ]; then echo "RELEASE HELD by the coordinator: $(cat "$TEAM/hold-release"). Merged to develop only."; exit 0; fi
cd "$ROOT" || exit 1
[ "$(git branch --show-current)" = develop ] && [ -z "$(git status --porcelain)" ] || { echo "develop must be clean"; git status --short | head -5; exit 1; }
git fetch -q --prune
# The CLI uploads every file .vercelignore leaves, whether git ignores it or not. A forgotten data folder once made that 5.5GB.
# This lists the same files: an empty index makes every file untracked, and only .vercelignore and the CLI's own defaults exclude.
LIMIT=${LQ_DEPLOY_LIMIT_MB:-300}; MAXFILES=${LQ_DEPLOY_LIMIT_FILES:-15000}
SIZES=$(GIT_INDEX_FILE=$(mktemp -u) git ls-files -z --others --exclude-from=.vercelignore --exclude=node_modules --exclude=.git \
  --exclude=.next --exclude=.vercel --exclude=.cache --exclude=.venv --exclude=__pycache__ --exclude=.DS_Store | xargs -0 stat -f '%z %N')
MB=$(echo "$SIZES" | awk '{ total += $1 } END { printf "%d", total / 1e6 }'); FILES=$(echo "$SIZES" | grep -c .)
if [ "$MB" -gt "$LIMIT" ] || [ "$FILES" -gt "$MAXFILES" ]; then
  echo "DEPLOY STOPPED before main: the upload would be ${MB}MB in ${FILES} files, over ${LIMIT}MB or ${MAXFILES} files. Largest folders, to add to .vercelignore:"
  echo "$SIZES" | awk '{ n = split($2, part, "/"); key = n > 2 ? part[1] "/" part[2] : part[1]; size[key] += $1; count[key]++ } END { for (k in size) printf "%8.1fMB %6d files %s\n", size[k] / 1e6, count[k], k }' | sort -rn | head -5
  exit 1
fi
# Production runs main, so its database stands at main's last migration. The database goes first; old code keeps working on it.
APPLIED=$(latest_migration origin/main); LATEST=$(latest_migration origin/develop)
GRANTS=$(git diff --name-only origin/main origin/develop -- db/runtime-grants.sql)
if { [ "$APPLIED" != "$LATEST" ] || [ -n "$GRANTS" ]; } && [ "$2" != "$LATEST" ]; then
  echo "production database $APPLIED -> $LATEST: running migrate.yml on develop"
  SINCE=$(date -u -v-60S +%Y-%m-%dT%H:%M:%SZ)
  OUT=$(gh workflow run migrate.yml --ref develop -f expected="$APPLIED" 2>&1); RUN=$(echo "$OUT" | grep -oE 'actions/runs/[0-9]+' | grep -oE '[0-9]+$' | tail -1)
  for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
    [ -n "$RUN" ] && break; sleep 5
    RUN=$(gh run list --workflow migrate.yml --branch develop --event workflow_dispatch --limit 5 --json databaseId,createdAt --jq "[.[] | select(.createdAt >= \"$SINCE\")][0].databaseId // empty")
  done
  [ -n "$RUN" ] || { echo "MIGRATION NOT STARTED: main and production are unchanged. $OUT"; exit 1; }
  gh run watch "$RUN" --exit-status --interval 10 > /dev/null 2>&1
  if [ "$(gh run view "$RUN" --json conclusion --jq .conclusion)" != success ]; then
    if [ "$(gh run view "$RUN" --json jobs --jq '[.jobs[].steps[] | select(.conclusion == "failure") | .name][0]')" = "소유자 연결 확인" ]; then
      echo "HELD: merged to develop, but production needs database version $LATEST first, and the repository has no NEON_OWNER_DATABASE_URL secret. The coordinator applies it in the SQL editor and runs unhold.sh $LATEST \"$1\""; exit 0
    fi
    echo "MIGRATION FAILED: main and production are unchanged. See: gh run view $RUN --log-failed"; exit 1
  fi
  echo "production database at $LATEST (run $RUN)"
fi
if ! git diff --quiet origin/main origin/develop; then
  U=$(gh pr create --base main --head develop --title "릴리스: $1" --body "검증한 \`develop\`을 \`main\`에 병합합니다.

🤖 Generated with [Claude Code](https://claude.com/claude-code)" | tail -1)
  gh pr merge "$U" --merge >/dev/null 2>&1; echo "$U $(gh pr view "$U" --json state --jq .state)"
  git fetch -q --prune; git fetch origin main:main >/dev/null 2>&1
fi
git diff --quiet origin/main origin/develop && echo "main = develop" || { echo "main differs from develop"; exit 1; }
echo "upload ${MB}MB, ${FILES} files"
OUT=$(vercel deploy --prod --yes 2>&1); echo "$OUT" | grep -E 'readyState|rror' | head -3
echo "$OUT" | grep -qE '"readyState": *"READY"' || { echo "DEPLOY FAILED: production still runs the previous version. See: vercel inspect <url> --logs"; exit 1; }
