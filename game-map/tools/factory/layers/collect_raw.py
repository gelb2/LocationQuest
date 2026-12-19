"""Cuts the Seoul sources this factory uses to the built tiles (plus 200 m) and writes each as raw/<name>.ndjson.gz in EPSG:5186.

Usage: collect_raw.py [name ...]      (no name: all)
Files read, under the terrain cache's seoul/ folder:
  ngii/continuous-5000-2024  국토지리정보원 연속수치지도 1:5,000 (EPSG:5179) 65 files
  seoul-open/OA-*            서울 열린데이터광장 (EPSG:5174 / 5186 / WGS84)
  national/*.bin             공공데이터포털 지자체 파일
  osm/seoul-261211.osm.pbf   OpenStreetMap
"""
import csv
import glob
import io
import sys

import osmium
from shapely import make_valid
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.ops import unary_union

from common import CACHE, SEOUL, converter, read_raw, read_shapes, region, to_grid, write_raw

NGII = SEOUL / "ngii" / "continuous-5000-2024"
DROP = {"UFID", "SCLS", "FMTA", "BJCD", "GIDN", "POST", "RDNM", "BONU", "BUNU", "NMLY", "ANNO", "REST"}

# name -> NGII layer. Each keeps its record fields except bookkeeping ones.
NGII_LAYERS = {
    "ngii-river-area": "N3A_E0010001", "ngii-water-area": "N3A_E0032111", "ngii-pond": "N3A_E0052114", "ngii-river-line": "N3L_E0020000",
    "ngii-sidewalk": "N3L_A0033320", "ngii-road-area": "N3A_A0010000", "ngii-island": "N3A_A0160024",
    "ngii-wall": "N3L_B0020000", "ngii-retaining": "N3L_F0040000", "ngii-bank": "N3L_C0050000", "ngii-median": "N3L_C0520000",
    "ngii-protected-tree": "N3P_D0030000",
}


def ngii(code):
    path = glob.glob(str(NGII / f"*_{code}.zip"))[0]
    for row, geometry, record in read_shapes(path, "EPSG:5179", state["area"]):
        yield row, geometry, {k: v for k, v in record.items() if k not in DROP and v not in ("", None)}


state = {}


def run(names):
    state["area"] = region(200)
    for name in names:
        if name in NGII_LAYERS:
            print(name, write_raw(name, ngii(NGII_LAYERS[name])), flush=True)
        elif name in EXTRA:
            print(name, write_raw(name, EXTRA[name]()), flush=True)
        else:
            raise SystemExit(f"no source {name}")


def text_rows(path):
    """Rows of a CSV that is UTF-8 or CP949."""
    raw = open(path, "rb").read()
    for encoding in ("utf-8-sig", "cp949"):
        try:
            text = raw.decode(encoding)
            break
        except UnicodeDecodeError:
            continue
    return list(csv.DictReader(io.StringIO(text)))


def upis_river():
    """도시계획시설(방재시설) 하천: the legal river area of every river the city plans (UQW1xx), EPSG:5174."""
    path = SEOUL / "seoul-open/OA-20962/537_UQ156_도시계획시설(방재시설)_202609.zip"
    for row, geometry, record in read_shapes(path, "EPSG:5174", state["area"]):
        code = record.get("MLSFC_CL") or ""
        if record.get("LCLAS_CL") == "UQW100" and code.startswith("UQW1"):
            yield row, make_valid(geometry), {"name": (record.get("DGM_NM") or "").strip(), "class": code, "sn": record.get("PRESENT_SN")}


def national_retaining():
    """옹벽 of the road offices (15036595): a straight line from its start to its end, with its height."""
    for index, row in enumerate(text_rows(SEOUL / "national/15036595.bin")):
        try:
            a = (float(row["시작점경도"]), float(row["시작점위도"]))
            b = (float(row["종료점경도"]), float(row["종료점위도"]))
        except (KeyError, ValueError):
            continue
        line = to_grid(LineString([a, b]), "EPSG:4326")
        if line.length > 1 and line.intersects(state["area"]):
            try:
                height = float(row["높이"])
            except ValueError:
                height = 0
            yield index, line, {"heightM": height, "type": row.get("유형", ""), "road": row.get("노선", "")}


def signal_cabinets():
    """교통신호 제어기 (A061): the cabinet beside a signalled junction."""
    path = SEOUL / "seoul-open/OA-15538/A061_P_제어기.zip"
    for row, geometry, record in read_shapes(path, "EPSG:5186", state["area"]):
        if geometry.geom_type == "Point":
            yield row, geometry, {}


def osm_power_poles():
    from shapely.geometry import box
    west, south, east, north = 126.7, 37.4, 127.3, 37.8
    for item in osmium.FileProcessor(str(SEOUL / "osm/seoul-261211.osm.pbf"), osmium.osm.NODE):
        if item.tags.get("power") == "pole" and item.location.valid():
            lon, lat = item.location.lon, item.location.lat
            if west < lon < east and south < lat < north:
                point = to_grid(Point(lon, lat), "EPSG:4326")
                if state["area"].contains(point):
                    yield item.id, point, {}


def osm_cycleway():
    """Ways OpenStreetMap maps as cycleway (highway=cycleway) or as a cycle track on a street (cycleway=track, also :left/:right/:both)."""
    for way in osmium.FileProcessor(str(SEOUL / "osm/seoul-261211.osm.pbf"), osmium.osm.NODE | osmium.osm.WAY).with_locations():
        if not way.is_way():
            continue
        tags = way.tags
        track = any(tags.get(key) == "track" for key in ("cycleway", "cycleway:left", "cycleway:right", "cycleway:both"))
        kind = "cycleway" if tags.get("highway") == "cycleway" else "track" if track else None
        if not kind or len(way.nodes) < 2 or any(not node.location.valid() for node in way.nodes):
            continue
        line = to_grid(LineString([(node.lon, node.lat) for node in way.nodes]), "EPSG:4326")
        if line.length > 1 and line.intersects(state["area"]):
            yield way.id, line, {"kind": kind, "bridge": tags.get("bridge", "no") not in ("no", "false"), "tunnel": tags.get("tunnel", "no") not in ("no", "false")}


def park_trees():
    """공원 및 사유지 수목 (OA-1324): species, height and crown width of recorded trees."""
    for index, row in enumerate(text_rows(next((SEOUL / "seoul-open/OA-1324").glob("*.csv")))):
        try:
            lon, lat = float(row["경도"]), float(row["위도"])
            height, crown, breast = float(row["수고"]), float(row["수관너비"]), float(row["흉고지름"])
        except (KeyError, ValueError):
            continue
        point = to_grid(Point(lon, lat), "EPSG:4326")
        if state["area"].contains(point):
            yield index, point, {"species": row["수목명"].strip(), "heightM": height, "crownM": crown, "trunkCm": breast}


EXTRA = {
    "upis-river": upis_river, "osm-cycleway": osm_cycleway, "national-retaining": national_retaining,
    "signal-cabinet": signal_cabinets, "osm-pole": osm_power_poles, "park-trees": park_trees,
}

if __name__ == "__main__":
    run(sys.argv[1:] or [*NGII_LAYERS, *EXTRA])
