#!/bin/bash
# Merge the verified develop into main, update the local main and deploy.
cd "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")" || exit 1
[ "$(git branch --show-current)" = develop ] && [ -z "$(git status --porcelain)" ] || { echo "develop must be clean"; exit 1; }
git fetch -q --prune
if ! git diff --quiet origin/main origin/develop; then
  U=$(gh pr create --base main --head develop --title "릴리스: $1" --body "검증한 \`develop\`을 \`main\`에 병합합니다.

🤖 Generated with [Claude Code](https://claude.com/claude-code)" | tail -1)
  gh pr merge "$U" --merge >/dev/null 2>&1; echo "$U $(gh pr view "$U" --json state --jq .state)"
  git fetch -q --prune; git fetch origin main:main >/dev/null 2>&1
fi
git diff --quiet origin/main origin/develop && echo "main = develop" || { echo "main differs from develop"; exit 1; }
OUT=$(vercel deploy --prod --yes 2>&1); echo "$OUT" | grep -E 'readyState|rror' | head -3
echo "$OUT" | grep -qE '"readyState": *"READY"' || { echo "DEPLOY FAILED: production still runs the previous version. See: vercel inspect <url> --logs"; exit 1; }
