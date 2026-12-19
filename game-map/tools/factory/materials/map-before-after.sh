#!/bin/bash
# 지도에 붙인 상태의 고치기 전후: 같은 기준 커밋(HEAD)의 지도를 /tmp/lq-before에 풀어 빌드하고, 작업 폴더의 지도를 빌드해 같은 지점을 같은 카메라로 찍는다.
#   bash game-map/tools/factory/materials/map-before-after.sh <출력 폴더>      (순서표: heavy.sh browser로 한 번에)
set -e
ROOT=$(cd "$(dirname "$0")/../../../.." && pwd); OUT=${1:-/tmp/ba}; BEFORE=/tmp/lq-before
mkdir -p "$OUT/before" "$OUT/after"
if [ ! -d $BEFORE/game-map ]; then mkdir -p $BEFORE && git -C "$ROOT" archive HEAD game-map package.json package-lock.json | tar -x -C $BEFORE && ln -sfn "$ROOT/node_modules" $BEFORE/node_modules; fi
(cd $BEFORE/game-map && "$ROOT/node_modules/.bin/vite" build --base /game-map/ --outDir ../public/game-map --emptyOutDir > "$OUT/before-build.log" 2>&1)
(cd "$ROOT/game-map" && "$ROOT/node_modules/.bin/vite" build --base /game-map/ --outDir ../public/game-map --emptyOutDir > "$OUT/after-build.log" 2>&1)
SPOTS=("경안동주민센터=37.410903,127.257652" "금호리첸시아=37.409368,127.256308" "광주종합터미널=37.408807,127.261098" "안국동사거리=37.57461,126.98272@seoul" "낙원상가=37.57376,126.987417@seoul" "종각역=37.570271,126.981628@seoul")
for T in day dusk; do
  node "$ROOT/game-map/tools/factory/materials/gwangju-shot.mjs" "$OUT/before" $BEFORE/public "${SPOTS[@]}" --time=$T
  node "$ROOT/game-map/tools/factory/materials/gwangju-shot.mjs" "$OUT/after" "$ROOT/public" "${SPOTS[@]}" --time=$T
done

mkdir -p /Users/sokol/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory/materials/before-after && cp -R "$OUT"/. /Users/sokol/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory/materials/before-after/
