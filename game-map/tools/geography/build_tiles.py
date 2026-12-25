# 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
"""Build the square tiles of a city's grid from the raw files and steps that build the regions.

Usage: [LQ_CITY=seoul] build_tiles.py <raw folder> --day <date> --output <new folder> [--all | --only 12_14,-12_0] [--fetch] [--jobs 8]
LQ_CITY names the city in geodata/cities.json (gwangju without it): its grid, codes, region list and where its files go.
The raw folder holds what collect_region.py reads: data.go.kr files named by number, buildings.ndjson.gz and shops.ndjson
(a feature or a shop a line; ndjson.py turns the older buildings.json.gz and shops.json into them).
osm/<tile>.osm.gz is the OpenStreetMap extract of a tile; --fetch downloads the missing ones on the day given,
osm_tiles.py cuts them from a country extract instead.
Without --all the tiles are those around the courses (the city's region list); --all every tile that touches the city boundary,
which city-boundary.osm in the raw folder holds (the city's OpenStreetMap relation with its ways and nodes).
The output holds a folder per tile, index.json and areas.json. Copy it to the city's tiles folder, then --record writes its build record.
--areas writes areas.json again for the tiles already in the city's tiles folder."""
import argparse
from concurrent.futures import ProcessPoolExecutor
import gc
import gzip
from hashlib import file_digest, sha256
import io
import json
import math
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import time

from shapely import make_valid
from shapely.affinity import translate
from shapely.geometry import LineString, Polygon, box, shape
from shapely.ops import transform

import collect_region
import gwangjudaero
import ndjson
from acquire import encoded
from build_scene import compile_layers
from collect_contours import contour_lines, contour_lines_in
from collect_cover import cover, rivers
from collect_register import tenants
from collect_street import collect as street
from forest_types import forest_grid
from geometry import coordinates, parts
from city import CITY, PROJECT, PUBLIC, RECORD, REGION_FOLDER, own_building, regions as city_regions
from projection import LocalFrame, widened
from tiles import GEODATA, GRID, NORTH, SIZE, WEST, backward, center, covering, forward, river_level, square, tile_id, wgs_bounds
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
    """The sources every tile of the city shares, and its road widths: Gwangju's first region, or the city's own list."""
    return json.loads((PROJECT / CITY["catalog"]).read_text())


def has(name):
    """Whether the city has a dataset of the kind (street, contours, streams) in geodata/cities.json."""
    return bool(CITY.get("datasets", {}).get(name))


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
        # The address and the day it was asked for, so the record says which snapshot each tile holds.
        (raw / "osm" / f"{tile_id(east, south)}.url").write_text(address + "\n" + time.strftime("%Y-%m-%d") + "\n")
        time.sleep(1)


def raw_input(raw, name):
    """buildings or shops in the raw folder: the NDJSON file, else the older whole-file JSON, else nothing (a city whose
    buildings have not come yet is built from OpenStreetMap's)."""
    try:
        return collect_region.raw_input(raw, name)
    except StopIteration:
        return None


class Spill:
    """Lines for each tile's file, written out a batch at a time, so splitting holds a few lines per tile rather than the city."""
    BATCH = 256

    def __init__(self, work, tiles, name):
        self.paths = {tile: work / tile_id(*tile) / name for tile in tiles}
        self.waiting = {tile: [] for tile in tiles}
        for path in self.paths.values():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text("")

    def add(self, tile, item):
        self.waiting[tile].append(ndjson.line(item))
        if len(self.waiting[tile]) >= self.BATCH:
            self.flush(tile)

    def flush(self, tile):
        with self.paths[tile].open("a", encoding="utf-8") as stream:
            stream.writelines(self.waiting[tile])
        self.waiting[tile] = []

    def close(self):
        for tile in self.waiting:
            self.flush(tile)


def split_inputs(raw, tiles, work):
    """Writes, for every tile, the city's buildings and shops that reach within GROW metres of it, so a worker reads only those.
    The inputs are read a line at a time and each tile's file is appended to as it goes.
    Runs in a process of its own, which gives its memory back when it ends."""
    bounds = {tile: wgs_bounds(*tile, GROW) for tile in tiles}
    wanted = set(tiles)
    near = lambda lon, lat: [(col + dc, row + dr) for col, row in [(math.floor((forward(lon, lat)[0] - WEST) / SIZE), math.floor((NORTH - forward(lon, lat)[1]) / SIZE))]
                             for dc in (-1, 0, 1) for dr in (-1, 0, 1) if (col + dc, row + dr) in wanted]
    held, counted = Spill(work, tiles, "buildings.ndjson"), [0, 0]
    # Record numbers repeat from one 시군구 to the next. As in collect_region, a building of another 시군구 than the city's own carries its
    # 시군구 code and how often its number came before, counted over the whole file so that every tile gives it the same id.
    # A city without a code of its own (Seoul, whose 25 districts each start again) gives every building its code.
    seen = {}
    # Buildings the facts step found pulled down (EDITOR-PLAN.md 21.7) are left out: the run writes their keys into the raw folder.
    removed_file = Path(raw) / "removed-buildings.json"
    removed = set(json.loads(removed_file.read_text())["keys"]) if removed_file.is_file() else set()
    source = raw_input(raw, "buildings")
    for item in ndjson.read(source) if source else ():
        counted[0] += 1
        city = item["properties"].get("pnu", CITY["homeSigungu"] or "")[:5]
        if item["properties"].get("source") == "ngii":
            pass  # the digital map's id is already the whole key
        elif not own_building(city):
            key = f"{city}{int(item['id']):08d}"
            seen[key] = seen.get(key, -1) + 1
            item = {**item, "id": f"{key}{seen[key]}"}
            if f"gis_buildings/{item['id']}" in removed:
                continue
        points = item["geometry"]["coordinates"][0]
        left, low, right, high = min(x for x, _ in points), min(y for _, y in points), max(x for x, _ in points), max(y for _, y in points)
        for tile in near((left + right) / 2, (low + high) / 2):
            west, south, east, north = bounds[tile]
            if left < east and right > west and low < north and high > south:
                held.add(tile, item)
    held.close()
    held, source = Spill(work, tiles, "shops.ndjson"), raw_input(raw, "shops")
    for shop in ndjson.read(source) if source else ():
        counted[1] += 1
        if shop["경도"] and shop["위도"]:
            lon, lat = float(shop["경도"]), float(shop["위도"])
            for tile in near(lon, lat):
                west, south, east, north = bounds[tile]
                if west < lon < east and south < lat < north:
                    held.add(tile, shop)
    held.close()
    return tuple(counted)


def start(raw, cover_path, cache, work):
    state.update(raw=raw, cover=cover_path, cache=cache, work=work)


def city_buildings(identity, bbox):
    """collect_region.buildings over the buildings split out for the tile."""
    west, south, east, north = bbox
    for item in ndjson.read(state["work"] / identity / "buildings.ndjson"):
        points = item["geometry"]["coordinates"][0]
        if min(x for x, _ in points) < east and max(x for x, _ in points) > west and min(y for _, y in points) < north and max(y for _, y in points) > south:
            yield item


def gathered(east, south):
    """collect_region.collect for the tile and GROW metres around it."""
    raw, wide = state["raw"], wgs_bounds(east, south, GROW)
    x, y = center(east, south)
    inner = transform(forward, box(*wide))
    reach = math.ceil(SIZE / 2 + GROW + 40)
    inside = [{**item, "properties": {key: value for key, value in item["properties"].items()
                                      if key != "block" and (key != "name" or item["properties"].get("use") not in collect_region.HOMES)}}
              for item in city_buildings(tile_id(east, south), wide) if shape(item["geometry"]).intersects(box(*wide))]
    homes = {item["properties"].get("pnu") for item in inside if item["properties"].get("use") in collect_region.HOMES}
    homes -= {item["properties"].get("pnu") for item in inside if item["properties"].get("use") not in collect_region.HOMES}
    collect_cover = __import__("collect_cover")
    collect_cover.COVER = state["cover"]
    found = {
        "gis_buildings": inside,
        "building_register": tenants(ndjson.read(state["work"] / tile_id(east, south) / "shops.ndjson"), wide, homes),
        "street_objects": street_objects(raw, wide),
    }
    if has("contours"):
        name = CITY["datasets"]["contours"]
        found["contours"] = list(contour_lines_in(raw / name, wide)) if ".ndjson" in name else contour_lines(raw / name, wide)
    if has("streams"):
        name = CITY["datasets"]["streams"]
        found["streams"] = list(features_in(raw / name, wide)) if ".ndjson" in name else list(rivers(raw / name, inner.buffer(40), 7))
    # A city's own street trees and bridge decks, where it lists them as line files (Seoul's).
    if has("trees"):
        found["street_tree_points"] = list(features_in(raw / CITY["datasets"]["trees"], wide))
    if has("bridges"):
        found["bridge_outlines"] = list(features_in(raw / CITY["datasets"]["bridges"], wide))
    found["land_cover"] = [cover((x, y), reach, 1)]
    return found


def street_objects(raw, bbox):
    """Gwangju's street datasets (collect_street), or a city's street file cut by collect_city.py, or none: then the streets are
    OpenStreetMap's alone."""
    name = CITY.get("datasets", {}).get("street")
    if name is True:
        return street(raw, bbox)
    if not name:
        return []
    return list(features_in(raw / name, bbox))


def features_in(path, bbox):
    """The features of a city's line file whose points meet a WGS84 box."""
    west, south, east, north = bbox
    for item in ndjson.read(path):
        geometry = item["geometry"]
        if geometry["type"] == "Point":
            x, y = geometry["coordinates"]
            if west < x < east and south < y < north:
                yield item
            continue
        flat = lambda value: [value] if isinstance(value[0], (int, float)) else [point for part in value for point in flat(part)]
        points = flat(geometry["coordinates"])
        if min(x for x, _ in points) < east and max(x for x, _ in points) > west and min(y for _, y in points) < north and max(y for _, y in points) > south:
            yield item


def dsm_for(cache, east, south):
    """The Copernicus tile that holds a tile's middle. A city may lie across two (Seoul across E126 and E127)."""
    import rasterio
    names = [CITY["dsm"]] if isinstance(CITY["dsm"], str) else CITY["dsm"]
    lon, lat = backward(*center(east, south))
    for name in names:
        with rasterio.open(cache / name) as dataset:
            left, bottom, right, top = dataset.bounds
        if left <= lon < right and bottom <= lat < top:
            return cache / name
    return cache / names[0]


def survey(job):
    """The level of the wide water on a tile: the median of the Copernicus surface model over it, or None."""
    import numpy as np
    import rasterio
    (east, south), raw, cache = job
    spec = tile_spec(east, south)
    frame = LocalFrame(spec)
    wide = [geom for _, geom, tags, _ in OsmRegion(osm_path(raw, tile_id(east, south)), frame, CITY.get("patchedWater")).features()
            if geom.geom_type in ("Polygon", "MultiPolygon") and tags.get("natural") == "water" and tags.get("water") != POND
            and 2 * geom.area / geom.length >= WIDE]
    if not wide:
        return tile_id(east, south), None
    from shapely.ops import unary_union
    from shapely.prepared import prep
    water = prep(unary_union(wide).intersection(frame.extent))
    from shapely.geometry import Point
    from rasterio.windows import from_bounds
    with rasterio.open(dsm_for(cache, east, south)) as dataset:
        # Only the cells around the tile, not the whole degree of the surface model.
        window = from_bounds(*wgs_bounds(east, south, GROW + 100), dataset.transform).round_offsets().round_lengths()
        values = dataset.read(1, masked=True, window=window)
        pixel = ~dataset.window_transform(window)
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
            "roadWidths": first["roadWidths"], "featured": [], **{key: CITY[key] for key in ("skipTunnels", "pavedSquares", "patchedWater") if CITY.get(key)}, "tile": {"center": list(center(east, south)), "size": SIZE, "grow": GROW}}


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
    """Builds a tile, writes all its layers but the height grid, and returns the height grid for stitching and the layers' hashes."""
    (east, south), levels, output = job
    identity, raw = tile_id(east, south), state["raw"]
    spec = tile_spec(east, south)
    frame = LocalFrame(spec)
    first = catalog()
    found = gathered(east, south)
    level = river_level(levels)
    tmp = raw / "work" / identity
    tmp.mkdir(parents=True, exist_ok=True)
    shared = [key for key in SHARED if "file" in first["sources"].get(key, {})]
    inputs, sources = {}, {key: first["sources"][key] for key in shared}
    # Records a city lists without a file of its own (Seoul's street trees and bridges come through its line files) are still named.
    sources |= {key: first["sources"][key] for key in SHARED if key in first["sources"] and key not in shared}
    for key in shared:
        inputs[key] = state["cache"] / first["sources"][key]["file"]
    if "road_edges" in first["sources"]:
        sources["road_edges"] = first["sources"]["road_edges"]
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
        # Where no built tile holds wide water (the first tiles of a city on a hill) the level is None everywhere, and the tile still
        # lies above sea level as every tile does.
        here = lambda x, z: level(frame.east + x, frame.north - z)
        layers = compile_layers(spec, inputs, sources, frame, here)
    finally:
        build_scene.compile_frontage = original
    for path in tmp.iterdir():
        path.unlink()
    tmp.rmdir()
    layers = cut_tile(layers, center(east, south))
    # The kind of wood under each cell of the land cover grid, where the city names its sources.
    forest = forest_grid(state["cache"], frame.east, frame.north, layers["elevation"]["cover"])
    if forest:
        layers["vegetation"]["forest"] = forest
    entry = write_layers(output, identity, {name: layers[name] for name in LAYERS if name != "elevation"})
    height = layers["elevation"]
    # Kept beside the layers until the build ends, so a build that was stopped can go on with --resume.
    (output / identity / "height.json").write_bytes(encoded({"height": height, "entry": entry}))
    del layers
    # What a tile leaves behind is freed before the next one, so a worker does not grow from tile to tile.
    gc.collect()
    return identity, height, entry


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
            if (label, name) == ("street", "footbridges"):
                # The street layer already gives each whole footbridge to the tile with its midpoint.
                out[label][name] = items
                continue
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


def stitch(heights):
    """Every height point takes the value of the tile that holds it, so neighbours meet without a step."""
    pitch, cells = GRID["pitch"], SIZE // GRID["pitch"]
    owners = {}
    for identity, height in heights.items():
        east, south = map(int, identity.split("_"))
        owners[(east, south)] = height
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
    for region in city_regions():
        found.update(covering(transform(forward, box(*widened(region["bbox"], collect_region.REACH)))))
    return sorted(found)


CITY_RELATION = CITY["boundary"]["osmRelation"]  # 광주시 (admin_level 6) 2409170, 서울특별시 2297418 in OpenStreetMap


def city_outline(raw):
    """The city boundary in EPSG:5186: the city's OpenStreetMap relation as fetched with its ways and nodes, in city-boundary.osm."""
    import xml.etree.ElementTree as ET
    from shapely.ops import polygonize, unary_union
    root = ET.parse(raw / "city-boundary.osm").getroot()
    nodes = {node.get("id"): (float(node.get("lon")), float(node.get("lat"))) for node in root.findall("node")}
    ways = {way.get("id"): way for way in root.findall("way")}
    relation = next(item for item in root.findall("relation") if item.get("id") == CITY_RELATION)
    lines = [LineString([nodes[node.get("ref")] for node in ways[member.get("ref")].findall("nd")])
             for member in relation.findall("member") if member.get("type") == "way" and member.get("role") in ("outer", "")]
    return transform(forward, unary_union(list(polygonize(unary_union(lines)))))


def city_tiles(raw):
    """Tiles that touch the city boundary."""
    return sorted(covering(city_outline(raw)))


def write_areas(raw, folder):
    """Writes areas.json beside index.json: the name of the neighbourhood under each part of every tile.
    The boundary file it read goes into the raw files of geodata/tiles.json."""
    from record_build import digest
    from tile_areas import ADMIN, city_dongs, tile_areas
    index = json.loads((folder / "index.json").read_text())
    areas = tile_areas(index, city_dongs(raw))
    (folder / "areas.json").write_bytes(encoded(areas))
    path = RECORD
    spec = json.loads(path.read_text()) if path.is_file() else {}
    if "build" in spec:
        spec["build"]["raw"][ADMIN] = digest(raw / ADMIN)
        path.write_text(json.dumps(spec, ensure_ascii=False, indent=1) + "\n")
    print("areas", len(areas["names"]) - 1, "names", file=sys.stderr)


def write_layers(output, identity, layers):
    """Writes layers of a tile under their hashes and returns each one's hash and size."""
    folder = output / identity
    folder.mkdir(parents=True, exist_ok=True)
    entry = {}
    for name, data in layers.items():
        content = encoded({"schemaVersion": 1, "layer": name, "tile": identity, "data": data})
        digest = sha256(content).hexdigest()
        (folder / f"{name}-{digest[:12]}.json").write_bytes(content)
        entry[name] = [digest, len(content)]
    return entry


def write(output, heights, entries, levels):
    index = {"schemaVersion": 1, "grid": GRID, "tiles": {}}
    for identity in sorted(heights, key=lambda key: tuple(map(int, key.split("_")))):
        entry = entries[identity] | write_layers(output, identity, {"elevation": heights[identity]})
        east, south = map(int, identity.split("_"))
        middle = [round(value, 7) for value in backward(*center(east, south))]
        index["tiles"][identity] = {"center": middle, "waterY": heights[identity]["waterY"], "level": levels.get(identity),
                                    "layers": {name: entry[name] for name in LAYERS}}
    # Where each region's own frame starts, so its places and pictures line up with the tiles.
    index["regions"] = {region["id"]: [round(value, 3) for value in forward(*json.loads((REGION_FOLDER / f"{region['id']}.json").read_text())["origin"])]
                        for region in city_regions() if (REGION_FOLDER / f"{region['id']}.json").is_file()}
    index["revision"] = sha256(encoded(index["tiles"])).hexdigest()
    (output / "index.json").write_bytes(encoded(index))
    return index


def record(raw, day, cover):
    """Writes the city's build record (geodata/tiles.json for Gwangju): the grid, the raw files and OpenStreetMap extracts the tiles
    in its tiles folder came from, and how."""
    from record_build import READ, digest
    from tile_areas import ADMIN
    index = json.loads((PUBLIC / "tiles/index.json").read_text())
    path = RECORD
    spec = json.loads(path.read_text()) if path.is_file() else {"grid": GRID}
    spec["build"] = {
        "collected": day, "revision": index["revision"], "tiles": len(index["tiles"]),
        "raw": {name: digest(raw / name) for name in (*READ, *(value for value in CITY.get("datasets", {}).values() if isinstance(value, str))) if (raw / name).is_file()}
               | {name: digest(raw / name) for name in ("city-boundary.osm", ADMIN) if (raw / name).is_file()},
        "cover": {"file": Path(cover).name, "sha256": digest(Path(cover))} if Path(cover).is_file() else {"file": cover},
        "osm": {identity: dict(zip(("download", "fetched"), (raw / "osm" / f"{identity}.url").read_text().split())) | {"sha256": digest(osm_path(raw, identity))}
                for identity in sorted(index["tiles"], key=lambda key: tuple(map(int, key.split("_"))))},
        "commands": [f"build_tiles.py <원자료 폴더> --day {day} --output <새 폴더> [--all] --fetch --cover <ESA WorldCover N36E126>",
                     "cp -R <새 폴더> public/tiles",
                     f"build_tiles.py <원자료 폴더> --day {day} --record --cover <ESA WorldCover N36E126>",
                     f"build_tiles.py <원자료 폴더> --day {day} --areas"],
    }
    path.write_text(json.dumps(spec, ensure_ascii=False, indent=1) + "\n")
    print(path, len(spec["build"]["osm"]), "extracts")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("raw", type=Path)
    parser.add_argument("--day", required=True, help="date of the OpenStreetMap extracts")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--record", action="store_true", help="write geodata/tiles.json for the tiles in public/tiles")
    parser.add_argument("--areas", action="store_true", help="write public/tiles/areas.json for the tiles in public/tiles")
    parser.add_argument("--cache", type=Path, default=GEODATA.parent / ".terrain-cache")
    parser.add_argument("--cover", default=COVER, help="ESA WorldCover tile N36E126, a local copy or its address")
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--only", default="")
    parser.add_argument("--fetch", action="store_true")
    parser.add_argument("--jobs", type=int, default=2, help="workers; each needs up to about 2 GB")
    parser.add_argument("--recycle", type=int, default=8, help="tiles a worker builds before a new one takes its place")
    parser.add_argument("--limit", type=int, default=3000, help="megabytes a worker may reach before the build stops")
    parser.add_argument("--resume", action="store_true", help="go on with a stopped build in the same output folder")
    args = parser.parse_args()
    if args.record:
        return record(args.raw, args.day, args.cover)
    if args.areas:
        return write_areas(args.raw, PUBLIC / "tiles")
    if not args.output or (args.output.exists() and not args.resume):
        raise SystemExit(f"Choose a new output folder, or go on with --resume: {args.output}")
    # The whole city, and the courses whose surroundings reach past its boundary.
    # --only names the tiles itself, so a city can be built a part at a time without its boundary file.
    if args.only:
        tiles = sorted(tuple(map(int, identity.split("_"))) for identity in args.only.split(","))
    else:
        tiles = sorted(set(city_tiles(args.raw)) | set(course_tiles())) if args.all else course_tiles()
    print(len(tiles), "tiles", file=sys.stderr)
    if args.fetch:
        fetch_osm(args.raw, tiles)
    missing = [tile_id(*tile) for tile in tiles if not osm_path(args.raw, tile_id(*tile)).is_file()]
    if missing:
        raise SystemExit(f"No OpenStreetMap extract for {missing[:5]}…: use --fetch")
    began = time.time()
    guard = Guard(args.limit)
    with ProcessPoolExecutor(args.jobs, max_tasks_per_child=args.recycle) as pool:
        levels = dict(guard.run(pool, survey, [(tile, args.raw, args.cache) for tile in tiles]))
    print("levels", sum(value is not None for value in levels.values()), "of", len(levels), round(time.time() - began), "s", file=sys.stderr)
    work = args.output.with_name(args.output.name + "-inputs")
    # The buildings and shops of the city are read once, in a process that ends, and split by tile.
    with ProcessPoolExecutor(1, max_tasks_per_child=1) as pool:
        counted = next(guard.run(pool, split_inputs, [(args.raw, tiles, work)], star=True))
    print("split", counted, round(time.time() - began), "s", file=sys.stderr)
    args.output.mkdir(parents=True, exist_ok=True)
    heights, entries = {}, {}
    for tile in tiles:
        kept = args.output / tile_id(*tile) / "height.json"
        if kept.is_file():
            found = json.loads(kept.read_text())
            heights[tile_id(*tile)], entries[tile_id(*tile)] = found["height"], found["entry"]
    if heights:
        print("going on after", len(heights), "tiles", file=sys.stderr)
    todo = [tile for tile in tiles if tile_id(*tile) not in heights]
    with ProcessPoolExecutor(args.jobs, max_tasks_per_child=args.recycle, initializer=start, initargs=(args.raw, args.cover, args.cache, work)) as pool:
        for identity, height, entry in guard.run(pool, compile_tile, [(tile, levels, args.output) for tile in todo]):
            height["original"] = list(height["heights"])
            heights[identity], entries[identity] = height, entry
            print(identity, round(time.time() - began), "s", file=sys.stderr)
    for height in heights.values():
        height.setdefault("original", list(height["heights"]))
    stitch(heights)
    index = write(args.output, heights, entries, levels)
    write_areas(args.raw, args.output)
    shutil.rmtree(work)
    for kept in args.output.glob("*/height.json"):
        kept.unlink()
    print(json.dumps({"tiles": len(index["tiles"]), "revision": index["revision"], "workerPeakMB": guard.peak, "swapGrowthMB": round(guard.swap_growth), "pausedSeconds": guard.paused}))


def swap_used():
    """Megabytes of swap in use, from sysctl."""
    text = subprocess.run(["sysctl", "-n", "vm.swapusage"], capture_output=True, text=True).stdout
    return float(text.split("used = ")[1].split("M")[0])


def free_share():
    """The system-wide share of free memory that memory_pressure reports, in percent."""
    text = subprocess.run(["memory_pressure", "-Q"], capture_output=True, text=True).stdout
    return int(text.rsplit(":", 1)[1].strip().rstrip("%"))


def footprint(pid):
    """A process's physical footprint in megabytes, compressed and swapped memory included."""
    text = subprocess.run(["footprint", "-p", str(pid)], capture_output=True, text=True).stdout
    for line in text.splitlines():
        if "phys_footprint:" in line:
            value, unit = line.split("phys_footprint:")[1].split()[:2]
            return float(value) * {"KB": 1 / 1024, "MB": 1, "GB": 1024}.get(unit, 1)
    return 0


class Guard:
    """Keeps the build from taking the Mac's memory: a task is handed out only while swap has not grown by more than SWAP_STEP
    over the last minute and memory_pressure reports enough free memory, and the build stops if any worker passes `limit` megabytes.
    Swap the system gave out stays given out after the pressure is gone, so the growth is counted from a minute before."""
    SWAP_STEP, FREE_LEAST, WAIT, WINDOW = 1024, 20, 5, 60

    def __init__(self, limit):
        self.limit, self.peak, self.start, self.swap_growth, self.paused = limit, 0, swap_used(), 0, 0
        self.samples = [(time.time(), self.start)]

    def watch(self, pool):
        for pid in list(getattr(pool, "_processes", {}) or {}):
            size = footprint(pid)
            self.peak = max(self.peak, round(size))
            if size > self.limit:
                for each in list(pool._processes):
                    os.kill(each, signal.SIGTERM)
                raise SystemExit(f"Stopped: worker {pid} reached {round(size)} MB, over {self.limit} MB")
        self.sample()

    def sample(self):
        """Swap in use now, kept with the readings of the last WINDOW seconds."""
        now, used = time.time(), swap_used()
        self.samples = [(at, value) for at, value in self.samples if now - at <= self.WINDOW] + [(now, used)]
        self.swap_growth = max(self.swap_growth, used - self.start)
        return used

    def busy(self):
        """Why no task may be handed out now, or None."""
        # LQ_PAUSE_WHILE=<file>=<text> also waits while that file holds that text, such as the team's deploy lock naming this role.
        pause = os.environ.get("LQ_PAUSE_WHILE", "")
        if pause:
            path, _, text = pause.partition("=")
            if Path(path).is_file() and Path(path).read_text().strip() == text:
                return f"{path} holds {text}"
        used = self.sample()
        grown = used - min(value for _, value in self.samples)
        if grown >= self.SWAP_STEP:
            return f"swap grew {round(grown)} MB within {self.WINDOW} s"
        free = free_share()
        if free < self.FREE_LEAST:
            return f"memory_pressure reports {free}% free"
        return None

    def run(self, pool, function, jobs, star=False):
        """Results in the order of `jobs`, with as many in flight as the pool has workers."""
        pending, waiting, done = list(enumerate(jobs)), {}, {}
        width, next_out = pool._max_workers, 0
        while pending or waiting:
            while pending and len(waiting) < width:
                paused, why = 0, self.busy()
                if why:
                    print(f"waiting: {why}", file=sys.stderr, flush=True)
                while why:
                    # Swap grew or free memory ran low: wait for it to come back before handing out more.
                    self.watch(pool)
                    paused += self.WAIT
                    if paused > 7200:
                        raise SystemExit(f"Stopped: still waiting after two hours ({why})")
                    time.sleep(self.WAIT)
                    why = self.busy()
                if paused:
                    self.paused += paused
                    print(f"went on after {paused} s", file=sys.stderr, flush=True)
                number, job = pending.pop(0)
                waiting[pool.submit(function, *job) if star else pool.submit(function, job)] = number
            finished = [future for future in waiting if future.done()]
            for future in finished:
                done[waiting.pop(future)] = future.result()
            while next_out in done:
                yield done.pop(next_out)
                next_out += 1
            if not finished:
                self.watch(pool)
                time.sleep(1)


if __name__ == "__main__":
    main()
