"""Whether tiles that touch carry the same ground height and the same roads across their shared edge.
For every edge between a zone tile and a tile that exists elsewhere (another zone's tile, or its own neighbour), the heights are read along the edge from both tiles'
elevation grids and the road centerlines that cross it are matched by where they cross. Nothing here knows a zone by name: the neighbour's zone is only reported."""
import json
import math
from pathlib import Path

import jsonio
import tiles as tilemod
from paths import F, RUN

HALF = 480.0
SIDES = {"east": (1, 0), "west": (-1, 0), "south": (0, 1), "north": (0, -1)}


def layer(tile, name):
    root = tilemod.root_of(tile)
    if not root:
        return None, None
    index = json.loads((Path(root) / "index.json").read_text())["tiles"][tile]
    base = Path(root) / tile / f"{name}-{index['layers'][name][0][:12]}.json"
    for path in (base.with_name(base.name + ".gz"), base):
        if path.is_file():
            return jsonio.read(path)["data"], path
    return None, None


def height(grid, x, z):
    """Bilinear height of an elevation grid at a point in tile metres, or None outside the grid."""
    col, row = (x - grid["origin"][0]) / grid["pitch"], (z - grid["origin"][1]) / grid["pitch"]
    c0, r0 = math.floor(col), math.floor(row)
    if c0 < 0 or r0 < 0 or c0 + 1 >= grid["cols"] or r0 + 1 >= grid["rows"]:
        return None
    a, b = col - c0, row - r0
    cols, h = grid["cols"], grid["heights"]
    return (h[r0 * cols + c0] * (1 - a) * (1 - b) + h[r0 * cols + c0 + 1] * a * (1 - b) + h[(r0 + 1) * cols + c0] * (1 - a) * b + h[(r0 + 1) * cols + c0 + 1] * a * b)


def crossings(roads, side):
    """Where road centerlines reach the edge of a tile: positions along the edge in metres from the tile's middle."""
    out = []
    for road in roads:
        for line in road.get("centerlines", []):
            for (x1, z1), (x2, z2) in zip(line, line[1:]):
                for (p, q, a, b) in ((x1, z1, x2, z2),):
                    if side in ("east", "west"):
                        edge, u1, u2, v1, v2 = (HALF if side == "east" else -HALF), p, a, q, b
                    else:
                        edge, u1, u2, v1, v2 = (HALF if side == "south" else -HALF), q, b, p, a
                    if (u1 - edge) * (u2 - edge) <= 0 and u1 != u2:
                        t = (edge - u1) / (u2 - u1)
                        out.append(round(v1 + t * (v2 - v1), 2))
    return sorted(out)


def compare(tile, other, side, height_limit, road_distance):
    a, _ = layer(tile, "elevation")
    b, _ = layer(other, "elevation")
    ma, _ = layer(tile, "mobility")
    mb, _ = layer(other, "mobility")
    opposite = {"east": "west", "west": "east", "south": "north", "north": "south"}[side]
    worst, samples = 0.0, 0
    for step in range(-39, 40):
        v = step * 12.0
        point_a = (HALF, v) if side == "east" else (-HALF, v) if side == "west" else (v, HALF) if side == "south" else (v, -HALF)
        point_b = (-point_a[0] if side in ("east", "west") else point_a[0], -point_a[1] if side in ("south", "north") else point_a[1])
        ha, hb = height(a, *point_a), height(b, *point_b)
        if ha is None or hb is None:
            continue
        samples += 1
        worst = max(worst, abs(ha - hb))
    left, right = crossings(ma.get("roads", []), side), crossings(mb.get("roads", []), opposite)
    unmatched = 0
    for value in left:
        if not any(abs(value - other_value) <= road_distance for other_value in right):
            unmatched += 1
    for value in right:
        if not any(abs(value - other_value) <= road_distance for other_value in left):
            unmatched += 1
    return {"tile": tile, "other": other, "side": side, "samples": samples, "maxHeightDiffM": round(worst, 3), "roads": len(left) + len(right), "unmatchedRoads": unmatched}


def neighbours(tile):
    east, south = map(int, tile.split("_"))
    for side, (de, ds) in SIDES.items():
        yield side, f"{east + de}_{south + ds}"


def check(zone, tiles, zone_of, height_limit, road_distance, match):
    """Compares every edge between a zone tile and an existing tile. Returns the result and writes it to F/run/edges/<zone>.json."""
    seen, rows = set(), []
    for tile in tiles:
        if not tilemod.root_of(tile):
            continue
        for side, other in neighbours(tile):
            key = frozenset((tile, other))
            if key in seen or not tilemod.root_of(other):
                continue
            seen.add(key)
            rows.append({**compare(tile, other, side, height_limit, road_distance), "otherZone": None if other in tiles else (", ".join(zone_of[other]) if zone_of.get(other) else "구역 밖")})
    heights = [r for r in rows if r["samples"]]
    roads = sum(r["roads"] for r in rows)
    unmatched = sum(r["unmatchedRoads"] for r in rows)
    high = [r for r in heights if r["maxHeightDiffM"] > height_limit]
    ratio = 1.0 if roads == 0 else 1 - unmatched / roads
    result = {"v": 1, "zone": zone, "edges": len(rows), "heightSamples": sum(r["samples"] for r in rows), "worstHeightDiffM": max([r["maxHeightDiffM"] for r in rows] or [0]),
              "roadCrossings": roads, "unmatchedRoads": unmatched, "roadMatch": round(ratio, 4), "heightLimitM": height_limit, "roadDistanceM": road_distance,
              "ok": bool(rows) and not high and ratio >= match, "highEdges": [(r["tile"], r["other"]) for r in high][:20],
              "neighbourZones": sorted({name for r in rows if r["otherZone"] for name in r["otherZone"].split(", ")}), "rows": rows}
    path = F / "run" / "edges" / f"{zone}.json"
    jsonio.write(path, result)
    return result, path
