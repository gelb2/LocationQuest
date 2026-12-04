"""Reduce the open data around one region to what a distant view needs: contours, streets, buildings and land cover."""
import io
from zipfile import ZipFile

import numpy as np
import rasterio
from rasterio.windows import from_bounds
import shapefile
from shapely import make_valid
from shapely.geometry import box, mapping, shape
from shapely.ops import transform, unary_union

from collect_contours import backward, forward

BLOCKS = 2300  # rectangles in a distant view
COVER = "/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N36E126_Map.tif"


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


def boxes(buildings, region, inner):
    """Blocks around the region as rectangles. The farther away, the larger a block has to be to stay."""
    center, kept = region.centroid, []
    for item in buildings:
        outline = transform(forward, make_valid(shape(item["geometry"])))
        if outline.area < 35 or not region.contains(outline.centroid) or inner.contains(outline.centroid):
            continue
        floors = item["properties"].get("floors", 0)
        kept.append((outline.area * max(1, floors) ** 2 / max(700, outline.distance(center)) ** 2, item["id"], outline, floors))
    for _, key, outline, floors in sorted(kept, key=lambda row: row[0], reverse=True)[:BLOCKS]:
        yield feature("building", key, outline.minimum_rotated_rectangle, 5, **({"floors": floors} if floors else {}))


def rivers(path, region, digits=5):
    for row in rows(path, region):
        area = make_valid(shape(row.shape.__geo_interface__)).intersection(region).simplify(3 if digits < 7 else .2)
        if area.area > (600 if digits < 7 else 30):
            yield feature("water", row.record.oid, area, digits)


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
