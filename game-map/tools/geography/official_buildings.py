"""Buildings from the national GIS건물통합정보, with the shops registered at the same parcel."""
from collections import defaultdict
from gzip import open as gzip_open
import json
import re

from shapely import make_valid, set_precision
from shapely.geometry import Point, Polygon, shape
from shapely.ops import unary_union
from shapely.strtree import STRtree

from layers import base_at, polygons

SOURCE = "gis_buildings"
FLOOR = 3.2
REACH = 6
# Three buildings of Gwangju are modelled by hand from street views and keep their own outlines, and so does the base of N서울타워
# (OpenStreetMap relation 16474080), where the tower's model stands (src/world-real/street-buildings/namsan-tower.js).
MODELLED = ("osm/way/280058713", "osm/way/1574990981", "osm/way/750882342", "osm/relation/16474080")
ROLES = (("공동주택", "apartments"), ("교육", "school"), ("의료", "hospital"), ("판매", "retail"), ("근린", "retail"),
         ("업무", "commercial"), ("공장", "industrial"), ("단독주택", "house"))


def features(path):
    with gzip_open(path, "rt", encoding="utf-8") as stream:
        return json.load(stream)["features"]


def height(entry, area):
    floors, measured = entry.get("floors", 0), entry.get("heightM", 0)
    tall_storey = re.search("주차|자동차|창고|공장|종교|운동|문화", (entry.get("use") or "") + (entry.get("name") or ""))
    if floors and 2.6 * floors <= measured <= (70 if tall_storey else 5.5 * floors + 2):
        return floors, measured, "register_height"
    if floors:
        return floors, round(floors * FLOOR + .6, 2), "register_floors"
    if 2.5 <= measured <= 70:
        return max(1, round(measured / 3.3)), measured, "register_height"
    return 1, 3.8 if area < 120 else 5.2, "display_estimate"


def clean(outline):
    """Drops spikes thinner than a hand, which cross themselves once coordinates are rounded to centimetres."""
    opened = outline.buffer(-.05, join_style="mitre").buffer(.05, join_style="mitre")
    return set_precision(opened if opened.area > .9 * outline.area else outline, .01)


def missing(item, official):
    """A mapped building that the official file does not have, such as one completed after its survey."""
    outline = Polygon(item["ring"], item["holes"])
    return outline.area >= 50 and outline.intersection(official).area < .35 * outline.area


def under_mapped(entries, kept):
    """The official outlines that a kept mapped building covers. One that the mapped building covers by more than half is that building and goes; one it covers by 30% to half stays
    with the part the mapped building does not cover (the file's own building is not lost to a neighbour's overlap); under 30% stays whole."""
    out = []
    for outline, key, entry in entries:
        near = [other for other in kept if outline.intersects(other)]
        covered = sum(outline.intersection(other).area for other in near)
        if covered > .5 * outline.area:
            continue
        if covered > .3 * outline.area:
            rest = outline.difference(unary_union(near))
            outline = rest if rest.area >= 1 else outline
        out.append((outline, key, entry))
    return out


def on_land(outline, water):
    """The outline without the water mapped over it; a building that the water covers by more than half keeps its whole outline, since the register's building is the surer record."""
    land = outline.difference(water)
    return land if land.area >= .5 * outline.area else outline


def build_official(path, register, mapped, frame, elevation, water):
    entries = []
    for item in features(path):
        outline = clean(frame.to_local(make_valid(shape(item["geometry"])), "EPSG:4326"))
        if outline.intersects(frame.extent):
            entries.append((outline, item["id"], item["properties"]))
    official = unary_union([outline for outline, _, _ in entries])
    modelled = [item for item in mapped if item["sourceId"] in MODELLED or item["roof"] == "hanok" or missing(item, official)]
    old_town = any(item["roof"] == "hanok" for item in modelled)
    kept = [Polygon(item["ring"], item["holes"]) for item in modelled]
    entries = under_mapped(entries, kept)
    # One outline may be listed for several register rows. The largest building keeps it.
    entries.sort(key=lambda entry: (-entry[2].get("totalM2", 0), 0 if str(entry[1]).isdigit() else 1, int(entry[1]) if str(entry[1]).isdigit() else 0, str(entry[1])))
    tree, taken, buildings = STRtree([outline for outline, _, _ in entries]), set(), []
    for index, (outline, key, entry) in enumerate(entries):
        if any(other < index and other in taken and outline.intersection(entries[other][0]).area > .6 * outline.area
               for other in tree.query(outline, predicate="intersects")):
            continue
        taken.add(index)
        floors, tall, quality = height(entry, outline.area)
        use = entry.get("use", "")
        identity = f"ngii/{key}" if entry.get("source") == "ngii" else f"{SOURCE}/{key}"
        for feature in polygons(SOURCE, identity, on_land(outline, water), frame.extent, name=entry.get("name"), tolerance=.05,
                                role=next((role for word, role in ROLES if word in use), "yes"), floors=floors, heightM=tall, heightQuality=quality):
            feature["baseY"] = base_at(elevation, feature)
            year = int((entry.get("approved") or "0")[:4])
            # The file has no roof shape. Small wooden and early houses get a tiled roof as a display estimate.
            old_house = "단독주택" in use and floors <= 2 and outline.area < 170 and ("목" in entry.get("structure", "") or 0 < year < 1984)
            wooden = old_town and "목구조" in entry.get("structure", "") and floors <= 2
            # A building whose register gives a tiled roof (Seoul's 건축물대장, 지붕 기와) gets one; Gwangju's file has no roof material.
            tiled = "기와" in entry.get("roofMaterial", "") and floors <= 3 and outline.area <= 600
            feature["roof"] = "hanok" if wooden or (tiled and "목" in entry.get("structure", "")) else "pitched" if old_house or tiled else "flat"
            if year > 1900:
                feature["year"] = year
            feature |= {name: entry[name] for name in ("use", "structure") if entry.get(name)}
            buildings.append((entry.get("pnu"), feature))
    attach_shops(buildings, register, frame)
    return modelled + [feature for _, feature in buildings]


def attach_shops(buildings, register, frame):
    # A tile of fields may hold a shop's point and no building.
    if not buildings:
        return
    parcels = defaultdict(list)
    shapes = [Polygon(feature["ring"], feature["holes"]) for _, feature in buildings]
    for index, (pnu, _) in enumerate(buildings):
        parcels[pnu].append(index)
    tree, tenants = STRtree(shapes), defaultdict(set)
    for item in features(register):
        point = frame.to_local(Point(*item["geometry"]["coordinates"]), "EPSG:4326")
        highest = item["properties"]["highestTenant"] or 1
        # The first 19 digits of a building number are its parcel number.
        same = parcels.get(item["id"][:19])
        if same:
            index = min(same, key=lambda i: (buildings[i][1]["floors"] < highest, shapes[i].distance(point), -shapes[i].area))
        else:
            index = int(tree.nearest(point))
            if shapes[index].distance(point) > REACH:
                continue
        tenants[index].update((floor, name) for floor, name, _ in item["properties"]["shops"] if floor <= 9)
    for index, shops in tenants.items():
        buildings[index][1]["shops"] = [list(shop) for shop in sorted(shops)][:18]
