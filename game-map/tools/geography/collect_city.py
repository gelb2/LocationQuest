# 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
"""Cut a city's large raw files to the box a build needs, a feature a line, so the tile build reads each tile's part only.

Usage: LQ_CITY=seoul collect_city.py <raw folder> --bbox W S E N [--cache <terrain cache>]
The city's `collect` entry in geodata/cities.json names its files under the terrain cache. Writes into the raw folder:
  buildings.ndjson.gz  GIS건물통합정보 rows whose box meets the box (collect_gis_buildings.records reads the shapefile through its index)
  shops.ndjson         the shop list's rows of the province inside the box, read a CSV row at a time
  contours.ndjson.gz   contour lines in WGS84 with altitudeM, simplified to 0.4 m as collect_contours does
  street.ndjson.gz     street lamps, signal posts, road signs, hydrants, bus stops, crossings and the roads' recorded land
                       (도시계획시설 도로) as collect_street lays them out
  trees.ndjson.gz      street trees (points with their species)
  bridges.ndjson.gz    bridge decks (outlines with their names)
and links the 행정동 boundary file to admin/. Each file is written a line at a time; nothing holds the whole source."""
import argparse
import csv
import io
from itertools import chain
import json
from math import atan2, floor
from pathlib import Path
import zipfile

from pyproj import Transformer
from shapely import STRtree, from_wkt, line_merge, make_valid, union_all
from shapely.affinity import rotate
from shapely.geometry import LineString, Point, Polygon, box, mapping, shape
from shapely.ops import transform

import collect_gis_buildings
import collect_shops
import ndjson
from city import CITY, PROJECT
from geometry import parts
from layers import PATH_ROLES, ROAD_WIDTHS
from tile_areas import ADMIN
from zipped import zipped_reader

to_grid = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True).transform
from_grid = Transformer.from_crs("EPSG:5186", "EPSG:4326", always_xy=True).transform


def outline_of(row):
    """The geometry of a shapefile row; empty when its ring is broken (a source holds rings of one point, which the reader cannot turn into a polygon)."""
    try:
        return shape(row.__geo_interface__)
    except (IndexError, ValueError):
        return Polygon()


def rounded(geometry):
    return mapping(transform(lambda x, y, z=None: (round(x, 7), round(y, 7)), geometry))


def buildings(folder, bbox):
    west, south = to_grid(bbox[0], bbox[1])
    east, north = to_grid(bbox[2], bbox[3])
    for rings, values in collect_gis_buildings.records(folder, (west, south, east, north)):
        kept = collect_gis_buildings.properties(values)
        polygon = [[[round(value, 8) for value in from_grid(x, y)] for x, y in ring] for ring in rings]
        yield {"type": "Feature", "id": kept.pop("shape"), "properties": kept, "geometry": {"type": "Polygon", "coordinates": polygon}}


def buildings_and_ngii(cache, spec, bbox):
    """The official buildings, then the digital map's buildings that the official file does not hold (built after its survey): a part of 50 m² or more that the official outlines
    cover by under 30%. They carry `source: ngii`, the digital map's id (UFID) and its storeys (NMLY); the tile build gives them the key `ngii/<UFID>` (EDITOR-PLAN.md 21.7)."""
    official = []
    for feature in buildings(cache / spec["buildings"], bbox):
        official.append(make_valid(transform(to_grid, shape(feature["geometry"]))))
        yield feature
    archive = spec.get("ngiiBuildings")
    if not archive:
        return
    from shapely import STRtree
    tree = STRtree(official)
    into = Transformer.from_crs("EPSG:4326", "EPSG:5179", always_xy=True).transform
    back = Transformer.from_crs("EPSG:5179", "EPSG:4326", always_xy=True).transform
    area = transform(into, box(*bbox))
    reader = zipped_reader(cache / archive, "N3A_B0010000", encoding="cp949")
    for row in reader.iterShapeRecords(bbox=area.bounds):
        if row.shape.shapeType == 0:
            continue
        record = row.record.as_dict()
        outline = make_valid(outline_of(row.shape))
        for number, part in enumerate(parts(transform(to_grid, transform(back, outline)), "Polygon")):
            if part.area < 50:
                continue
            part = make_valid(part)
            covered = sum(part.intersection(official[i]).area for i in tree.query(part))
            if covered >= .3 * part.area:
                continue
            ring = [[round(x, 8), round(y, 8)] for x, y in transform(from_grid, part).exterior.coords]
            ufid = str(record.get("UFID") or f"row{row.record.oid}")
            yield {"type": "Feature", "id": ufid if number == 0 else f"{ufid}-{number}",
                   "properties": {"source": "ngii", "floors": int(float(record.get("NMLY") or 0)), "name": (record.get("ANNO") or "").strip() or None, "totalM2": round(part.area, 1)},
                   "geometry": {"type": "Polygon", "coordinates": [ring]}}


def contours(archive, crs, field, bbox):
    """The contour lines that meet the box, in WGS84. The city's file may lie in another grid (Seoul's in EPSG:5174)."""
    into = Transformer.from_crs("EPSG:4326", crs, always_xy=True).transform
    back = Transformer.from_crs(crs, "EPSG:4326", always_xy=True).transform
    area = transform(into, box(*bbox))
    for row in zipped_reader(archive, encoding="cp949").iterShapeRecords(bbox=area.bounds):
        line = outline_of(row.shape).intersection(area).simplify(.4)
        if not line.is_empty:
            yield {"type": "Feature", "id": f"contour/{row.record.oid}", "properties": {"altitudeM": row.record[field]},
                   "geometry": rounded(transform(back, line))}


def table(path):
    """The rows of a CSV that may be UTF-8 or CP949, read a row at a time."""
    raw = Path(path).open("rb")
    head = raw.read(4096)
    raw.seek(0)
    try:
        head.decode("utf-8")
        encoding = "utf-8-sig"
    except UnicodeDecodeError:
        encoding = "cp949"
    with io.TextIOWrapper(raw, encoding=encoding, errors="replace", newline="") as stream:
        yield from csv.DictReader(stream)


def sheets(path):
    """The rows of every sheet of an .xlsx file as lists of cell texts, read a row at a time (no spreadsheet library)."""
    import xml.etree.ElementTree as ET
    ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
    with zipfile.ZipFile(path) as packed:
        shared = []
        if "xl/sharedStrings.xml" in packed.namelist():
            for _, element in ET.iterparse(packed.open("xl/sharedStrings.xml")):
                if element.tag == ns + "si":
                    shared.append("".join(text.text or "" for text in element.iter(ns + "t")))
                    element.clear()
        column = lambda ref: sum((ord(char) - 64) * 26 ** power for power, char in enumerate(reversed("".join(c for c in ref if c.isalpha()))))
        for name in sorted(name for name in packed.namelist() if name.startswith("xl/worksheets/sheet") and name.endswith(".xml")):
            for _, element in ET.iterparse(packed.open(name)):
                if element.tag != ns + "row":
                    continue
                row = {}
                for cell in element.findall(ns + "c"):
                    value = cell.find(ns + "v")
                    text = value.text if value is not None else "".join(t.text or "" for t in cell.iter(ns + "t"))
                    row[column(cell.get("r"))] = shared[int(text)] if cell.get("t") == "s" else text
                element.clear()
                yield [row.get(index, "") for index in range(1, max(row, default=0) + 1)]


def inner_shapes(archive, member, crs, bbox, encoding="cp949"):
    """Rows of a shapefile, possibly zipped inside the zip, that meet a WGS84 box: (row number, geometry in WGS84, record)."""
    import shapefile
    into = Transformer.from_crs("EPSG:4326", crs, always_xy=True).transform
    back = Transformer.from_crs(crs, "EPSG:4326", always_xy=True).transform
    area = transform(into, box(*bbox))
    with zipfile.ZipFile(archive) as outer:
        names = outer.namelist()
        packed = zipfile.ZipFile(io.BytesIO(outer.read(next(name for name in names if name.startswith(member) and name.endswith(".zip"))))) \
            if not any(name.lower().endswith(".shp") for name in names) else outer
        stem = next(name for name in packed.namelist() if name.lower().endswith(".shp") and member in name)[:-4]
        # One archive names its table A055_P.dbf.dbf.
        member_of = lambda part: next(name for name in packed.namelist() if name.startswith(stem + ".") and name.lower().endswith("." + part))
        reader = shapefile.Reader(**{part: io.BytesIO(packed.read(member_of(part))) for part in ("shp", "shx", "dbf")}, encoding=encoding, encodingErrors="replace")
        for row in reader.iterShapeRecords(bbox=area.bounds):
            if row.shape.shapeType == shapefile.NULL:
                continue
            geometry = outline_of(row.shape)
            if geometry.intersects(area):
                yield row.record.oid, transform(back, geometry), row.record.as_dict()


def areas(cache, spec, bbox):
    """Crossings and the roads' recorded land, as polygons."""
    for kind, entry in spec.items():
        for row, geometry, record in inner_shapes(cache / entry["file"], entry["member"], entry["crs"], bbox):
            yield {"type": "Feature", "id": f"{kind}/{row}", "properties": {"kind": kind, **{name: record[key] for key, name in entry.get("keep", {}).items() if record.get(key) not in (None, "")}},
                   "geometry": rounded(geometry)}


def trees(cache, entry, bbox):
    """Street trees: every sheet of the city's list, a district a sheet, with the longitude and latitude columns its header names."""
    index = 0
    for row in sheets(cache / entry["file"]):
        if entry["lon"] in row and entry["lat"] in row:
            lon_at, lat_at, kind_at = row.index(entry["lon"]), row.index(entry["lat"]), row.index(entry["species"])
            continue
        index += 1
        try:
            lon, lat = float(row[lon_at]), float(row[lat_at])
        except (NameError, ValueError, IndexError):
            continue
        if bbox[0] < lon < bbox[2] and bbox[1] < lat < bbox[3]:
            yield {"type": "Feature", "id": f"tree/{index}", "properties": {"species": row[kind_at].strip()}, "geometry": {"type": "Point", "coordinates": [round(lon, 7), round(lat, 7)]}}


def hydrants(cache, entry, bbox):
    """Hydrants that stand above the ground (지상식, type 01): the city's register has the underground ones too."""
    for index, row in enumerate(sheets(cache / entry["file"])):
        try:
            lat, lon = float(row[entry["lat"]]), float(row[entry["lon"]])
        except (ValueError, IndexError):
            continue
        if row[entry["type"]].strip() == "01" and bbox[0] < lon < bbox[2] and bbox[1] < lat < bbox[3]:
            yield {"type": "Feature", "id": f"hydrant/{index}", "properties": {"kind": "hydrant"}, "geometry": {"type": "Point", "coordinates": [round(lon, 7), round(lat, 7)]}}


def walk_lamps(cache, entry, bbox):
    """Lamps over footways (보행등), a low lamp as Gwangju's alley lamps."""
    for index, row in enumerate(sheets(cache / entry["file"])):
        try:
            lon, lat = float(row[entry["lon"]]), float(row[entry["lat"]])
        except (ValueError, IndexError):
            continue
        if bbox[0] < lon < bbox[2] and bbox[1] < lat < bbox[3]:
            yield {"type": "Feature", "id": f"walk_lamp/{index}", "properties": {"kind": "alley_lamp"}, "geometry": {"type": "Point", "coordinates": [round(lon, 7), round(lat, 7)]}}


# Lane lines (교통안전시설물 차선 A058_KND_C), by what the city's 차선시설물현황 table names each code (its points matched to the lines):
# 001 중앙선 황색, 003 유턴구역선, 004 정지선, 005·017 버스전용차선 청색, 006 차선 백색점선, 007 가장자리, 008 진로변경제한선,
# 009 주차금지 황색점선, 010 주정차금지 황색실선, 011 주차구획, 012 주행유도선, 013 자전거횡단도, 014 정차금지지대, 015 버스정차구획, 018 자전거우선도로.
LANES = {"001": "median", "003": "dashed", "004": "stop", "005": "bus", "006": "dashed", "007": "solid", "008": "solid", "009": "yellow-dashed",
         "010": "yellow", "011": "solid", "012": "dashed", "013": "dashed", "014": "solid", "015": "solid", "017": "bus", "018": "solid"}


def lanes(cache, entry, bbox):
    """Painted lines of the roads, and the hatching of the safety islands (안전지대) as lines across them every 1.5 m."""
    from shapely import affinity
    from shapely.geometry import LineString
    for row, geometry, record in inner_shapes(cache / entry["file"], entry["member"], entry["crs"], bbox):
        kind = LANES.get(record.get("A058_KND_C"))
        if kind:
            yield {"type": "Feature", "id": f"lane/{row}", "properties": {"kind": "lane", "paint": kind}, "geometry": rounded(geometry)}
    into = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True).transform
    for row, geometry, record in inner_shapes(cache / entry["islands"]["file"], entry["islands"]["member"], entry["islands"]["crs"], bbox):
        local = make_valid(transform(into, geometry))
        if local.area < 2 or local.geom_type != "Polygon":
            continue
        west, south, east, north = local.bounds
        hatch = []
        for offset in range(int(west - (north - south)) - 1, int(east) + 2, 2):
            cut = LineString([(offset, south - 1), (offset + (north - south) + 2, north + 1)]).intersection(local)
            hatch += [part for part in getattr(cut, "geoms", [cut]) if part.geom_type == "LineString" and part.length > .5]
        for index, line in enumerate([local.exterior, *hatch]):
            yield {"type": "Feature", "id": f"island/{row}-{index}", "properties": {"kind": "lane", "paint": "solid"},
                   "geometry": rounded(transform(from_grid, LineString(line.coords)))}


# Direction arrows painted in the lanes (방향표시 A055), by the city's table definition (교통안전시설물 테이블 정의서(방향표시), 2022-11-15):
# the arrows each code draws. The 금지 marks, 양보, 오르막경사 and the bicycle marks are not drawn.
ARROWS = {"005": "L", "006": "R", "007": "S", "008": "SL", "009": "SR", "010": "U", "011": "LU", "013": "LR", "014": "SLR", "015": "SU", "020": "u"}


def arrow_pieces(heads):
    """An arrow 5 m long as convex pieces in its own metres (forward, left): a shaft 0.3 m wide and heads 0.9 m wide, 1.4 m long."""
    shaft = lambda u0, u1, w=0: [(u0, w - .15), (u1, w - .15), (u1, w + .15), (u0, w + .15)]
    arm = lambda u, side: [(u - .15, 0), (u - .15, side * 1.0), (u + .15, side * 1.0), (u + .15, 0)]
    pieces = [shaft(-2.5, 1.1 if "S" in heads else .5)]
    if "S" in heads:
        pieces.append([(1.1, -.45), (2.5, 0), (1.1, .45)])
    for letter, side in (("L", 1), ("R", -1)):
        if letter in heads:
            u = -.4 if "S" in heads else .35
            pieces += [arm(u, side), [(u - .45, side * 1.0), (u, side * 2.3), (u + .45, side * 1.0)]]
    for letter, side in (("U", 1), ("u", -1)):
        if letter in heads:
            top = 1.1 if "S" not in heads else -.2
            if "S" not in heads:
                pieces[0] = shaft(-2.5, top + .15)
            pieces += [[(top - .15, 0), (top - .15, side * 1.3), (top + .15, side * 1.3), (top + .15, 0)], shaft(-.6, top + .15, side * 1.3),
                       [(-.6, side * 1.3 - .45), (-2.0, side * 1.3), (-.6, side * 1.3 + .45)]]
    return pieces


def arrows(cache, entry, bbox):
    """Direction arrows (방향표시 A055): DRN is the arrow's heading in degrees, anticlockwise from east (checked against the lanes)."""
    import math
    from shapely.geometry import Polygon
    into = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True).transform
    for row, geometry, record in inner_shapes(cache / entry["file"], entry["member"], entry["crs"], bbox):
        heads = ARROWS.get(record.get("A055_KND_C"))
        if not heads or geometry.geom_type != "Point" or record.get("DRN") is None:
            continue
        x, y = into(geometry.x, geometry.y)
        angle = math.radians(record["DRN"])
        fx, fy, lx, ly = math.cos(angle), math.sin(angle), -math.sin(angle), math.cos(angle)
        for index, piece in enumerate(arrow_pieces(heads)):
            ring = [(x + u * fx + w * lx, y + u * fy + w * ly) for u, w in piece]
            yield {"type": "Feature", "id": f"arrow/{row}-{index}", "properties": {"kind": "road_arrow"},
                   "geometry": rounded(transform(from_grid, Polygon(ring)))}


def words(cache, entry, bbox):
    """Words painted in the lanes (노면 문자 A054, CTT): a line through the record's point along DRN (as the arrows read it): the map reads its middle and its direction."""
    import math
    from shapely.geometry import LineString
    into = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True).transform
    for row, geometry, record in inner_shapes(cache / entry["file"], entry["member"], entry["crs"], bbox):
        text = "".join((record.get("CTT") or "").split())
        if not text or len(text) > 8 or geometry.geom_type != "Point" or record.get("DRN") is None:
            continue
        x, y = into(geometry.x, geometry.y)
        angle, half = math.radians(record["DRN"]), len(text) * 1.5
        line = LineString([(x - math.cos(angle) * half, y - math.sin(angle) * half), (x + math.cos(angle) * half, y + math.sin(angle) * half)])
        yield {"type": "Feature", "id": f"word/{row}", "properties": {"kind": "road_text", "text": text}, "geometry": rounded(transform(from_grid, line))}


def signs(cache, entry, bbox):
    """Road safety signs (교통 안전표지 A064): a plate on a post where the city records one."""
    for row, geometry, record in inner_shapes(cache / entry["file"], entry["member"], entry["crs"], bbox):
        if geometry.geom_type == "Point":
            yield {"type": "Feature", "id": f"safety_sign/{row}", "properties": {"kind": "traffic_sign"}, "geometry": rounded(geometry)}


def streams(cache, entry, bbox):
    """River and stream outlines (하천 면, Web Mercator), simplified to 0.2 m on the grid."""
    into = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True).transform
    for row, geometry, record in inner_shapes(cache / entry["file"], entry["member"], entry["crs"], bbox):
        local = transform(into, geometry).intersection(transform(into, box(*bbox))).simplify(.2)
        if local.area > 30:
            yield {"type": "Feature", "id": f"water/{row}", "properties": {"kind": "water"}, "geometry": rounded(transform(from_grid, local))}


def registered(cache, entry, raw):
    """Fills what the GIS buildings lack from the building register (건축물대장 표제부): storeys, height and the roof's material,
    joined on the parcel number (PNU) and the building's 동 name. The register names districts and 법정동 in words; the shop list
    of the same box gives their codes. Rewrites buildings.ndjson.gz a line at a time; returns how many buildings gained a value."""
    codes = {(shop["시군구명"], shop["법정동명"]): shop["법정동코드"] for shop in ndjson.read(raw / "shops.ndjson") if shop.get("법정동코드")}
    wanted = {item["properties"].get("pnu") for item in ndjson.read(raw / "buildings.ndjson.gz")}
    found = {}
    for row in table(cache / entry["file"]):
        if row.get("주부속구분코드명") != "주건축물":
            continue
        code = codes.get((row["시군구코드명"].split()[-1], row["법정동코드명"]))
        if not code:
            continue
        pnu = code + ("2" if row["대지구분코드명"] == "산" else "1") + row["주지번"].zfill(4) + row["부지번"].zfill(4)
        if pnu not in wanted:
            continue
        number = lambda text: float(text) if text.replace(".", "", 1).isdigit() else 0
        found.setdefault(pnu, []).append({"block": row["동명"].strip(), "floors": int(number(row["지상층수"])), "heightM": round(number(row["높이"]), 2),
                                          "roofMaterial": row["지붕코드명"].strip()})
    filled = 0

    def lines():
        nonlocal filled
        for item in ndjson.read(raw / "buildings.ndjson.gz"):
            rows = found.get(item["properties"].get("pnu"), [])
            # The 동 that names the building, else the parcel's only main building.
            row = next((one for one in rows if one["block"] and one["block"] == item["properties"].get("block")), rows[0] if len(rows) == 1 else None)
            if row:
                own = item["properties"]
                more = {key: value for key, value in row.items() if key != "block" and value and not own.get(key)}
                if more:
                    filled += 1
                    item = {**item, "properties": {**own, **more}}
            yield item

    staged = raw / "buildings.registered.ndjson.gz"
    ndjson.write(staged, lines())
    staged.replace(raw / "buildings.ndjson.gz")
    return filled


OSM_POINTS = {("railway", "subway_entrance"): "subway_entrance", ("amenity", "bench"): "bench", ("highway", "street_lamp"): "lamp"}


def osm_points(cache, entry, bbox):
    """Things OpenStreetMap maps as points where the city's records have none: subway entrances, benches, street lamps, and trees
    (natural=tree, a feature of trees.ndjson.gz). Read from the city's OpenStreetMap extract (.osm.pbf), points inside the box only."""
    import osmium
    for item in osmium.FileProcessor(str(cache / entry), osmium.osm.NODE):
        if not item.tags or not item.location.valid():
            continue
        lon, lat = item.location.lon, item.location.lat
        if not (bbox[0] < lon < bbox[2] and bbox[1] < lat < bbox[3]):
            continue
        point = {"type": "Point", "coordinates": [round(lon, 7), round(lat, 7)]}
        if item.tags.get("natural") == "tree":
            yield "tree", {"type": "Feature", "id": f"osm-tree/{item.id}", "properties": {"species": item.tags.get("species:ko") or item.tags.get("genus:ko") or ""}, "geometry": point}
            continue
        for (key, value), kind in OSM_POINTS.items():
            if item.tags.get(key) == value:
                yield "street", {"type": "Feature", "id": f"osm-{kind}/{item.id}", "properties": {"kind": kind}, "geometry": point}


# OpenStreetMap barriers as the street layer's lines, where the city publishes no file of its fences, walls or guard rails.
OSM_LINES = {"guard_rail": "fence", "fence": "fence", "wall": "garden_wall", "retaining_wall": "retaining_wall"}


def osm_lines(cache, entry, bbox):
    """Fences, walls, guard rails and retaining walls OpenStreetMap maps as ways, and its open-air car parks (amenity=parking drawn
    as an area, not underground or in a building), inside the box."""
    import osmium
    area = box(*bbox)
    for item in osmium.FileProcessor(str(cache / entry), osmium.osm.NODE | osmium.osm.WAY).with_locations():
        if not item.is_way():
            continue
        kind = OSM_LINES.get(item.tags.get("barrier"))
        parking = item.tags.get("amenity") == "parking" and item.is_closed() and item.tags.get("parking", "surface") == "surface" and "building" not in item.tags
        if not kind and not parking:
            continue
        try:
            coords = [(node.lon, node.lat) for node in item.nodes]
        except osmium.InvalidLocationError:
            continue
        if len(coords) < 2:
            continue
        if parking:
            from shapely.geometry import Polygon
            outline = make_valid(Polygon(coords))
            if len(coords) > 3 and outline.intersects(area):
                yield {"type": "Feature", "id": f"osm-parking/{item.id}", "properties": {"kind": "parking"}, "geometry": rounded(outline.intersection(area))}
            continue
        line = LineString(coords)
        if line.intersects(area):
            yield {"type": "Feature", "id": f"osm-{kind}/{item.id}", "properties": {"kind": kind}, "geometry": rounded(line.intersection(area))}


def bridges(cache, entry, bbox):
    for row, geometry, record in inner_shapes(cache / entry["file"], entry["member"], entry["crs"], bbox):
        # The bridge numbers start again in each district: the row number names a deck once.
        yield {"type": "Feature", "id": f"bridge/{row}", "properties": {"name": record.get(entry["name"]) or None}, "geometry": rounded(geometry)}


def footbridges(cache, entry, bbox):
    """Group Seoul's pedestrian links by overlap of their 0.0002° buffers."""
    area, links, ids = box(*bbox), [], []
    with (cache / entry["file"]).open(encoding="cp949", newline="") as stream:
        for row in csv.DictReader(stream):
            if row["노드링크 유형"] != "LINK" or not row["링크 WKT"]:
                continue
            for line in parts(from_wkt(row["링크 WKT"]), "LineString"):
                if line.length and area.intersects(line):
                    links.append(line)
                    ids.append(int(row["링크 ID"]))
    index = STRtree(links)
    groups = []
    for outline in parts(union_all([line.buffer(.0002) for line in links]), "Polygon"):
        members = sorted(index.query(outline, predicate="intersects"), key=ids.__getitem__)
        merged = line_merge(union_all([links[i] for i in members]))
        groups.append((ids[members[0]], merged))
    for identity, geometry in sorted(groups, key=lambda group: group[0]):
        yield {"type": "Feature", "id": f"footbridge/{identity}", "properties": {"kind": "footbridge"},
               "geometry": rounded(geometry)}


def street(cache, spec, bbox):
    """Street fixtures of the city's own records, as collect_street gives them: a kind and a point (lon, lat)."""
    inside = lambda lon, lat: bbox[0] < lon < bbox[2] and bbox[1] < lat < bbox[3]
    point = lambda lon, lat: {"type": "Point", "coordinates": [round(lon, 7), round(lat, 7)]}
    for source, entry in spec.items():
        if "grid" not in entry and not {"lon", "lat"} <= entry.keys():
            continue  # Address-only and road-level inventories have no fixture coordinates.
        kind = entry.get("kind", source)
        for index, row in enumerate(table(cache / entry["file"])):
            if entry.get("where") and row.get(entry["where"][0]) != entry["where"][1]:
                continue
            try:
                if "grid" in entry:
                    lon, lat = from_grid(float(row[entry["grid"][0]]), float(row[entry["grid"][1]]))
                else:
                    lon, lat = float(row.get(entry["lon"])), float(row.get(entry["lat"]))
            except (TypeError, ValueError):
                continue
            if not inside(lon, lat):
                continue
            properties = {"kind": kind, **{name: row[key].strip() for key, name in entry.get("keep", {}).items() if row.get(key, "").strip()}}
            yield {"type": "Feature", "id": f"{source}/{index}", "properties": properties, "geometry": point(lon, lat)}


# OA-21696's code sheet defines 305 as 보안등. The other codes have no matching fixture model.
SAFE_ROUTE_KINDS = {"305": "alley_lamp"}


def safe_route_fixtures(cache, entry, bbox):
    """Read the single WGS84 shapefile in Seoul's safe-route archive."""
    for index, geometry, record in inner_shapes(cache / entry["file"], "", "EPSG:4326", bbox, encoding="euc-kr"):
        kind = SAFE_ROUTE_KINDS.get(record["시설코드"])
        if kind and geometry.geom_type == "Point":
            yield {"type": "Feature", "id": f"safe_route/{index}", "properties": {"kind": kind}, "geometry": rounded(geometry)}


def add_street_points(existing, additional):
    """Keep all existing rows and discard new points within 2 m of any retained point."""
    cells = {}
    radius = 2

    def location(feature):
        x, y = to_grid(*feature["geometry"]["coordinates"])
        return (x, y), (floor(x / radius), floor(y / radius))

    for feature in existing:
        if feature["geometry"]["type"] == "Point":
            point, cell = location(feature)
            cells.setdefault(cell, []).append(point)
        yield feature

    for feature in additional:
        (x, y), (col, row) = location(feature)
        if any((x - px) ** 2 + (y - py) ** 2 <= radius ** 2
               for c in range(col - 1, col + 2) for r in range(row - 1, row + 2)
               for px, py in cells.get((c, r), ())):
            continue
        cells.setdefault((col, row), []).append((x, y))
        yield feature


def osm_carriageways(path, widths, skip_tunnels):
    """OSM centerlines for the carriageways the map draws, in metres."""
    import osmium
    for way in osmium.FileProcessor(str(path), osmium.osm.NODE | osmium.osm.WAY).with_locations():
        if not way.is_way():
            continue
        role = way.tags.get("highway")
        if role not in widths or role in PATH_ROLES or way.tags.get("area") == "yes":
            continue
        if skip_tunnels and way.tags.get("tunnel", "no") not in ("no", "false"):
            continue
        if len(way.nodes) < 2 or any(not node.location.valid() for node in way.nodes):
            continue
        line = LineString([to_grid(node.lon, node.lat) for node in way.nodes])
        if line.length:
            yield line, way.id, widths[role]


def hump_areas(cache, spec, bbox):
    """Supplement A067 with estimated hump polygons across the nearest drawn carriageway."""
    points = list(street(cache, spec["hump_points"], bbox))
    if not points:
        return
    # Include official polygons within 5 m of a point even at the edge of the cut.
    search = transform(from_grid, transform(to_grid, box(*bbox)).buffer(5)).bounds
    entry = spec["areas"]["hump"]
    official = STRtree([transform(to_grid, geometry) for _, geometry, _ in
                        inner_shapes(cache / entry["file"], entry["member"], entry["crs"], search)])
    widths = ROAD_WIDTHS | json.loads((PROJECT / CITY["catalog"]).read_text())["roadWidths"]
    roads = list(osm_carriageways(cache / spec["osm"], widths, CITY.get("skipTunnels", False)))
    nearest = STRtree([line for line, _, _ in roads])
    half_length = 1.8
    for feature in points:
        point = Point(*to_grid(*feature["geometry"]["coordinates"]))
        if official.query(point, predicate="dwithin", distance=5).size:
            continue
        matches = nearest.query_nearest(point)
        if not matches.size:
            continue
        # Break equal-distance ties by way ID so the result has a fixed order.
        line, way_id, width = roads[min(matches, key=lambda index: roads[index][1])]
        distance = line.project(point)
        middle = line.interpolate(distance)
        start = line.interpolate(max(0, distance - half_length))
        end = line.interpolate(min(line.length, distance + half_length))
        if start.equals(end):
            end = middle
        angle = atan2(end.y - start.y, end.x - start.x)
        x, y = middle.coords[0]
        outline = box(x - half_length, y - width / 2, x + half_length, y + width / 2)
        outline = rotate(outline, angle, origin=(x, y), use_radians=True)
        yield {**feature, "properties": {"kind": "hump", "osmWayId": way_id},
               "geometry": rounded(transform(from_grid, outline))}


def street_features(cache, spec, bbox, found):
    existing = chain(
        street(cache, spec["street"], bbox), areas(cache, spec["areas"], bbox), hydrants(cache, spec["hydrants"], bbox),
        walk_lamps(cache, spec["lamps"], bbox), (item for kind, item in found if kind == "street"),
        lanes(cache, spec["lanes"], bbox), arrows(cache, spec["arrows"], bbox), words(cache, spec["words"], bbox),
        osm_lines(cache, spec["osm"], bbox), signs(cache, spec["signs"], bbox),
        footbridges(cache, spec["footbridges"], bbox) if "footbridges" in spec else (),
    )
    if "fixtures" not in spec:
        return existing
    fixtures = spec["fixtures"]
    # Keep the existing district and safe-route points ahead of later supplementary CSVs.
    points = add_street_points(existing, chain(
        street(cache, fixtures["csv"], bbox),
        safe_route_fixtures(cache, fixtures["safe_routes"], bbox),
        street(cache, fixtures.get("additional_csv", {}), bbox),
    ))
    return chain(points, hump_areas(cache, spec, bbox)) if "hump_points" in spec else points


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("raw", type=Path)
    parser.add_argument("--bbox", nargs=4, type=float, required=True)
    parser.add_argument("--cache", type=Path, default=PROJECT / ".terrain-cache")
    parser.add_argument("--only", nargs="*", help="rewrite only these files of the raw folder (street.ndjson.gz, …)")
    args = parser.parse_args()
    spec, cache, raw = CITY["collect"], args.cache, args.raw
    raw.mkdir(parents=True, exist_ok=True)
    found = list(osm_points(cache, spec["osm"], args.bbox))
    outputs = {
        "buildings.ndjson.gz": lambda: buildings_and_ngii(cache, spec, args.bbox),
        "shops.ndjson": lambda: collect_shops.rows(cache / spec["shops"]["file"], spec["shops"]["province"], "", args.bbox),
        "contours.ndjson.gz": lambda: contours(cache / spec["contours"]["file"], spec["contours"]["crs"], spec["contours"]["field"], args.bbox),
        "street.ndjson.gz": lambda: street_features(cache, spec, args.bbox, found),
        "streams.ndjson.gz": lambda: streams(cache, spec["streams"], args.bbox),
        "trees.ndjson.gz": lambda: chain(trees(cache, spec["trees"], args.bbox), (item for kind, item in found if kind == "tree")),
        "bridges.ndjson.gz": lambda: bridges(cache, spec["bridges"], args.bbox),
    }
    counts = {name: ndjson.write(raw / name, make()) for name, make in outputs.items() if not args.only or name in args.only}
    if args.only and "buildings.ndjson.gz" not in args.only:
        print(json.dumps(counts, ensure_ascii=False))
        return
    counts["registered"] = registered(cache, spec["register"], raw)
    (raw / ADMIN).parent.mkdir(parents=True, exist_ok=True)
    if not (raw / ADMIN).exists():
        (raw / ADMIN).symlink_to(cache / spec["admin"])
    print(json.dumps(counts, ensure_ascii=False))


if __name__ == "__main__":
    main()
