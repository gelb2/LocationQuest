"""Convert source features into renderer-friendly scene elements."""
import math
from statistics import median

from shapely.geometry import LineString, Point, Polygon

from geometry import coordinates, parts, polygon_data, polygon_parts, union_or_empty
from vector_sources import official_records

ROAD_WIDTHS = {
    "primary": 17, "secondary": 12, "tertiary": 9, "unclassified": 6, "residential": 6,
    "living_street": 4.2, "service": 4, "pedestrian": 4, "footway": 2.2, "cycleway": 2.8,
    "path": 1.7, "steps": 1.8,
}
PATH_ROLES = {"pedestrian", "footway", "cycleway", "path", "steps"}
ROAD_LIFT = .08  # metres a road's surface stands above the ground where it meets a bridge deck
GREEN_TYPES = {("natural", "wood"), ("natural", "scrub"), ("landuse", "forest"),
               ("landuse", "grass"), ("landuse", "meadow"), ("leisure", "park"),
               ("leisure", "garden"), ("landuse", "recreation_ground"), ("leisure", "pitch")}


def polygons(source, source_id, geometry, clip, *, name=None, version=None, tolerance=.35, **properties):
    for index, polygon in enumerate(polygon_parts(geometry, clip, tolerance)):
        shell, holes = polygon_data(polygon)
        point = polygon.representative_point()
        yield {
            "id": f"{source_id}:{index}", "source": source, "sourceId": source_id,
            "sourceVersion": version, "name": name, "ring": shell, "holes": holes,
            "point": [round(point.x, 2), round(point.y, 2)], **properties,
        }


def quality_height(tags, area):
    height = tags.get("height", "").lower().removesuffix("m").strip()
    try:
        measured = float(height)
    except ValueError:
        measured = 0
    if math.isfinite(measured) and 2 < measured < 180:
        return round(measured, 2), "source_height"
    try:
        levels = float(tags.get("building:levels", "0"))
    except ValueError:
        levels = 0
    if math.isfinite(levels) and 0 < levels <= 55:
        return round(levels * 3.1 + 0.6, 2), "levels_estimate"
    base = {"apartments": 22, "commercial": 11, "retail": 8, "hospital": 16, "school": 10,
            "parking": 11, "industrial": 6, "house": 5, "shed": 3}
    return base.get(tags.get("building"), 8 if area > 240 else 5.6), "display_estimate"


def base_layers(osm, official, frame, narrow=(), brooks=(), check=True):
    """The level river, the river with its brooks, and the surface layer."""
    water_items = [(sid, geom, tags, version) for sid, geom, tags, version in osm
                   if geom.geom_type in ("Polygon", "MultiPolygon") and tags.get("natural") == "water" and sid not in narrow]
    water_geom = union_or_empty([geom for _, geom, _, _ in water_items]).intersection(frame.extent)
    water = [item for sid, geom, tags, version in water_items for item in polygons(
        "osm", sid, geom, frame.extent, name=tags.get("name"), version=version, role="surface")] + list(brooks)
    wet = union_or_empty([water_geom, *(Polygon(item["ring"], item["holes"]) for item in brooks)])
    # A waterway is mapped in the direction it runs.
    lines = {kind: [line for _, geom, tags, _ in osm if geom.geom_type == "LineString" and tags.get("waterway") in kind
                    for line in parts(geom.intersection(frame.extent.buffer(80)).simplify(.8), "LineString") if line.distance(wet) < 2]
             for kind in (("river", "stream"), ("weir",))}
    if water:
        water[0]["flows"], water[0]["weirs"] = ([coordinates(line.coords) for line in found] for found in lines.values())
    river_zone = [item for sid, geom, props in official["river_zone"] for item in polygons(
        "river_zone", f"river_zone/{sid}", geom, frame.extent, name=props.get("REMARK"), role="legal_boundary", tolerance=2 if brooks else .35)]
    # Ponds and reservoirs around a region lie outside every river zone, so only the water of the region itself is compared.
    own = water_geom.intersection(frame.focus)
    if check and own.intersection(union_or_empty([geom for _, geom, _ in official["river_zone"]])).area < own.area/2:
        raise ValueError("Mapped water and official river zones do not line up")
    # A way mapped as a building and as a park at once (Seoul's 노천극장) is the building only, so its id stays its own.
    green = [item for sid, geom, tags, version in osm if any(tags.get(key) == value for key, value in GREEN_TYPES) and "building" not in tags
             for item in polygons("osm", sid, geom.difference(wet), frame.extent,
                                  name=tags.get("name"), version=version, role=tags.get("leisure", tags.get("natural", "green")))]
    return water_geom, wet, {"water": water, "green": green, "riverZone": river_zone}


def base_at(elevation, polygon):
    samples = polygon["ring"][:-1]
    return round(median(elevation.ground_at(x, z) for x,z in samples), 2)


def road_buffer(geometry, role, widths=ROAD_WIDTHS):
    return geometry.buffer(widths[role] / 2, cap_style="flat", join_style="round")


def bank_road_height(elevation, deck, roads):
    """Median height of the carriageways that end at an official deck, read back from the bank slope."""
    samples = []
    for road in roads:
        if road["role"] in PATH_ROLES:
            continue
        for line in road.get("centerlines", []):
            for path in (LineString(line), LineString(line[::-1])):
                if deck.distance(Point(path.coords[0])) <= 12 and path.length > 16:
                    point = path.interpolate(16)
                    samples.append(elevation.ground_at(point.x, point.y))
    return median(samples) + ROAD_LIFT if samples else 0


def street_level(elevation, deck):
    """A short bridge over a brook or another street continues the street it carries."""
    return round(max(elevation.ground_at(x, z) for x, z in deck["ring"]) + ROAD_LIFT, 2)


def bank_top(elevation, deck):
    """Level of the street on both banks, for a bridge whose roads end too close to it to be read."""
    edge = deck.buffer(24).exterior
    levels = sorted(elevation.ground_at(*edge.interpolate(distance).coords[0]) for distance in range(0, int(edge.length), 6))
    return levels[int(len(levels) * .8)] + ROAD_LIFT


def build_mobility(osm, official, frame, elevation, water, surveyed_street=None, more_roads={}, river=None, skip_tunnels=False):
    widths = ROAD_WIDTHS | more_roads
    bike = [item for sid, geom, props in official["bike_paths"] for item in polygons(
        "bike_paths", f"bike_paths/{sid}", geom.difference(water), frame.extent, name=props["BYC_NAM"], role="cycleway")]
    roads = []
    mapped_bridges = []
    for sid, geom, tags, version in osm:
        road = tags.get("highway")
        if road not in widths or geom.geom_type != "LineString":
            continue
        # A road in a tunnel runs under the ground (Seoul's 남산 tunnels). Gwangju's tiles were built drawing them, and keep them.
        if skip_tunnels and tags.get("tunnel", "no") not in ("no", "false"):
            continue
        width = widths[road]
        crossing = tags.get("bridge", "no") not in ("no", "false")
        # A viaduct has no recorded height. Its road is drawn on the ground.
        crossing = crossing and (river is None or geom.intersects(river) or road in PATH_ROLES and geom.distance(water) < 2)
        shape = road_buffer(geom, road, widths)
        if crossing:
            for item in polygons("osm", sid, shape, frame.extent, name=tags.get("name"),
                                 version=version, role=road, widthM=width):
                item["endpoints"] = coordinates([geom.coords[0], geom.coords[-1]])
                if tags.get("surface") == "stepping_stones":
                    item["stones"] = True
                mapped_bridges.append(item)
        else:
            is_surveyed = surveyed_street and sid == surveyed_street[0]
            if is_surveyed:
                cut = surveyed_street[1]
                shape = shape.difference(cut)
                geom = geom.difference(cut)
            for item in polygons("osm", sid, shape.difference(water), frame.extent,
                                 name=tags.get("name"), version=version, role=road, widthM=width):
                region = frame.extent
                if is_surveyed:
                    region = Polygon(item["ring"], item["holes"]).buffer(.01)
                item["centerlines"] = [coordinates(line.coords) for line in parts(
                    geom.intersection(region).difference(water), "LineString")]
                roads.append(item)
    if surveyed_street:
        for role, geometry, properties in surveyed_street[2]:
            roads.extend(polygons("road_edges", f"road_edges/{role}", geometry.difference(water), frame.extent,
                                  name="광주대로", version="2025-11-20", role=role, tolerance=.02, **properties))
    crossings = [(geom, tags["highway"]) for _, geom, tags, _ in osm if geom.geom_type == "LineString" and tags.get("bridge", "no") != "no"
                 and tags.get("highway") in widths and tags["highway"] not in PATH_ROLES]
    bridges = []
    official_geometry = union_or_empty([geom for _, geom, _ in official["bridges"]])
    for sid, geom, props in official["bridges"]:
        for item in polygons("bridges", f"bridges/{sid}", geom, frame.extent, name=props["BRG_NAM"],
                             role="official_deck_outline", widthM=props["ALL_WID"] or None, lengthM=props["TOT_LEN"] or None):
            deck = Polygon(item["ring"], item["holes"])
            level, banks = max(2.8, base_at(elevation, item) + 0.85, bank_road_height(elevation, deck, roads)), bank_top(elevation, deck)
            # A road sampled on the slope of the bank reads too low.
            item["deckY"] = round(banks if banks - level > 1.5 else level, 2)
            # Some decks are recorded without their width.
            item["widthM"] = item["widthM"] or round(2 * deck.area / deck.length, 1)
            if river is not None and not deck.intersects(river):
                item["deckY"] = street_level(elevation, item)
            item["deckQuality"] = "display_estimate"
            item["crossesWater"] = geom.intersection(water).area > 1
            item["lanes"] = [(role, coordinates(line.coords)) for path, role in crossings for line in parts(path.intersection(deck), "LineString")]
            bridges.append(item)
    for item in mapped_bridges:
        if official_geometry.distance(Point(*item["point"])) <= 4:
            continue
        over_river = river is None or river.distance(Point(*item["point"])) < 4
        item["deckY"] = round(max(2.4, base_at(elevation, item) + 0.3), 2) if over_river else street_level(elevation, item)
        item["deckQuality"] = "display_estimate"
        item["crossesWater"] = water.distance(Point(*item["point"])) < 4
        bridges.append(item)
    return {"roads": roads, "bikePaths": bike, "bridges": bridges}


def tunnels(field):
    """Rows of plastic greenhouses in a field the map marks as one."""
    ring = list(field.minimum_rotated_rectangle.exterior.coords)
    a, b, c = sorted((ring[:3], ring[1:4]), key=lambda side: math.dist(side[0], side[1]))[1]
    length, width = math.dist(a, b), math.dist(b, c)
    (ux, uz), (vx, vz) = (((q[0] - p[0]) / size, (q[1] - p[1]) / size) for p, q, size in ((a, b, length), (b, c, width)))
    at = lambda u, v: (a[0] + ux * u + vx * v, a[1] + uz * u + vz * v)
    rows = []
    for row in range(int(width / 7.6)):
        for part in range(max(1, round(length / 60))):
            size, left = length / max(1, round(length / 60)), row * 7.6 + .8
            tunnel = Polygon([at(part * size + 1, left), at((part + 1) * size - 1, left), at((part + 1) * size - 1, left + 6), at(part * size + 1, left + 6)])
            if tunnel.intersection(field).area > tunnel.area * .9:
                rows.append(tunnel)
    return union_or_empty(rows)


def city_walls(osm, frame):
    # Stretches of Seoul's 한양도성 mapped only as a named embankment or as historic=citywalls (the park north of 흥인지문 to 낙산)
    # are the same wall.
    for sid, geom, tags, _ in osm:
        # A path, stair or building named for the wall (한양도성 순성길) is not the wall.
        named = "한양도성" in tags.get("name", "") and not tags.keys() & {"highway", "building", "amenity", "tourism", "leisure", "route"}
        if tags.get("barrier") != "city_wall" and not named:
            continue
        lines = [line for line in parts(geom.intersection(frame.extent), "LineString") if line.length > 2]
        for index, line in enumerate(lines):
            middle = line.interpolate(.5, normalized=True)
            yield {"id": f"{sid}:{index}", "source": "osm", "role": "city_wall", "point": [round(middle.x, 2), round(middle.y, 2)], "path": coordinates(line.coords)}


def build_structures(osm, frame, elevation, water):
    buildings = []
    for sid, geom, tags, version in osm:
        if tags.get("building", "no") in ("no", "construction") or geom.geom_type not in ("Polygon", "MultiPolygon"):
            continue
        height, quality = quality_height(tags, geom.area)
        if tags["building"] == "greenhouse":
            geom, height = tunnels(geom), 3
        for item in polygons("osm", sid, geom.difference(water), frame.extent, name=tags.get("name"),
                             version=version, role=tags["building"], heightM=height, heightQuality=quality):
            item["baseY"] = base_at(elevation, item)
            # A whole palace or residence mapped as one building (Seoul's 운현궁, 9,343 m²) would grow a hill of a roof; the largest
            # single hall (근정전) covers about 1,200 m². Gwangju's largest is 413 m².
            traditional = (tags.get("historic") in ("building", "city_gate", "monument") or tags.get("building:architecture") in ("joseon", "hanok", "korean_traditional")) \
                and geom.area <= 1500
            item["roof"] = "hanok" if traditional else "pitched" if tags.get("roof:shape") in ("gabled", "hipped") else "flat"
            if tags.get("historic") == "city_gate":
                item["role"] = "gate"
            buildings.append(item)
    return {"buildings": buildings}


def build_vegetation(official, extent, elevation, water):
    trees = []
    for source_id, point, props in official["street_trees"]:
        if point.geom_type != "Point" or not extent.covers(point) or water.covers(point):
            continue
        trees.append({
            "id": f"street_trees/{source_id}", "source": "street_trees", "sourceId": source_id,
            "point": [round(point.x, 2), round(point.y, 2)], "baseY": round(elevation.ground_at(point.x, point.y), 2),
            "speciesCode": props["TRE_CDE"] or None, "sizeQuality": "display_estimate",
        })
    return {"trees": trees}


def build_places(osm, official, spec, frame, elevation):
    geometry = {sid:(geom,tags,"osm") for sid,geom,tags,_ in osm}
    geometry.update({f"bridges/{sid}":(geom,props,"bridges") for sid,geom,props in official["bridges"]})
    result = []
    for item in spec["featured"]:
        shape, _, source = geometry[item["ref"]]
        point = shape.intersection(frame.extent).representative_point()
        if point.is_empty:
            raise ValueError(f"{item['id']}: named feature outside the map")
        x, z = point.x, point.y
        result.append({
            **item, "source": source, "point": [round(x, 2), round(z, 2)],
            "wgs84": [round(value, 7) for value in frame.geo(x, z)], "baseY": round(elevation.ground_at(x, z), 2),
            "use": "map_landmark", "fieldValidated": False,
        })
    return {"landmarks": result}


def city_records(inputs, frame):
    """A city's street trees and bridge decks from its line files (Seoul's), in the shape official_records gives Gwangju's."""
    from gzip import open as gzip_open
    import json
    from shapely import make_valid
    from shapely.geometry import shape
    read = lambda key: json.load(gzip_open(inputs[key], "rt", encoding="utf-8"))["features"] if key in inputs else None
    found = {}
    if (trees := read("street_tree_points")) is not None:
        found["street_trees"] = [(item["id"].split("/")[-1], frame.to_local(shape(item["geometry"]), "EPSG:4326"), {"TRE_CDE": item["properties"].get("species")})
                                 for item in trees]
    if (decks := read("bridge_outlines")) is not None:
        found["bridges"] = [(item["id"].split("/")[-1], frame.to_local(make_valid(shape(item["geometry"])), "EPSG:4326"),
                             {"BRG_NAM": item["properties"].get("name"), "ALL_WID": None, "TOT_LEN": None}) for item in decks]
    return found


def official_layers(sources, registry, frame):
    """The city's own records of river zones, bridges, bicycle paths and street trees. A city without one of them has none."""
    return {
        key: list(official_records(sources[key], registry[key], frame, key_field)) if key in sources else []
        for key, key_field in (
            ("river_zone", "MNUM"), ("bridges", "FTR_IDN"),
            ("bike_paths", "FTR_IDN"), ("street_trees", "FTR_IDN"),
        )
    }
