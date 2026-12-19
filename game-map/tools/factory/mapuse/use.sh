#!/bin/bash
# 실행기의 마지막 일: 발행한 지도를 빌드해 한 번 열고, 정한 자리를 한 번에 찍고, 건물마다 무엇으로 그렸는지 F/run/use/<조각>.json에 적는다.
#   bash use.sh <구역>   (지금은 청량리 자리만 정해져 있다)
set -e
[ "$1" = cheongnyangni ] || { echo "촬영 자리가 정해지지 않은 구역: $1"; exit 1; }
here=$(cd "$(dirname "$0")" && pwd); cd "$here/../../../.."
npm run -s build:map > /dev/null
SHAPES=0 USE=1 LIGHTS=day node game-map/tools/factory/mapuse/cheongnyangni-shots.mjs "${LQ_FACTORY_CACHE:-$PWD/game-map/.terrain-cache}/seoul/factory/run/photos"
