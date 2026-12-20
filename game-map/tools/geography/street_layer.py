"""Street surfaces and fixtures from the city's own records."""
from gzip import open as gzip_open
import json
import math

import shapely
from shapely import make_valid
from shapely.geometry import LineString, MultiLineString, Point, Polygon, shape
from shapely.ops import unary_union
from shapely.strtree import STRtree

from geometry import coordinates, parts
from layers import PATH_ROLES, polygons

SOURCE = "street_objects"
AREAS = {"road_surface": "roadSurfaces", "sidewalk": "roadSurfaces", "crosswalk": "crosswalks", "hump": "humps", "parking": "parkingLots"}
POINTS = {"lamp": "lamps", "alley_lamp": "lamps", "stop": "stops", "signal": "signals",
          "traffic_sign": "signals", "guide_sign": "signals", "hydrant": "signals", "power_box": "signals", "utility_pole": "signals",
          # Seoul's, from OpenStreetMap points.
          "subway_entrance": "signals", "bench": "signals"}
LINES = {"fence", "garden_wall", "retaining_wall", "revetment", "revetment_low", "weir", "median"}
FOOTWAY = "AE002"  # The road surface records split every street into its carriageway and its footways.
MARKED = {"trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street"}


def rectangle(geometry):
    """Center, long-axis direction, length and width of the tightest rectangle."""
    ring = list(geometry.minimum_rotated_rectangle.exterior.coords)
    sides = sorted(((math.dist(a, b), a, b) for a, b in zip(ring, ring[1:3])), reverse=True)
    (length, a, b), (width, _, _) = sides
    center = geometry.minimum_rotated_rectangle.centroid
    return {"center": [round(center.x, 2), round(center.y, 2)],
            "axis": [round((b[0] - a[0]) / length, 4), round((b[1] - a[1]) / length, 4)],
            "lengthM": round(length, 2), "widthM": round(width, 2)}


def land(geometry):
    """Drops the thin rims a street leaves along the bridge that was cut out of it."""
    return geometry.buffer(-.2, join_style="mitre").buffer(.2, join_style="mitre")


def spine(thin):
    """One long side of a railing's footprint."""
    ring = list(thin.exterior.coords)[:-1]
    first = max(range(len(ring)), key=lambda index: math.dist(ring[0], ring[index]))
    last = max(range(len(ring)), key=lambda index: math.dist(ring[first], ring[index]))
    low, high = sorted((first, last))
    return LineString(min((ring[low:high + 1], ring[high:] + ring[:low + 1]), key=lambda side: LineString(side).length)).simplify(.15)


def across(carriageway, point, direction, reach):
    """Kerb on the left and on the right of a point, measured square to the street."""
    normal = (-direction[1], direction[0])
    ends = [(point[0] + normal[0] * side, point[1] + normal[1] * side) for side in (-reach, reach)]
    for piece in parts(LineString(ends).intersection(carriageway), "LineString"):
        low, high = sorted(((x - point[0]) * normal[0] + (z - point[1]) * normal[1]) for x, z in (piece.coords[0], piece.coords[-1]))
        if low <= .5 and high >= -.5:
            return low, high, normal
    return None


def street_middles(roads, carriageway, crossings):
    """Where each street's own kerbs put its middle and how wide it is between junctions and crossings."""
    drawn = None
    for road in sorted(roads, key=lambda item: -(item.get("widthM") or 0)):
        if road["role"] not in MARKED:
            continue
        middles = []
        for line in (LineString(line) for line in road.get("centerlines", []) if len(line) > 1):
            count = max(2, int(line.length / 3))
            rows = []
            for step in range(count + 1):
                at = line.length * step / count
                here, ahead, behind = (line.interpolate(min(line.length, max(0, at + shift))) for shift in (0, 1.5, -1.5))
                length = math.hypot(ahead.x - behind.x, ahead.y - behind.y) or 1
                rows.append((here, across(carriageway, (here.x, here.y), ((ahead.x - behind.x) / length, (ahead.y - behind.y) / length), 24)))
            widths = sorted(found[1] - found[0] for _, found in rows if found)
            if len(widths) < 3:
                continue
            width, run = widths[len(widths) // 3], []
            for here, found in [*rows, (None, None)]:
                if found and abs(found[1] - found[0] - width) < max(.9, width * .16):
                    shift = (found[0] + found[1]) / 2
                    run.append((here.x + found[2][0] * shift, here.y + found[2][1] * shift))
                    continue
                if len(run) > 3:
                    smooth = [run[0], *[tuple(sum(point[axis] for point in run[i - 1:i + 2]) / 3 for axis in (0, 1)) for i in range(1, len(run) - 1)], run[-1]]
                    middle = LineString(smooth).simplify(.12).difference(crossings.buffer(2.2, cap_style="flat"))
                    for piece in parts(middle, "LineString"):
                        if piece.length < 7 or (drawn is not None and piece.buffer(2).intersection(drawn).length > piece.length * .3):
                            continue
                        stops = [int(crossings.distance(Point(end)) < 2.4) for end in (piece.coords[0], piece.coords[-1])]
                        middles.append({"widthM": round(width, 1), "stops": stops, "path": [[round(value, 1) for value in point] for point in piece.coords]})
                        drawn = piece if drawn is None else drawn.union(piece)
                run = []
        if middles:
            road["middles"] = middles


def footbridge_rows(features, frame, elevation, mobility, osm, official_bridges):
    drawn = STRtree([Polygon(deck["ring"], deck["holes"]) for deck in mobility["bridges"]])
    existing = STRtree([geometry for _, geometry, _ in official_bridges] + [
        geometry for _, geometry, tags, _ in osm
        if tags.get("highway") and tags.get("bridge", "no") not in ("no", "false")
    ])
    west, south, east, north = getattr(frame, "focus", frame.extent).bounds
    for item in features:
        geometry = shape(item["geometry"])
        local = frame.to_local(geometry, "EPSG:4326")
        # The recorded network can branch or leave gaps. Use its longest continuous line for the deck.
        line = max(parts(local, "LineString"), key=lambda part: part.length).simplify(.1)
        middle = line.interpolate(.5, normalized=True)
        if not (west <= middle.x < east and south <= middle.y < north):
            continue
        # Allow for small offsets between the sources when comparing the whole group.
        search = frame.to_local(geometry.buffer(.0003), "EPSG:4326")
        if len(existing.query(search, predicate="intersects")) or len(drawn.query(local, predicate="intersects")):
            continue
        # Sample below the whole deck so a hillside does not bury either approach.
        steps = math.ceil(line.length / 2)
        ground = max(elevation.ground_at(point.x, point.y)
                     for point in (line.interpolate(step / steps, normalized=True) for step in range(steps + 1)))
        yield {"id": f"{SOURCE}/{item['id']}", "path": coordinates(line.coords),
               "deckY": round(ground + 5.5, 2)}


def build_street(path, frame, elevation, water, river, mobility, squares=(), *, osm=(), official_bridges=()):
    layer = {name: [] for name in (*AREAS.values(), *POINTS.values(), "fences")}
    decks = unary_union([shape({"type": "Polygon", "coordinates": [deck["ring"], *deck["holes"]]}).buffer(-.3)
                         for deck in mobility["bridges"]] + [water])
    lines = [LineString(line) for road in mobility["roads"] if (road.get("widthM") or 0) >= 4
             for line in road.get("centerlines", []) if len(line) > 1]
    tree = STRtree(lines)
    surveyed = unary_union([Polygon(road["ring"]) for road in mobility["roads"] if road["source"] == "road_edges"])
    with gzip_open(path, "rt", encoding="utf-8") as stream:
        features = json.load(stream)["features"]
    footbridges = [item for item in features if item["properties"]["kind"] == "footbridge"]
    if footbridges:
        rows = list(footbridge_rows(footbridges, frame, elevation, mobility, osm, official_bridges))
        if rows:
            layer["footbridges"] = rows
    # A city that records its roads' land (Seoul's 도시계획시설 도로) paves what the carriageways leave of it near a road as footway.
    # Land kept for a road that is not built, or that runs in a tunnel, lies away from every drawn road and stays as it is.
    drawn = [make_valid(Polygon(road["ring"], road["holes"])) for road in mobility["roads"] if road["role"] not in PATH_ROLES]
    carriageway, near_roads = unary_union(drawn), unary_union([outline.buffer(9) for outline in drawn])
    # A city's recorded lane paint (Seoul's 차선) goes onto the drawn road it lies on, as Gwangju-daero's surveyed lanes do.
    roads_tree = STRtree(drawn)
    painted = [road for road in mobility["roads"] if road["role"] not in PATH_ROLES]
    edge = getattr(frame, "focus", frame.extent)
    # Paint lies on the drawn carriageway only: Seoul's lane records (2021) predate 광화문광장's rebuilding (2022), and their old
    # lanes would run across the square's lawns.
    paint = []

    def paintable():
        if not paint:
            paint.append(carriageway.buffer(.3))
            shapely.prepare(paint[0])
        return paint[0]
    on_paint = lambda line: line if paintable().contains(line) else line.intersection(paintable())
    for index, square in enumerate(squares):
        for feature in polygons(SOURCE, f"{SOURCE}/square/{index}", land(make_valid(square).difference(decks)), frame.extent, tolerance=.08, role="sidewalk"):
            layer["roadSurfaces"].append(feature)
    for item in features:
        kind, name = item["properties"]["kind"], item["properties"].get("name")
        if kind == "footbridge":
            continue
        # Moving the points to the tile's frame can cross two edges that nearly touch: mended again after it.
        geometry = make_valid(frame.to_local(make_valid(shape(item["geometry"])), "EPSG:4326"))
        if geometry.geom_type == "GeometryCollection":
            # A mended outline can come with the lines and points its folds left: only the parts of the highest dimension are the feature.
            size = max(shapely.get_dimensions(part) for part in geometry.geoms)
            geometry = unary_union([part for part in geometry.geoms if shapely.get_dimensions(part) == size])
        if kind == "lane":
            for line in parts(on_paint(geometry.intersection(edge)), "LineString"):
                if line.length < .5 or not drawn:
                    continue
                road = painted[roads_tree.nearest(line)]
                road.setdefault("markings", []).append({"type": item["properties"]["paint"], "points": coordinates(line.coords)})
            continue
        if kind == "road_text":
            if geometry.geom_type == "LineString" and geometry.within(edge) and drawn and paintable().contains(geometry):
                road = painted[roads_tree.nearest(geometry)]
                road.setdefault("markings", []).append({"type": "text", "text": item["properties"]["text"], "points": coordinates(geometry.coords)})
            continue
        if kind == "road_arrow":
            if geometry.geom_type == "Polygon" and geometry.within(edge) and drawn and paintable().contains(geometry):
                road = painted[roads_tree.nearest(geometry)]
                road.setdefault("markings", []).append({"type": "fill", "points": coordinates(geometry.exterior.coords[:-1])})
            continue
        if kind == "right_of_way":
            kind, geometry, item = "sidewalk", geometry.intersection(near_roads).difference(carriageway), {**item, "properties": {**item["properties"], "code": FOOTWAY}}
            name = None
            if geometry.is_empty:
                continue
        identity = f"{SOURCE}/{item['id']}"
        if kind == "median":
            geometry = unary_union([spine(part) for part in parts(geometry.difference(surveyed), "Polygon")])
        if kind in AREAS:
            extra = rectangle(geometry) if kind not in ("road_surface", "sidewalk") and geometry.area > .5 else {}
            for feature in polygons(SOURCE, identity, land(geometry.difference(decks)), frame.extent, name=name, tolerance=.08,
                                    role="sidewalk" if item["properties"].get("code") == FOOTWAY else kind, **extra):
                layer[AREAS[kind]].append(feature)
        elif kind in LINES:
            shown = geometry.intersection(frame.extent)
            # Stones are drawn where the bank meets the water, not on the high lawn behind it.
            if kind != "weir":
                shown = shown.intersection((river.boundary or river).buffer(5)) if kind.startswith("revetment") else shown.difference(decks)
            for index, line in enumerate(parts(shown.simplify(.1), "LineString")):
                if line.length < .8:
                    continue
                middle = line.interpolate(.5, normalized=True)
                wall = {"id": f"{identity}:{index}", "source": SOURCE, "sourceId": identity, "role": kind.removesuffix("_low"),
                        "point": [round(middle.x, 2), round(middle.y, 2)], "path": coordinates(line.coords)}
                if item["properties"].get("heightM") and kind != "fence":
                    wall["heightM"] = round(min(5, float(item["properties"]["heightM"])), 1)
                layer["fences"].append(wall)
        elif frame.extent.contains(geometry) and not decks.contains(geometry):
            # A tile of mountain has no road to face: its objects face south.
            road = lines[tree.nearest(geometry)] if lines else None
            nearest = road.interpolate(road.project(geometry)) if road is not None else None
            dx, dz = (nearest.x - geometry.x, nearest.y - geometry.y) if nearest is not None else (0, 1)
            reach = math.hypot(dx, dz) or 1
            feature = {"id": identity, "source": SOURCE, "sourceId": identity, "name": name,
                       "point": [round(geometry.x, 2), round(geometry.y, 2)],
                       "baseY": round(elevation.ground_at(geometry.x, geometry.y), 2),
                       "toRoad": [round(dx / reach, 4), round(dz / reach, 4)]}
            if POINTS[kind] == "signals" and kind != "signal":
                # Small fixtures stand on the drawn ground, so they carry no height.
                feature = {"id": identity, "source": SOURCE, "point": feature["point"], "role": kind,
                           **({"toRoad": [round(value, 2) for value in feature["toRoad"]], "code": item["properties"].get("code")} if kind.endswith("sign") else {}),
                           **({"toRoad": [round(value, 2) for value in feature["toRoad"]]} if kind in ("subway_entrance", "bench") else {})}
            if kind == "stop" and item["properties"].get("number"):
                # A city's own stop list (Seoul's) gives the number its signs show.
                feature["number"] = item["properties"]["number"]
            if kind == "alley_lamp":
                feature["heightM"] = 4.6
            elif item["properties"].get("heightM"):
                feature["heightM"] = round(min(12, max(3, float(item["properties"]["heightM"]))), 1)
            layer[POINTS[kind]].append(feature)
    outlines = {name: unary_union([make_valid(Polygon(item["ring"], item["holes"])) for item in layer[name] if item["role"] != "sidewalk"])
                for name in ("roadSurfaces", "crosswalks")}
    carriageway = unary_union([geometry.buffer(.4) for geometry in outlines.values()]).buffer(-.4)
    street_middles(mobility["roads"], carriageway, outlines["crosswalks"])
    for deck in mobility["bridges"]:
        lines = deck.pop("lanes", [])
        if not lines or (deck["widthM"] or 0) < 8:
            continue
        # Footways run along both rails.
        road = {"role": lines[0][0], "widthM": deck["widthM"], "centerlines": [line for _, line in lines]}
        street_middles([road], Polygon(deck["ring"]).buffer(-min(2.8, deck["widthM"] * .16)), Point(0, 1e6).buffer(1))
        if "middles" in road:
            deck["middles"] = road["middles"]
    recorded = unary_union([make_valid(Polygon(item["ring"], item["holes"])) for item in (*layer["roadSurfaces"], *layer["crosswalks"], *mobility["bikePaths"])])
    for road in mobility["roads"]:
        lines = MultiLineString([line for line in road.get("centerlines", []) if len(line) > 1])
        if lines.length and lines.intersection(recorded).length > lines.length * .5:
            road["recorded"] = True
    # The id already names the source record. Ten centimetres are enough for the edge of a street.
    for item in layer["roadSurfaces"]:
        item["ring"], *item["holes"] = [[[round(value, 1) for value in point] for point in ring] for ring in (item["ring"], *item["holes"])]
    return {name: [{key: value for key, value in item.items() if key != "sourceId"} for item in items] for name, items in layer.items()}
