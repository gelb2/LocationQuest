"""Street surfaces and fixtures from the city's own records."""
from gzip import open as gzip_open
import json
import math

from shapely import make_valid
from shapely.geometry import LineString, Point, shape
from shapely.ops import unary_union
from shapely.strtree import STRtree

from geometry import coordinates, parts
from layers import polygons

SOURCE = "street_objects"
AREAS = {"road_surface": "roadSurfaces", "sidewalk": "roadSurfaces", "crosswalk": "crosswalks", "hump": "humps", "parking": "parkingLots"}
POINTS = {"lamp": "lamps", "alley_lamp": "lamps", "stop": "stops", "signal": "signals"}
LINES = {"fence", "garden_wall", "retaining_wall", "revetment", "revetment_low"}


def rectangle(geometry):
    """Center, long-axis direction, length and width of the tightest rectangle."""
    ring = list(geometry.minimum_rotated_rectangle.exterior.coords)
    sides = sorted(((math.dist(a, b), a, b) for a, b in zip(ring, ring[1:3])), reverse=True)
    (length, a, b), (width, _, _) = sides
    center = geometry.minimum_rotated_rectangle.centroid
    return {"center": [round(center.x, 2), round(center.y, 2)],
            "axis": [round((b[0] - a[0]) / length, 4), round((b[1] - a[1]) / length, 4)],
            "lengthM": round(length, 2), "widthM": round(width, 2)}


def build_street(path, frame, elevation, water, mobility):
    layer = {name: [] for name in (*AREAS.values(), *POINTS.values(), "fences")}
    decks = unary_union([shape({"type": "Polygon", "coordinates": [deck["ring"], *deck["holes"]]}).buffer(.5)
                         for deck in mobility["bridges"]] + [water])
    lines = [LineString(line) for road in mobility["roads"] if (road.get("widthM") or 0) >= 4
             for line in road.get("centerlines", []) if len(line) > 1]
    tree = STRtree(lines)
    with gzip_open(path, "rt", encoding="utf-8") as stream:
        features = json.load(stream)["features"]
    for item in features:
        kind, name = item["properties"]["kind"], item["properties"].get("name")
        geometry = frame.to_local(make_valid(shape(item["geometry"])), "EPSG:4326")
        identity = f"{SOURCE}/{item['id']}"
        if kind in AREAS:
            extra = rectangle(geometry) if kind not in ("road_surface", "sidewalk") and geometry.area > .5 else {}
            for feature in polygons(SOURCE, identity, geometry.difference(decks), frame.extent, name=name, tolerance=.08, role=kind, **extra):
                layer[AREAS[kind]].append(feature)
        elif kind in LINES:
            shown = geometry.intersection(frame.extent)
            # Stones are drawn where the bank meets the water, not on the high lawn behind it.
            shown = shown.intersection(water.boundary.buffer(5)) if kind.startswith("revetment") else shown.difference(decks)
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
            road = lines[tree.nearest(geometry)]
            nearest = road.interpolate(road.project(geometry))
            dx, dz = nearest.x - geometry.x, nearest.y - geometry.y
            reach = math.hypot(dx, dz) or 1
            feature = {"id": identity, "source": SOURCE, "sourceId": identity, "name": name,
                       "point": [round(geometry.x, 2), round(geometry.y, 2)],
                       "baseY": round(elevation.ground_at(geometry.x, geometry.y), 2),
                       "toRoad": [round(dx / reach, 4), round(dz / reach, 4)]}
            if kind == "alley_lamp":
                feature["heightM"] = 4.6
            elif item["properties"].get("heightM"):
                feature["heightM"] = round(min(12, max(3, float(item["properties"]["heightM"]))), 1)
            layer[POINTS[kind]].append(feature)
    return layer
