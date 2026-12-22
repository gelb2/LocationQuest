#!/bin/bash
# The same commands for any block of tiles: cut the sources to it, fill its layers, assemble a tile folder to open.
#   run_set.sh <name> <base tiles folder> <tile,tile,... | c0:r0:c1:r1> [jobs] [raw folder of the tile build: lot numbers for the steep-slope lists]
# e.g. run_set.sh jongno game-map/public/cities/seoul/tiles -15:-4:-11:0
# Each step goes through the machine's queue (heavy.sh compute). Output: F/layers/<tile>/<layer>.json.gz, F/layers/report.json, F/layers-set/<name>/tiles.
set -e
# LQ_STEPS=build,track,assemble runs only those steps (the raw files stay).
name=$1; base=$2; block=$3; jobs=${4:-2}; parcels=${5:-}
here=$(cd "$(dirname "$0")" && pwd)
PY=${LQ_PYTHON:-$HOME/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory/venvs/venv-layers/bin/python}
HEAVY=${LQ_HEAVY:-$HOME/Git/ProjectGameDev-Hub/LocationQuest/game-map/tools/factory/run/heavy.sh}
F=${LQ_FACTORY:-$HOME/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory}
export LQ_BASE_TILES=$base LQ_TILES=$block LQ_RAW=$F/layers/raw-$name LQ_PARCELS=$parcels
cd "$here"
step() { [[ ",${LQ_STEPS:-collect,ingest,build,track,assemble}," == *",$1,"* ]]; }
if step collect; then bash "$HEAVY" compute "$PY" collect_raw.py; fi
if step ingest; then bash "$HEAVY" compute "$PY" ingest.py; fi
if step build; then bash "$HEAVY" compute "$PY" build_layers.py --all --jobs "$jobs"; fi
if step track; then bash "$HEAVY" compute "$PY" track_reads.py "${FACTORY_RUN:-$(date +%Y%m%d-%H%M)-layers-$name}"; fi
if step assemble; then bash "$HEAVY" compute "$PY" assemble_tiles.py "$F/layers-set/$name/tiles"; fi
