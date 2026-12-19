"""Mean per-tile feature counts over urban tiles (>= 300 buildings) of a tiles folder, as GZ or plain JSON.
Usage: count_tiles.py <tiles folder> [--min 300] [--json out.json]"""
import argparse, glob, gzip, json, os
from collections import Counter


def load(path):
    opener = gzip.open if path.endswith(".gz") else open
    with opener(path, "rt", encoding="utf-8") as s:
        return json.load(s)


def tile_counts(folder):
    layers = {}
    for path in glob.glob(os.path.join(folder, "*.json*")):
        j = load(path)
        if "layer" in j:
            layers[j["layer"]] = j["data"]
    c = Counter()
    for layer, data in layers.items():
        for key, value in data.items():
            if isinstance(value, list):
                c[f"{layer}.{key}"] = len(value)
        # nested
    for r in layers.get("mobility", {}).get("roads", []):
        c["roads.markings"] += len(r.get("markings", []))
        c["roads.middles"] += len(r.get("middles", []))
        c["roads.recorded"] += 1 if r.get("recorded") else 0
    for k, role in (("street", "fences"),):
        for f in layers.get("street", {}).get(role, []):
            c[f"fence.{f.get('role')}"] += 1
    for f in layers.get("street", {}).get("signals", []):
        c[f"signal.{f.get('role', 'signal')}"] += 1
    for f in layers.get("street", {}).get("roadSurfaces", []):
        c[f"surface.{f.get('role')}"] += 1
    for f in layers.get("surface", {}).get("green", []):
        c[f"green.{f.get('role')}"] += 1
    return c, len(layers.get("structures", {}).get("buildings", []))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("folder")
    ap.add_argument("--min", type=int, default=300)
    ap.add_argument("--json")
    a = ap.parse_args()
    total, n = Counter(), 0
    allc = 0
    for d in sorted(glob.glob(os.path.join(a.folder, "*_*"))):
        c, b = tile_counts(d)
        allc += 1
        if b >= a.min:
            n += 1
            total.update(c)
    mean = {k: round(v / n, 2) for k, v in sorted(total.items())} if n else {}
    print(f"{a.folder}: tiles {allc}, urban(>= {a.min} buildings) {n}")
    for k, v in mean.items():
        print(f"{k:32s}{v}")
    if a.json:
        json.dump({"tiles": allc, "urban": n, "mean": mean}, open(a.json, "w"), ensure_ascii=False, indent=1)


main()
