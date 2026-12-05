"""The stream under each city bridge, where two sources agree on its name. SOURCE-PIPELINE-CANON.md#장소-특징과-행동-양식

Usage: python3 src/features/manage-sources/build_bridge_streams.py <folder>
The folder holds 15120675.bin (city bridge outlines), 15120865.bin (city river polygons) and water.json (OpenStreetMap water, Overpass
`out geom`), the files db/places/sources.csv lists. A bridge gets a stream when a city river polygon and an OpenStreetMap water of the same
name (spaces and brackets left out) both come within 15 m of its outline. The bridge's own river number is not the river polygon's number,
so only the shapes are compared. Prints the file hashes and one SQL row per bridge and stream for the migration that stores them.
"""
import hashlib
import json
import math
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "db/places"))
from build_walks import shapes, to_plane  # noqa: E402
from records import table  # noqa: E402

NEAR = 15


def point_segment(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    length = dx * dx + dy * dy
    t = 0 if length == 0 else max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length))
    return math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)


def crosses(a, b, c, d):
    side = lambda p, q, r: (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    return side(a, b, c) * side(a, b, d) < 0 and side(c, d, a) * side(c, d, b) < 0


def inside(p, ring):
    hit = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > p[1]) != (y2 > p[1]) and p[0] < (x2 - x1) * (p[1] - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def gap(outline, lines, area):
    """Metres between a bridge outline and the lines of a water. 0 when they cross or one holds the other."""
    if area and any(sum(inside(p, ring) for ring in lines) % 2 for ring in outline for p in ring):
        return 0.0
    if any(sum(inside(p, ring) for ring in outline) % 2 for line in lines for p in line):
        return 0.0
    best = math.inf
    for ring in outline:
        for a, b in zip(ring, ring[1:]):
            for line in lines:
                for c, d in zip(line, line[1:]):
                    if crosses(a, b, c, d):
                        return 0.0
                    best = min(best, point_segment(a, c, d), point_segment(b, c, d), point_segment(c, a, b), point_segment(d, a, b))
    return best


def near_box(a, b):
    return a[0] < b[2] + NEAR and a[2] > b[0] - NEAR and a[1] < b[3] + NEAR and a[3] > b[1] - NEAR


def box(lines):
    xs, ys = [x for line in lines for x, _ in line], [y for line in lines for _, y in line]
    return min(xs), min(ys), max(xs), max(ys)


name_key = lambda name: re.sub(r"\(.*?\)|\s", "", name)


def build(folder):
    rivers = [("river/" + row["FTR_IDN"], row["RVR_NAM"], bounds, rings)
              for row, (bounds, rings) in zip(table(folder / "15120865.bin"), shapes(folder / "15120865.bin")) if row["RVR_NAM"] and rings]
    waters = []
    for element in json.loads((folder / "water.json").read_text())["elements"]:
        name = element.get("tags", {}).get("name")
        parts = [element["geometry"]] if element["type"] == "way" else [m["geometry"] for m in element.get("members", []) if m.get("geometry")]
        lines = [[to_plane((g["lat"], g["lon"])) for g in part] for part in parts if len(part) >= 2]
        if name and lines:
            area = element["type"] == "relation" or element["geometry"][0] == element["geometry"][-1]
            waters.append((f"{element['type']}/{element['id']}", name, box(lines), lines, area))
    rows = []
    for row, (bounds, rings) in zip(table(folder / "15120675.bin"), shapes(folder / "15120675.bin")):
        if not rings:
            continue
        city, osm = {}, {}
        for record, name, river_box, river_rings in rivers:
            if near_box(bounds, river_box) and (meters := gap(rings, river_rings, True)) <= NEAR:
                city[name_key(name)] = min(city.get(name_key(name), (math.inf,)), (meters, record, name))
        for record, name, water_box, lines, area in waters:
            if near_box(bounds, water_box) and (meters := gap(rings, lines, area)) <= NEAR:
                osm[name_key(name)] = min(osm.get(name_key(name), (math.inf,)), (meters, record))
        for key in sorted(set(city) & set(osm)):
            rows.append(("bridge/" + row["FTR_IDN"], row["BRG_NAM"], re.sub(r"\(.*?\)", "", city[key][2]).strip(), city[key][1], osm[key][1]))
    return rows


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    for name in ("15120675.bin", "15120865.bin", "water.json"):
        print(f"-- {name} SHA-256 {hashlib.sha256((folder / name).read_bytes()).hexdigest()}")
    found = build(folder)
    quote = lambda value: "'" + value.replace("'", "''") + "'"
    print(",\n".join(f"  ({quote(bridge)}, {quote(stream)}, {quote(river)}, {quote(water)})" for bridge, _, stream, river, water in found))
    print(f"-- {len(found)} rows, {len({row[0] for row in found})} bridges", file=sys.stderr)
