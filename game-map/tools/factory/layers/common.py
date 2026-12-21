"""Shared bits of the Seoul layer factory: where the files are, the tile grid, reading and writing the raw feature files."""
import gzip
import io
import json
import math
import os
from pathlib import Path
import zipfile

import shapefile
from pyproj import Transformer
from shapely import from_wkt, to_wkt
from shapely.geometry import box
from shapely.ops import transform, unary_union

HERE = Path(__file__).resolve()
PROJECT = HERE.parents[3]  # game-map
CACHE = Path(os.environ.get("LQ_TERRAIN_CACHE", os.path.expanduser("~/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache")))
SEOUL = CACHE / "seoul"
OUT = SEOUL / "factory" / "layers"
RAW = Path(os.environ["LQ_RAW"]) if os.environ.get("LQ_RAW") else OUT / "raw"
# The tiles to patch: a folder with index.json and a folder per tile (LQ_BASE_TILES), and which of them (LQ_TILES: ids, or c0,r0,c1,r1 as a block).
BASE_TILES = Path(os.environ["LQ_BASE_TILES"]) if os.environ.get("LQ_BASE_TILES") else PROJECT / "public" / "cities" / "seoul" / "tiles"
GRID = {"west": 210240, "north": 551040, "size": 960}
SIZE, WEST, NORTH = GRID["size"], GRID["west"], GRID["north"]

TRANSFORMERS = {}


def converter(source, target="EPSG:5186"):
    key = (str(source), str(target))
    if key not in TRANSFORMERS:
        TRANSFORMERS[key] = Transformer.from_crs(source, target, always_xy=True)
    return TRANSFORMERS[key]


def to_grid(geometry, crs):
    """A geometry in `crs` as EPSG:5186 metres."""
    if crs == "EPSG:5186":
        return geometry
    tr = converter(crs)
    return transform(lambda x, y, z=None: tr.transform(x, y), geometry)


def block_ids(spec):
    c0, r0, c1, r1 = (int(v) for v in spec.split(":"))
    return [f"{c}_{r}" for c in range(c0, c1 + 1) for r in range(r0, r1 + 1)]


def tile_ids():
    asked = os.environ.get("LQ_TILES")
    if asked:
        return sorted(block_ids(asked) if ":" in asked else asked.split(","))
    return sorted(json.loads((BASE_TILES / "index.json").read_text())["tiles"])


def tile_center(identity):
    east, south = (int(v) for v in identity.split("_"))
    return WEST + SIZE * east + SIZE / 2, NORTH - SIZE * south - SIZE / 2


def tile_box(identity, grow=0):
    x, y = tile_center(identity)
    half = SIZE / 2 + grow
    return box(x - half, y - half, x + half, y + half)


def region(grow=200):
    """Every built tile, widened by `grow` metres, as one shape in EPSG:5186."""
    return unary_union([tile_box(t, grow) for t in tile_ids()])


def to_local(geometry, identity):
    """EPSG:5186 metres to the tile's frame: x east, z south, from the tile's middle."""
    cx, cy = tile_center(identity)
    return transform(lambda x, y, z=None: (x - cx, cy - y), geometry)


def from_local(geometry, identity):
    cx, cy = tile_center(identity)
    return transform(lambda x, z, _=None: (x + cx, cy - z), geometry)


def count_shapes(archive, member=None, inner=None):
    """Rows (records) of the shapefile in a zip, without reading the shapes."""
    with zipfile.ZipFile(archive) as outer:
        packed, names = outer, outer.namelist()
        if inner or not any(n.lower().endswith(".shp") for n in names):
            packed = zipfile.ZipFile(io.BytesIO(outer.read(next(n for n in names if n.lower().endswith(".zip") and (inner is None or inner in n)))))
        shp = next(n for n in packed.namelist() if n.lower().endswith(".shp") and (member is None or member in n))
        stem = shp[:-4]
        dbf = next(n for n in packed.namelist() if n.startswith(stem + ".") and n.lower().endswith(".dbf"))
        return shapefile.Reader(dbf=io.BytesIO(packed.read(dbf)), encoding="cp949", encodingErrors="replace").numRecords


def shape_crs(archive, member=None, inner=None):
    """The coordinate system a zipped shapefile's .prj names."""
    from pyproj import CRS
    with zipfile.ZipFile(archive) as outer:
        packed, names = outer, outer.namelist()
        if inner or not any(n.lower().endswith(".shp") for n in names):
            packed = zipfile.ZipFile(io.BytesIO(outer.read(next(n for n in names if n.lower().endswith(".zip") and (inner is None or inner in n)))))
        shp = next(n for n in packed.namelist() if n.lower().endswith(".shp") and (member is None or member in n))
        prj = next((n for n in packed.namelist() if n.startswith(shp[:-4] + ".") and n.lower().endswith(".prj")), None)
        return CRS.from_wkt(packed.read(prj).decode("utf-8", "replace")) if prj else "EPSG:5186"


def outline_of(row):
    """The geometry of a shapefile row; empty when its ring is broken (a source holds rings of one point, which the reader cannot turn into a polygon)."""
    from shapely.geometry import Polygon, shape
    try:
        return shape(row.__geo_interface__)
    except (IndexError, ValueError):
        return Polygon()


def read_shapes(archive, crs, area, member=None, encoding="cp949", inner=None):
    """(row number, geometry in EPSG:5186, record) of the shapefile in a zip whose shapes meet `area` (EPSG:5186)."""
    from shapely import prepare
    if crs is None:
        crs = shape_crs(archive, member, inner)
    back = converter("EPSG:5186", crs)
    west, south, east, north = area.bounds
    xs, ys = back.transform([west, east, east, west], [south, south, north, north])
    window = (min(xs), min(ys), max(xs), max(ys))
    prepare(area)
    with zipfile.ZipFile(archive) as outer:
        packed = outer
        names = outer.namelist()
        if inner or not any(n.lower().endswith(".shp") for n in names):
            wanted = inner or member
            packed = zipfile.ZipFile(io.BytesIO(outer.read(next(n for n in names if n.lower().endswith(".zip") and (wanted is None or wanted in n)))))
        shp = next(n for n in packed.namelist() if n.lower().endswith(".shp") and (member is None or member in n))
        stem = shp[:-4]
        # One archive names its table A055_P.dbf.dbf.
        part = lambda ext: io.BytesIO(packed.read(next(n for n in packed.namelist() if n.startswith(stem + ".") and n.lower().endswith("." + ext))))
        reader = shapefile.Reader(shp=part("shp"), shx=part("shx"), dbf=part("dbf"), encoding=encoding, encodingErrors="replace")
        for row in reader.iterShapeRecords(bbox=window):
            if row.shape.shapeType == shapefile.NULL:
                continue
            geometry = to_grid(outline_of(row.shape), crs)
            if geometry.is_empty or not geometry.intersects(area):
                continue
            yield row.record.oid, geometry, row.record.as_dict()


def write_raw(name, items):
    """items: (id, geometry in EPSG:5186, properties). A line each: {"id", "p", "g": WKT at 5 cm}."""
    RAW.mkdir(parents=True, exist_ok=True)
    count = 0
    with gzip.open(RAW / f"{name}.ndjson.gz", "wt", encoding="utf-8") as stream:
        for identity, geometry, props in items:
            if geometry.is_empty:
                continue
            stream.write(json.dumps({"id": str(identity), "p": props, "g": to_wkt(geometry, rounding_precision=2, trim=True)}, ensure_ascii=False, separators=(",", ":")) + "\n")
            count += 1
    return count


def read_raw(name):
    path = RAW / f"{name}.ndjson.gz"
    with gzip.open(path, "rt", encoding="utf-8") as stream:
        for line in stream:
            item = json.loads(line)
            yield item["id"], from_wkt(item["g"]), item["p"]


_indexes = {}


def layer_file(folder, identity, name):
    """The file of a tile's layer that the folder's index.json names (a folder rebuilt in place keeps older files beside it)."""
    folder = Path(folder)
    if folder not in _indexes:
        path = folder / "index.json"
        _indexes[folder] = json.loads(path.read_text())["tiles"] if path.is_file() else {}
    entry = _indexes[folder].get(identity)
    stem = f"{name}-{entry['layers'][name][0][:12]}" if entry else None
    for ext in (".json.gz", ".json"):
        if stem and (folder / identity / (stem + ext)).is_file():
            return folder / identity / (stem + ext)
    found = sorted((folder / identity).glob(f"{name}-*.json*"))
    return next((p for p in found if p.name.endswith((".json", ".json.gz"))), None)


def read_layer(folder, identity, name):
    path = layer_file(folder, identity, name)
    if path is None:
        raise FileNotFoundError(f"입력 조각 {identity}에 {name} 층이 없다 ({folder})")
    with (gzip.open(path, "rt", encoding="utf-8") if path.name.endswith(".gz") else open(path, encoding="utf-8")) as stream:
        return json.load(stream)["data"]
