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
import json
from pathlib import Path
import zipfile

from pyproj import Transformer
from shapely.geometry import box, mapping, shape
from shapely.ops import transform

import collect_gis_buildings
import collect_shops
import ndjson
from city import CITY, PROJECT
from tile_areas import ADMIN
from zipped import zipped_reader

to_grid = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True).transform
from_grid = Transformer.from_crs("EPSG:5186", "EPSG:4326", always_xy=True).transform


def rounded(geometry):
    return mapping(transform(lambda x, y, z=None: (round(x, 7), round(y, 7)), geometry))


def buildings(folder, bbox):
    west, south = to_grid(bbox[0], bbox[1])
    east, north = to_grid(bbox[2], bbox[3])
    for rings, values in collect_gis_buildings.records(folder, (west, south, east, north)):
        kept = collect_gis_buildings.properties(values)
        polygon = [[[round(value, 8) for value in from_grid(x, y)] for x, y in ring] for ring in rings]
        yield {"type": "Feature", "id": kept.pop("shape"), "properties": kept, "geometry": {"type": "Polygon", "coordinates": polygon}}


def contours(archive, crs, field, bbox):
    """The contour lines that meet the box, in WGS84. The city's file may lie in another grid (Seoul's in EPSG:5174)."""
    into = Transformer.from_crs("EPSG:4326", crs, always_xy=True).transform
    back = Transformer.from_crs(crs, "EPSG:4326", always_xy=True).transform
    area = transform(into, box(*bbox))
    for row in zipped_reader(archive, encoding="cp949").iterShapeRecords(bbox=area.bounds):
        line = shape(row.shape.__geo_interface__).intersection(area).simplify(.4)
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
        reader = shapefile.Reader(**{part: io.BytesIO(packed.read(stem + "." + part)) for part in ("shp", "shx", "dbf")}, encoding=encoding, encodingErrors="replace")
        for row in reader.iterShapeRecords(bbox=area.bounds):
            if row.shape.shapeType == shapefile.NULL:
                continue
            geometry = shape(row.shape.__geo_interface__)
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


def bridges(cache, entry, bbox):
    for row, geometry, record in inner_shapes(cache / entry["file"], entry["member"], entry["crs"], bbox):
        # The bridge numbers start again in each district: the row number names a deck once.
        yield {"type": "Feature", "id": f"bridge/{row}", "properties": {"name": record.get(entry["name"]) or None}, "geometry": rounded(geometry)}


def street(cache, spec, bbox):
    """Street fixtures of the city's own records, as collect_street gives them: a kind and a point (lon, lat)."""
    inside = lambda lon, lat: bbox[0] < lon < bbox[2] and bbox[1] < lat < bbox[3]
    point = lambda lon, lat: {"type": "Point", "coordinates": [round(lon, 7), round(lat, 7)]}
    for kind, entry in spec.items():
        for index, row in enumerate(table(cache / entry["file"])):
            if entry.get("where") and row.get(entry["where"][0]) != entry["where"][1]:
                continue
            try:
                if "grid" in entry:
                    lon, lat = from_grid(float(row[entry["grid"][0]]), float(row[entry["grid"][1]]))
                else:
                    lon, lat = float(row[entry["lon"]]), float(row[entry["lat"]])
            except (TypeError, ValueError):
                continue
            if not inside(lon, lat):
                continue
            properties = {"kind": kind, **{name: row[key].strip() for key, name in entry.get("keep", {}).items() if row.get(key, "").strip()}}
            yield {"type": "Feature", "id": f"{kind}/{index}", "properties": properties, "geometry": point(lon, lat)}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("raw", type=Path)
    parser.add_argument("--bbox", nargs=4, type=float, required=True)
    parser.add_argument("--cache", type=Path, default=PROJECT / ".terrain-cache")
    args = parser.parse_args()
    spec, cache, raw = CITY["collect"], args.cache, args.raw
    raw.mkdir(parents=True, exist_ok=True)
    found = list(osm_points(cache, spec["osm"], args.bbox))
    counts = {
        "buildings.ndjson.gz": ndjson.write(raw / "buildings.ndjson.gz", buildings(cache / spec["buildings"], args.bbox)),
        "shops.ndjson": ndjson.write(raw / "shops.ndjson", collect_shops.rows(cache / spec["shops"]["file"], spec["shops"]["province"], "", args.bbox)),
        "contours.ndjson.gz": ndjson.write(raw / "contours.ndjson.gz", contours(cache / spec["contours"]["file"], spec["contours"]["crs"], spec["contours"]["field"], args.bbox)),
        "street.ndjson.gz": ndjson.write(raw / "street.ndjson.gz", __import__("itertools").chain(
            street(cache, spec["street"], args.bbox), areas(cache, spec["areas"], args.bbox), hydrants(cache, spec["hydrants"], args.bbox),
            walk_lamps(cache, spec["lamps"], args.bbox), (item for kind, item in found if kind == "street"))),
        "trees.ndjson.gz": ndjson.write(raw / "trees.ndjson.gz", __import__("itertools").chain(trees(cache, spec["trees"], args.bbox), (item for kind, item in found if kind == "tree"))),
        "bridges.ndjson.gz": ndjson.write(raw / "bridges.ndjson.gz", bridges(cache, spec["bridges"], args.bbox)),
    }
    (raw / ADMIN).parent.mkdir(parents=True, exist_ok=True)
    if not (raw / ADMIN).exists():
        (raw / ADMIN).symlink_to(cache / spec["admin"])
    print(json.dumps(counts, ensure_ascii=False))


if __name__ == "__main__":
    main()
