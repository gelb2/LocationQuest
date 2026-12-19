"""The `read` command the run stage calls for read orders (EDITOR-PLAN 21.1):

  read_orders.py --read --orders=<orders.json> --tiles=<tile,...> --run <id> --out <folder> --zone <name> [--reuse] [--base <tiles folder>] [--parcels <raw folder>]

orders.json is {"orders":[{"source","reader","layer","why","instruction"}]}. The command cuts the sources to the tiles, reads every file of the
registry groups the layers use (ingest.py), fills the tiles' layers (build_layers.py), writes the tracking lines of reader `layers` to
F/layers/reads.jsonl under run id <id> (track_reads.py), and writes <out>/layers-orders.json with, per order, the rows read, the rows inside the
tiles and what was adopted, as sources.py report --json shows them. --reuse keeps the raw files and the filled layers of an earlier run of the zone
and only writes the tracking lines and the answer.
Exit code 0 when every order has adopted values or has no row inside the tiles, 1 otherwise."""
import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PY = sys.executable
FACTORY = Path(os.environ.get("LQ_FACTORY", "/Users/sokol/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory"))


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--read", action="store_true")
    p.add_argument("--orders", required=True)
    p.add_argument("--tiles", required=True)
    p.add_argument("--run", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--zone", required=True)
    p.add_argument("--reuse", action="store_true")
    p.add_argument("--base")
    p.add_argument("--parcels")
    p.add_argument("--jobs", type=int, default=2)
    a = p.parse_args()
    base = a.base or str(FACTORY / "run/tiles" / a.zone / "public/tiles")
    parcels = a.parcels or str(FACTORY / "run/tiles" / a.zone / "raw")
    env = {**os.environ, "LQ_BASE_TILES": base, "LQ_TILES": a.tiles, "LQ_RAW": str(FACTORY / f"layers/raw-{a.zone}"), "LQ_PARCELS": parcels, "FACTORY_RUN": a.run}
    steps = [["track_reads.py", a.run]] if a.reuse else [["collect_raw.py"], ["ingest.py"], ["build_layers.py", "--all", "--jobs", str(a.jobs)], ["track_reads.py", a.run], ["assemble_tiles.py", str(FACTORY / f"layers-set/{a.zone}/tiles")]]
    for step in steps:
        done = subprocess.run([PY, str(HERE / step[0]), *step[1:]], cwd=HERE, env=env)
        if done.returncode:
            sys.exit(done.returncode)
    # What the tracker wrote for this run.
    sources = Path(os.environ.get("LQ_SOURCES", "/Users/sokol/.claude/jobs/da970725/tmp/wt/sources/game-map/tools/factory/sources"))
    report = subprocess.run([PY, str(sources / "sources.py"), "report", "--readers", "layers", "--run", a.run, "--json"], capture_output=True, text=True, env=env)
    rows = json.loads(report.stdout)["rows"] if report.stdout.strip().startswith("{") else []
    orders = json.loads(Path(a.orders).read_text())["orders"]
    answer, bad = [], 0
    for order in orders:
        found = [r for r in rows if r["source"] == order["source"] and r["reader"] == "layers"]
        read = sum(r["rows"] for r in found)
        inside = sum(r["inZone"] for r in found)
        adopted = sum(r["adopted"] for r in found)
        ok = bool(found) and read > 0 and (inside == 0 or adopted > 0)
        bad += not ok
        answer.append({**order, "layersRead": {"rows": read, "inZone": inside, "adopted": adopted}, "ok": ok, "reason": "참고할 데이터 없음" if ok and inside == 0 else None})
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    (out / "layers-orders.json").write_text(json.dumps({"v": 1, "run": a.run, "zone": a.zone, "orders": answer}, ensure_ascii=False, indent=1) + "\n")
    print(json.dumps({"orders": len(answer), "failed": bad}))
    sys.exit(1 if bad else 0)


main()
