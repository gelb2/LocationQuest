"""Counts, for one source file, the rows that lie in a zone's range, by opening the file. Used for sources the map's tile tools never open, so that the reading ledger has
a count from the program and not a claim: `rows` is what the file holds, `in_zone` what lies in the zone's box (or names one of its 행정동).
  CSV with latitude and longitude columns   rows whose point lies in the box
  CSV with a 읍면동 or 도로 name column     rows whose name column holds a 행정동 of the zone (a CSV with neither cannot be placed: returns None)
  shapefile (.shp, with its .prj or the epsg the inventory knows)  shapes whose box meets the zone's box
Returns (rows, in_zone, method) or None when the file cannot be placed in a zone."""
import csv
import io
import json
from pathlib import Path


def text_of(path):
    raw = Path(path).read_bytes()
    for encoding in ("utf-8-sig", "cp949"):
        try:
            return raw.decode(encoding)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace")


def scan_csv(path, bbox, dongs):
    reader = csv.reader(io.StringIO(text_of(path)))
    header = next(reader, [])
    lat = next((i for i, h in enumerate(header) if "위도" in h or h.lower() in ("lat", "latitude", "y")), None)
    lon = next((i for i, h in enumerate(header) if "경도" in h or h.lower() in ("lon", "lng", "longitude", "x")), None)
    rows = inside = 0
    if lat is not None and lon is not None:
        for row in reader:
            rows += 1
            try:
                y, x = float(row[lat]), float(row[lon])
            except (ValueError, IndexError):
                continue
            inside += bbox[0] <= x <= bbox[2] and bbox[1] <= y <= bbox[3]
        return rows, inside, "위도·경도 열이 구역 상자 안인 행"
    named = [i for i, h in enumerate(header) if any(word in h for word in ("읍면동", "법정동", "행정동", "도로", "노선", "주소", "위치", "소재지")) or h == "동"]
    if named and dongs:
        for row in reader:
            rows += 1
            inside += any(name and name in row[i] for i in named if i < len(row) for name in dongs)
        return rows, inside, "이름·주소 열에 구역의 행정동 이름이 든 행"
    return None


def scan_shape(path, bbox, epsg):
    import shapefile
    from pyproj import Transformer
    from shapely.geometry import box
    from shapely.ops import transform
    reader = shapefile.Reader(str(path), encoding="cp949", encodingErrors="replace")
    if not epsg:
        # A shapefile without a .prj: lon/lat if its box says so, else the national grid the city's other files use (EPSG:5174).
        epsg = 4326 if abs(reader.bbox[0]) <= 180 and abs(reader.bbox[1]) <= 90 else 5174
    if epsg and epsg != 4326:
        into = Transformer.from_crs("EPSG:4326", f"EPSG:{epsg}", always_xy=True).transform
        area = transform(into, box(*bbox)).bounds
    else:
        area = tuple(bbox)
    inside = sum(1 for _ in reader.iterShapes(bbox=area))
    return len(reader), inside, f"도형의 상자가 구역 상자와 겹치는 행(좌표계 {epsg or 4326})"


def scan(path, bbox, dongs, epsg=None):
    suffix = Path(path).suffix.lower()
    if suffix in (".csv", ".bin", ".txt"):
        return scan_csv(path, bbox, dongs)
    if suffix == ".shp":
        return scan_shape(path, bbox, epsg)
    return None
