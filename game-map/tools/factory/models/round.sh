#!/bin/bash
# 한 바퀴: 카메라 풀기 → 같은 화각으로 찍기 → 나란히·반투명 겹침 그림.
#   round.sh <모형 이름 또는 부품 모형.json> <점.json> <더 찍을 구도.json 또는 -> <출력 폴더>
# PYTHON(numpy, scipy, pillow가 있는 파이썬)과 RUN(무거운 명령의 순서표, 없으면 바로 실행)을 환경 변수로 준다.
set -e
here=$(cd "$(dirname "$0")" && pwd); model=$1 points=$2 extra=$3 out=$4; py=${PYTHON:-python3}
mkdir -p "$out"; "$py" "$here/solve.py" "$points" "$out/shots.json"
[ "$extra" = - ] || "$py" -c "import json,sys; a=json.load(open(sys.argv[1]))+json.load(open(sys.argv[2])); json.dump(a,open(sys.argv[1],'w'),ensure_ascii=False,indent=1)" "$out/shots.json" "$extra"
$RUN node "$here/shoot.mjs" "$model" "$out/shots.json" "$out"
"$py" "$here/pair.py" "$out/shots.json" "$out" blend
