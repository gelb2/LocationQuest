# 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
"""Build the square tiles of the city grid from the raw files and steps that build the regions.

Usage: build_tiles.py <raw folder> --day <date> --output <new folder> [--all | --only 12_14,13_14] [--fetch] [--jobs 8]
The raw folder holds what collect_region.py reads: data.go.kr files named by number, buildings.json.gz and shops.json.
osm/<tile>.osm.gz is the OpenStreetMap extract of a tile; --fetch downloads the missing ones on the day given.
Without --all the tiles are those around the courses (geodata/regions.json); --all covers the whole city.
The output holds a folder per tile and index.json. Copy it to public/tiles, then record_tiles writes geodata/tiles.json."""
import argparse
from concurrent.futures import ProcessPoolExecutor
import gzip
from hashlib import file_digest, sha256
import io
import json
import math
from pathlib import Path
import sys
import time

from shapely import make_valid
from shapely.affinity import translate
from shapely.geometry import LineString, Polygon, box, shape
from shapely.ops import transform

import collect_region
import gwangjudaero
from acquire import encoded
from build_scene import compile_layers
from collect_contours import contour_lines
from collect_cover import cover, rivers
from collect_register import tenants
from collect_street import collect as street
from geometry import coordinates, parts
from projection import LocalFrame, widened
from tiles import GEODATA, GRID, SIZE, backward, center, covering, forward, river_level, square, tile_id, wgs_bounds
from vector_sources import OsmRegion

GROW = 160  # metres past a tile whose features are worked out with it, so what crosses its edge is whole
KEEP = 48  # metres of height and land cover grid kept past a tile, for the things that stand across its edge
PAINT = 32  # metres past a tile within which a neighbour's buildings, trees, bridges and lots are painted on its ground
FETCH = 40  # metres past GROW in the OpenStreetMap extract
COVER = "/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N36E126_Map.tif"
LAYERS = ("elevation", "surface", "mobility", "structures", "vegetation", "street", "edge")
# Ground that is cut at the tile's edge. Everything else belongs whole to the tile that holds its point.
CUT = {("surface", "water"), ("surface", "green"), ("surface", "riverZone"), ("mobility", "roads"), ("mobility", "bikePaths"), ("street", "roadSurfaces")}
PAINTED = {("structures", "buildings"), ("vegetation", "trees"), ("mobility", "bridges"), ("street", "parkingLots"), ("street", "crosswalks")}
WIDE, POND = 18, "pond"  # as brooks.py: wider water lies level
SHARED = ("river_zone", "bridges", "bike_paths", "street_trees", "elevation")

state = {}


def catalog():
    """The sources every tile shares with the first region, and its road widths."""
    first = json.loads((GEODATA / "gyeongan.json").read_text())
    return first


def osm_path(raw, identity):
    return raw / "osm" / f"{identity}.osm.gz"


def fetch_osm(raw, tiles):
    """Downloads the extracts that are missing, one at a time."""
    (raw / "osm").mkdir(exist_ok=True)
    for east, south in tiles:
        path = osm_path(raw, tile_id(east, south))
        if path.is_file():
            continue
        for attempt in range(4):
            try:
                address, data = collect_region.mapped(wgs_bounds(east, south, GROW + FETCH))
                break
            except OSError as error:
                print("retry", tile_id(east, south), error, file=sys.stderr)
                time.sleep(5 * (attempt + 1))
        else:
            raise SystemExit(f"Could not download {tile_id(east, south)}")
        packed = io.BytesIO()
        with gzip.GzipFile(fileobj=packed, mode="wb", mtime=0, filename="") as stream:
            stream.write(data)
        path.write_bytes(packed.getvalue())
        (raw / "osm" / f"{tile_id(east, south)}.url").write_text(address + "\n")
        time.sleep(1)


def start(raw, cover_path):
    """Each worker reads the city's buildings and shops once."""
    state["raw"], state["cover"] = raw, cover_path
    state["buildings"] = json.loads(gzip.open(raw / "buildings.json.gz").read())["features"]
    # Record numbers repeat outside the city. As in collect_region, a neighbouring city's building carries its city code and how often
    # its number came before, counted over the whole file so that every tile gives it the same id.
    seen = {}
    for item in state["buildings"]:
        points = item["geometry"]["coordinates"][0]
        item["box"] = (min(x for x, _ in points), min(y for _, y in points), max(x for x, _ in points), max(y for _, y in points))
        city = item["properties"].get("pnu", collect_region.CITY)[:5]
        if city != collect_region.CITY:
            key = f"{city}{int(item['id']):08d}"
            seen[key] = seen.get(key, -1) + 1
            item["gid"] = f"{key}{seen[key]}"
    state["shops"] = json.loads((raw / "shops.json").read_text())


def city_buildings(bbox):
    """collect_region.buildings over the buildings read once."""
    west, south, east, north = bbox
    for item in state["buildings"]:
        left, low, right, high = item["box"]
        if left < east and right > west and low < north and high > south:
            plain = {key: value for key, value in item.items() if key not in ("box", "gid")}
            yield {**plain, "id": item["gid"]} if "gid" in item else plain


def gathered(east, south):
    """collect_region.collect for the tile and GROW metres around it."""
    raw, wide = state["raw"], wgs_bounds(east, south, GROW)
    x, y = center(east, south)
    inner = transform(forward, box(*wide))
    reach = math.ceil(SIZE / 2 + GROW + 40)
    inside = [{**item, "properties": {key: value for key, value in item["properties"].items()
                                      if key != "block" and (key != "name" or item["properties"].get("use") not in collect_region.HOMES)}}
              for item in city_buildings(wide) if shape(item["geometry"]).intersects(box(*wide))]
    homes = {item["properties"].get("pnu") for item in inside if item["properties"].get("use") in collect_region.HOMES}
    homes -= {item["properties"].get("pnu") for item in inside if item["properties"].get("use") not in collect_region.HOMES}
    collect_cover = __import__("collect_cover")
    collect_cover.COVER = state["cover"]
    return {
        "gis_buildings": inside,
        "building_register": tenants(state["shops"], wide, homes),
        "street_objects": street(raw, wide),
        "contours": contour_lines(raw / "15120692.bin", wide),
        "streams": list(rivers(raw / "15120865.bin", inner.buffer(40), 7)),
        "land_cover": [cover((x, y), reach, 1)],
    }


def survey(job):
    """The level of the wide water on a tile: the median of the Copernicus surface model over it, or None."""
    import numpy as np
    import rasterio
    (east, south), raw, cache = job
    spec = tile_spec(east, south)
    frame = LocalFrame(spec)
    wide = [geom for _, geom, tags, _ in OsmRegion(osm_path(raw, tile_id(east, south)), frame).features()
            if geom.geom_type in ("Polygon", "MultiPolygon") and tags.get("natural") == "water" and tags.get("water") != POND
            and 2 * geom.area / geom.length >= WIDE]
    if not wide:
        return tile_id(east, south), None
    from shapely.ops import unary_union
    from shapely.prepared import prep
    water = prep(unary_union(wide).intersection(frame.extent))
    from shapely.geometry import Point
    with rasterio.open(cache / "copernicus.tif") as dataset:
        values = dataset.read(1, masked=True)
        pixel = ~dataset.transform
        samples = []
        for z in range(-int(SIZE / 2 + GROW), int(SIZE / 2 + GROW), 12):
            for x in range(-int(SIZE / 2 + GROW), int(SIZE / 2 + GROW), 12):
                if water.contains(Point(x, z)):
                    lon, lat = frame.geo(x, z)
                    col, row = pixel * (lon, lat)
                    value = values[int(row), int(col)]
                    if value is not np.ma.masked and np.isfinite(value):
                        samples.append(float(value))
    return tile_id(east, south), round(float(np.median(samples)), 2) if len(samples) >= 8 else None


def tile_spec(east, south):
    first = catalog()
    return {"id": tile_id(east, south), "projection": GRID["projection"], "elevationPitch": GRID["pitch"], "elevationMargin": GRID["pitch"],
            "roadWidths": first["roadWidths"], "featured": [], "tile": {"center": list(center(east, south)), "size": SIZE, "grow": GROW}}


class Shifted:
    """The frame of the first region, for the surveyed Gwangju-daero whose stations are measured in it."""
    def __init__(self, frame, dx, dz):
        self.projected, self.dx, self.dz, self.frame = frame.projected, dx, dz, frame
        self.extent = translate(frame.extent, dx, dz)

    def to_local(self, geometry, crs):
        return translate(self.frame.to_local(geometry, crs), self.dx, self.dz)


def frontage(path, frame, osm, road_buffer):
    """compile_frontage in the first region's frame, moved into the tile's. None where the tile does not hold it."""
    ids = {item[0] for item in osm}
    if gwangjudaero.ROAD not in ids or gwangjudaero.TERMINAL not in ids:
        return None
    first = catalog()
    gx, gy = forward(*first["origin"])
    dx, dz = frame.east - gx, gy - frame.north
    moved = [(sid, translate(geom, dx, dz), tags, version) for sid, geom, tags, version in osm]
    road, cut, shapes = gwangjudaero.compile_frontage(path, Shifted(frame, dx, dz), moved, road_buffer)
    return road, translate(cut, -dx, -dz), [(role, translate(geometry, -dx, -dz), fields | moved_fields(fields, -dx, -dz)) for role, geometry, fields in shapes]


def moved_fields(fields, dx, dz):
    out = {}
    for key in ("markings",):
        if key in fields:
            out[key] = [{**item, "points": [[round(x + dx, 2), round(z + dz, 2)] for x, z in item["points"]]} for item in fields[key]]
    if "divider" in fields:
        out["divider"] = [[round(x + dx, 2), round(z + dz, 2)] for x, z in fields["divider"]]
    return out


def compile_tile(job):
    (east, south), levels = job
    identity, raw = tile_id(east, south), state["raw"]
    spec = tile_spec(east, south)
    frame = LocalFrame(spec)
    first = catalog()
    found = gathered(east, south)
    level = river_level(levels)
    tmp = raw / "work" / identity
    tmp.mkdir(parents=True, exist_ok=True)
    inputs, sources = {}, {key: first["sources"][key] for key in SHARED} | {"road_edges": first["sources"]["road_edges"]}
    for key in SHARED:
        inputs[key] = state["cache"] / first["sources"][key]["file"]
    inputs["road_edges"] = GEODATA / first["sources"]["road_edges"]["archive"]
    inputs["osm"] = osm_path(raw, identity)
    sources["osm"] = {**first["sources"]["osm"], "file": inputs["osm"].name}
    for key, data in found.items():
        path = tmp / f"{key}.geojson.gz"
        with gzip.GzipFile(path, "wb", mtime=0) as stream:
            stream.write(json.dumps({"type": "FeatureCollection", "features": data}, ensure_ascii=False, separators=(",", ":")).encode())
        inputs[key] = path
        sources[key] = {**first["sources"][key], "file": path.name}
    original = gwangjudaero.compile_frontage
    import build_scene
    build_scene.compile_frontage = lambda path, frame_, osm, road_buffer: frontage(path, frame_, osm, road_buffer)
    try:
        here = (lambda x, z: level(frame.east + x, frame.north - z)) if level(frame.east, frame.north) is not None else None
        layers = compile_layers(spec, inputs, sources, frame, here)
    finally:
        build_scene.compile_frontage = original
    for path in tmp.iterdir():
        path.unlink()
    tmp.rmdir()
    return identity, cut_tile(layers, center(east, south))


def inside(point):
    half = SIZE / 2
    return -half <= point[0] < half and -half <= point[1] < half


def ring_box(item):
    points = item.get("ring") or item.get("path") or [item["point"]]
    xs, zs = [x for x, _ in points], [z for _, z in points]
    return min(xs), min(zs), max(xs), max(zs)


def clipped(item, edge):
    """An area cut to the tile. It may fall into several parts."""
    outline = make_valid(Polygon(item["ring"], item.get("holes", [])))
    if box(*outline.bounds).within(edge):
        return [item]
    from shapely.geometry.polygon import orient
    found = []
    pieces = [polygon for polygon in parts(outline.intersection(edge), "Polygon") if polygon.area >= 1]
    for index, polygon in enumerate(pieces):
        polygon = orient(polygon, sign=1.0)
        point = polygon.representative_point()
        digits = 1 if item.get("source") == "street_objects" else 2
        ring = lambda sequence: [[round(float(x), digits), round(float(z), digits)] for x, z, *_ in sequence]
        piece = {**item, "id": item["id"] if len(pieces) == 1 else f"{item['id']}~{index}", "ring": ring(polygon.exterior.coords),
                 "holes": [ring(hole.coords) for hole in polygon.interiors], "point": [round(point.x, 2), round(point.y, 2)]}
        if "centerlines" in item:
            piece["centerlines"] = lines(item["centerlines"], edge)
        if "middles" in item:
            piece["middles"] = [{**middle, "path": coordinates(line.coords)} for middle in item["middles"]
                                for line in parts(LineString(middle["path"]).intersection(edge), "LineString") if line.length > 1]
        found.append(piece)
    return found


def lines(paths, area):
    return [coordinates(line.coords) for path in paths if len(path) > 1 for line in parts(LineString(path).intersection(area), "LineString")]


def cut_tile(layers, middle):
    """Cuts the ground at the tile's edge, keeps what stands on the tile, and paints a neighbour's things near the edge.
    A building that comes in parts, such as the rows of a greenhouse, is numbered by where each part stands in the city,
    because the order of the parts changes with the tile that cuts them."""
    half = SIZE / 2
    parts_of = {}
    for item in layers["structures"]["buildings"]:
        parts_of[item["sourceId"]] = parts_of.get(item["sourceId"], 0) + 1
    for item in layers["structures"]["buildings"]:
        if parts_of[item["sourceId"]] > 1:
            item["id"] = f"{item['sourceId']}@{round(middle[0] + item['point'][0])}_{round(middle[1] - item['point'][1])}"
    edge, near = box(-half, -half, half, half), box(-half - PAINT, -half - PAINT, half + PAINT, half + PAINT)
    out = {name: {} for name in LAYERS}
    flows = None
    for label, data in layers.items():
        if label in ("elevation", "places"):
            continue
        for name, items in data.items():
            kept = []
            for item in items:
                if (label, name) in CUT:
                    if name == "water" and "flows" in item:
                        flows = {key: item[key] for key in ("flows", "weirs") if key in item}
                        item = {key: value for key, value in item.items() if key not in ("flows", "weirs")}
                    kept += clipped(item, edge)
                elif inside(item["point"]):
                    kept.append(item)
                elif (label, name) in PAINTED and box(*ring_box(item)).intersects(near):
                    out["edge"].setdefault(name, []).append(item)
            out[label][name] = kept
    if flows and out["surface"]["water"]:
        out["surface"]["water"][0] |= flows
    out["elevation"] = cropped(layers["elevation"])
    return out


def cropped(height):
    """The height and land cover grids within KEEP metres of the tile."""
    half = SIZE / 2 + KEEP
    x0, z0, pitch = *height["origin"], height["pitch"]
    first_col, first_row = math.ceil((-half - x0) / pitch), math.ceil((-half - z0) / pitch)
    cols, rows = int((half - (x0 + first_col * pitch)) // pitch) + 1, int((half - (z0 + first_row * pitch)) // pitch) + 1
    values = [height["heights"][(first_row + row) * height["cols"] + first_col + col] for row in range(rows) for col in range(cols)]
    cover = height["cover"]
    cx0, cz0, cp = *cover["origin"], cover["pitch"]
    c_col, c_row = math.ceil((-half - cx0) / cp), math.ceil((-half - cz0) / cp)
    c_cols, c_rows = int((half - (cx0 + c_col * cp)) // cp) + 1, int((half - (cz0 + c_row * cp)) // cp) + 1
    cells = "".join(cover["cells"][(c_row + row) * cover["cols"] + c_col: (c_row + row) * cover["cols"] + c_col + c_cols] for row in range(c_rows))
    return {**height, "origin": [x0 + first_col * pitch, z0 + first_row * pitch], "cols": cols, "rows": rows, "heights": values,
            "rawRangeM": [min(values), max(values)],
            "cover": {**cover, "origin": [cx0 + c_col * cp, cz0 + c_row * cp], "cols": c_cols, "rows": c_rows, "cells": cells}}


def stitch(built):
    """Every height point takes the value of the tile that holds it, so neighbours meet without a step."""
    pitch, cells = GRID["pitch"], SIZE // GRID["pitch"]
    owners = {}
    for identity, layers in built.items():
        east, south = map(int, identity.split("_"))
        owners[(east, south)] = layers["elevation"]
    def owner_of(gc, gr):
        """The tile whose square holds a point; on an edge whose holder was not built, the next tile that touches it."""
        col, row = gc // cells, gr // cells
        for candidate in ((col, row), (col - 1, row), (col, row - 1), (col - 1, row - 1)):
            if candidate in owners and candidate[0] * cells <= gc <= candidate[0] * cells + cells and candidate[1] * cells <= gr <= candidate[1] * cells + cells:
                return candidate
        return None

    for (east, south), height in owners.items():
        x0, z0 = height["origin"]
        base_col, base_row = east * cells + round((x0 + SIZE / 2) / pitch), south * cells + round((z0 + SIZE / 2) / pitch)
        values = height["heights"]
        for row in range(height["rows"]):
            for col in range(height["cols"]):
                gc, gr = base_col + col, base_row + row
                owner = owner_of(gc, gr)
                if owner is None or owner == (east, south):
                    continue
                other = owners[owner]
                ox, oz = other["origin"]
                oc, orow = gc - (owner[0] * cells + round((ox + SIZE / 2) / pitch)), gr - (owner[1] * cells + round((oz + SIZE / 2) / pitch))
                if 0 <= oc < other["cols"] and 0 <= orow < other["rows"]:
                    values[row * height["cols"] + col] = other["original"][orow * other["cols"] + oc]
    for height in owners.values():
        height.pop("original")
        height["rawRangeM"] = [min(height["heights"]), max(height["heights"])]


def course_tiles():
    found = set()
    for region in json.loads((GEODATA / "regions.json").read_text()):
        found.update(covering(transform(forward, box(*widened(region["bbox"], collect_region.REACH)))))
    return sorted(found)


def city_tiles(raw):
    """Tiles within 600 m of the city's contour lines."""
    import shapefile
    from zipfile import ZipFile
    found = set()
    with ZipFile(raw / "15120692.bin") as packed:
        stem = next(name for name in packed.namelist() if name.endswith(".shp"))[:-4]
        reader = shapefile.Reader(encoding="cp949", **{part: io.BytesIO(packed.read(f"{stem}.{part}")) for part in ("shp", "shx", "dbf")})
        for item in reader.iterShapes():
            west, south, east, north = item.bbox
            found.update(covering(box(west - 600, south - 600, east + 600, north + 600)))
    return sorted(found)


def write(output, built, levels):
    output.mkdir(parents=True)
    index = {"schemaVersion": 1, "grid": GRID, "tiles": {}}
    for identity in sorted(built, key=lambda key: tuple(map(int, key.split("_")))):
        layers = built[identity]
        folder = output / identity
        folder.mkdir()
        entry = {}
        for name in LAYERS:
            content = encoded({"schemaVersion": 1, "layer": name, "tile": identity, "data": layers[name]})
            digest = sha256(content).hexdigest()
            (folder / f"{name}-{digest[:12]}.json").write_bytes(content)
            entry[name] = [digest, len(content)]
        east, south = map(int, identity.split("_"))
        middle = [round(value, 7) for value in backward(*center(east, south))]
        index["tiles"][identity] = {"center": middle, "waterY": layers["elevation"]["waterY"], "level": levels.get(identity), "layers": entry}
    # Where each region's own frame starts, so its places and pictures line up with the tiles.
    index["regions"] = {region["id"]: [round(value, 3) for value in forward(*json.loads((GEODATA / f"{region['id']}.json").read_text())["origin"])]
                        for region in json.loads((GEODATA / "regions.json").read_text())}
    index["revision"] = sha256(encoded(index["tiles"])).hexdigest()
    (output / "index.json").write_bytes(encoded(index))
    return index


def record(raw, day, cover):
    """Writes geodata/tiles.json: the grid, the raw files and OpenStreetMap extracts the tiles in public/tiles came from, and how."""
    from record_build import READ, digest
    index = json.loads((GEODATA.parent / "public/tiles/index.json").read_text())
    path = GEODATA / "tiles.json"
    spec = json.loads(path.read_text())
    spec["build"] = {
        "collected": day, "revision": index["revision"], "tiles": len(index["tiles"]),
        "raw": {name: digest(raw / name) for name in READ},
        "cover": {"file": Path(cover).name, "sha256": digest(Path(cover))} if Path(cover).is_file() else {"file": cover},
        "osm": {identity: {"sha256": digest(osm_path(raw, identity)), "download": (raw / "osm" / f"{identity}.url").read_text().strip()}
                for identity in sorted(index["tiles"], key=lambda key: tuple(map(int, key.split("_"))))},
        "commands": [f"build_tiles.py <원자료 폴더> --day {day} --output <새 폴더> [--all] --fetch --cover <ESA WorldCover N36E126>",
                     "cp -R <새 폴더> public/tiles",
                     f"build_tiles.py <원자료 폴더> --day {day} --record --cover <ESA WorldCover N36E126>"],
    }
    path.write_text(json.dumps(spec, ensure_ascii=False, indent=1) + "\n")
    print(path, len(spec["build"]["osm"]), "extracts")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("raw", type=Path)
    parser.add_argument("--day", required=True, help="date of the OpenStreetMap extracts")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--record", action="store_true", help="write geodata/tiles.json for the tiles in public/tiles")
    parser.add_argument("--cache", type=Path, default=GEODATA.parent / ".terrain-cache")
    parser.add_argument("--cover", default=COVER, help="ESA WorldCover tile N36E126, a local copy or its address")
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--only", default="")
    parser.add_argument("--fetch", action="store_true")
    parser.add_argument("--jobs", type=int, default=6)
    args = parser.parse_args()
    if args.record:
        return record(args.raw, args.day, args.cover)
    if not args.output or args.output.exists():
        raise SystemExit(f"Choose a new output folder: {args.output}")
    tiles = city_tiles(args.raw) if args.all else course_tiles()
    if args.only:
        wanted = set(args.only.split(","))
        tiles = [tile for tile in tiles if tile_id(*tile) in wanted]
    print(len(tiles), "tiles", file=sys.stderr)
    if args.fetch:
        fetch_osm(args.raw, tiles)
    missing = [tile_id(*tile) for tile in tiles if not osm_path(args.raw, tile_id(*tile)).is_file()]
    if missing:
        raise SystemExit(f"No OpenStreetMap extract for {missing[:5]}…: use --fetch")
    began = time.time()
    with ProcessPoolExecutor(args.jobs) as pool:
        levels = dict(pool.map(survey, [(tile, args.raw, args.cache) for tile in tiles]))
    print("levels", sum(value is not None for value in levels.values()), "of", len(levels), round(time.time() - began), "s", file=sys.stderr)
    built = {}
    state["cache"] = args.cache
    with ProcessPoolExecutor(args.jobs, initializer=start_with_cache, initargs=(args.raw, args.cover, args.cache)) as pool:
        for identity, layers in pool.map(compile_tile, [(tile, levels) for tile in tiles]):
            layers["elevation"]["original"] = list(layers["elevation"]["heights"])
            built[identity] = layers
            print(identity, round(time.time() - began), "s", file=sys.stderr)
    stitch(built)
    index = write(args.output, built, levels)
    print(json.dumps({"tiles": len(index["tiles"]), "revision": index["revision"]}))


def start_with_cache(raw, cover_path, cache):
    start(raw, cover_path)
    state["cache"] = cache


if __name__ == "__main__":
    main()
