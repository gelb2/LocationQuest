# 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
"""Cut a city's large raw files to the box a build needs, a feature a line, so the tile build reads each tile's part only.

Usage: LQ_CITY=seoul collect_city.py <raw folder> --bbox W S E N [--cache <terrain cache>]
The city's `collect` entry in geodata/cities.json names its files under the terrain cache. Writes into the raw folder:
  buildings.ndjson.gz  GIS건물통합정보 rows whose box meets the box (collect_gis_buildings.records reads the shapefile through its index)
  shops.ndjson         the shop list's rows of the province inside the box, read a CSV row at a time
  contours.ndjson.gz   contour lines in WGS84 with altitudeM, simplified to 0.4 m as collect_contours does
  street.ndjson.gz     street lamps, signal posts, road signs and bus stops as collect_street lays them out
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
    counts = {
        "buildings.ndjson.gz": ndjson.write(raw / "buildings.ndjson.gz", buildings(cache / spec["buildings"], args.bbox)),
        "shops.ndjson": ndjson.write(raw / "shops.ndjson", collect_shops.rows(cache / spec["shops"]["file"], spec["shops"]["province"], "", args.bbox)),
        "contours.ndjson.gz": ndjson.write(raw / "contours.ndjson.gz", contours(cache / spec["contours"]["file"], spec["contours"]["crs"], spec["contours"]["field"], args.bbox)),
        "street.ndjson.gz": ndjson.write(raw / "street.ndjson.gz", street(cache, spec["street"], args.bbox)),
    }
    (raw / ADMIN).parent.mkdir(parents=True, exist_ok=True)
    if not (raw / ADMIN).exists():
        (raw / ADMIN).symlink_to(cache / spec["admin"])
    print(json.dumps(counts, ensure_ascii=False))


if __name__ == "__main__":
    main()
