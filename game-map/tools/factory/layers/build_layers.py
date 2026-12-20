"""Fills the Seoul map layers that Gwangju has and Seoul left empty, tile by tile.

Usage: build_layers.py [--tiles=-15_-4,... | --tiles=c0:r0:c1:r1 | --all] [--jobs 2]   (env LQ_BASE_TILES, LQ_RAW: see common.py)
Reads the tiles under public/cities/seoul/tiles (never writes there) and the raw files collect_raw.py cut from the terrain cache.
Writes F/layers/<tile>/<layer>.json.gz (only the layers it changed, same shape as a tile layer file) and F/layers/report.json,
where F = <terrain cache>/seoul/factory. A whole tile set to open in the map is written by assemble_tiles.py.

Layers and sources (EDITOR-PLAN 4.4):
  mobility.bikePaths   OSM highway=cycleway / cycleway=track lines (3 m wide); the NGII sidewalk lines whose BYYN code overlaps OSM cycle ways more
  street.fences        NGII 담장 B0020000 -> garden_wall (not within 0.5 m of a building wall), 옹벽 F0040000 -> retaining_wall with height,
                       분리대 C0520000 -> median, 제방 C0050000 -> revetment, national 옹벽 list; OSM guard_rail and fence are already in the tiles
  surface.riverZone    도시계획시설(방재시설) river polygons (UQW1xx)
  surface.water        NGII 하천경계, 호수 areas, 연못; the narrow streams from their centre lines; whatever the tile already holds is kept
  street.roadSurfaces  NGII 도로경계 면 without the sidewalks and safety islands
  street.signals       OA-15017 도로표지 rows are guide signs (guide_sign); signal cabinets (A061) as power_box; OSM power poles
  vegetation.trees     NGII 보호수 and the city's 공원·사유지 수목 list, with their measured height and crown
"""
import argparse
import glob
import gzip
import json
import math
import os
import sys
from pathlib import Path
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from hashlib import sha256

from shapely import make_valid
from shapely.geometry import LineString, MultiLineString, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import unary_union as _union
from shapely.strtree import STRtree

from records import apply_records
from common import CACHE as CACHE_ROOT, BASE_TILES, read_layer, RAW, block_ids, OUT, RAW, SIZE, read_raw, tile_box, tile_center, tile_ids, to_local

HALF = SIZE / 2
PATHS = {"pedestrian", "footway", "cycleway", "path", "steps"}
SOURCE_OF = {"water": "streams", "riverZone": "river_zone", "bikePaths": "bike_paths"}
LIMIT = 3_000_000


def encoded(document):
    return (json.dumps(document, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode("utf-8")


def parts(geometry, kind):
    if geometry.is_empty:
        return
    if geometry.geom_type == kind:
        yield geometry
    elif hasattr(geometry, "geoms"):
        for child in geometry.geoms:
            yield from parts(child, kind)


def coords(sequence):
    return [[round(float(x), 2), round(float(z), 2)] for x, z, *_ in sequence]


def polygon_items(geometry, identity, source, *, extent, role, tolerance=.1, minimum=1.0, digits=2, **fields):
    """Area features clipped to `extent`, as the tile build writes them."""
    clipped = make_valid(geometry).intersection(extent)
    if tolerance:
        clipped = clipped.simplify(tolerance, preserve_topology=True)
    for index, polygon in enumerate(p for p in parts(clipped, "Polygon") if p.area >= minimum):
        polygon = orient(polygon, sign=1.0)
        ring = lambda seq: [[round(float(x), digits), round(float(z), digits)] for x, z, *_ in seq]
        point = polygon.representative_point()
        yield {"id": f"{identity}:{index}", "source": source, **{k: v for k, v in fields.items()}, "ring": ring(polygon.exterior.coords),
               "holes": [ring(h.coords) for h in polygon.interiors], "point": [round(point.x, 2), round(point.y, 2)], "role": role}


def unary_union(geometries):
    """A union that survives a source shape with a self-touch: shapes are repaired, and a failing union is made again from snapped shapes."""
    shapes = [make_valid(g) for g in geometries if g is not None and not g.is_empty]
    try:
        return _union(shapes)
    except Exception:
        from shapely import set_precision
        return _union([make_valid(set_precision(g, .01)) for g in shapes])


class Index:
    """The features of one raw file in a tree for box queries (EPSG:5186)."""

    def __init__(self, name):
        self.items = list(read_raw(name))
        self.tree = STRtree([g for _, g, _ in self.items])

    def near(self, area):
        return [self.items[i] for i in self.tree.query(area)]


state = {}


def start():
    names = ["ngii-river-area", "ngii-water-area", "ngii-pond", "ngii-river-line", "ngii-sidewalk", "ngii-road-area", "ngii-island",
             "ngii-wall", "ngii-retaining", "ngii-bank", "ngii-median", "ngii-protected-tree", "upis-river", "national-retaining",
             "signal-cabinet", "osm-pole", "osm-cycleway", "park-trees"]
    names += sorted(p.name[:-len(".ndjson.gz")] for p in RAW.glob("rec-*.ndjson.gz"))
    state["raw"] = {name: Index(name) for name in names}
    state["ledgers"] = json.loads((RAW / "ledgers.json").read_text()) if (RAW / "ledgers.json").is_file() else {}
    state["byyn"] = json.loads((RAW / "byyn.json").read_text())["bike"]


def load_layer(identity, name):
    return read_layer(BASE_TILES, identity, name)


def ground_sampler(elevation):
    x0, z0 = elevation["origin"]
    pitch, cols, rows, heights = elevation["pitch"], elevation["cols"], elevation["rows"], elevation["heights"]

    def at(x, z):
        u, v = (x - x0) / pitch, (z - z0) / pitch
        c, r = min(max(int(math.floor(u)), 0), cols - 2), min(max(int(math.floor(v)), 0), rows - 2)
        a, b = min(max(u - c, 0), 1), min(max(v - r, 0), 1)
        h = lambda cc, rr: heights[rr * cols + cc]
        return h(c, r) * (1 - a) * (1 - b) + h(c + 1, r) * a * (1 - b) + h(c, r + 1) * (1 - a) * b + h(c + 1, r + 1) * a * b
    return at


def split(line, longest=100):
    count = max(1, math.ceil(line.length / longest))
    if count == 1:
        return [line]
    return [piece for k in range(count) for piece in parts(__import__("shapely").ops.substring(line, line.length * k / count, line.length * (k + 1) / count), "LineString")]


def line_items(lines, identity, role, source="street_objects", **fields):
    """Fence rows of lines in the tile's frame. A line belongs to the tile that holds its middle."""
    rows = []
    for index, line in enumerate(lines):
        for piece, one in enumerate(split(line.simplify(.1))):
            if one.length < .8:
                continue
            middle = one.interpolate(.5, normalized=True)
            if not (-HALF <= middle.x < HALF and -HALF <= middle.y < HALF):
                continue
            rows.append({"id": f"{identity}:{index}.{piece}", "source": source, "role": role, "point": [round(middle.x, 2), round(middle.y, 2)],
                         "path": coords(one.coords), **{k: v for k, v in fields.items() if v is not None}})
    return rows


def thin_pairs(lines, gap):
    """Keeps one of two lines that run within `gap` metres of each other (a wall's top and foot), the longer one first."""
    kept, covered = [], None
    for line in sorted(lines, key=lambda item: -item.length):
        if covered is not None and line.intersection(covered).length > line.length * .6:
            continue
        kept.append(line)
        zone = line.buffer(gap)
        covered = zone if covered is None else covered.union(zone)
    return kept


def line_pieces(geometry, minimum):
    return [p for p in parts(geometry, "LineString") if p.length >= minimum]


NGII_DIR = "seoul/ngii/continuous-5000-2024/(B021)연속수치지도(서울특별시)_"
ngii = lambda code: f"{NGII_DIR}{code}.zip"
OA15017 = "seoul/seoul-open/OA-15017/서울특별시 도로표지 설치현황(20250417).csv"
OSM = "seoul/osm/seoul-261211.osm.pbf"
# Items the first part of patch_tile builds, by id prefix: the file that gave them and the field they count under.
ADOPTION = [
    ("street", "fences", {"street_objects/ngii-wall/": (ngii("N3L_B0020000"), "garden_wall"), "street_objects/ngii-retaining/": (ngii("N3L_F0040000"), "retaining_wall"),
                          "street_objects/ngii-median/": (ngii("N3L_C0520000"), "median"), "street_objects/ngii-bank/": (ngii("N3L_C0050000"), "revetment"),
                          "street_objects/national-retaining/": ("seoul/national/15036595.bin", "retaining_wall")}),
    ("street", "roadSurfaces", {"street_objects/ngii-road/": (ngii("N3A_A0010000"), "road_surface")}),
    ("mobility", "bikePaths", {"bike_paths/osm-": (OSM, "cycleway"), "bike_paths/ngii-": (ngii("N3L_A0033320"), "cycleway")}),
    ("surface", "water", {"streams/ngii-water-area/": (ngii("N3A_E0032111"), "water"), "streams/ngii-river-area/": (ngii("N3A_E0010001"), "water"),
                          "streams/ngii-pond/": (ngii("N3A_E0052114"), "water"), "streams/ngii-river-line/": (ngii("N3L_E0020000"), "stream")}),
    ("surface", "riverZone", {"river_zone/": ("seoul/seoul-open/OA-20962/537_UQ156_도시계획시설(방재시설)_202609.zip", "river_zone")}),
    ("vegetation", "trees", {"ngii-protected-tree/": (ngii("N3P_D0030000"), "protected_tree"),
                             "park-trees/": ("seoul/seoul-open/OA-1324/서울시 공원 및 사유지수목 위치정보 (좌표계: WGS1984).csv", "tree")}),
    ("street", "signals", {"street_objects/signal-cabinet/": ("seoul/seoul-open/OA-15538/A061_P_제어기.zip", "power_box"), "street_objects/osm-pole/": (OSM, "utility_pole")}),
]


_dems = {}

# Items this tool writes carry these id prefixes. A base folder that already holds an earlier run's layers has them taken out first, so a run is the same
# whether the base is bare or filled.
OWN = {
    ("street", "fences"): ("street_objects/ngii-", "street_objects/national-retaining/"),
    ("street", "roadSurfaces"): ("street_objects/ngii-road/",),
    ("street", "lamps"): ("street_objects/lamp/",),
    ("street", "signals"): ("street_objects/signal_head/", "street_objects/sign/", "street_objects/guide_sign/", "street_objects/hydrant/", "street_objects/bench/",
                           "street_objects/pole/", "street_objects/subway_entrance/", "street_objects/cabinet/", "street_objects/signal-cabinet/", "street_objects/osm-pole/"),
    ("street", "humps"): ("street_objects/hump/",), ("street", "crosswalks"): ("street_objects/crosswalk/",), ("street", "parkingLots"): ("street_objects/parking/",),
    ("street", "records"): ("records/",),
    ("surface", "water"): ("streams/ngii-",), ("surface", "riverZone"): ("river_zone/",), ("surface", "green"): ("park_area/",),
    ("mobility", "bikePaths"): ("bike_paths/",), ("mobility", "bridges"): ("bridges/ngii-",),
    ("vegetation", "trees"): ("tree/", "park_tree/", "ngii-protected-tree/", "park-trees/"), ("vegetation", "stands"): ("forest_stand/",),
}


ANNOTATIONS = {
    ("mobility", "roads"): ("surveyedWidthM", "surveyedLanes", "nationalRoad", "lampCounts", "ledger"),
    ("mobility", "bridges"): ("recordedWidthM", "recordedLanes", "recordedLengthM"),
    ("street", "footbridges"): ("name", "widthM", "lengthM", "clearanceM"),
    ("street", "fences"): ("fenceType",), ("surface", "green"): ("ledgerAreaM2",),
}


def strip_own(surface, mobility, street, vegetation):
    layers = {"surface": surface, "mobility": mobility, "street": street, "vegetation": vegetation}
    for (layer, key), fields in ANNOTATIONS.items():
        for item in layers[layer].get(key, []):
            for field in fields:
                item.pop(field, None)
    for (layer, key), prefixes in OWN.items():
        if key in layers[layer]:
            layers[layer][key] = [i for i in layers[layer][key] if not str(i["id"]).startswith(prefixes) and "/osm_barrier/" not in str(i["id"])]


def demolished_ground(identity, ring_poly):
    """(ground of the buildings F/facts/<tile>.json.gz says are pulled down, ground of its construction sites and vacant lots), in the tile's frame.
    The outlines of the pulled-down buildings come from the tiles that still hold them (LQ_OLD_TILES, else the base tiles)."""
    path = Path(os.environ.get("LQ_FACTORY") or Path(__file__).resolve().parents[3] / ".terrain-cache/seoul/factory") / "facts" / f"{identity}.json.gz"
    if not path.is_file():
        return Polygon(), Polygon()
    try:
        facts = json.loads(gzip.open(path, "rt", encoding="utf-8").read())
    except (OSError, ValueError):
        return Polygon(), Polygon()
    removed = set(facts.get("removed", {}))
    old = Path(os.environ.get("LQ_OLD_TILES") or BASE_TILES)
    shapes = []
    if removed:
        data = read_layer(old, identity, "structures")
        shapes = [ring_poly(b) for b in data["buildings"] if str(b.get("sourceId") or b["id"]).split(":")[0].split("@")[0] in removed]
    sites = [Polygon(site["outline"]) for site in facts.get("sites", []) if len(site.get("outline") or []) >= 3]
    return unary_union(shapes), unary_union(sites)


def dem_check(identity, ground, adopt, rep):
    """Samples the Copernicus surface model on a 5 x 5 grid over the tile and sets it beside the tile's height grid. A surface model stands above
    the ground by what stands on it, so the difference is reported, not used."""
    import rasterio
    from common import converter, tile_center
    stats = json.loads((RAW / "ingest-stats.json").read_text())["stats"]
    cx, cy = tile_center(identity)
    back = converter("EPSG:5186", "EPSG:4326")
    diffs = []
    for ref in [r for r in stats if r.endswith(".tif")]:
        dataset = _dems.get(ref)
        if dataset is None:
            dataset = _dems[ref] = rasterio.open(CACHE_ROOT / ref)
        points = [(cx + dx, cy + dz) for dx in range(-400, 401, 200) for dz in range(-400, 401, 200)]
        lonlat = [back.transform(x, y) for x, y in points]
        west, south, east, north = dataset.bounds
        inside = [(i, ll) for i, ll in enumerate(lonlat) if west <= ll[0] < east and south <= ll[1] < north]
        if not inside:
            continue
        values = list(dataset.sample([ll for _, ll in inside]))
        for (i, _), v in zip(inside, values):
            if v[0] > -100:
                diffs.append(float(v[0]) - ground(points[i][0] - cx, cy - points[i][1]))
                adopt[ref]["height check"] = adopt[ref].get("height check", 0) + 1
    if diffs:
        diffs.sort()
        key = "elevation.dem"
        rep[key] = {"before": len(diffs), "after": len(diffs), "source": {"medianSurfaceMinusGroundM": round(diffs[len(diffs) // 2], 2)}, "drawn": 1.0, "note": "Copernicus samples against the tile height grid; no layer changes"}


def patch_tile(identity):
    raw = state["raw"]
    tile = tile_box(identity)
    near = tile_box(identity, 40)
    to = lambda geometry: to_local(geometry, identity)
    surface, mobility, street = (load_layer(identity, n) for n in ("surface", "mobility", "street"))
    structures, vegetation, elevation, edge = (load_layer(identity, n) for n in ("structures", "vegetation", "elevation", "edge"))
    strip_own(surface, mobility, street, vegetation)
    ground = ground_sampler(elevation)
    T = box(-HALF, -HALF, HALF, HALF)
    W = box(-HALF - 40, -HALF - 40, HALF + 40, HALF + 40)
    out = {"surface": surface, "mobility": mobility, "street": street, "vegetation": vegetation}
    rep, changed = {}, set()
    ring_poly = lambda item: make_valid(Polygon(item["ring"], item.get("holes", [])))
    buildings = unary_union([ring_poly(b) for b in structures["buildings"] + edge.get("buildings", [])])
    carriageways = unary_union([ring_poly(r) for r in mobility["roads"] if r["role"] not in PATHS])
    decks = unary_union([ring_poly(b) for b in mobility["bridges"] + edge.get("bridges", [])]) if mobility["bridges"] or edge.get("bridges") else Polygon()
    existing_water = unary_union([ring_poly(w) for w in surface["water"]])

    def note(key, before, after, source, drawn):
        rep[key] = {"before": before, "after": after, "source": source, "drawn": round(drawn, 4)}
        changed.add(key.split(".")[0])

    # ---- surface.water
    # Where a street, a bridge or a building lies over water, the water runs under it (a culvert) and is not drawn.
    road_cover = unary_union([carriageways, decks, buildings, *[ring_poly(s) for s in street["roadSurfaces"]],
                              *[to(g) for _, g, _ in raw["ngii-road-area"].near(near)]]).buffer(0)
    wet = existing_water
    blocked_for_water = unary_union([wet.buffer(.4), road_cover]).buffer(0)
    new_areas, source_area, covered_area, source_line, covered_line, counts_in = [], 0.0, 0.0, 0.0, 0.0, Counter()
    for name in ("ngii-water-area", "ngii-river-area", "ngii-pond"):
        for row, geometry, props in raw[name].near(near):
            local = make_valid(to(geometry))
            if not local.intersects(W):
                continue
            if name == "ngii-pond" and (local.area < 12 or (not buildings.is_empty and local.intersection(buildings).area > local.area * .3)):
                continue
            area = local.intersection(T)
            if area.is_empty or area.area < 1:
                continue
            source_area += area.area
            counts_in[name] += 1
            if name == "ngii-pond" and area.intersection(wet).area > area.area * .5:
                # The lake is already on the map (석촌호수): what the two outlines differ by is shore, not more water.
                covered_area += area.area
                continue
            fresh = area.difference(blocked_for_water)
            fresh = fresh.buffer(-.05).buffer(.05) if not fresh.is_empty else fresh
            if fresh.area < 1:
                covered_area += area.area
                continue
            covered_area += area.area - fresh.area
            new_areas.append((f"streams/{name}/{row}", fresh, props.get("NAME") or props.get("name"), None))
    flows = []
    area_taken = unary_union([a for _, a, _, _ in new_areas]).buffer(2) if new_areas else Polygon()
    blocked_line = unary_union([wet.buffer(2), road_cover.buffer(.5), area_taken]).buffer(0)
    for row, geometry, props in raw["ngii-river-line"].near(near):
        for piece in line_pieces(to(geometry).intersection(W), 2):
            inside = piece.intersection(T)
            if inside.length < 1:
                continue
            source_line += inside.length
            counts_in["ngii-river-line"] += 1
            open_all = line_pieces(piece.difference(blocked_line), .05)
            open_parts = [p for p in open_all if p.length >= 4 and p.intersection(T).length >= 2]
            # Lengths lying under a street, building or the river already drawn are accounted for by them.
            covered_line += inside.length - sum(p.intersection(T).length for p in open_all)
            for p in open_parts:
                new_areas.append((f"streams/ngii-river-line/{row}", p.buffer(2.5, cap_style="flat", join_style="round").difference(blocked_for_water), props.get("NAME"), p))
    water_items = []
    taken = Polygon()
    for identity_, area, name, line in new_areas:
        before_area = area.area
        area = area.difference(taken)
        if line is None:
            # Two records of the same water (river area and water area) are drawn once.
            covered_area += before_area - area.area
        if area.is_empty:
            continue
        taken = taken.union(area)
        made = list(polygon_items(area, identity_, "streams", extent=T, role="stream", tolerance=.15, minimum=1, name=name))
        for item in made:
            if line is not None:
                item["widthM"] = 5
                item["widthQuality"] = "display_estimate"
            water_items.append(item)
        if line is not None and made:
            a, b = line.coords[0], line.coords[-1]
            # Water runs down: the flow line starts at its higher end.
            if ground(*a) < ground(*b):
                line = LineString(list(line.coords)[::-1])
            flows.append(coords(line.simplify(.8).coords))
    if water_items:
        before = len(surface["water"])
        water = [dict(w) for w in surface["water"]]
        if flows:
            if water:
                water[0] = {**water[0], "flows": [*water[0].get("flows", []), *[f for f in flows if f not in water[0].get("flows", [])]], "weirs": water[0].get("weirs", [])}
            else:
                water_items[0]["flows"], water_items[0]["weirs"] = flows, []
        out["surface"] = {**out["surface"], "water": water + water_items}
        drawn_new = sum(Polygon(i["ring"], i["holes"]).area for i in water_items if "widthM" not in i)
        drawn_streams = sum(Polygon(i["ring"], i["holes"]).area for i in water_items if "widthM" in i) / 5
        total = source_area + source_line
        note("surface.water", before, len(water) + len(water_items), {k: v for k, v in counts_in.items()} | {"area-m2": round(source_area), "line-m": round(source_line), "area-covered": round(covered_area), "area-new": round(drawn_new), "line-covered": round(covered_line), "line-new": round(drawn_streams)},
             1.0 if total == 0 else min(1.0, (covered_area + drawn_new + covered_line + drawn_streams) / total))
    elif source_area + source_line == 0:
        rep["surface.water"] = {"before": len(surface["water"]), "after": len(surface["water"]), "source": {}, "drawn": 1.0, "none": True}
    else:
        rep["surface.water"] = {"before": len(surface["water"]), "after": len(surface["water"]), "source": {"area-m2": round(source_area), "line-m": round(source_line)}, "drawn": 1.0,
                                "note": "all under streets, buildings or water the tile already holds"}
    water_now = existing_water.union(unary_union([ring_poly(w) for w in water_items])) if water_items else existing_water

    # ---- surface.riverZone
    zones, total = [], 0.0
    for row, geometry, props in raw["upis-river"].near(near):
        local = make_valid(to(geometry)).intersection(T)
        if local.area < 1:
            continue
        total += local.area
        zones += list(polygon_items(local, f"river_zone/{props.get('sn') or row}", "river_zone", extent=T, role="legal_boundary", tolerance=.35, name=props.get("name") or None))
    if zones:
        out["surface"] = {**out["surface"], "riverZone": surface["riverZone"] + zones}
        drawn = sum(Polygon(z["ring"], z["holes"]).area for z in zones)
        note("surface.riverZone", len(surface["riverZone"]), len(surface["riverZone"]) + len(zones), {"upis-river": round(total)}, drawn / total)

    # ---- mobility.bikePaths
    bikes, source_m, drawn_m = [], 0.0, 0.0
    cycle_lines = []
    for row, geometry, props in raw["osm-cycleway"].near(near):
        if props["tunnel"]:
            continue
        cycle_lines.append(("osm-cycleway", row, to(geometry)))
    for row, geometry, props in raw["ngii-sidewalk"].near(near):
        if props.get("BYYN") == state["byyn"]:
            cycle_lines.append(("ngii-sidewalk", row, to(geometry)))
    existing_bike = unary_union([ring_poly(b) for b in mobility["bikePaths"]]) if mobility["bikePaths"] else Polygon()
    osm_zone = unary_union([l.buffer(1.5) for k, _, l in cycle_lines if k == "osm-cycleway"]) if any(k == "osm-cycleway" for k, _, _ in cycle_lines) else Polygon()
    ngii_lines = [(r, l) for k, r, l in cycle_lines if k == "ngii-sidewalk"]
    for kind, row, line in cycle_lines:
        if kind != "osm-cycleway":
            continue
        for piece in line_pieces(line.intersection(W), .5):
            inside = piece.intersection(T)
            if inside.length < .5:
                continue
            source_m += inside.length
            area = piece.buffer(1.5, cap_style="flat", join_style="round").difference(water_now).difference(existing_bike)
            for item in polygon_items(area, f"bike_paths/osm-{row}", "bike_paths", extent=T, role="cycleway", tolerance=.1, minimum=1.5):
                bikes.append(item)
    if ngii_lines:
        # The sidewalk records are the two kerb lines of each sidewalk: the strip between them is the way.
        merged = unary_union([l for _, l in ngii_lines])
        closed = merged.buffer(3.2).buffer(-3.2 + .05)
        strips = closed.difference(merged.buffer(0)).intersection(T)
        for index, strip in enumerate(parts(strip_cleanup(closed.intersection(T), merged), "Polygon")):
            if strip.area < 6:
                continue
            source_m += strip.area / 3
            area = strip.difference(water_now).difference(osm_zone).difference(existing_bike)
            for item in polygon_items(area, f"bike_paths/ngii-{identity}-{index}", "bike_paths", extent=T, role="cycleway", tolerance=.1, minimum=3):
                bikes.append(item)
    if bikes:
        out["mobility"] = {**out["mobility"], "bikePaths": mobility["bikePaths"] + bikes}
        note("mobility.bikePaths", len(mobility["bikePaths"]), len(mobility["bikePaths"]) + len(bikes), {"osm-cycleway": len([1 for k, _, _ in cycle_lines if k == "osm-cycleway"]), "ngii-sidewalk": len(ngii_lines)}, 1.0)
    elif not cycle_lines:
        rep["mobility.bikePaths"] = {"before": len(mobility["bikePaths"]), "after": len(mobility["bikePaths"]), "source": {}, "drawn": 1.0, "none": True}

    # ---- street.fences
    fences = list(street["fences"])
    present = unary_union([LineString(f["path"]).buffer(1.2) for f in fences if len(f["path"]) > 1]) if fences else Polygon()
    water_edge = water_now.buffer(8) if not water_now.is_empty else Polygon()
    new_fences, source_len, drawn_len, counts = [], Counter(), Counter(), Counter()
    wall_zone = buildings.buffer(.5)
    # garden walls
    garden = []
    gone_len = [0.0]
    for row, geometry, props in raw["ngii-wall"].near(near):
        for piece in line_pieces(to(geometry).intersection(T), .8):
            source_len["garden_wall"] += piece.length
            rest = piece.difference(wall_zone).difference(present)
            garden += [(row, p) for p in line_pieces(rest, .8)]
            drawn_len["garden_wall"] += sum(p.length for p in line_pieces(rest, .8)) + piece.length - rest.length
    # Short lines that end where another begins are one wall: joined, the length stays and the count falls.
    if garden:
        from shapely.ops import linemerge
        joined = unary_union([line for _, line in garden])
        # A single line has nothing to join (linemerge refuses it).
        joined = joined if joined.geom_type == "LineString" else linemerge(joined)
        first = garden[0][0]
        # A line that runs along a building wall for 80% of its length (within 1 m) is what is left of the building's outline, not a yard wall
        # (checked against the aerial photograph with aerial_check.py): left out.
        near_walls = unary_union([p.exterior for p in parts(buildings, "Polygon")]).buffer(1) if not buildings.is_empty else Polygon()
        residue = 0.0
        gone, site_area = demolished_ground(identity, ring_poly)
        live_near = buildings.buffer(3)
        for k, line in enumerate(line_pieces(joined, .8)):
            if not near_walls.is_empty and line.intersection(near_walls).length >= line.length * .8:
                residue += line.length
                continue
            # A wall that enclosed only buildings the facts stage found pulled down, or that lies on a construction site or vacant lot, is gone.
            if (not gone.is_empty and line.intersection(gone.buffer(3)).length >= line.length * .6 and line.intersection(live_near).length < line.length * .2) \
                    or (not site_area.is_empty and line.intersection(site_area).length >= line.length * .8):
                gone_len[0] += line.length
                continue
            new_fences += line_items([line], f"street_objects/ngii-wall/{first}-{k}", "garden_wall")
        # the outline residue was counted as drawn with the line it came from
    # retaining walls with height
    retaining = []
    for row, geometry, props in raw["ngii-retaining"].near(near):
        try:
            height = float(props.get("HEIG", 0) or 0)
        except ValueError:
            height = 0
        for piece in line_pieces(to(geometry).intersection(T), 1.0):
            source_len["retaining_wall"] += piece.length
            if buildings.contains(piece.interpolate(.5, normalized=True)):
                drawn_len["retaining_wall"] += piece.length
                continue
            retaining.append((piece, height, row))
    retaining.sort(key=lambda item: -item[1])
    kept_lines = thin_pairs([p for p, _, _ in retaining], 1.6)
    heights = {id(p): (h, r) for p, h, r in retaining}
    for line in kept_lines:
        h, row = heights[id(line)]
        rest = line.difference(present)
        for piece in line_pieces(rest, .8):
            new_fences += line_items([piece], f"street_objects/ngii-retaining/{row}", "retaining_wall", heightM=round(min(5, h), 1) if h else None)
    drawn_len["retaining_wall"] = source_len["retaining_wall"]  # pairs and duplicates are represented by the kept line
    for row, geometry, props in raw["national-retaining"].near(near):
        piece = to(geometry).intersection(T)
        if piece.is_empty:
            continue
        source_len["retaining_wall"] += piece.length
        drawn_len["retaining_wall"] += piece.length
        new_fences += line_items(line_pieces(piece, 1), f"street_objects/national-retaining/{row}", "retaining_wall", heightM=round(min(5, props["heightM"]), 1) or None)
    # medians
    for row, geometry, props in raw["ngii-median"].near(near):
        for piece in line_pieces(to(geometry).intersection(T), 3):
            source_len["median"] += piece.length
            if buildings.contains(piece.interpolate(.5, normalized=True)):
                drawn_len["median"] += piece.length
                continue
            rest = piece.difference(present)
            drawn_len["median"] += piece.length
            new_fences += line_items(line_pieces(rest, 2), f"street_objects/ngii-median/{row}", "median", heightM=.8)
    # revetments (where the bank meets the water)
    banks = []
    for row, geometry, props in raw["ngii-bank"].near(near):
        for piece in line_pieces(to(geometry).intersection(T), 1.0):
            source_len["revetment"] += piece.length
            # Stones are drawn where the bank meets the water; a bank line away from the water is not a revetment the map shows.
            at = piece.intersection(water_edge) if not water_edge.is_empty else piece.intersection(Point(0, 0).buffer(0))
            if at.is_empty or at.length < 1:
                drawn_len["revetment"] += piece.length
                continue
            banks.append((piece, at, row))
            drawn_len["revetment"] += piece.length
    for line in thin_pairs([a for _, a, _ in banks], 1.5):
        row = next(r for _, a, r in banks if a is line)
        new_fences += line_items(line_pieces(line.difference(present), .8), f"street_objects/ngii-bank/{row}", "revetment")
    used = {f["id"] for f in fences}
    for item in new_fences:
        base_id, k = item["id"], 1
        while item["id"] in used:
            item["id"] = f"{base_id}~{k}"
            k += 1
        used.add(item["id"])
    lengths = Counter()
    for item in new_fences:
        counts[item["role"]] += 1
        lengths[item["role"]] += LineString(item["path"]).length
    if new_fences:
        out["street"] = {**out["street"], "fences": fences + new_fences}
        changed.add("street")
        total_src, total_dr = sum(source_len.values()), sum(drawn_len.values())
        rep["street.fences"] = {"before": len(fences), "after": len(fences) + len(new_fences), "source": {k: round(v) for k, v in source_len.items()} | {"rows": dict(counts), "lengthM": {k: round(v) for k, v in lengths.items()}, "demolishedWallM": round(gone_len[0])},
                                "drawn": round(min(1.0, total_dr / total_src), 4) if total_src else 1.0}
    elif not source_len:
        rep["street.fences"] = {"before": len(fences), "after": len(fences), "source": {}, "drawn": 1.0, "none": True}

    # ---- street.roadSurfaces
    surfaces = list(street["roadSurfaces"])
    sidewalks = unary_union([ring_poly(s) for s in surfaces if s["role"] == "sidewalk"]) if surfaces else Polygon()
    islands = unary_union([to(g) for _, g, _ in raw["ngii-island"].near(near)]) if raw["ngii-island"].near(near) else Polygon()
    blocked = unary_union([sidewalks, islands, decks.buffer(-.3), existing_water]).buffer(0)
    road_items, road_src, road_shapes = [], 0.0, []
    for row, geometry, props in raw["ngii-road-area"].near(near):
        local = make_valid(to(geometry))
        inside = local.intersection(T)
        if inside.area < 1:
            continue
        road_src += inside.area
        road_shapes.append(inside)
        shape = local.difference(blocked)
        for item in polygon_items(shape, f"street_objects/ngii-road/{row}", "street_objects", extent=T, role="road_surface", tolerance=.03, minimum=.05, digits=1, name=None):
            road_items.append(item)
    if road_items:
        covered = unary_union([make_valid(Polygon(i["ring"], i["holes"])) for i in road_items])
        out["street"] = {**out["street"], "roadSurfaces": surfaces + road_items}
        # Streets the new surfaces cover are drawn from them, as in Gwangju.
        recorded = unary_union([covered, *[ring_poly(i) for i in surfaces], *[ring_poly(i) for i in street["crosswalks"]], *[ring_poly(i) for i in out["mobility"]["bikePaths"]]])
        roads = []
        for road in mobility["roads"]:
            lines = MultiLineString([l for l in road.get("centerlines", []) if len(l) > 1])
            if not road.get("recorded") and road["role"] not in PATHS and lines.length and lines.intersection(recorded).length > lines.length * .5:
                road = {**road, "recorded": True}
            roads.append(road)
        out["mobility"] = {**out["mobility"], "roads": roads}
        changed.update({"street", "mobility"})
        # Source records overlap each other: the share is taken on the union of the source shapes (what a sidewalk, island, deck or water takes
        # out of them counts as drawn by those).
        source_union = unary_union(road_shapes)
        share = source_union.intersection(unary_union([covered.buffer(.05), blocked.intersection(T)])).area / max(1, source_union.area)
        rep["street.roadSurfaces"] = {"before": len(surfaces), "after": len(surfaces) + len(road_items), "source": {"ngii-road-area": round(road_src), "union-m2": round(source_union.area)},
                                      "drawn": round(min(1.0, share), 4)}
    elif not raw["ngii-road-area"].near(near):
        rep["street.roadSurfaces"] = {"before": len(surfaces), "after": len(surfaces), "source": {}, "drawn": 1.0, "none": True}

    # ---- street.signals
    signals = []
    for row in street["signals"]:
        if row["id"].startswith("street_objects/traffic_sign/") and row.get("role") == "traffic_sign":
            row = {**row, "role": "guide_sign"}
        signals.append(row)
    guide = sum(1 for a, b in zip(street["signals"], signals) if a is not b)
    lines = [LineString(l) for r in mobility["roads"] if (r.get("widthM") or 0) >= 4 for l in r.get("centerlines", []) if len(l) > 1]
    tree = STRtree(lines) if lines else None
    added = Counter()
    have = {(role, round(p[0] / 2), round(p[1] / 2)) for r in signals for role, p in [(r.get("role"), r["point"])]}
    for name, role in (("signal-cabinet", "power_box"), ("osm-pole", "utility_pole")):
        for row, geometry, props in raw[name].near(near):
            p = to(geometry)
            if not T.contains(p) or buildings.contains(p) or decks.contains(p) or water_now.contains(p):
                continue
            if any((role, round(p.x / 2) + dx, round(p.y / 2) + dz) in have for dx in (-1, 0, 1) for dz in (-1, 0, 1)):
                continue
            item = {"id": f"street_objects/{name}/{row}", "source": "street_objects", "point": [round(p.x, 2), round(p.y, 2)], "role": role}
            if role == "power_box" and tree is not None:
                road = lines[tree.nearest(p)]
                n = road.interpolate(road.project(p))
                dx, dz = n.x - p.x, n.y - p.y
                reach = math.hypot(dx, dz) or 1
                item["toRoad"] = [round(dx / reach, 2), round(dz / reach, 2)]
            signals.append(item)
            added[role] += 1
    if guide or added:
        out["street"] = {**out["street"], "signals": signals}
        changed.add("street")
        rep["street.signals"] = {"before": len(street["signals"]), "after": len(signals), "source": {"relabelled_guide_sign": guide, **dict(added)}, "drawn": 1.0}

    # ---- vegetation.trees
    trees = list(vegetation["trees"])
    spots = defaultdict(list)
    for t in trees:
        spots[(round(t["point"][0] / 3), round(t["point"][1] / 3))].append(t["point"])
    new_trees, read = [], Counter()
    for name, label in (("ngii-protected-tree", "protected"), ("park-trees", "park")):
        for row, geometry, props in raw[name].near(near):
            p = to(geometry)
            if not T.contains(p):
                continue
            read[name] += 1
            key = (round(p.x / 3), round(p.y / 3))
            if any(math.hypot(q[0] - p.x, q[1] - p.y) < 2.5 for dx in (-1, 0, 1) for dz in (-1, 0, 1) for q in spots[(key[0] + dx, key[1] + dz)]):
                continue
            spots[key].append([p.x, p.y])
            species = props.get("species") or props.get("TRKI") or props.get("NAME") or ""
            item = {"id": f"{name}/{row}", "source": "street_trees", "sourceId": f"{name}/{row}", "point": [round(p.x, 2), round(p.y, 2)],
                    "baseY": round(ground(p.x, p.y), 2), "speciesCode": species or None, "sizeQuality": "source_measured" if props.get("heightM") else "display_estimate"}
            if props.get("heightM"):
                item |= {"heightM": props["heightM"], "crownM": props["crownM"], "trunkCm": props["trunkCm"]}
            if label == "protected":
                item["protected"] = True
            new_trees.append(item)
    if new_trees:
        out["vegetation"] = {**out["vegetation"], "trees": trees + new_trees}
        changed.add("vegetation")
        rep["vegetation.trees"] = {"before": len(trees), "after": len(trees) + len(new_trees), "source": dict(read), "drawn": 1.0, "note": f"{sum(read.values()) - len(new_trees)} of them already stand in the tile within 2.5 m"}

    # ---- the records of every other source file
    adopt = defaultdict(dict)
    matched = defaultdict(set)
    for item_layer, key, prefixes in ADOPTION:
        for item in out[item_layer].get(key, []):
            for prefix, (ref, field) in prefixes.items():
                if item["id"].startswith(prefix):
                    adopt[ref][field] = adopt[ref].get(field, 0) + 1
    if guide:
        adopt[OA15017]["guide_sign"] = guide
    if raw["ngii-island"].near(near):
        adopt[ngii("N3A_A0160024")]["island"] = len(raw["ngii-island"].near(near))
    for name, code in (("ngii-wall", "N3L_B0020000"), ("ngii-median", "N3L_C0520000"), ("ngii-retaining", "N3L_F0040000"), ("ngii-bank", "N3L_C0050000")):
        # a source line the tile holds already (within 1.2 m of a fence) or that lies inside a building counts as represented
        if raw[name].near(near) and not adopt[ngii(code)]:
            adopt[ngii(code)]["represented"] = len(raw[name].near(near))
    dem_check(identity, ground, adopt, rep)
    base = {key: len(dict_.get(key, [])) for dict_, key in ((street, "lamps"), (street, "signals"), (street, "humps"), (street, "crosswalks"), (street, "parkingLots"), (street, "fences"), (surface, "green"), (vegetation, "trees"))}
    added = apply_records({"raw": raw, "T": T, "to": to, "near": near, "ground": ground, "identity": identity, "out": out, "adopt": adopt, "rep": rep, "buildings": buildings,
                           "water": water_now, "lines": lines, "road_tree": tree, "decks": decks, "changed": changed,
                           "roads_union": carriageways, "ledgers": state["ledgers"], "matched": matched})
    now = {"lamps": out["street"]["lamps"], "signals": out["street"]["signals"], "humps": out["street"]["humps"], "crosswalks": out["street"]["crosswalks"],
           "parkingLots": out["street"]["parkingLots"], "fences": out["street"]["fences"], "green": out["surface"]["green"], "trees": out["vegetation"]["trees"]}
    for key, items in now.items():
        layer_name = {"green": "surface", "trees": "vegetation"}.get(key, "street")
        label = f"{layer_name}.{key}"
        if len(items) != base[key] and label not in rep:
            rep[label] = {"before": base[key], "after": len(items), "source": {"added": added.get(key, len(items) - base[key])}, "drawn": 1.0}
    if len(out["mobility"]["bridges"]) != len(mobility["bridges"]):
        rep["mobility.bridges"] = {"before": len(mobility["bridges"]), "after": len(out["mobility"]["bridges"]), "source": {"added": added.get("bridges", 0)}, "drawn": 1.0}
    if out["street"].get("records"):
        rep["street.records"] = {"before": len(street.get("records", [])), "after": len(out["street"]["records"]), "source": dict(Counter(r["role"] for r in out["street"]["records"])), "drawn": 1.0}
    tally = sum(sum(v.values()) for v in adopt.values())
    unmatched = sum(v.get("unmatched", 0) for v in adopt.values())
    if tally:
        rep["adoption.records"] = {"before": 0, "after": tally, "source": {"offCarriageway": unmatched}, "drawn": round(1 - unmatched / tally, 4)}

    # An id stands once in a layer.
    for (layer_name, key) in OWN:
        rows = out[layer_name].get(key)
        if rows:
            seen_ids, unique = set(), []
            for row in rows:
                if row["id"] not in seen_ids:
                    seen_ids.add(row["id"])
                    unique.append(row)
            if len(unique) != len(rows):
                out[layer_name] = {**out[layer_name], key: unique}
                changed.add(layer_name)
    layers = {}
    # Files an earlier run left for layers this run did not change would sit over a rebuilt base tile.
    stale = OUT / identity
    if stale.is_dir():
        for leftover in stale.glob("*.json.gz"):
            if leftover.name[:-8] not in changed:
                leftover.unlink()
    for name in sorted(changed):
        content = encoded({"schemaVersion": 1, "layer": name, "tile": identity, "data": out[name]})
        folder = OUT / identity
        folder.mkdir(parents=True, exist_ok=True)
        with (folder / f"{name}.json.gz").open("wb") as raw_file, gzip.GzipFile(fileobj=raw_file, mode="wb", mtime=0, filename="") as stream:
            stream.write(content)
        layers[name] = [sha256(content).hexdigest(), len(content)]
    for ref, rows in matched.items():
        adopt[ref]["_inZone"] = sorted(rows)
    return identity, rep, layers, {k: dict(v) for k, v in adopt.items()}


def strip_cleanup(closed, lines):
    """The closed shape of the paired kerb lines, without the thin rims the closing leaves at the ends."""
    return closed.buffer(-.4).buffer(.4)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--tiles", default="", help="tile ids, or a block c0:r0:c1:r1")
    parser.add_argument("--all", action="store_true", help="every tile of the base folder")
    parser.add_argument("--jobs", type=int, default=4)
    args = parser.parse_args()
    tiles = tile_ids() if args.all else block_ids(args.tiles) if ":" in args.tiles else args.tiles.split(",")
    OUT.mkdir(parents=True, exist_ok=True)
    if not (RAW / "byyn.json").is_file():
        decide_byyn()
    report, sizes = {}, {}
    total_adopt = defaultdict(dict)
    too_big = []
    rows_seen = defaultdict(set)
    with ProcessPoolExecutor(args.jobs, initializer=start) as pool:
        for identity, rep, layers, adopted in pool.map(patch_tile, tiles):
            report[identity] = rep
            sizes[identity] = layers
            for ref, fields in adopted.items():
                for field, n in fields.items():
                    if field == "_inZone":
                        rows_seen[ref].update(n)
                    else:
                        total_adopt[ref][field] = total_adopt[ref].get(field, 0) + n
            over = [n for n, (_, size) in layers.items() if size > LIMIT]
            if over:
                too_big.append((identity, over))
            print(identity, {k: (v["before"], v["after"], v["drawn"]) for k, v in rep.items() if not k.startswith("elevation")}, "OVER" if over else "", flush=True)
    absent = defaultdict(list)
    for identity, rep in report.items():
        for key, value in rep.items():
            if value.get("none"):
                absent[key].append(identity)
    adoption = {i: r.pop("adoption.records") for i, r in report.items() if "adoption.records" in r}
    document = {"v": 1, "tiles": {i: {k: {a: b for a, b in v.items() if a != "none"} for k, v in r.items() if not v.get("none")} for i, r in report.items()},
                "adoption": adoption,
                "absent": [{"layer": k, "tiles": v, "checked": CHECKED[k], "found": 0} for k, v in sorted(absent.items())],
                "layers": sizes}
    old = json.loads((OUT / "report.json").read_text()) if (OUT / "report.json").is_file() else {"tiles": {}, "layers": {}}
    document["tiles"] = {**old.get("tiles", {}), **document["tiles"]}
    document["adoption"] = {**old.get("adoption", {}), **document["adoption"]}
    document["layers"] = {**old.get("layers", {}), **document["layers"]}
    for entry in document["absent"]:
        entry["tiles"] = sorted(set(entry["tiles"]))
    for ref, rows in rows_seen.items():
        total_adopt[ref]["_inZone"] = len(rows)
    (RAW / "adopted.json").write_text(json.dumps(total_adopt, ensure_ascii=False, indent=1) + "\n")
    (OUT / "report.json").write_text(json.dumps(document, ensure_ascii=False, separators=(",", ":")) + "\n")
    if too_big:
        print("LAYER OVER", LIMIT, "BYTES:", too_big, file=sys.stderr)
        sys.exit(2)


CHECKED = {"surface.water": ["ngii-water-area", "ngii-river-area", "ngii-river-line"], "mobility.bikePaths": ["osm-cycleway", "ngii-sidewalk"],
           "street.fences": ["ngii-wall", "ngii-retaining", "ngii-median", "ngii-bank", "national-retaining"], "street.roadSurfaces": ["ngii-road-area"]}


def decide_byyn():
    """The sidewalk BYYN code (BYC001 or BYC002) whose lines run along OSM cycle ways more often is the one that means 'has a cycle way'."""
    osm = [g for _, g, _ in read_raw("osm-cycleway")]
    zone = unary_union([g.buffer(4) for g in osm])
    score = {}
    for code in ("BYC001", "BYC002"):
        total = hit = 0.0
        for _, g, p in read_raw("ngii-sidewalk"):
            if p.get("BYYN") == code:
                total += g.length
                hit += g.intersection(zone).length
        score[code] = hit / total if total else 0
    best = max(score, key=score.get)
    (RAW / "byyn.json").write_text(json.dumps({"bike": best, "overlap": score}) + "\n")
    print("BYYN", score, "->", best)


if __name__ == "__main__":
    main()
