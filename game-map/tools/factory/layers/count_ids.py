"""Rows and distinct ids of every list of the layers this tool fills, summed over a tile folder (a doubled fill shows as rows > ids).
Usage: count_ids.py <tiles folder>"""
import sys
from collections import Counter

from common import read_layer

KEYS = [("surface", "water"), ("surface", "riverZone"), ("surface", "green"), ("mobility", "bikePaths"), ("mobility", "bridges"), ("street", "roadSurfaces"),
        ("street", "fences"), ("street", "lamps"), ("street", "signals"), ("street", "humps"), ("street", "crosswalks"), ("street", "parkingLots"),
        ("street", "records"), ("vegetation", "trees"), ("vegetation", "stands")]


def main():
    import json
    root = sys.argv[1]
    index = json.load(open(root + "/index.json"))["tiles"]
    total, ids, doubled = Counter(), Counter(), 0
    for tile in index:
        for layer, key in KEYS:
            rows = read_layer(root, tile, layer).get(key, [])
            total[key] += len(rows)
            ids[key] += len({r["id"] for r in rows})
    for layer, key in KEYS:
        print(f"{layer}.{key:14s} rows {total[key]:>9,}  distinct ids {ids[key]:>9,}", "" if total[key] == ids[key] else "  <- an id twice")
        doubled += total[key] != ids[key]
    sys.exit(1 if doubled else 0)


main()
