"""Reads every Seoul source file the registry gives to the `layers` reader and cuts it to the tile area.

Usage: ingest.py            (env LQ_RAW, LQ_TILES, LQ_BASE_TILES as common.py; LQ_SOURCES = the sources tool's folder)
The registry (game-map/tools/factory/sources/registry.json) names the groups whose `uses` list the reader `layers`; every file of those groups is
opened here. A file with a place becomes records of a class (rec-<class>.ndjson.gz in the raw folder, EPSG:5186, props carry `src`, the file),
and raw/ingest-stats.json keeps per file the rows read and the rows inside the area. build_layers.py puts the records into the tile layers and
adds what it adopted; track_reads.py then writes the read tracking lines (sources/track.py). A file with no place (address only, tables, PDF) is
read and counted: its rows lie outside the area as far as this tool can tell.
Classes whose layer the NGII 5000 reader already draws (wall, median, retaining wall, bank, road area, sidewalk, water) keep their ngii-* raw files
(collect_raw.py); here only their rows and inside-area counts are taken.
"""
import csv
import gzip
import io
import json
import math
import os
import re
import sys
import zipfile
from pathlib import Path

import logging

import osmium
from shapely import make_valid
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.wkt import loads as wkt_loads

from common import CACHE, RAW, SEOUL, converter, count_shapes, read_raw, read_shapes, region, to_grid, write_raw

# Groups the registry gives to other readers that the map layers reflect too (the biotope map of the woods).
EXTRA_GROUPS = {"forest"}
SOURCES = Path(os.environ.get("LQ_SOURCES", os.path.expanduser("~/Git/ProjectGameDev-Hub/LocationQuest/game-map/tools/factory/sources")))
sys.path.insert(0, str(SOURCES))
import registry as R  # noqa: E402

NGII = "seoul/ngii/continuous-5000-2024/"
# NGII layer code -> (raw file collect_raw.py wrote or None, class of the records written here, layer)
NGII_CODES = {
    "N3L_B0020000": ("ngii-wall", None, "시설"), "N3L_C0520000": ("ngii-median", None, "시설"), "N3L_F0040000": ("ngii-retaining", None, "시설"),
    "N3L_F0030000": (None, "slope", "시설"),
    "N3A_A0010000": ("ngii-road-area", None, "도로"), "N3L_A0033320": ("ngii-sidewalk", None, "도로"), "N3A_A0053326": (None, "crosswalk_area", "도로"),
    "N3A_A0063321": (None, "footbridge_area", "도로"), "N3A_A0070000": (None, "bridge_area", "도로"), "N3A_A0080000": (None, "junction", "도로"),
    "N3A_A0090000": (None, "overpass", "도로"), "N3A_A0100000": (None, "interchange", "도로"), "N3A_A0110020": (None, "tunnel_area", "도로"),
    "N3L_A0010000": (None, "road_edge", "도로"), "N3L_A0020000": (None, "road_line", "도로"), "N3L_A0123373": (None, "tunnel_line", "도로"), "N3P_C0540000": (None, "toll_gate", "도로"),
    "N3A_A0160024": ("ngii-island", None, "시설"), "N3A_A0191221": (None, "station_area", "시설"), "N3A_A0201222": (None, "station_area", "시설"),
    "N3L_A0171119": (None, "rail_line", "시설"), "N3P_A0131122": (None, "station_point", "시설"),
    "N3A_E0010001": ("ngii-river-area", None, "지면"), "N3A_E0032111": ("ngii-water-area", None, "지면"), "N3A_E0052114": ("ngii-pond", None, "지면"),
    "N3L_E0020000": ("ngii-river-line", None, "지면"), "N3L_C0050000": ("ngii-bank", None, "지면"),
    "N3A_G0020000": (None, "wetland", "지면"), "N3L_C0060000": (None, "water_edge", "지면"), "N3L_C0070000": (None, "water_mark", "지면"),
    "N3L_C0080000": (None, "pier", "지면"), "N3A_C0032254": (None, "landing", "지면"), "N3P_C0090000": (None, "spring", "지면"),
    "N3P_E0042326": (None, "water_point", "지면"), "N3P_E0072325": (None, "waterfall", "지면"),
    "N3A_C0186115": (None, "facility_area", "시설"), "N3A_C0270000": (None, "camp", "시설"), "N3A_C0290000": (None, "cemetery", "시설"),
    "N3A_C0305316": (None, "heritage_area", "시설"), "N3A_C0390000": (None, "stairs", "시설"), "N3A_C0423365": (None, "fuel_station", "시설"),
    "N3A_C0430000": (None, "parking_area", "시설"), "N3A_C0443363": (None, "rest_area", "시설"), "N3L_C0325315": (None, "city_wall", "시설"),
    "N3P_C0210000": (None, "facility_point", "시설"), "N3P_C0285311": (None, "facility_point", "시설"), "N3P_C0310000": (None, "heritage_point", "시설"),
    "N3P_C0330000": (None, "monument", "시설"), "N3P_C0340000": (None, "tower", "시설"), "N3P_C0380000": (None, "named_point", "시설"),
    "N3P_C0556354": (None, "summit_point", "시설"),
    "N3A_D0010000": (None, "field", "지면"), "N3L_F0010000": (None, "contour", "지면"), "N3L_G0030000": (None, "outline_g0030", "지면"),
    "N3P_D0030000": ("ngii-protected-tree", None, "나무"), "N3P_F0020000": (None, "spot_height", "지면"), "N3P_H0020000": (None, "survey_point", "지면"),
    "N3A_G0010000": (None, "admin_area", "지면"), "N3A_G0100000": (None, "admin_area", "지면"), "N3A_G0110000": (None, "admin_area", "지면"),
    "N3A_H0010000": (None, "sheet_area", "지면"), "N3P_H0040000": (None, "place_name", "지면"), "N3P_H0059153": (None, "mountain_name", "지면"),
}
# Classes stored in the tiles as `street.records`; the rest are checked against what the tile holds or put in their own layer by build_layers.py.
logging.getLogger("shapefile").setLevel(logging.ERROR)
state = {"writers": {}, "stats": {}, "area": None}


def emit(cls, identity, geometry, props, src):
    w = state["writers"].get(cls)
    if w is None:
        RAW.mkdir(parents=True, exist_ok=True)
        w = state["writers"][cls] = gzip.open(RAW / f"rec-{cls}.ndjson.gz", "wt", encoding="utf-8")
    from shapely import to_wkt
    if cls in ("contour", "contour_line", "slope", "slope_line", "lane", "walk_link") and geometry.geom_type in ("LineString", "MultiLineString"):
        geometry = geometry.simplify(.6)
    w.write(json.dumps({"id": f"{cls}/{identity}", "p": {**props, "src": src}, "g": to_wkt(geometry, rounding_precision=2, trim=True)}, ensure_ascii=False, separators=(",", ":")) + "\n")


def stat(ref, layer, rows=0, inside=0):
    s = state["stats"].setdefault(ref, {"layer": layer, "rows": 0, "inZone": 0})
    s["rows"] += rows
    s["inZone"] += inside


def decode(raw):
    for encoding in ("utf-8-sig", "cp949"):
        try:
            return raw.decode(encoding)
        except UnicodeDecodeError:
            continue
    return raw.decode("cp949", "replace")


def csv_rows(path):
    return list(csv.reader(io.StringIO(decode(Path(path).read_bytes()))))


def xlsx_rows(path):
    import xml.etree.ElementTree as ET
    ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
    with zipfile.ZipFile(path) as packed:
        shared = []
        if "xl/sharedStrings.xml" in packed.namelist():
            for _, element in ET.iterparse(packed.open("xl/sharedStrings.xml")):
                if element.tag == ns + "si":
                    shared.append("".join(text.text or "" for text in element.iter(ns + "t")))
                    element.clear()
        column = lambda ref: sum((ord(c) - 64) * 26 ** p for p, c in enumerate(reversed("".join(c for c in ref if c.isalpha()))))
        for name in sorted(n for n in packed.namelist() if n.startswith("xl/worksheets/sheet") and n.endswith(".xml")):
            for _, element in ET.iterparse(packed.open(name)):
                if element.tag != ns + "row":
                    continue
                row = {}
                for cell in element.findall(ns + "c"):
                    value = cell.find(ns + "v")
                    text = value.text if value is not None else "".join(t.text or "" for t in cell.iter(ns + "t"))
                    row[column(cell.get("r"))] = shared[int(text)] if cell.get("t") == "s" and text is not None else text
                element.clear()
                yield [row.get(i, "") for i in range(1, max(row, default=0) + 1)]


LON = ("경도", "경도값", "X좌표(경도)", "수목경도", "x 좌표", "시작점경도", "lon", "longitude", "경도(X)")
LAT = ("위도", "위도값", "Y좌표(위도)", "수목위도", "y 좌표", "시작점위도", "lat", "latitude", "위도(Y)")


def table_points(rows):
    """(row dict, Point in WGS84 or EPSG:5186 marked by .crs) of a table's rows that carry a place: lon/lat columns, X/Y grid columns, or WKT."""
    header, lon_at, lat_at, gx, gy, wkt_at = None, None, None, None, None, []
    for row in rows:
        if header is None:
            names = [str(c).strip() for c in row]
            header = names
            lon_at = next((i for i, n in enumerate(names) if n in LON), None)
            lat_at = next((i for i, n in enumerate(names) if n in LAT), None)
            gx = next((i for i, n in enumerate(names) if n in ("X좌표", "X", "x")), None)
            gy = next((i for i, n in enumerate(names) if n in ("Y좌표", "Y", "y")), None)
            wkt_at = [i for i, n in enumerate(names) if "WKT" in n]
            yield None, None, None
            continue
        record = dict(zip(header, row))
        try:
            if lon_at is not None and lat_at is not None:
                a, b = float(row[lon_at]), float(row[lat_at])
                if b > 100 and a < 100:
                    a, b = b, a
                yield record, Point(a, b), "EPSG:4326"
            elif gx is not None and gy is not None:
                yield record, Point(float(row[gx]), float(row[gy])), "EPSG:5186"
            elif wkt_at:
                text = next((row[i] for i in wkt_at if row[i]), "")
                yield record, wkt_loads(text), "EPSG:4326"
            else:
                yield record, None, None
        except (ValueError, IndexError, TypeError, Exception):
            yield record, None, None


def read_table(ref, layer, cls, rows, ident=None, props=None, skip=None):
    """A table with places: rows counted, records written for the ones in the area."""
    path = SEOUL.parent / ref if not ref.startswith("/") else Path(ref)
    n = inside = 0
    for record, geometry, crs in table_points(rows):
        if record is None:
            continue
        n += 1
        if geometry is None or geometry.is_empty:
            continue
        g = to_grid(geometry, crs)
        if state["area"].intersects(g):
            if skip and skip(record):
                continue
            inside += 1
            emit(cls, f"{Path(ref).stem}-{n}", g, props(record) if props else {}, ref)
    stat(ref, layer, n, inside)


def ngii_file(rel, layer):
    code = re.search(r"_(N3[ALP]_[A-H]\d{7})\.zip$", rel).group(1)
    raw_name, cls, layer = NGII_CODES[code]
    path = CACHE / rel
    rows = count_shapes(path)
    ref = rel
    if raw_name:
        inside = sum(1 for _ in read_raw(raw_name))
        stat(ref, layer, rows, inside)
        return
    inside = 0
    for row, geometry, record in read_shapes(path, "EPSG:5179", state["area"]):
        inside += 1
        if cls:
            keep = {k: v for k, v in record.items() if k in ("NAME", "KIND", "DIVI", "STRU", "TYPE", "WIDT", "LENG", "HEIG", "SERV", "MNGT", "TRKI", "CONT", "NUME", "ALTI", "DYNM", "BJCD", "RVWD", "RDLN", "RDNM", "PVQT", "DVYN", "ONSD") and v not in ("", None)}
            if cls in ("field", "contour", "spot_height", "survey_point", "admin_area", "sheet_area"):
                keep = {k: v for k, v in keep.items() if k in ("NAME", "DIVI", "CONT", "NUME", "ALTI")}
            emit(cls, f"{Path(rel).stem[-8:]}-{row}", geometry, keep, ref)
    stat(ref, layer, rows, inside)


def shp_file(rel, layer, cls, crs=None, member=None, inner=None, keep=(), where=None):
    path = CACHE / rel
    rows = count_shapes(path, member, inner)
    inside = 0
    for row, geometry, record in read_shapes(path, crs, state["area"], member=member, inner=inner):
        if where and not where(record):
            continue
        inside += 1
        if cls:
            emit(cls, f"{Path(rel).stem[:12]}-{row}", geometry, {k: record[k] for k in keep if record.get(k) not in ("", None)}, rel)
    stat(rel, layer, rows, inside)


def pbf_file(rel, layer, seen):
    """Points and lines OpenStreetMap maps for the classes the tiles hold. A way or node already seen in the first file is not written again."""
    west, south, east, north = 126.7, 37.4, 127.3, 37.8
    rows = inside = 0
    for item in osmium.FileProcessor(str(CACHE / rel), osmium.osm.NODE | osmium.osm.WAY).with_locations():
        rows += 1
        tags = item.tags
        if not len(tags):
            continue
        if item.is_node():
            if not item.location.valid() or not (west < item.location.lon < east and south < item.location.lat < north):
                continue
            cls = ("tree" if tags.get("natural") == "tree" else "bench" if tags.get("amenity") == "bench" else "lamp" if tags.get("highway") == "street_lamp"
                   else "subway_entrance" if tags.get("railway") == "subway_entrance" else "hydrant" if tags.get("emergency") == "fire_hydrant"
                   else "pole" if tags.get("power") == "pole" else "poi" if (tags.get("shop") or tags.get("amenity")) else None)
            if not cls:
                continue
            g = to_grid(Point(item.location.lon, item.location.lat), "EPSG:4326")
            key = ("n", item.id)
        else:
            if tags.get("barrier") not in ("guard_rail", "fence", "wall", "retaining_wall", "city_wall") or len(item.nodes) < 2:
                continue
            try:
                g = to_grid(LineString([(n.lon, n.lat) for n in item.nodes]), "EPSG:4326")
            except osmium.InvalidLocationError:
                continue
            cls, key = "osm_barrier", ("w", item.id)
        if not state["area"].intersects(g):
            continue
        inside += 1
        emit(cls, f"{key[0]}{item.id}", g, ({"barrier": tags.get("barrier"), "species": tags.get("species:ko") or tags.get("genus:ko")} if cls in ("osm_barrier", "tree")
                                        else {"kind": tags.get("shop") or tags.get("amenity"), "name": tags.get("name")} if cls == "poi" else {}), rel)
    stat(rel, layer, rows, inside)


def doc_file(rel, layer, rows=1):
    """A file with no place (PDF, definition, md5): opened and counted."""
    path = CACHE / rel if not rel.startswith("/") else Path(rel)
    path.read_bytes()[:1]
    stat(rel, layer, rows, 0)


def dem_file(rel, layer):
    import rasterio
    from rasterio.windows import from_bounds
    back = converter("EPSG:5186", "EPSG:4326")
    west, south, east, north = state["area"].bounds
    (lon0, lat0), (lon1, lat1) = back.transform(west, south), back.transform(east, north)
    with rasterio.open(CACHE / rel) as dataset:
        rows = dataset.width * dataset.height
        left, bottom, right, top = dataset.bounds
        inside = 0
        if lon0 < right and lon1 > left and lat0 < top and lat1 > bottom:
            win = from_bounds(max(lon0, left), max(lat0, bottom), min(lon1, right), min(lat1, top), dataset.transform)
            inside = int(win.width * win.height)
    stat(rel, layer, rows, inside)


def run():
    reg = R.load()
    matcher = R.Matcher(reg)
    inv = json.loads((SOURCES / "inventory.json").read_text())["files"]
    wanted = {g["id"] for g in reg["groups"] if any(u.get("reader") == "layers" for u in g.get("uses", []))} | EXTRA_GROUPS
    rts = R.root_paths(reg)
    files = []
    for key in sorted(inv):
        root, rel = key.split(":", 1)
        found = matcher.groups_of(root, rel)
        if len(found) == 1 and found[0]["id"] in wanted:
            files.append((found[0], root, rel if root == "cache" else str(rts[root] / rel), inv[key]))
    state["area"] = region(200)
    seen = set()
    layers_of = lambda g: {u["layer"] for u in g["uses"] if u["reader"] == "layers"} or {u["layer"] for u in g["uses"]}
    todo = []
    for g, root, rel, info in files:
        layer = sorted(layers_of(g))[0]
        todo.append((g["id"], root, rel, layer, info))
    done = 0
    only = re.compile(os.environ.get("LQ_ONLY", ""))
    for gid, root, rel, layer, info in todo:
        if not only.search(rel):
            continue
        cache_rel = rel if root == "cache" else None
        try:
            handle(gid, cache_rel or rel, layer, info, seen)
        except Exception as error:
            print("FAILED", gid, rel, type(error).__name__, str(error)[:200], flush=True)
            stat(rel, layer, 0, 0)
            state.setdefault("failed", []).append(rel)
        done += 1
        print(done, len(todo), gid, rel[-60:], state["stats"].get(rel), flush=True)
    for w in state["writers"].values():
        w.close()
    (RAW / "ledgers.json").write_text(json.dumps(state.get("ledgers", {}), ensure_ascii=False) + "\n")
    if os.environ.get("LQ_ONLY") and (RAW / "ingest-stats.json").is_file():
        old = json.loads((RAW / "ingest-stats.json").read_text())
        old["stats"].update(state["stats"])
        state["stats"] = old["stats"]
    meta = {"stats": state["stats"], "groups": {rel: gid for gid, _, rel, _, _ in todo}, "layer": {rel: layer for _, _, rel, layer, _ in todo}, "failed": state.get("failed", [])}
    (RAW / "ingest-stats.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1) + "\n")


LAMP_PROPS = lambda r: {k: v for k, v in {"name": r.get("보안등위치명") or r.get("관리번호") or r.get("등번호") or "", "kind": r.get("설치형태") or ""}.items() if v}


def handle(gid, rel, layer, info, seen):
    name = Path(rel).name
    suffix = Path(rel).suffix.lower()
    if rel.startswith(NGII):
        return ngii_file(rel, layer)
    if gid == "forest":
        if rel.endswith(".zip"):
            member = "UPIS_BIOTOP_TYP_2025" if "2025" in rel else "UPIS_BIOTOP_TYP"
            return shp_file(rel, layer, "forest_stand", "EPSG:5174", member, None, ("비오톱유형", "층위구조", "주요서식지"), where=lambda r: str(r.get("비오톱유형", "")).startswith("H"))
        if rel.endswith(".shp"):
            return forest_shp(rel, layer)
        return doc_file(rel, layer, 0)
    if "15162460" in rel:
        return shp_file(rel, layer, "cadastral_lot", "EPSG:5174", "LP_PA_CBND", None, ("PNU", "JIBUN"))
    if rel.endswith(("15083292.bin", "15084652.bin")):
        return slope_file(rel, layer)
    if any(k in rel for k in LEDGERS):
        return ledger_file(rel, layer)
    if "std-15028196" in rel:
        return ledger_json(rel, layer)
    if "OA-15765" in rel:
        return ledger_sheets(rel, layer)
    if "OA-21247" in rel:
        return wall_trail(rel, layer)
    path = CACHE / rel
    if rel.endswith(".osm.pbf"):
        return pbf_file(rel, layer, seen)
    if suffix in (".tif", ".tiff"):
        return dem_file(rel, layer)
    if suffix in (".pdf", ".hwpx", ".md5", ".txt"):
        return doc_file(rel, layer, 1)
    # shapefile archives
    shapes = {
        "OA-15533": dict(cls="island", member="A005"), "OA-15534": dict(cls="junction_point", member="A008", keep=("CSS_NAM",)),
        "OA-15535": dict(cls="road_word", inner="A054", member="A054", keep=("CTT",)), "OA-15536": dict(cls="road_arrow", member="A055"),
        "OA-15537": dict(cls="lane", member="A058"), "OA-22396": dict(cls="lane", member="A058"),
        "OA-15540": dict(cls="sign", member="A064"), "OA-15542": dict(cls="marking_point", member="A068"),
        "OA-15541": dict(cls="hump_area", member="A067"), "OA-15538": dict(cls="cabinet", member="A061"), "OA-15539": dict(cls="sign_post", member="A062"),
        "OA-21134": dict(cls="planned_road", member="UPIS_C_UQ151", keep=("DGM_NM",)), "OA-11680": dict(cls="motorway", member="TL_SPRD_MTRWY", keep=("KOR_MTR_NM",)),
        "OA-11674": dict(cls="bridge_deck", member="TL_SPOT_BRIDGE", keep=("KOR_BRI_NM",)), "OA-15529": dict(cls="zoning", member="UPIS_SHP_ZON216", keep=("ENT_NAME",)),
        "OA-21129": dict(cls="park_area", member="UPIS_C_UQ153", keep=("DGM_NM", "MLSFC_CL", "SCLAS_CL")),
        "OA-21135": dict(cls="park_area", member="UPIS_C_UQ142", keep=("DGM_NM",)), "OA-20962": dict(cls="river_plan", member="UPIS_C_UQ156", keep=("DGM_NM", "MLSFC_CL")),
        "OA-21145": dict(cls="biotope", member="UPIS_BIOTOP", keep=("비오톱유형",)), "OA-21696": dict(cls="safe_route", member="", keep=("시설코드", "시설물 ID")),
        "OA-21698": dict(cls="entrance_facility", member="", keep=("sisulNm", "sisulSpfc")), "OA-21699": dict(cls="entrance_walk", member="", keep=("sisulNm", "entrcSe")),
        "OA-21700": dict(cls="entrance_car", member="", keep=("sisulNm",)), "OA-22241": dict(cls="slope_line" if "경사도" in name else "contour_line", member="N3L_F001"),
    }
    key = next((k for k in shapes if f"/{k}/" in rel), None)
    if suffix == ".zip" and key and "OA-15554" not in rel:
        spec = dict(shapes[key])
        crs = {"OA-21129": "EPSG:5174", "OA-21135": "EPSG:5174", "OA-20962": "EPSG:5174", "OA-21134": "EPSG:5174", "OA-21145": "EPSG:5174", "OA-22241": "EPSG:5174",
               "OA-15529": "EPSG:5174", "OA-21696": "EPSG:4326", "OA-21698": "EPSG:4326", "OA-21699": "EPSG:4326", "OA-21700": "EPSG:4326"}.get(key)
        if key in ("OA-11680", "OA-11674"):
            crs = None
        if key in ("OA-22241",):
            return contour_file(rel, layer, spec["cls"])
        if key == "OA-21698" or key == "OA-21699" or key == "OA-21700":
            crs = None
        return shp_file(rel, layer, spec["cls"], crs, spec.get("member") or None, spec.get("inner"), spec.get("keep", ()))
    if "OA-15554" in rel and suffix == ".zip":
        shp_file(rel, layer, "crosswalk_area", "EPSG:5186", "A004", "A004")
        return shp_file(rel, layer, "crosswalk_line", "EPSG:5186", "A057", "A057")
    if "15165046" in rel:
        return shp_file(rel, layer, "river_net", "EPSG:3857", None, None, ("rivnm",))
    if "15164994" in rel:
        return shp_file(rel, layer, "river_net", None, None, None, ())
    if "15104218" in rel:
        return road_outline(rel, layer)
    if "15109298" in rel:
        return shp_file(rel, layer, "walk_tour", None, None, None, ())
    if "15155293" in rel:
        return smart_lamps(rel, layer)
    if "15043012" in rel or name.endswith("A058_L_20260213.zip"):
        pass
    if suffix == ".json":
        return std_json(rel, layer)
    if suffix == ".xlsx":
        return xlsx_file(rel, layer, gid)
    if name.endswith(".bin") or suffix == ".csv":
        return csv_file(rel, layer, gid)
    if suffix == ".zip" and "OA-15765" in rel:
        return doc_zip(rel, layer)
    doc_file(rel, layer, 1)


class Parcels:
    """Where a lot number lies: the middle of the buildings that stand on it (building polygons carry their 19-digit lot number), with the
    法定洞 codes the shop list gives for district and neighbourhood names. Needs LQ_PARCELS, a raw folder of the tile build."""
    loaded = None

    @classmethod
    def get(cls):
        if cls.loaded is None:
            folder = os.environ.get("LQ_PARCELS")
            cls.loaded = ({}, {})
            if folder and (Path(folder) / "buildings.ndjson.gz").is_file():
                points, codes = {}, {}
                with gzip.open(Path(folder) / "buildings.ndjson.gz", "rt", encoding="utf-8") as stream:
                    for line in stream:
                        item = json.loads(line)
                        ring = item["geometry"]["coordinates"][0]
                        points.setdefault(item["properties"].get("pnu"), []).append((sum(x for x, _ in ring) / len(ring), sum(y for _, y in ring) / len(ring)))
                with open(Path(folder) / "shops.ndjson", encoding="utf-8") as stream:
                    for line in stream:
                        row = json.loads(line)
                        if row.get("법정동코드"):
                            codes[(row["시군구명"], row["법정동명"])] = row["법정동코드"]
                cls.loaded = (points, codes)
        return cls.loaded

    @classmethod
    def find(cls, district, dong, san, main, sub):
        points, codes = cls.get()
        code = codes.get((district, dong))
        if not code:
            return None
        pnu = code + ("2" if san else "1") + str(main).zfill(4) + str(sub or 0).zfill(4)
        found = points.get(pnu)
        if not found:
            return None
        return Point(sum(x for x, _ in found) / len(found), sum(y for _, y in found) / len(found))


_dong_cache = {}
_admin = []


def admin_place(text):
    """A point in the part of a neighbourhood (행정동 boundary file of the tile build) that lies in the tiles, when the text names that neighbourhood."""
    if not _admin:
        folder = os.environ.get("LQ_PARCELS")
        found = sorted(Path(folder, "admin").glob("*.geojson")) if folder else []
        if found:
            from shapely.ops import transform as _transform
            to = converter("EPSG:4326", "EPSG:5186")
            for item in json.loads(found[0].read_text(encoding="utf-8"))["features"]:
                name = str(item["properties"].get("adm_nm") or item["properties"].get("name") or "")
                _admin.append((name.split()[-1] if name else "", _transform(lambda x, y, z=None: to.transform(x, y), shape(item["geometry"]))))
        _admin.append(("", None))
    for name, polygon in _admin:
        if polygon is None or not name:
            continue
        stem = re.sub(r"[0-9제]*동$", "", name)
        if len(stem) >= 2 and stem in text:
            part = polygon.buffer(0).intersection(state["area"])
            if not part.is_empty:
                point = part.representative_point()
                return transform_to_wgs(point)
    return None


def transform_to_wgs(point):
    lon, lat = converter("EPSG:5186", "EPSG:4326").transform(point.x, point.y)
    return Point(lon, lat)


def dong_index():
    """dong name -> [(district, code)] from the shop list's names and codes."""
    points, codes = Parcels.get()
    index = {}
    for (district, dong), code in codes.items():
        index.setdefault(dong, []).append((district, code))
    return index


def dong_centre(code):
    if code not in _dong_cache:
        points, _ = Parcels.get()
        spots = [p for pnu, found in points.items() if pnu and pnu.startswith(code) for p in found]
        _dong_cache[code] = Point(sum(x for x, _ in spots) / len(spots), sum(y for _, y in spots) / len(spots)) if spots else None
    return _dong_cache[code]


LOT = re.compile(r"([가-힣0-9]+(?:동|가))\s*(산)?\s*(\d+)(?:-(\d+))?")


def place_of(text):
    """A point (WGS84) for a text that names a lot (dong and lot number) or only a dong or a place named after one; None if the text names none in the tiles."""
    text = str(text or "")
    index = dong_index()
    for dong, san, main, sub in LOT.findall(text):
        for district, code in index.get(dong, []):
            point = Parcels.find(district, dong, bool(san), main, sub or "0")
            if point is not None:
                return point, "lot"
    inside = admin_place(text)
    if inside is not None:
        return inside, "dong boundary"
    for dong, found in index.items():
        stem = dong[:-1] if dong.endswith("동") else dong
        if len(stem) >= 2 and stem in text:
            for district, code in found:
                centre = dong_centre(code)
                if centre is not None:
                    return centre, "dong"
    return None, None


ADDRESS = re.compile(r"(\S+구)\s+(\S+?)(산)?(\d+)(?:-(\d+))?\s*(?:번지)?$")


def slope_file(rel, layer):
    """급경사지 (15083292: district, neighbourhood and lot number) and 옹벽·비탈면 (15084652: an address): put where their lot's buildings stand."""
    rows = csv_rows(CACHE / rel)
    header, n, inside = rows[0], 0, 0
    for row in rows[1:]:
        record = dict(zip(header, row))
        n += 1
        point = None
        if "급경사지명" in record:
            if record["주지번"].strip().isdigit():
                point = Parcels.find(record["시군구"].strip(), record["읍면동"].strip(), record["산주소여부"].strip() == "Y", record["주지번"].strip(), (record["부지번"].strip() or "0"))
            cls, props = "steep_slope", {"name": record["급경사지명"].strip()}
        else:
            match = ADDRESS.search(record["설치위치"].replace("서울특별시", "").strip())
            if match:
                point = Parcels.find(match.group(1), match.group(2), bool(match.group(3)), match.group(4), match.group(5) or "0")
            cls, props = "retaining_site", {"kind": record["구분"].strip(), "lengthM": record["길이"].strip(), "heightM": record["최고높이"].strip(), "road": record["도로"].strip()}
        if point is None:
            continue
        g = to_grid(point, "EPSG:4326")
        if state["area"].intersects(g):
            inside += 1
            emit(cls, f"{Path(rel).stem}-{n}", g, props, rel)
    stat(rel, layer, n, inside)


def contour_file(rel, layer, cls):
    path = CACHE / rel
    rows = count_shapes(path)
    inside = 0
    for row, geometry, record in read_shapes(path, "EPSG:5174", state["area"]):
        inside += 1
        if cls in ("contour_line", "slope_line"):
            emit(cls, f"{row}", geometry, {"HEIGHT": record.get("HEIGHT")}, rel)
    stat(rel, layer, rows, inside)


def road_outline(rel, layer):
    """도로외곽선 of the national road file (Web Mercator lines): counted; the road area comes from the continuous map's polygons."""
    path = CACHE / rel
    with zipfile.ZipFile(path) as packed:
        shp = next(i for i in packed.infolist() if i.filename.endswith("도로외곽선.shp") or i.filename.endswith("외곽선.shp"))
        stem = shp.filename[:-4]
        part = lambda e: io.BytesIO(packed.read(stem + "." + e))
        reader = shapefile_reader(part)
        rows = len(reader)
        inside = 0
        west, south, east, north = state["area"].bounds
        back = converter("EPSG:5186", "EPSG:3857")
        xs, ys = back.transform([west, east], [south, north])
        from shapely.geometry import shape as _shape
        for sr in reader.iterShapeRecords(bbox=(min(xs), min(ys), max(xs), max(ys))):
            if sr.shape.shapeType == 0:
                continue
            g = to_grid(_shape(sr.shape.__geo_interface__), "EPSG:3857")
            if not g.intersects(state["area"]):
                continue
            inside += 1
            emit("road_outline", f"{rel[-12:-4]}-{inside}", g.intersection(state["area"]), {}, rel)
    inside += road_centres(rel, layer)
    stat(rel, layer, rows, inside)


def forest_shp(rel, layer):
    """A biotope shapefile that lies unzipped: its woods (H types) in the area as reference points, matched to the stands of the zipped edition."""
    import shapefile
    from shapely.geometry import shape as _shape
    reader = shapefile.Reader(str(CACHE / rel), encoding="cp949", encodingErrors="replace")
    back = converter("EPSG:5186", "EPSG:5174")
    west, south, east, north = state["area"].bounds
    xs, ys = back.transform([west, east], [south, north])
    inside = 0
    for sr in reader.iterShapeRecords(bbox=(min(xs), min(ys), max(xs), max(ys))):
        code = str(sr.record.as_dict().get("비오톱유형", ""))
        if not code.startswith("H"):
            continue
        g = to_grid(make_valid(_shape(sr.shape.__geo_interface__)), "EPSG:5174")
        if g.intersects(state["area"]):
            inside += 1
            emit("forest_stand_ref", f"{Path(rel).stem}-{inside}", g.representative_point(), {"code": code}, rel)
    stat(rel, layer, len(reader), inside)


def road_centres(rel, layer):
    path = CACHE / rel
    with zipfile.ZipFile(path) as packed:
        shp = next(i for i in packed.infolist() if i.filename.endswith("도로중심선.shp") or i.filename.endswith("중심선.shp"))
        stem = shp.filename[:-4]
        reader = shapefile_reader(lambda e: io.BytesIO(packed.read(stem + "." + e)))
        from shapely.geometry import shape as _shape
        back = converter("EPSG:5186", "EPSG:3857")
        west, south, east, north = state["area"].bounds
        xs, ys = back.transform([west, east], [south, north])
        found = 0
        for sr in reader.iterShapeRecords(bbox=(min(xs), min(ys), max(xs), max(ys))):
            if sr.shape.shapeType == 0:
                continue
            g = to_grid(_shape(sr.shape.__geo_interface__), "EPSG:3857")
            if g.intersects(state["area"]):
                found += 1
                rec = sr.record.as_dict()
                emit("road_centre", f"centre-{found}", g.intersection(state["area"]), {"name": rec.get("name"), "key": rec.get("key")}, rel)
        return found


def shapefile_reader(part):
    import shapefile
    return shapefile.Reader(shp=part("shp"), shx=part("shx"), dbf=part("dbf"), encoding="cp949", encodingErrors="replace")


def smart_lamps(rel, layer):
    path = CACHE / rel
    rows = inside = 0
    with zipfile.ZipFile(path) as packed:
        for info in packed.infolist():
            if not info.filename.endswith(".csv") or "이벤트" in info.filename:
                if info.filename.endswith(".csv"):
                    rows += sum(1 for _ in io.BytesIO(packed.read(info.filename)))
                continue
            table = list(csv.reader(io.StringIO(decode(packed.read(info.filename)))))
            head = table[0] if table else []
            if "설치주소" in head:
                at = head.index("설치주소")
                for row in table[1:]:
                    rows += 1
                    point, how = place_of(row[at] if len(row) > at else "")
                    if point is not None:
                        g = to_grid(point, "EPSG:4326")
                        if state["area"].intersects(g):
                            inside += 1
                            emit("lamp", f"smart-{rows}", g, {"name": row[0] if row else "", "placeBy": how}, rel)
                continue
            for record, geometry, crs in table_points(iter(table)):
                if record is None:
                    continue
                rows += 1
                if geometry is not None:
                    g = to_grid(geometry, crs)
                    if state["area"].intersects(g):
                        inside += 1
                        emit("lamp", f"smart-{rows}", g, {"name": record.get("보안등관리번호", "")}, rel)
    stat(rel, layer, rows, inside)


def first_number(text):
    import re as _re
    found = [float(v) for v in _re.findall(r"\d+(?:\.\d+)?", str(text).replace(",", ""))]
    return max(found) if found else None


SITE_TEXT = {"15143788": ("소재지번",), "OA-22361": ("소재지도로명주소",), "OA-22353": ("위치",), "OA-15788": ("시점명", "종점명"), "OA-15791": ("시점", "종점"),
             "15166254": ("도로명",), "15062578": ("주  소",), "OA-22650": ("노선명(도로명)",), "OA-22438": ("세부코스명", "시작 위치", "종료 위치")}
LEDGERS = {
    # file: (kind, {field: column})
    "15143788": ("bridge", {"name": "교량명", "width": "교량폭(미터)", "length": "교량연장(미터)", "lanes": "차로수"}),
    "OA-22361": ("footbridge", {"name": "육교명", "length": "육교연장", "width": "육교폭", "clearance": "통행제한높이"}),
    "OA-22353": ("footbridge", {"name": "보도육교명"}),
    "OA-15788": ("river", {"name": "하천명", "area": "면적", "designated": "지정일자", "notice": "하천지정근거_고시번호"}),
    "OA-15791": ("embankment", {"name": "하천명", "facility": "시설물명", "side": "좌우안", "length": "제방연장", "crest": "둑마루폭1", "slope": "비탈경사"}),
    "15062578": ("lamp", {"name": "관리번호"}),
    "15166254": ("roadlamp", {"name": "도로명", "pole": "가로등주 수", "carriage": "차도등 수", "walk": "보행등 수"}),
    "OA-22438": ("trail", {"name": "둘레길 명", "course": "세부코스명", "length": "둘레길 길이 (km)"}),
    "OA-22650": ("roadname", {"name": "노선명(도로명)", "kind": "도로종류", "function": "도로기능", "size": "도로규모", "width": "도로폭"}),
}


def ledger_file(rel, layer):
    """A table with names and no places: its rows go to ledgers.json, where build_layers.py matches them to the tiles' bridges, footbridges, river
    zones, roads and parks by name. Rows that match a feature in the tiles count as inside the area."""
    key = next(k for k in LEDGERS if k in rel)
    kind, columns = LEDGERS[key]
    rows = csv_rows(CACHE / rel)
    header = rows[0]
    out = []
    for row in rows[1:]:
        record = dict(zip(header, row))
        item = {field: (record.get(column) or "").strip() for field, column in columns.items()}
        if item.get("name"):
            out.append(item)
    state.setdefault("ledgers", {})[rel] = {"kind": kind, "rows": out}
    inside = 0
    place_columns = SITE_TEXT.get(key, ())
    for n, row in enumerate(rows[1:], 1):
        record = dict(zip(header, row))
        point = None
        for column in place_columns:
            point, how = place_of(record.get(column))
            if point is not None:
                break
        if point is None:
            continue
        g = to_grid(point, "EPSG:4326")
        if state["area"].intersects(g):
            inside += 1
            item = {field: (record.get(column) or "").strip() for field, column in columns.items() if (record.get(column) or "").strip()}
            emit("lamp" if kind == "lamp" else f"{kind}_site", f"{key}-{n}", g, {**item, "placeBy": how}, rel)
    stat(rel, layer, len(rows) - 1, inside)


def ledger_json(rel, layer):
    items = json.loads((CACHE / rel).read_text(encoding="utf-8"))
    out = [{"name": str(i.get("교량명", "")).strip(), "width": str(i.get("교량폭", "")), "lanes": str(i.get("차로수", "")), "length": str(i.get("교량길이", i.get("교량연장", "")))} for i in items if i.get("교량명")]
    state.setdefault("ledgers", {})[rel] = {"kind": "bridge", "rows": out}
    stat(rel, layer, len(items), 0)


def ledger_sheets(rel, layer):
    """Park list (OA-394) and the road offices' median lists (OA-15765): rows with a park name or a route name."""
    import openpyxl
    path = CACHE / rel
    rows_out, n = [], 0
    books = []
    if rel.endswith(".zip"):
        with zipfile.ZipFile(path) as packed:
            books = [io.BytesIO(packed.read(i.filename)) for i in packed.infolist() if i.filename.endswith(".xlsx")]
    else:
        books = [path]
    for book in books:
        wb = openpyxl.load_workbook(book, read_only=True, data_only=True)
        for ws in wb:
            table = list(ws.iter_rows(values_only=True))
            n += len(table)
            for i, row in enumerate(table):
                cells = [str(c or "").replace("\n", " ").strip() for c in row]
                for want, kind in (("공원명", "park"), ("노선명", "median")):
                    if want in cells:
                        at = cells.index(want)
                        kinds = next((cells.index(c) for c in ("설치종류", "시설명") if c in cells), None)
                        area = next((cells.index(c) for c in ("면적", "공원면적") if c in cells), None)
                        where = next((j for j, c in enumerate(cells) if c.replace(" ", "").startswith(("위치", "설치위치"))), None)
                        for data in table[i + 1:]:
                            d = [str(c or "").replace("\n", " ").strip() for c in data]
                            if len(d) > at and d[at] and not d[at].startswith("<"):
                                rows_out.append({"kind": kind, "name": d[at], "type": d[kinds] if kinds is not None and len(d) > kinds else "",
                                                 "area": d[area] if area is not None and len(d) > area else "",
                                                 "where": d[where] if where is not None and len(d) > where else ""})
    kinds = {r["kind"] for r in rows_out}
    state.setdefault("ledgers", {})[rel] = {"kind": kinds.pop() if len(kinds) == 1 else "median", "rows": rows_out}
    inside = 0
    for index, row in enumerate(rows_out):
        point, how = place_of(row.get("where") or "")
        if point is None:
            point, how = place_of(row["name"])
        if point is None:
            continue
        g = to_grid(point, "EPSG:4326")
        if state["area"].intersects(g):
            inside += 1
            emit(f"{row['kind']}_site", f"{Path(rel).stem[:8]}-{index}", g, {"name": row["name"], "type": row.get("type", ""), "where": row.get("where", ""), "placeBy": how}, rel)
    stat(rel, layer, n, inside)


def wall_trail(rel, layer):
    """한양도성 순성길 sections: the column 구간정보 is a list of 'lat lon' pairs, a line."""
    rows = csv_rows(CACHE / rel)
    header = rows[0]
    inside = 0
    for n, row in enumerate(rows[1:], 1):
        record = dict(zip(header, row))
        pairs = [p.strip().split() for p in record.get("구간정보", "").split(",") if p.strip()]
        try:
            line = to_grid(LineString([(float(b), float(a)) for a, b in pairs]), "EPSG:4326")
        except (ValueError, TypeError):
            continue
        if line.length and line.intersects(state["area"]):
            inside += 1
            emit("trail_line", f"wall-trail-{n}", line.intersection(state["area"]), {"name": record.get("한글제목", "")}, rel)
    stat(rel, layer, len(rows) - 1, inside)


def doc_zip(rel, layer):
    path = CACHE / rel
    rows = 0
    with zipfile.ZipFile(path) as packed:
        import openpyxl
        for info in packed.infolist():
            if info.filename.endswith(".xlsx"):
                wb = openpyxl.load_workbook(io.BytesIO(packed.read(info.filename)), read_only=True)
                for ws in wb:
                    rows += sum(1 for _ in ws.iter_rows(values_only=True))
    stat(rel, layer, rows, 0)


def std_json(rel, layer):
    items = json.loads((CACHE / rel).read_text(encoding="utf-8"))
    n = inside = 0
    cls = "park_point" if "15012890" in rel else None
    for item in items:
        n += 1
        try:
            lon, lat = float(item.get("경도") or item.get("시작점경도") or item.get("교량시작점경도") or 0), float(item.get("위도") or item.get("시작점위도") or item.get("교량시작점위도") or 0)
        except ValueError:
            continue
        if lon < 100 or lat < 30:
            continue
        g = to_grid(Point(lon, lat), "EPSG:4326")
        if state["area"].intersects(g):
            inside += 1
            if cls:
                emit(cls, f"{Path(rel).stem}-{n}", g, {"name": item.get("공원명", ""), "kind": item.get("공원구분", ""), "areaM2": item.get("공원면적", "")}, rel)
    stat(rel, layer, n, inside)


def xlsx_file(rel, layer, gid):
    path = CACHE / rel
    stem = Path(rel).stem
    if "OA-22354" in rel:
        n = inside = 0
        for row in xlsx_rows(path):
            try:
                lon, lat = float(row[2]), float(row[3])
            except (ValueError, IndexError):
                continue
            n += 1
            g = to_grid(Point(lon, lat), "EPSG:4326")
            if state["area"].intersects(g):
                inside += 1
                emit("lamp", f"walk-{n}", g, {"kind": "보행등"}, rel)
        return stat(rel, layer, n, inside)
    if "OA-22904" in rel:
        n = inside = 0
        lon_at = lat_at = kind_at = None
        for row in xlsx_rows(path):
            if "좌표(경도)" in row:
                lon_at, lat_at, kind_at = row.index("좌표(경도)"), row.index("좌표(위도)"), row.index("수종")
                continue
            if lon_at is None:
                continue
            try:
                lon, lat = float(row[lon_at]), float(row[lat_at])
            except (ValueError, IndexError):
                continue
            n += 1
            g = to_grid(Point(lon, lat), "EPSG:4326")
            if state["area"].contains(g):
                inside += 1
                emit("tree", f"street-{n}", g, {"species": row[kind_at].strip()}, rel)
        return stat(rel, layer, n, inside)
    if "OA-21306" in rel:
        n = inside = 0
        for row in xlsx_rows(path):
            try:
                lat, lon, kind = float(row[7]), float(row[8]), row[1].strip()
            except (ValueError, IndexError):
                continue
            n += 1
            g = to_grid(Point(lon, lat), "EPSG:4326")
            if state["area"].contains(g):
                inside += 1
                emit("hydrant", f"fire-{n}", g, {"kind": kind}, rel)
        return stat(rel, layer, n, inside)
    # tables: the first sheet row with X/Y or lon/lat columns
    rows = list(xlsx_rows(path))
    def trim(sequence):
        return sequence
    start = next((i for i, r in enumerate(rows) if any(str(c).strip() in ("X좌표", "경도", "경도값") or str(c).strip().startswith("X좌표(GRS80") for c in r)), None)
    n = inside = 0
    if start is not None:
        for record, geometry, crs in table_points(iter(rows[start:])):
            if record is None:
                continue
            n += 1
            if geometry is not None:
                g = to_grid(geometry, crs)
                if state["area"].intersects(g):
                    inside += 1
                    if "OA-394" in rel:
                        emit("park_point", f"park-{n}", g, {"name": record.get("공원명", ""), "kind": record.get("공원구분", ""), "areaM2": record.get("면적", "")}, rel)
                    else:
                        emit("crosswalk_point", f"{stem[:10]}-{n}", g, {"kind": record.get("횡단보도종류", "")}, rel)
    else:
        n = len(rows)
    stat(rel, layer, n, inside)


def csv_file(rel, layer, gid):
    path = CACHE / rel
    stem = Path(rel).stem
    rows = csv_rows(path)
    cls = {"lamps": "lamp", "humps": "hump_point", "trees": "tree", "crossings": "crosswalk_point", "signals": "signal_head", "street-things": "cabinet",
           "bridges": "footbridge_link", "paths": "walk_link", "parking": "parking_lot", "slopes": "retaining_point"}.get(gid, "point")
    if "OA-15017" in rel:
        cls = "guide_sign"
    elif "OA-21291" in rel:
        cls = "bike_facility"
    elif "OA-1321" in rel:
        cls = "green_belt"
    elif "OA-1324" in rel:
        cls = "park_tree"
    elif "OA-21211" in rel or "OA-21212" in rel:
        cls = "station_lift" if "21211" in rel else "station_elevator"
    elif "OA-21213" in rel:
        cls = "underpass_link"
    elif "OA-21210" in rel:
        cls = "footbridge_link"
    elif "OA-21209" in rel:
        cls = "crosswalk_link"
    elif "OA-21208" in rel:
        cls = "walk_link"
    elif "OA-15554" in rel:
        cls = "crosswalk_point"
    elif "15036595" in rel:
        cls = "retaining_line"
    elif "15164090" in rel:
        cls = "cabinet"
    elif "15111353" in rel or "15086272" in rel:
        cls = "hump_point"
    def props(record):
        keep = {"name": record.get("보안등위치명") or record.get("관리번호") or record.get("등번호") or record.get("녹지대명") or record.get("컨텐츠 명") or record.get("수목명") or record.get("지하철역명") or "",
                "kind": record.get("설치형태") or record.get("횡단보도종류") or record.get("테마 명") or record.get("표지종별") or record.get("녹지대분류") or "",
                "species": record.get("수목명") or "", "heightM": record.get("수고") or "", "crownM": record.get("수관너비") or "", "trunkCm": record.get("흉고지름") or "",
                "areaM2": record.get("녹지대면적") or ""}
        return {k: v for k, v in keep.items() if v}
    if "OA-15546" in rel and "부착대" not in rel and "관련 정보" not in rel:
        pass
    # tables with WKT links give lines
    n = inside = 0
    for record, geometry, crs in table_points(iter(rows)):
        if record is None:
            continue
        n += 1
        if geometry is None or geometry.is_empty:
            continue
        g = to_grid(geometry, crs)
        if state["area"].intersects(g):
            inside += 1
            if "OA-21208" in rel and record.get("노드링크 유형") != "LINK":
                continue
            emit(cls, f"{stem[:14]}-{n}", g, props(record), rel)
    stat(rel, layer, n, inside)


if __name__ == "__main__":
    run()
