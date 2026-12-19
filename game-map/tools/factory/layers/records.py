"""Puts the records ingest.py read (rec-<class>.ndjson.gz) into one tile's layers, or counts them as already there.

apply_records(ctx) works on the dicts of the tile that build_layers.patch_tile holds. Each record is
  - added to the layer it belongs to when the tile does not hold it (lamp, signal, tree, hump, crosswalk, parking lot, park, guide sign, ...),
  - counted `present` when the tile already holds it (a lamp within 3 m of the record, a crosswalk it overlaps, a marking it lies on),
  - checked against the height grid (spot heights, survey points, contour lines, the DEM),
  - or stored in street.records under its class, for the classes the map has no layer for (stairs, junctions, tunnels, rails, names, ...).
The adoption counts per source file go back to build_layers, which hands them to the read tracking (track_reads.py).
"""
import math
from collections import Counter, defaultdict

from shapely import make_valid
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.strtree import STRtree

STORE = {"stairs", "junction", "junction_point", "overpass", "interchange", "tunnel_area", "tunnel_line", "toll_gate", "station_area", "station_point",
         "station_lift", "station_elevator", "rail_line", "wetland", "water_edge", "water_mark", "spring", "water_point", "waterfall", "landing",
         "facility_area", "facility_point", "camp", "cemetery", "heritage_area", "heritage_point", "monument", "tower", "fuel_station", "rest_area",
         "named_point", "summit_point", "field", "admin_area", "sheet_area", "place_name", "mountain_name", "motorway", "planned_road", "zoning",
         "safe_route", "walk_tour", "bike_facility", "green_belt", "underpass_link", "slope", "marking_point", "sign_post", "pier", "survey_point",
         "crosswalk_line", "parking_lot", "steep_slope", "retaining_site"}
MAYBE = {"bridge_area", "bridge_deck", "footbridge_area", "footbridge_link", "crosswalk_point", "crosswalk_link", "walk_link", "hump_point", "retaining_point"}
LAMP_HEIGHT = {"보행등": 4.6}
BARRIER_ROLE = {"guard_rail": "fence", "fence": "fence", "wall": "garden_wall", "retaining_wall": "retaining_wall", "city_wall": "city_wall"}
CAP = 1800  # records of one class a tile keeps


class Grid:
    """Points in square cells of `size` metres: is there one within `size` of a place."""

    def __init__(self, points, size):
        self.size, self.cells = size, defaultdict(list)
        for x, z in points:
            self.cells[(int(x // size), int(z // size))].append((x, z))

    def add(self, x, z):
        self.cells[(int(x // self.size), int(z // self.size))].append((x, z))

    def near(self, x, z, radius=None):
        radius = radius or self.size
        cx, cz = int(x // self.size), int(z // self.size)
        return any(math.hypot(px - x, pz - z) <= radius for dx in (-1, 0, 1) for dz in (-1, 0, 1) for px, pz in self.cells.get((cx + dx, cz + dz), ()))


def rectangle(geometry):
    ring = list(geometry.minimum_rotated_rectangle.exterior.coords)
    sides = sorted(((math.dist(a, b), a, b) for a, b in zip(ring, ring[1:3])), reverse=True)
    (length, a, b), (width, _, _) = sides
    c = geometry.minimum_rotated_rectangle.centroid
    return {"center": [round(c.x, 2), round(c.y, 2)], "axis": [round((b[0] - a[0]) / length, 4), round((b[1] - a[1]) / length, 4)], "lengthM": round(length, 2), "widthM": round(width, 2)}


def ring_of(geometry, extent, digits=2, minimum=1.0, tolerance=.1):
    clipped = make_valid(geometry).intersection(extent)
    if tolerance:
        clipped = clipped.simplify(tolerance, preserve_topology=True)
    for polygon in (p for g in ([clipped] if clipped.geom_type == "Polygon" else getattr(clipped, "geoms", [])) if g.geom_type == "Polygon" for p in [g]):
        if polygon.area < minimum:
            continue
        polygon = orient(polygon, sign=1.0)
        fmt = lambda seq: [[round(float(x), digits), round(float(z), digits)] for x, z, *_ in seq]
        point = polygon.representative_point()
        yield polygon, {"ring": fmt(polygon.exterior.coords), "holes": [fmt(h.coords) for h in polygon.interiors], "point": [round(point.x, 2), round(point.y, 2)]}


def apply_records(c):
    raw, T, to, near, ground, tile = c["raw"], c["T"], c["to"], c["near"], c["ground"], c["identity"]
    out, adopt, rep = c["out"], c["adopt"], c["rep"]
    street, surface, vegetation, mobility = out["street"], out["surface"], out["vegetation"], out["mobility"]
    got = lambda cls: [(i, to(g), p) for i, g, p in raw[f"rec-{cls}"].near(near)] if f"rec-{cls}" in raw else []
    take = lambda src, field, n=1: adopt[src].__setitem__(field, adopt[src].get(field, 0) + n)
    buildings, water, lines, tree = c["buildings"], c["water"], c["lines"], c["road_tree"]
    inside = lambda g: T.contains(g)
    added = Counter()

    def to_road(p):
        if tree is None:
            return None
        road = lines[tree.nearest(p)]
        n = road.interpolate(road.project(p))
        dx, dz = n.x - p.x, n.y - p.y
        reach = math.hypot(dx, dz) or 1
        return [round(dx / reach, 4), round(dz / reach, 4)]

    lamps = list(street["lamps"])
    signals = list(street["signals"])
    lamp_grid = Grid([tuple(l["point"]) for l in lamps], 3)
    role_grid = defaultdict(lambda: Grid([], 3))
    for row in signals:
        role_grid[row.get("role")].add(*row["point"])
    for row in lamps:
        pass
    tree_grid = Grid([tuple(t["point"]) for t in vegetation["trees"]], 2.5)
    trees = list(vegetation["trees"])
    humps, crosswalks, lots = list(street["humps"]), list(street["crosswalks"]), list(street["parkingLots"])
    fences = list(street["fences"])
    green = list(surface["green"])
    records = list(street.get("records", []))

    def free(p):
        return inside(p) and not buildings.contains(p) and not water.contains(p)

    # ---- lamps
    for ident, p, props in got("lamp"):
        src = props["src"]
        if not inside(p) or buildings.contains(p):
            continue
        if lamp_grid.near(p.x, p.y):
            take(src, "present")
            continue
        row = {"id": f"street_objects/lamp/{ident}", "source": "street_objects", "name": props.get("name") or None, "point": [round(p.x, 2), round(p.y, 2)],
               "baseY": round(ground(p.x, p.y), 2), "toRoad": to_road(p) or [0, 1]}
        if LAMP_HEIGHT.get(props.get("kind")):
            row["heightM"] = LAMP_HEIGHT[props["kind"]]
        lamps.append(row)
        lamp_grid.add(p.x, p.y)
        take(src, "lamp")
        added["lamps"] += 1
    # ---- signals and street fixtures
    def fixture(cls, role, radius=3, keep=()):
        for ident, p, props in got(cls):
            src = props["src"]
            if not inside(p) or buildings.contains(p) or c["decks"].contains(p):
                continue
            if role_grid[role].near(p.x, p.y, radius):
                take(src, "present")
                continue
            row = {"id": f"street_objects/{cls}/{ident}", "source": "street_objects", "point": [round(p.x, 2), round(p.y, 2)]}
            if role:
                row["role"] = role
            if role in (None, "traffic_sign", "guide_sign", "power_box", "subway_entrance", "bench"):
                to = to_road(p)
                if to:
                    row["toRoad"] = [round(v, 2) for v in to] if role else to
            if role is None:
                row["baseY"] = round(ground(p.x, p.y), 2)
                row["name"] = None
            signals.append(row)
            role_grid[role].add(p.x, p.y)
            take(src, role or "signal")
            added["signals"] += 1
    fixture("signal_head", None, 4)
    fixture("sign", "traffic_sign", 2)
    fixture("guide_sign", "guide_sign", 4)
    fixture("hydrant", "hydrant", 3)
    fixture("bench", "bench", 3)
    fixture("pole", "utility_pole", 3)
    fixture("subway_entrance", "subway_entrance", 6)
    fixture("cabinet", "power_box", 3)
    # ---- trees
    for cls in ("tree", "park_tree"):
        for ident, p, props in got(cls):
            src = props["src"]
            if not inside(p):
                continue
            if tree_grid.near(p.x, p.y):
                take(src, "present")
                continue
            species = props.get("species") or None
            row = {"id": f"{cls}/{ident}", "source": "street_trees", "sourceId": f"{cls}/{ident}", "point": [round(p.x, 2), round(p.y, 2)],
                   "baseY": round(ground(p.x, p.y), 2), "speciesCode": species, "sizeQuality": "display_estimate"}
            if props.get("heightM"):
                try:
                    row |= {"heightM": float(props["heightM"]), "crownM": float(props["crownM"]), "trunkCm": float(props["trunkCm"]), "sizeQuality": "source_measured"}
                except (ValueError, KeyError):
                    pass
            trees.append(row)
            tree_grid.add(p.x, p.y)
            take(src, "tree")
            added["trees"] += 1
    # ---- humps, crosswalks, parking lots
    hump_grid = Grid([tuple(h["center"]) for h in humps if h.get("center")], 4)
    for ident, g, props in got("hump_area"):
        src = props["src"]
        if g.is_empty or not g.representative_point().within(T):
            continue
        g = make_valid(g)
        if g.geom_type != "Polygon" and not g.geom_type.endswith("Polygon"):
            continue
        r = rectangle(g)
        if hump_grid.near(*r["center"]):
            take(src, "present")
            continue
        humps.append({"id": f"street_objects/hump/{ident}", "source": "street_objects", "name": None, **{k: r[k] for k in ("center", "axis", "lengthM", "widthM")}, "role": "hump",
                      **dict(zip(("point",), [r["center"]]))})
        hump_grid.add(*r["center"])
        take(src, "hump")
        added["humps"] += 1
    cross = unary_union_safe([Polygon(i["ring"], i.get("holes", [])) for i in crosswalks]) if crosswalks else Polygon()
    cross_grid = Grid([tuple(i["center"]) for i in crosswalks if i.get("center")], 6)
    for cls in ("crosswalk_area",):
        for ident, g, props in got(cls):
            src = props["src"]
            g = make_valid(g)
            if g.is_empty or g.area < 2 or not g.representative_point().within(T):
                continue
            if not cross.is_empty and g.intersection(cross).area > g.area * .3:
                take(src, "present")
                continue
            for polygon, row in ring_of(g, T, tolerance=.08, minimum=2):
                crosswalks.append({"id": f"street_objects/crosswalk/{ident}", "source": "street_objects", "name": None, **row, **rectangle(polygon), "role": "crosswalk"})
                take(src, "crosswalk")
                added["crosswalks"] += 1
                cross_grid.add(*rectangle(polygon)["center"])
    lot_union = unary_union_safe([Polygon(i["ring"], i.get("holes", [])) for i in lots]) if lots else Polygon()
    for ident, g, props in got("parking_area"):
        src = props["src"]
        g = make_valid(g)
        if g.is_empty or g.area < 20 or not g.representative_point().within(T):
            continue
        if not lot_union.is_empty and g.intersection(lot_union).area > g.area * .3:
            take(src, "present")
            continue
        for polygon, row in ring_of(g, T, tolerance=.08, minimum=20):
            lots.append({"id": f"street_objects/parking/{ident}", "source": "street_objects", "name": props.get("NAME"), **row, **rectangle(polygon), "role": "parking"})
            take(src, "parking_lot")
            added["parkingLots"] += 1
    # ---- parks (city planning areas of 공원, 녹지, 유원지) and their names
    green_union = unary_union_safe([Polygon(i["ring"], i.get("holes", [])) for i in green]) if green else Polygon()
    for ident, g, props in got("park_area"):
        src = props["src"]
        g = make_valid(g)
        if g.is_empty or g.area < 30:
            continue
        code = props.get("MLSFC_CL") or ""
        if props.get("SCLAS_CL") is not None and code not in ("UQT110", "UQT120", "UQT130") and props.get("MLSFC_CL") is not None:
            continue
        if not green_union.is_empty and g.intersection(green_union).area > g.area * .5:
            take(src, "present")
            continue
        for polygon, row in ring_of(g, T, tolerance=.35, minimum=30):
            green.append({"id": f"park_area/{ident}", "source": "street_objects", "name": props.get("DGM_NM") or None, **row, "role": "park"})
            take(src, "park")
            added["green"] += 1
    for ident, p, props in got("park_point"):
        src = props["src"]
        for item in green:
            if not item.get("name") and Polygon(item["ring"], item.get("holes", [])).buffer(0).contains(p) and props.get("name"):
                item["name"] = props["name"]
                take(src, "name")
                break
        else:
            take(src, "present")
    # ---- fences from OpenStreetMap that the tile lacks
    fence_zone = unary_union_safe([LineString(f["path"]).buffer(1.5) for f in fences if len(f["path"]) > 1]) if fences else Polygon()
    for ident, g, props in got("osm_barrier"):
        src = props["src"]
        piece_no = 0
        role = BARRIER_ROLE.get(props.get("barrier"))
        if not role or g.is_empty:
            continue
        for piece in lines_in(g.intersection(T), .8):
            if not fence_zone.is_empty and piece.difference(fence_zone).length < piece.length * .3:
                take(src, "present")
                continue
            mid = piece.interpolate(.5, normalized=True)
            piece_no += 1
            fences.append({"id": f"street_objects/osm-{role}/{ident}.{piece_no}", "source": "street_objects", "role": role, "point": [round(mid.x, 2), round(mid.y, 2)],
                           "path": [[round(x, 2), round(z, 2)] for x, z in piece.simplify(.1).coords]})
            take(src, role)
            added["fences"] += 1
    # ---- markings: present when the tile paints them
    marks = [LineString(m["points"]) for r in mobility["roads"] for m in r.get("markings", []) if len(m.get("points", [])) > 1]
    mark_tree = STRtree(marks) if marks else None
    for cls in ("lane", "road_word", "road_arrow", "island"):
        for ident, g, props in got(cls):
            src = props["src"]
            if g.is_empty:
                continue
            p = g.representative_point()
            if not T.contains(p):
                continue
            if mark_tree is not None and mark_tree.query(p.buffer(2), predicate="intersects").size:
                take(src, "present")
            else:
                take(src, "unmatched")
    # ---- bridges, footbridges: present when a deck is there, else stored
    bridges = list(mobility["bridges"])
    decks = [Polygon(b["ring"], b.get("holes", [])).buffer(0) for b in mobility["bridges"]]
    deck_tree = STRtree(decks) if decks else None
    foot = [LineString(f["path"]) for f in street.get("footbridges", []) if len(f["path"]) > 1]
    for cls in ("bridge_area", "bridge_deck", "footbridge_area", "footbridge_link"):
        for ident, g, props in got(cls):
            src = props["src"]
            if g.is_empty:
                continue
            p = g.representative_point()
            if not T.contains(p):
                continue
            hit = deck_tree is not None and deck_tree.query(g.buffer(8), predicate="intersects").size
            hit = hit or any(f.distance(p) < 15 for f in foot)
            if hit:
                take(src, "present")
                if cls == "bridge_area" and props.get("NAME"):
                    take(src, "name")
                continue
            if cls == "bridge_area" and g.geom_type in ("Polygon", "MultiPolygon"):
                # A bridge of the continuous map the tile has no deck for: its level is read from the ground at both ends of the deck, as the
                # deck of a mapped bridge is, and it is kept only where it crosses water or a street.
                big = box(-1e4, -1e4, 1e4, 1e4)
                for polygon, row in ring_of(g, big, tolerance=.1, minimum=20):
                    if not T.contains(polygon.representative_point()):
                        continue
                    shape = rectangle(polygon)
                    ux, uz = shape["axis"]
                    half = shape["lengthM"] / 2 + 6
                    ends = [ground(shape["center"][0] + ux * half * s, shape["center"][1] + uz * half * s) for s in (-1, 1)]
                    over_water = bool(not c["water"].is_empty and polygon.intersection(c["water"]).area > 1)
                    over_road = bool(not c["roads_union"].is_empty and polygon.intersection(c["roads_union"]).area > 4)
                    if not (over_water or over_road):
                        store(records, cls, ident, g, props, T, take, added, tile)
                        break
                    bridges.append({"id": f"bridges/ngii-{ident}", "source": "bridges", "name": props.get("NAME") or None, "role": "official_deck_outline",
                                    "widthM": round(shape["widthM"], 1), "lengthM": round(shape["lengthM"], 1), **row, "deckY": round(max(2.4, sum(ends) / 2 + .3), 2),
                                    "deckQuality": "display_estimate", "crossesWater": over_water, "crossesStreet": over_road, "lanes": []})
                    take(src, "bridge")
                    added["bridges"] += 1
                continue
            store(records, cls, ident, g, props, T, take, added, tile)
    # ---- walk links and crosswalk points: present when a path or a crosswalk is there
    path_zone = unary_union_safe([Polygon(r["ring"], r.get("holes", [])).buffer(2) for r in mobility["roads"]]) if mobility["roads"] else Polygon()
    for ident, g, props in got("walk_link"):
        src = props["src"]
        if g.is_empty:
            continue
        mid = g.interpolate(.5, normalized=True) if g.geom_type == "LineString" else g.representative_point()
        if not T.contains(mid):
            continue
        if not path_zone.is_empty and path_zone.contains(mid):
            take(src, "present")
        else:
            store(records, "walk_link", ident, g, props, T, take, added, tile)
    for cls in ("crosswalk_point", "crosswalk_link", "hump_point", "retaining_point"):
        for ident, g, props in got(cls):
            src = props["src"]
            if g.is_empty:
                continue
            mid = g.interpolate(.5, normalized=True) if g.geom_type == "LineString" else g.representative_point()
            if not T.contains(mid):
                continue
            if cls.startswith("crosswalk") and (cross_grid.near(mid.x, mid.y, 10) or (not cross.is_empty and cross.distance(mid) < 10)):
                take(src, "present")
            elif cls == "hump_point" and hump_grid.near(mid.x, mid.y, 8):
                take(src, "present")
            else:
                store(records, cls, ident, g, props, T, take, added, tile)
    # ---- rivers: the national network and the planned rivers are water the tile already holds or the zones it drew
    wet = c["water"]
    for ident, g, props in got("river_net"):
        src = props["src"]
        g = make_valid(g)
        if g.is_empty:
            continue
        inter = g.intersection(T)
        if inter.is_empty:
            continue
        take(src, "present" if not wet.is_empty and wet.buffer(15).intersects(inter) else "unmatched")
    for ident, g, props in got("river_plan"):
        take(props["src"], "river_zone")
    for ident, g, props in got("biotope"):
        if g.representative_point().within(T):
            take(props["src"], "forest_grid" if "forest" in out["vegetation"] else "unmatched")
    # ---- the biotope map's woods: stands with their code and the letter the forest grid gives the same place
    stands = list(vegetation.get("stands", []))
    cover = out["elevation_cover"] if "elevation_cover" in out else None
    for ident, g, props in got("forest_stand"):
        src = props["src"]
        g = make_valid(g)
        if g.is_empty:
            continue
        for k, (polygon, row) in enumerate(ring_of(g, T, tolerance=.3, minimum=20)):
            stands.append({"id": f"forest_stand/{ident}.{k}", "source": "forest_type", "role": props.get("비오톱유형"), **row,
                           **({"structure": props["층위구조"]} if props.get("층위구조") else {})})
            take(src, "stand")
            added["stands"] += 1
    if stands != vegetation.get("stands", []):
        vegetation["stands"] = stands
        c["changed"].add("vegetation")
    # ---- heights
    diffs = []
    for cls, field in (("spot_height", "NUME"), ("survey_point", "ALTI")):
        for ident, p, props in got(cls):
            if p.geom_type != "Point" or not T.contains(p):
                continue
            try:
                h = float(props.get(field))
            except (TypeError, ValueError):
                continue
            diffs.append(h - ground(p.x, p.y))
            take(props["src"], "height check")
    for cls in ("contour", "contour_line"):
        for ident, g, props in got(cls):
            h = props.get("CONT") or props.get("HEIGHT")
            try:
                h = float(h)
            except (TypeError, ValueError):
                continue
            for line in lines_in(g.intersection(T), 5):
                mid = line.interpolate(.5, normalized=True)
                diffs.append(h - ground(mid.x, mid.y))
                take(props["src"], "height check")
                break
    if diffs:
        diffs.sort()
        rep["elevation.check"] = {"before": len(diffs), "after": len(diffs), "source": {"medianDiffM": round(diffs[len(diffs) // 2], 2), "p95AbsM": round(sorted(abs(d) for d in diffs)[int(len(diffs) * .95)], 2)}, "drawn": 1.0, "note": "height records against the tile's height grid; no layer changes"}
    # ---- construction sites and vacant lots the facts stage found (F/facts/<tile>.json.gz `sites`): stored with their state
    from pathlib import Path
    import gzip, json, os
    facts = Path(os.environ.get("LQ_FACTORY", "/Users/sokol/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory")) / "facts" / f"{tile}.json.gz"
    if facts.is_file():
        try:
            sites = json.loads(gzip.open(facts, "rt", encoding="utf-8").read()).get("sites", [])
        except (OSError, ValueError):
            sites = []
        for k, site in enumerate(sites):
            outline = site.get("outline") or []
            if len(outline) < 3:
                continue
            ring = [[round(x, 2), round(z, 2)] for x, z in outline]
            if ring[0] != ring[-1]:
                ring.append(ring[0])
            polygon = Polygon(ring)
            point = polygon.representative_point()
            records.append({"id": f"records/site/{site.get('parcel', k)}", "source": "street_objects", "role": "site", "attrs": {"state": site["state"], "parcel": site.get("parcel")},
                            "ring": ring, "holes": [], "point": [round(point.x, 2), round(point.y, 2)]})
            added["records"] += 1
    # ---- the rest are stored
    for cls in sorted(STORE):
        for ident, g, props in got(cls):
            if g.is_empty:
                continue
            store(records, cls, ident, g, props, T, take, added, tile)
    if len(bridges) != len(mobility["bridges"]):
        mobility["bridges"] = bridges
        c["changed"].add("mobility")
    street["lamps"], street["signals"] = lamps, signals
    street["humps"], street["crosswalks"], street["parkingLots"], street["fences"] = humps, crosswalks, lots, fences
    if records != street.get("records", []):
        street["records"] = records
    vegetation["trees"] = trees
    surface["green"] = green
    for key, n in added.items():
        c["changed"].add({"lamps": "street", "signals": "street", "trees": "vegetation", "humps": "street", "crosswalks": "street", "parkingLots": "street", "green": "surface", "fences": "street"}.get(key, "street"))
    if records != street.get("records") or "records" in street:
        c["changed"].add("street")
    return added


def lines_in(geometry, minimum):
    if geometry.is_empty:
        return []
    if geometry.geom_type == "LineString":
        return [geometry] if geometry.length >= minimum else []
    return [p for g in getattr(geometry, "geoms", []) for p in lines_in(g, minimum)]


def unary_union_safe(geometries):
    from shapely.ops import unary_union
    shapes = [make_valid(g) for g in geometries if g is not None and not g.is_empty]
    try:
        return unary_union(shapes)
    except Exception:
        from shapely import set_precision
        return unary_union([make_valid(set_precision(g, .01)) for g in shapes])


_counts = defaultdict(Counter)


def store(records, cls, ident, g, props, T, take, added, tile):
    """One record into street.records: a point, a line (kept whole to the tile edge) or an area clipped to the tile."""
    src = props["src"]
    if _counts[tile][cls] >= CAP:
        return
    meta = {k: v for k, v in props.items() if k not in ("src",) and v not in ("", None)}
    row = {"id": f"records/{cls}/{ident}", "source": "street_objects", "role": cls, **({"attrs": meta} if meta else {})}
    g = make_valid(g)
    if g.geom_type == "Point":
        if not T.contains(g):
            return
        row["point"] = [round(g.x, 2), round(g.y, 2)]
    elif g.geom_type in ("LineString", "MultiLineString"):
        pieces = lines_in(g.intersection(T.buffer(20)), .5)
        if not pieces:
            return
        for k, piece in enumerate(pieces):
            mid = piece.interpolate(.5, normalized=True)
            if not T.contains(mid):
                continue
            records.append({**row, "id": f"{row['id']}.{k}", "point": [round(mid.x, 2), round(mid.y, 2)], "path": [[round(x, 2), round(z, 2)] for x, z in piece.simplify(.1).coords]})
            take(src, "stored")
            added["records"] += 1
            _counts[tile][cls] += 1
        return
    else:
        made = list(ring_of(g, T, tolerance=.2, minimum=1))
        if not made:
            return
        for k, (polygon, shape) in enumerate(made):
            records.append({**row, "id": f"{row['id']}.{k}", **shape})
            take(src, "stored")
            added["records"] += 1
            _counts[tile][cls] += 1
        return
    records.append(row)
    take(src, "stored")
    added["records"] += 1
    _counts[tile][cls] += 1
