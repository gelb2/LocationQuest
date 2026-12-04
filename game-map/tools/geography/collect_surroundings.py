"""Reduce the open data around one region to what a distant view needs: contours, streets, buildings and land cover."""
import argparse
import gzip
from hashlib import sha256
import io
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np
from pyproj import Transformer
import rasterio
from rasterio.windows import from_bounds
import shapefile
from shapely import make_valid
from shapely.geometry import box, mapping, shape
from shapely.ops import transform, unary_union

forward = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True).transform
backward = Transformer.from_crs("EPSG:5186", "EPSG:4326", always_xy=True).transform
COVER = "/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N36E126_Map.tif"


def save(path, features):
    packed = io.BytesIO()
    with gzip.GzipFile(fileobj=packed, mode="wb", mtime=0, filename="") as stream:
        stream.write(json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":")).encode())
    path.write_bytes(packed.getvalue())
    print(path.name, len(features), len(packed.getvalue()), sha256(packed.getvalue()).hexdigest())


def feature(kind, index, geometry, digits=6, **properties):
    located = transform(lambda x, y, z=None: tuple(round(value, digits) for value in backward(x, y)), geometry)
    return {"type": "Feature", "id": f"{kind}/{index}", "properties": {"kind": kind, **properties}, "geometry": mapping(located)}


def rows(archive, region):
    with ZipFile(archive) as packed:
        stem = next(name for name in packed.namelist() if name.endswith(".shp"))[:-4]
        reader = shapefile.Reader(encoding="cp949", **{part: io.BytesIO(packed.read(f"{stem}.{part}")) for part in ("shp", "shx", "dbf")})
        yield from reader.iterShapeRecords(bbox=region.bounds)


def city(contours, roads, region):
    features = []
    for row in rows(contours, region):
        line = shape(row.shape.__geo_interface__).intersection(region).simplify(6)
        if row.record["ELE_ALT"] % 10 == 0 and not line.is_empty and line.length > 60:
            features.append(feature("contour", row.record.oid, line, 5, altitudeM=row.record["ELE_ALT"]))
    streets = unary_union([make_valid(shape(row.shape.__geo_interface__)).buffer(.6) for row in rows(roads, region)
                          if row.record["FTR_CDE"] == "AD004"]).buffer(-.6)
    for index, polygon in enumerate(getattr(streets.simplify(2.5), "geoms", [streets])):
        if polygon.area > 120:
            features.append(feature("street", index, polygon))
    return features


def buildings(path, region, inner):
    for index, item in enumerate(sorted(json.loads(path.read_text())["features"], key=lambda row: row["id"])):
        outline = transform(forward, make_valid(shape(item["geometry"])))
        if outline.area < 35 or not region.contains(outline.centroid) or inner.contains(outline.centroid):
            continue
        levels = item["properties"].get("num_floors")
        extra = {"floors": levels} if levels else {}
        yield feature("building", index, outline.minimum_rotated_rectangle, **extra)


def rivers(path, region):
    for index, item in enumerate(sorted(json.loads(path.read_text())["features"], key=lambda row: row["id"])):
        area = transform(forward, make_valid(shape(item["geometry"]))).intersection(region).simplify(1)
        if area.area > 100:
            yield feature("water", index, area)


def cover(center, reach, block):
    """Most frequent class in each block of 10 m satellite cells, one digit per class."""
    x, y = center
    west, south = backward(x - reach, y - reach)
    east, north = backward(x + reach, y + reach)
    with rasterio.open(COVER) as dataset:
        window = from_bounds(west, south, east, north, dataset.transform).round_offsets().round_lengths()
        cells = dataset.read(1, window=window)
        left, top = dataset.transform * (window.col_off, window.row_off)
        step = dataset.res[0] * block
    height, width = (size // block * block for size in cells.shape)
    blocks = cells[:height, :width].reshape(height // block, block, width // block, block).swapaxes(1, 2).reshape(height // block, width // block, -1)
    counts = np.stack([(blocks == code).sum(-1) for code in range(10, 101, 10)])
    digits = "".join(str(value) for value in counts.argmax(0).ravel())
    west, north, east, south = left, top, left + step * (width // block), top - step * (height // block)
    return {"type": "Feature", "id": f"cover/{block}", "geometry": mapping(box(west, south, east, north)),
            "properties": {"kind": "cover", "west": west, "north": north, "step": step, "cols": width // block, "rows": height // block, "cells": digits}}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("contours", type=Path, help="광주시 등고선 ZIP")
    parser.add_argument("roads", type=Path, help="광주시 도로면 ZIP")
    parser.add_argument("overture", type=Path, help="Overture building GeoJSON")
    parser.add_argument("water", type=Path, help="Overture water GeoJSON")
    parser.add_argument("output", type=Path, help="directory for the three archives")
    parser.add_argument("--bbox", nargs=4, type=float, default=(127.2541, 37.4079, 127.2667, 37.4152))
    parser.add_argument("--center", nargs=2, type=float, default=(127.2604, 37.4116))
    parser.add_argument("--reach", type=float, default=2400)
    parser.add_argument("--far", type=float, default=6400)
    args = parser.parse_args()
    x, y = forward(*args.center)
    region = box(x - args.reach, y - args.reach, x + args.reach, y + args.reach)
    inner = transform(forward, box(*args.bbox))
    save(args.output / "gyeongan-surroundings-202511.geojson.gz", city(args.contours, args.roads, region))
    save(args.output / "gyeongan-overture-far-20261118.geojson.gz", [*buildings(args.overture, region, inner), *rivers(args.water, region)])
    save(args.output / "gyeongan-landcover-2021.geojson.gz", [cover((x, y), args.far, 4), cover((x, y), 900, 1)])
