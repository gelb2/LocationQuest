# 정본: [숲의 수종](../../../design/TERRAIN-DATA-CANON.md#숲의-수종)
"""The kind of wood under every 10 m cell of a tile's land cover grid, for the trees the map plants there.

Usage: [LQ_CITY=seoul] forest_types.py --cache <terrain cache> [--tiles <tiles folder>]
Without --tiles it writes the grid into the vegetation layer of every tile in the city's tiles folder and updates index.json.
build_tiles.py calls forest_grid for each tile it builds, so a rebuilt tile has the grid too.

One letter a cell: OpenStreetMap leaf_type of a wood or forest (n needleleaved, b broadleaved, m mixed) comes first,
then the biotope type of the city's ecological map (H1..H12 woods as A..L, E1..E9 landscaped green as 1..9), else '.'.
The city names its sources in geodata/cities.json under collect.forest; a city without them gets no grid."""
import argparse
import gzip
import io
import json
from hashlib import sha256
from pathlib import Path
import sys

import numpy
from pyproj import Transformer
import shapely
from shapely.geometry import Polygon, shape
from shapely.ops import transform

from acquire import encoded
from city import CITY, PUBLIC, RECORD
from zipped import zipped_reader

loaded = {}


def biotope_letter(code):
    kind, number = code[:1], code[1:]
    if not number.isdigit():
        return None
    if kind == "H" and 1 <= int(number) <= 12:
        return chr(ord("A") + int(number) - 1)
    if kind == "E" and 1 <= int(number) <= 9:
        return number
    return None


def sources(cache):
    """The city's wood shapes in EPSG:5186 with their letters, read once a process: (tree, letters) for OpenStreetMap and for the biotope map."""
    if "sources" in loaded:
        return loaded["sources"]
    found = CITY.get("collect", {}).get("forest")
    if not found:
        loaded["sources"] = None
        return None
    layers = []
    leaf = {"needleleaved": "n", "broadleaved": "b", "mixed": "m"}
    import osmium
    to_grid = Transformer.from_crs(4326, 5186, always_xy=True).transform
    shapes, letters = [], []

    class Woods(osmium.SimpleHandler):
        def area(self, area):
            tags = area.tags
            letter = leaf.get(tags.get("leaf_type"))
            if not letter or not (tags.get("natural") == "wood" or tags.get("landuse") == "forest"):
                return
            try:
                rings = [[(node.lon, node.lat) for node in ring] for ring in area.outer_rings()]
            except osmium.InvalidLocationError:
                return
            for ring in rings:
                if len(ring) >= 4:
                    shapes.append(transform(to_grid, shapely.make_valid(Polygon(ring))))
                    letters.append(letter)

    Woods().apply_file(str(cache / found["osm"]), locations=True)
    layers.append((shapely.STRtree(shapes), shapes, letters))
    biotope = found["biotope"]
    reader = zipped_reader(cache / biotope["file"], biotope["member"], encoding="cp949")
    from_map = Transformer.from_crs(int(biotope["crs"].split(":")[1]), 5186, always_xy=True).transform
    shapes, letters = [], []
    for index, record in enumerate(reader.iterRecords(fields=[biotope["field"]])):
        letter = biotope_letter(record[0])
        if not letter:
            continue
        try:
            outline = reader.shape(index)
        except Exception:  # A row of the map without an outline.
            continue
        if not outline.points:
            continue
        shapes.append(transform(from_map, shapely.make_valid(shape(outline.__geo_interface__))))
        letters.append(letter)
    layers.append((shapely.STRtree(shapes), shapes, letters))
    loaded["sources"] = layers
    return layers


def forest_grid(cache, east, north, cover):
    """The letters of a tile whose middle lies at (east, north) in EPSG:5186, on its land cover grid. None without sources."""
    layers = sources(cache)
    if not layers:
        return None
    (west, top), pitch, cols, rows = cover["origin"], cover["pitch"], cover["cols"], cover["rows"]
    xs = east + west + numpy.arange(cols) * pitch
    ys = north - (top + numpy.arange(rows) * pitch)
    gx, gy = numpy.meshgrid(xs, ys)
    points = shapely.points(gx.ravel(), gy.ravel())
    cells = numpy.full(points.size, ".", dtype="<U1")
    # The biotope map first, then OpenStreetMap over it.
    for tree, shapes, letters in reversed(layers):
        point_index, shape_index = tree.query(points, predicate="within")
        cells[point_index] = numpy.asarray(letters)[shape_index]
    if (cells == ".").all():
        return None
    return {"origin": cover["origin"], "pitch": pitch, "cols": cols, "rows": rows, "cells": "".join(cells)}


def refresh(cache, folder):
    """Writes the grid into the vegetation layer of every tile in `folder` and the new hashes into its index.json."""
    index = json.loads((folder / "index.json").read_text())
    west, north, size = index["grid"]["west"], index["grid"]["north"], index["grid"]["size"]
    changed = 0
    for identity, entry in index["tiles"].items():
        east, south = map(int, identity.split("_"))
        def read(name):
            digest = entry["layers"][name][0][:12]
            path = folder / identity / f"{name}-{digest}.json"
            packed = path.with_name(path.name + ".gz")
            return path, packed, json.loads(gzip.decompress(packed.read_bytes()) if packed.is_file() else path.read_bytes())
        _, _, elevation = read("elevation")
        old, packed_old, vegetation = read("vegetation")
        grid = forest_grid(cache, west + (east + .5) * size, north - (south + .5) * size, elevation["data"]["cover"])
        if grid:
            vegetation["data"]["forest"] = grid
        else:
            vegetation["data"].pop("forest", None)
        content = encoded(vegetation)
        digest = sha256(content).hexdigest()
        if digest == entry["layers"]["vegetation"][0]:
            continue
        path = folder / identity / f"vegetation-{digest[:12]}.json"
        stream = io.BytesIO()
        with gzip.GzipFile(fileobj=stream, mode="wb", mtime=0, filename="", compresslevel=9) as out:
            out.write(content)
        if packed_old.is_file():
            path.with_name(path.name + ".gz").write_bytes(stream.getvalue())
            packed_old.unlink()
        else:
            path.write_bytes(content)
            old.unlink()
        entry["layers"]["vegetation"] = [digest, len(content)]
        changed += 1
    index["revision"] = sha256(encoded(index["tiles"])).hexdigest()
    (folder / "index.json").write_bytes(encoded(index))
    if RECORD.is_file() and folder.resolve() == (PUBLIC / "tiles").resolve():
        from record_build import digest as file_digest
        found = CITY["collect"]["forest"]
        record = json.loads(RECORD.read_text())
        record["build"]["revision"] = index["revision"]
        record["build"]["forest"] = {"osm": {"file": found["osm"], "sha256": file_digest(cache / found["osm"])},
                                     "biotope": {"file": found["biotope"]["file"], "sha256": file_digest(cache / found["biotope"]["file"])},
                                     "command": "LQ_CITY=seoul forest_types.py --cache <terrain cache>"}
        RECORD.write_text(json.dumps(record, ensure_ascii=False, indent=1) + "\n")
    print(json.dumps({"tiles": len(index["tiles"]), "changed": changed, "revision": index["revision"]}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--tiles", type=Path, default=PUBLIC / "tiles")
    arguments = parser.parse_args()
    refresh(arguments.cache, arguments.tiles)
    sys.exit(0)
