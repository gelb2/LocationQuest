#!/bin/bash
# release.sh "<제목>" [applied version] — merge the verified develop into main, update the local main and deploy.
# With a database change in develop it stops until the version production has is given.
# A coordinator hold (<git common dir>/team/hold-release holding the reason) keeps production where it is; develop still takes merges.
COMMON=$(git rev-parse --path-format=absolute --git-common-dir) || exit 1
if [ -f "$COMMON/team/hold-release" ]; then echo "RELEASE HELD by the coordinator: $(cat "$COMMON/team/hold-release"). Merged to develop only."; exit 0; fi
cd "$(dirname "$COMMON")" || exit 1
[ "$(git branch --show-current)" = develop ] && [ -z "$(git status --porcelain)" ] || { echo "develop must be clean"; exit 1; }
git fetch -q --prune
DB=$(git diff --name-only origin/main origin/develop -- db/migrations db/runtime-grants.sql)
LATEST=$(git ls-tree --name-only origin/develop db/migrations/ | sed -E 's#.*/0*([0-9]+)_.*#\1#' | sort -n | tail -1)
if [ -n "$DB" ] && [ "$2" != "$LATEST" ]; then
  echo "HELD: merged to develop, but production needs database version $LATEST first. The coordinator applies it and runs release.sh \"$1\" $LATEST"; echo "$DB"; exit 0
fi
if ! git diff --quiet origin/main origin/develop; then
  U=$(gh pr create --base main --head develop --title "릴리스: $1" --body "검증한 \`develop\`을 \`main\`에 병합합니다.

🤖 Generated with [Claude Code](https://claude.com/claude-code)" | tail -1)
  gh pr merge "$U" --merge >/dev/null 2>&1; echo "$U $(gh pr view "$U" --json state --jq .state)"
  git fetch -q --prune; git fetch origin main:main >/dev/null 2>&1
fi
git diff --quiet origin/main origin/develop && echo "main = develop" || { echo "main differs from develop"; exit 1; }
OUT=$(vercel deploy --prod --yes 2>&1); echo "$OUT" | grep -E 'readyState|rror' | head -3
echo "$OUT" | grep -qE '"readyState": *"READY"' || { echo "DEPLOY FAILED: production still runs the previous version. See: vercel inspect <url> --logs"; exit 1; }
