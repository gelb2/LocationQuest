#!/bin/bash
# release.sh "<제목>" [applied version] — merge the verified develop into main, update the local main and deploy.
# ship.sh and unhold.sh call it while they hold the team lock. Run unhold.sh rather than this by hand.
# With a database change in develop it stops until the version production has is given.
# A coordinator hold ($TEAM/hold-release holding the reason) keeps production where it is; develop still takes merges.
# LQ_DEPLOY_LIMIT_MB (default 300) is the most the deployment may upload, LQ_DEPLOY_LIMIT_FILES (default 15000, the CLI's own limit) the most files.
HERE=$(cd "$(dirname "$0")" && pwd); . "$HERE/common.sh"
if [ -f "$TEAM/hold-release" ]; then echo "RELEASE HELD by the coordinator: $(cat "$TEAM/hold-release"). Merged to develop only."; exit 0; fi
cd "$ROOT" || exit 1
[ "$(git branch --show-current)" = develop ] && [ -z "$(git status --porcelain)" ] || { echo "develop must be clean"; git status --short | head -5; exit 1; }
git fetch -q --prune
# Only the numbered SQL files and the grants change the production database. A README beside them does not.
DB=$(git diff --name-only origin/main origin/develop -- 'db/migrations/[0-9]*.sql' db/runtime-grants.sql)
LATEST=$(latest_migration origin/develop)
if [ -n "$DB" ] && [ "$2" != "$LATEST" ]; then
  echo "HELD: merged to develop, but production needs database version $LATEST first. The coordinator applies it and runs unhold.sh $LATEST \"$1\""; echo "$DB"; exit 0
fi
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
