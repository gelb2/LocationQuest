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
         "crosswalk_line", "parking_lot", "steep_slope", "retaining_site", "outline_g0030", "poi", "cadastral_lot", "bridge_site", "footbridge_site", "river_site", "embankment_site", "trail_site", "roadlamp_site", "road_centre", "trail_line", "roadname_site", "median_site", "park_site"}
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
    # ---- road lines of the continuous map: width and lane count of the streets the tile draws without them
    road_lines = [(ident, g, props) for ident, g, props in got("road_line") if g.geom_type in ("LineString", "MultiLineString")]
    if road_lines:
        line_tree = STRtree([g for _, g, _ in road_lines])
        used = set()
        for road in mobility["roads"]:
            if road["role"] in ("pedestrian", "footway", "cycleway", "path", "steps"):
                continue
            for centre in road.get("centerlines", []):
                if len(centre) < 2:
                    continue
                own = LineString(centre)
                mid = own.interpolate(.5, normalized=True)
                best = None
                for index in line_tree.query(mid.buffer(3)):
                    other = road_lines[index][1]
                    if other.distance(mid) < 3 and parallel(own, other, mid):
                        best = index if best is None or other.distance(mid) < road_lines[best][1].distance(mid) else best
                if best is None:
                    continue
                props = road_lines[best][2]
                used.add(best)
                src = props["src"]
                try:
                    width, lanes = float(props.get("RVWD")), int(props.get("RDLN"))
                except (TypeError, ValueError):
                    continue
                if "surveyedWidthM" not in road:
                    road["surveyedWidthM"], road["surveyedLanes"] = width, lanes
                    take(src, "surveyedWidthM")
                    take(src, "lanes")
                    c["changed"].add("mobility")
                break
        for index, (ident, g, props) in enumerate(road_lines):
            if index not in used:
                take(props["src"], "unmatched")
    # ---- road edges (the map's boundary lines, the national road outlines): present when a road surface of the tile ends there
    edge_zone = unary_union_safe([Polygon(i["ring"], i.get("holes", [])).boundary.buffer(1.5) for i in street["roadSurfaces"] if i["role"] == "road_surface"][:4000]) if street["roadSurfaces"] else Polygon()
    for cls in ("road_edge", "road_outline"):
        for ident, g, props in got(cls):
            if g.is_empty:
                continue
            mid = g.interpolate(.5, normalized=True) if g.geom_type == "LineString" else g.representative_point()
            if not T.contains(mid):
                continue
            take(props["src"], "edge matched" if not edge_zone.is_empty and edge_zone.distance(mid) < 1 else "unmatched")
    # ---- name ledgers: rows that name a bridge, footbridge, river, road or park of the tile
    ledgers = c.get("ledgers", {})
    matched = c["matched"]
    def key(text):
        import re
        return re.sub(r"[\s()·\-]", "", str(text))
    for ref, table in ledgers.items():
        kind, rows = table["kind"], table["rows"]
        names = defaultdict(list)
        for index, row in enumerate(rows):
            names[key(row["name"])].append(index)
        def hit(name):
            return names.get(key(name), []) if name else []
        if kind == "bridge":
            for cls_name in ("bridge_area", "bridge_deck"):
                for ident, g, props in got(cls_name):
                    for index in hit(props.get("NAME") or props.get("KOR_BRI_NM")):
                        row = rows[index]
                        if g.is_empty or not T.contains(g.representative_point()):
                            continue
                        spot = g.representative_point()
                        records.append({"id": f"records/bridge_ledger/{ref[-14:-5]}-{ident}-{index}", "source": "street_objects", "role": "bridge_ledger",
                                        "attrs": {"name": row["name"], "widthM": first_number(row.get("width")), "lengthM": first_number(row.get("length")), "lanes": first_number(row.get("lanes"))},
                                        "point": [round(spot.x, 2), round(spot.y, 2)]})
                        matched[ref].add(index)
                        take(ref, "bridge ledger")
                        c["changed"].add("street")
            for deck in mobility["bridges"]:
                for index in hit(deck.get("name")):
                    row = rows[index]
                    deck["recordedWidthM"] = first_number(row.get("width"))
                    deck["recordedLanes"] = first_number(row.get("lanes"))
                    deck["recordedLengthM"] = first_number(row.get("length"))
                    matched[ref].add(index)
                    take(ref, "recordedWidthM")
                    c["changed"].add("mobility")
        elif kind == "roadlamp":
            for road in mobility["roads"]:
                for index in hit(road.get("name")):
                    row = rows[index]
                    road.setdefault("lampCounts", {k: first_number(row.get(k)) for k in ("pole", "carriage", "walk")})
                    matched[ref].add(index)
                    take(ref, "road lamp counts")
                    c["changed"].add("mobility")
        elif kind == "footbridge":
            for ident, g, props in got("footbridge_area"):
                for index in hit(props.get("NAME")):
                    row = rows[index]
                    near_foot = [f for f in street.get("footbridges", []) if LineString(f["path"]).distance(g.representative_point()) < 15] if street.get("footbridges") else []
                    for f in near_foot:
                        f["name"] = row["name"]
                        for field, label in (("width", "widthM"), ("length", "lengthM"), ("clearance", "clearanceM")):
                            if row.get(field):
                                f[label] = first_number(row[field])
                    matched[ref].add(index)
                    take(ref, "footbridge name")
                    c["changed"].add("street")
        elif kind in ("river", "embankment"):
            for zone in surface["riverZone"]:
                for index, row in enumerate(rows):
                    if zone.get("name") and key(row["name"]) and key(row["name"]) in key(zone["name"]):
                        info = zone.setdefault("ledger", {})
                        if kind == "river":
                            info.update({k: v for k, v in (("areaM2", row.get("area")), ("designated", row.get("designated")), ("notice", row.get("notice"))) if v})
                        else:
                            info.setdefault("embankments", []).append({k: v for k, v in (("name", row.get("facility")), ("side", row.get("side")), ("lengthM", row.get("length")), ("crestM", row.get("crest")), ("slope", row.get("slope"))) if v})
                        matched[ref].add(index)
                        take(ref, "river ledger")
                        c["changed"].add("surface")
        elif kind == "roadname":
            for road in mobility["roads"]:
                for index in hit(road.get("name")):
                    row = rows[index]
                    road.setdefault("ledger", {k: v for k, v in (("kind", row.get("kind")), ("function", row.get("function")), ("size", row.get("size")), ("width", row.get("width"))) if v})
                    matched[ref].add(index)
                    take(ref, "road ledger")
                    c["changed"].add("mobility")
        elif kind == "park":
            for item in green:
                for index in hit(item.get("name")):
                    item.setdefault("ledgerAreaM2", first_number(rows[index].get("area")))
                    matched[ref].add(index)
                    take(ref, "park ledger")
                    c["changed"].add("surface")
        elif kind == "median":
            names_of = {key(r.get("name")) for r in mobility["roads"] if r.get("name")}
            for item in fences:
                if item["role"] != "median":
                    continue
                mid = Point(item["point"])
                near_roads = [r for r in mobility["roads"] if r.get("name") and r["role"] not in ("pedestrian", "footway", "cycleway", "path", "steps")
                              and any(LineString(l).distance(mid) < 20 for l in r.get("centerlines", []) if len(l) > 1)]
                for road in near_roads:
                    for index in hit(road["name"]):
                        item.setdefault("fenceType", rows[index].get("type") or None)
                        matched[ref].add(index)
                        take(ref, "median type")
                        c["changed"].add("street")
    # ---- the national road centre lines: their names go to the streets of the tile that lie along them
    for ident, g, props in got("road_centre"):
        if g.is_empty:
            continue
        mid = g.interpolate(.5, normalized=True) if g.geom_type == "LineString" else g.representative_point()
        for road in mobility["roads"]:
            if road["role"] in ("pedestrian", "footway", "cycleway", "path", "steps") or "nationalRoad" in road:
                continue
            if any(LineString(l).distance(mid) < 12 for l in road.get("centerlines", []) if len(l) > 1):
                road["nationalRoad"] = props.get("name")
                take(props["src"], "road name")
                c["changed"].add("mobility")
                break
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
    stand_polygons = [(s_.get("role"), Polygon(s_["ring"], s_.get("holes", [])).buffer(0)) for s_ in stands]
    for ident, p, props in got("forest_stand_ref"):
        take(props["src"], "present" if any(code == props.get("code") and shape.contains(p) for code, shape in stand_polygons) else "stand reference")
    if stands != vegetation.get("stands", []):
        vegetation["stands"] = stands
        c["changed"].add("vegetation")
    # ---- tunnels and covered roads (the map's 터널 면): the roadway under them has no road area record, so their outline is the roadway
    surfaces_now = list(street["roadSurfaces"])
    covered_now = unary_union_safe([Polygon(i["ring"], i.get("holes", [])) for i in surfaces_now if i["role"] != "sidewalk"]) if surfaces_now else Polygon()
    road_added = 0
    for ident, g, props in got("tunnel_area"):
        src = props["src"]
        g = make_valid(g)
        if g.is_empty or g.area < 20 or not g.representative_point().within(T):
            continue
        if not covered_now.is_empty and g.intersection(covered_now).area > g.area * .3:
            take(src, "present")
            continue
        for polygon, row in ring_of(g, T, digits=1, tolerance=.05, minimum=5):
            surfaces_now.append({"id": f"street_objects/ngii-road/tunnel-{ident}.{road_added}", "source": "street_objects", "name": props.get("NAME") or None, **row, "role": "road_surface"})
            road_added += 1
            take(src, "road_surface")
    if road_added:
        street["roadSurfaces"] = surfaces_now
        c["changed"].add("street")
        added["roadSurfaces"] = road_added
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
    for cls in ("contour", "contour_line", "slope_line"):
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
    facts = Path(os.environ.get("LQ_FACTORY") or Path(__file__).resolve().parents[3] / ".terrain-cache/seoul/factory") / "facts" / f"{tile}.json.gz"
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
            if not T.contains(point):
                continue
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


def parallel(a, b, point, limit=20):
    """Whether the two lines run the same way (either direction) within `limit` degrees near `point`."""
    def heading(line):
        at = line.project(point)
        p, q = line.interpolate(max(0, at - 3)), line.interpolate(min(line.length, at + 3))
        return math.degrees(math.atan2(q.y - p.y, q.x - p.x)) % 180
    delta = abs(heading(a) - heading(b))
    return min(delta, 180 - delta) <= limit


def first_number(text):
    import re
    found = [float(v) for v in re.findall(r"\d+(?:\.\d+)?", str(text or "").replace(",", ""))]
    return max(found) if found else None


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
