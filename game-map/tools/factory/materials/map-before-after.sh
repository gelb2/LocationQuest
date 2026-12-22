#!/bin/bash
# 지도에 붙인 상태의 고치기 전후: 시작한 시점의 HEAD와 작업 폴더의 지도를 각각 빌드해 같은 지점을 같은 카메라로 찍는다.
#   bash game-map/tools/factory/materials/map-before-after.sh <출력 폴더>      (순서표: heavy.sh browser로 한 번에)
set -euo pipefail
ROOT=$(CDPATH= cd -- "$(dirname "$0")/../../../.." && pwd -P)
REV=$(git -C "$ROOT" rev-parse --verify 'HEAD^{commit}')
TMP_ROOT=$(CDPATH= cd -- "${TMPDIR:-/tmp}" && pwd -P)
WORK=$(mktemp -d "$TMP_ROOT/lq-before.XXXXXXXX")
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
BEFORE="$WORK/checkout"
OUT="$WORK/evidence"
mkdir -p "$BEFORE" "$OUT/before" "$OUT/after"
printf '%s\n' "$REV" > "$OUT/before-head.txt"
# 지도 진입과 전투가 불러오는 공용 코드도 기준 커밋에서 가져온다.
git -C "$ROOT" archive "$REV" game-map game-mode/src game-mode/index.html game-mode/style.css src/shared/server/map-entry.mjs package.json package-lock.json | tar -x -C "$BEFORE"
ln -s "$ROOT/node_modules" "$BEFORE/node_modules"
build_map() {
  (cd "$1/game-map" && "$ROOT/node_modules/.bin/vite" build --base /game-map/ --outDir "$WORK/$2/game-map" --emptyOutDir) > "$OUT/$2-build.log" 2>&1 || {
    tail -n 20 "$OUT/$2-build.log" >&2
    return 1
  }
}
build_map "$BEFORE" before
build_map "$ROOT" after
SPOTS=("경안동주민센터=37.410903,127.257652" "금호리첸시아=37.409368,127.256308" "광주종합터미널=37.408807,127.261098" "안국동사거리=37.57461,126.98272@seoul" "낙원상가=37.57376,126.987417@seoul" "종각역=37.570271,126.981628@seoul")
for T in day dusk; do
  suffix=""
  [[ $T == day ]] || suffix="-$T"
  for phase in before after; do
    node "$ROOT/game-map/tools/factory/materials/gwangju-shot.mjs" "$OUT/$phase" "$WORK/$phase" "${SPOTS[@]}" --time="$T"
    for spot in "${SPOTS[@]}"; do
      image="$OUT/$phase/${spot%%=*}$suffix.png"
      [[ -s $image ]] || { echo "그림 누락: $image" >&2; exit 1; }
    done
  done
done

[[ $(git -C "$ROOT" rev-parse --verify 'HEAD^{commit}') == "$REV" ]] || { echo "검사 중 HEAD가 바뀌었습니다." >&2; exit 1; }
KEEP="${FACTORY_CACHE:-${LQ_FACTORY_CACHE:-$ROOT/game-map/.terrain-cache}}/seoul/factory/materials/before-after"
for destination in "$KEEP" "${1:-}"; do
  [[ -n $destination ]] || continue
  mkdir -p "$destination"
  cp -R "$OUT"/. "$destination"/
done
