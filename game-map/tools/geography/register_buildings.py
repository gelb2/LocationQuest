"""Give mapped footprints their registered floors, and add registered buildings the maps left out."""
from collections import defaultdict
from gzip import open as gzip_open
import json
import math
from statistics import median

from shapely.affinity import rotate, scale, translate
from shapely.geometry import LineString, Point, Polygon, box
from shapely.strtree import STRtree

from layers import base_at, polygons

SOURCE = "building_register"
FLOOR = 3.2
REACH = 6
ESTIMATE_REACH = 130


def read_register(path, frame):
    with gzip_open(path, "rt", encoding="utf-8") as stream:
        for item in json.load(stream)["features"]:
            point = frame.to_local(Point(*item["geometry"]["coordinates"]), "EPSG:4326")
            if frame.extent.contains(point):
                yield item["id"], point, item["properties"]


def registered_height(entry):
    floors = entry["floors"] or entry["highestTenant"]
    if not floors:
        return None
    measured = entry["heightM"] or 0
    if entry["floors"] and 2.6 * floors <= measured <= 5.5 * floors + 2:
        return floors, round(measured, 2), "register_height"
    return floors, round(floors * FLOOR + .6, 2), "register_floors" if entry["floors"] else "tenant_floors"


def describe(item, entries):
    main = max(entries, key=lambda entry: ((entry["floors"] or 0) * (entry["areaM2"] or 1), entry["address"]))
    height = registered_height(main)
    if height:
        item["floors"] = height[0]
        if item["heightQuality"] != "source_height":
            item["heightM"], item["heightQuality"] = height[1:]
    for key in ("structure", "use"):
        if main[key]:
            item[key] = main[key]
    shops = sorted({tuple(shop) for entry in entries for shop in entry["shops"]})
    if shops:
        item["shops"] = [[floor, name] for floor, name, _ in shops if floor <= 5][:14]


def street_angle(point, roads, tree):
    nearest = roads[tree.nearest(point)]
    along = nearest.project(point)
    a, b = nearest.interpolate(max(0, along - 3)), nearest.interpolate(min(nearest.length, along + 3))
    return math.degrees(math.atan2(b.y - a.y, b.x - a.x))


def missing_footprint(point, entry, angle, occupied):
    """A rectangle with the registered area at the registered address, in the free space around it."""
    area = min(max(entry["areaM2"] or 90, 36), 900)
    width = math.sqrt(area * 1.25)
    plan = rotate(box(-width / 2, -area / width / 2, width / 2, area / width / 2), angle, origin=(0, 0))
    for size in (1, .86, .72, .6):
        for reach in (0, 2.5, 5):
            for turn in range(0, 360, 45) if reach else (0,):
                moved = translate(scale(plan, size, size, origin=(0, 0)), point.x + reach * math.cos(math.radians(turn)),
                                  point.y + reach * math.sin(math.radians(turn)))
                if not any(moved.intersects(other) for other in occupied(moved)):
                    return moved
    return None


def apply_register(buildings, path, frame, elevation, water, roads):
    shapes = [Polygon(item["ring"], item["holes"]) for item in buildings]
    tree = STRtree(shapes)
    found, missing = defaultdict(list), []
    for key, point, entry in read_register(path, frame):
        index = int(tree.nearest(point))
        if shapes[index].distance(point) <= REACH:
            found[index].append(entry)
        else:
            missing.append((key, point, entry))
    for index, entries in found.items():
        describe(buildings[index], entries)

    surfaces = [Polygon(road["ring"], road["holes"]) for road in roads]
    lines = [LineString(line) for road in roads if (road.get("widthM") or 0) >= 4
             for line in road.get("centerlines", []) if len(line) > 1]
    line_tree = STRtree(lines)
    blocked = [shape.buffer(.5) for shape in shapes] + surfaces + [water.buffer(3)]
    blocked_tree = STRtree(blocked)
    added, added_shapes = [], []
    for key, point, entry in missing:
        if not (entry["floors"] or entry["highestTenant"]):
            continue

        def occupied(shape):
            return [blocked[i] for i in blocked_tree.query(shape)] + [other for other in added_shapes if other.intersects(shape)]

        plan = missing_footprint(point, entry, street_angle(point, lines, line_tree), occupied)
        if plan is None:
            continue
        for item in polygons(SOURCE, f"{SOURCE}/{key}", plan, frame.extent, name=entry["name"], version=None,
                             role="yes", heightM=0, heightQuality="register_floors", tolerance=.05):
            item["baseY"] = base_at(elevation, item)
            item["roof"] = "flat"
            item["footprintQuality"] = "registered_area"
            describe(item, [entry])
            added.append(item)
        added_shapes.append(plan.buffer(.5))

    known = [(shape.centroid, item) for shape, item in zip(shapes, buildings) if item.get("floors", 99) <= 7]
    known += [(Point(*item["point"]), item) for item in added if item["floors"] <= 7]
    known_tree = STRtree([point for point, _ in known])
    for shape, item in zip(shapes, buildings):
        if item.get("floors") or item["heightQuality"] != "display_estimate" or item["role"] != "yes":
            continue
        near = sorted((known[i][0].distance(shape.centroid), known[i][1]["id"], known[i][1]["floors"])
                      for i in known_tree.query(shape.centroid.buffer(ESTIMATE_REACH), predicate="intersects"))[:7]
        if len(near) < 3:
            continue
        floors = round(median(floors for _, _, floors in near))
        item["floors"] = min(floors, 1 if shape.area < 35 else 2 if shape.area < 70 else 4)
        item["heightM"], item["heightQuality"] = round(item["floors"] * FLOOR + .6, 2), "neighbour_estimate"
    return buildings + added
