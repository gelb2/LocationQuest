"""What the street walls of a tile folder cost to draw, worked out from src/world-real/street-walls.js without running the map.
A wall segment is cut into pieces of at most 4 m (ceil(length / 4)); each piece is two relief boxes (body and cap) of 10 triangles each;
garden walls and retaining walls are two batches, so two draw calls a tile, drawn again in the shadow pass (cast: true).
Usage: wall_cost.py <tiles folder> [min buildings 300]"""
import glob
import gzip
import json
import math
import sys
from pathlib import Path

STEP, TRIANGLES_PER_PIECE, BYTES_PER_VERTEX = 4, 20, 8 * 4  # position, normal, uv as floats


def layer(root, index, tile, name):
    h = index["tiles"][tile]["layers"][name][0][:12]
    for ext in (".json", ".json.gz"):
        p = Path(root, tile, f"{name}-{h}{ext}")
        if p.is_file():
            return json.loads((gzip.open(p, "rt") if ext.endswith("gz") else open(p)).read())["data"]


def main():
    root = sys.argv[1]
    least = int(sys.argv[2]) if len(sys.argv) > 2 else 300
    index = json.load(open(Path(root, "index.json")))
    rows, n = {"garden_wall": [0, 0], "retaining_wall": [0, 0]}, 0
    worst = 0
    for tile in index["tiles"]:
        if len(layer(root, index, tile, "structures")["buildings"]) < least:
            continue
        n += 1
        mine = 0
        for f in layer(root, index, tile, "street")["fences"]:
            if f["role"] not in rows:
                continue
            pieces = sum(math.ceil(d / STEP) for a, b in zip(f["path"], f["path"][1:]) if (d := math.dist(a, b)) >= .3)
            rows[f["role"]][0] += pieces
            rows[f["role"]][1] += math.dist(f["path"][0], f["path"][-1])
            mine += pieces
        worst = max(worst, mine)
    triangles = sum(p for p, _ in rows.values()) * TRIANGLES_PER_PIECE / n
    print(f"{root}: {n} urban tiles; per tile {triangles:,.0f} triangles ({triangles * 3 * BYTES_PER_VERTEX / 1e6:.1f} MB of vertices), "
          f"worst tile {worst * TRIANGLES_PER_PIECE:,} triangles, draw calls 2 (x2 with the shadow pass)")
    for role, (p, _) in rows.items():
        print(f"  {role}: {p / n:,.0f} pieces a tile")


main()
