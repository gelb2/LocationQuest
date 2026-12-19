#!/bin/bash
# 병합 전 확인 한 줄: 전 판(origin/develop)과 이 폴더를 빌드해 광주·남산·종로 여덟 구도 전후(오류 줄 포함)를 대조하고, 설정 파일 하나만 걸린 청량리에서 평화의전당 낮 그림을 찍는다.
#   bash tools/factory/mapuse/pr-check.sh <출력 폴더>   (저장소 맨 위 폴더에서, heavy.sh browser 안에서 돌린다)
set -e
OUT=$1; BASE=${BASE:-$HOME/.claude/jobs/da970725/tmp/mapuse-base}; HERE=$(pwd)
rm -rf "$BASE"; mkdir -p "$BASE"; git archive origin/develop | tar -x -C "$BASE"; ln -sfn "$HERE/node_modules" "$BASE/node_modules"
(cd "$BASE" && npm run -s build:map > "$OUT.base-build.log" 2>&1)
npm run -s build:map > "$OUT.build.log" 2>&1
node game-map/tools/factory/mapuse/unchanged-check.mjs "$BASE" "$HERE" "$OUT/unchanged"
SHAPES=0 ONLY='평화의전당 정면' LIGHTS=day COUNT=0 node game-map/tools/factory/mapuse/cheongnyangni-shots.mjs "$OUT/peace"
rm -rf "$BASE"
