#!/bin/bash
# 병합 전 확인 한 줄: 전 판(origin/develop)과 이 폴더를 빌드해 광주·남산·종로 여덟 구도 전후(오류 줄 포함)를 대조하고, 설정 파일 하나만 걸린 청량리에서 평화의전당 낮 그림을 찍는다.
#   bash game-map/tools/factory/mapuse/pr-check.sh <출력 폴더>   (저장소 맨 위 폴더에서, heavy.sh browser 안에서 돌린다)
set -euo pipefail
if [[ $# != 1 || -z ${1:-} ]]; then echo "사용법: $0 <출력 폴더>" >&2; exit 2; fi
HERE=$(pwd -P)
OUT=$1
[[ $OUT == /* ]] || OUT="$HERE/$OUT"
mkdir -p "$OUT"

# 호출자가 지정한 BASE나 공용 폴더에 손대지 않는다. 이번 실행이 만든 폴더만 지운다.
TMP_ROOT=$(CDPATH= cd -- "${TMPDIR:-/tmp}" && pwd -P)
WORK=$(mktemp -d "$TMP_ROOT/lq-mapuse.XXXXXXXX")
readonly WORK
cleanup() {
  if [[ -d $WORK && ! -L $WORK && -O $WORK && -f "$WORK/.owner-$$" ]]; then
    rm -rf -- "$WORK"
  else
    echo "임시 폴더 소유 확인 실패: $WORK" >&2
    exit 1
  fi
}
trap cleanup EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM
: > "$WORK/.owner-$$"
BASE="$WORK/checkout"
mkdir "$BASE"
git archive origin/develop | tar -x -C "$BASE"
ln -s "$HERE/node_modules" "$BASE/node_modules"
(cd "$BASE" && npm run -s build:map > "$OUT.base-build.log" 2>&1)
npm run -s build:map > "$OUT.build.log" 2>&1
node game-map/tools/factory/mapuse/unchanged-check.mjs "$BASE" "$HERE" "$OUT/unchanged"
SHAPES=0 ONLY='평화의전당 정면' LIGHTS=day COUNT=0 node game-map/tools/factory/mapuse/cheongnyangni-shots.mjs "$OUT/peace"
