"""Narrow water between walls. It runs down with the land, so it has no level of its own like the river."""
from gzip import open as gzip_open
import json

from shapely import make_valid, set_precision
from shapely.geometry import Polygon, shape
from shapely.ops import unary_union

from layers import polygons

WIDTH = 18  # metres across. Wider water lies level.
NARROW = 3  # Strips the promenades leave of a brook are dry ground.
OWN = 150  # metres around the region within which wide water keeps the level of its river


def features(path):
    with gzip_open(path, "rt", encoding="utf-8") as stream:
        return json.load(stream)["features"]


def find_brooks(osm, inputs, official, frame):
    """The mapped water that is narrow, and every brook as a feature. The city's records add those the map lacks."""
    narrow, wide, own = {}, [], frame.focus.buffer(OWN)
    for sid, geom, tags, _ in osm:
        if geom.geom_type in ("Polygon", "MultiPolygon") and tags.get("natural") == "water":
            # Only the region's own river lies level. Ponds and rivers around it follow their own land like brooks.
            if 2 * geom.area / geom.length < WIDTH or tags.get("water") == "pond" or not geom.intersects(own):
                narrow[sid] = geom
            else:
                wide.append(geom)
    river, mapped = unary_union(wide).buffer(3), unary_union(list(narrow.values())).buffer(2)
    runs = [("osm", sid, geom.difference(river)) for sid, geom in narrow.items()]
    runs += [("streams", f"streams/{item['id']}", frame.to_local(make_valid(shape(item["geometry"])), "EPSG:4326").difference(river.union(mapped)))
             for item in features(inputs["streams"])]
    # Water is hidden wherever a street runs over it without a bridge.
    decks = unary_union([geom for _, geom, _ in official["bridges"]])
    streets = unary_union([frame.to_local(make_valid(shape(item["geometry"])), "EPSG:4326") for item in features(inputs["street_objects"])
                           if item["properties"]["kind"] in ("road_surface", "sidewalk", "crosswalk")]).difference(decks)
    found = []
    for source, sid, geom in runs:
        open_water = geom.difference(streets).intersection(frame.extent).buffer(-NARROW / 2).buffer(NARROW / 2, join_style="mitre")
        for item in polygons(source, sid, set_precision(open_water.simplify(.3), .01), frame.extent, role="stream", tolerance=0):
            if Polygon(item["ring"]).area > 30:
                found.append(item)
    return set(narrow), found
