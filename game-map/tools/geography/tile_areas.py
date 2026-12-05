# 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
"""Names the neighbourhood under each part of the tiles, for the title of the 3D map as the camera moves.

A tile is cut into CELLS × CELLS squares. A square whose middle lies in a course region's frame (geodata/regions.json, the
first one as regions.js picks it) takes that region's title. Elsewhere in the city it takes the administrative dong (행정동)
of the nearest shop in the 상가정보 file, so a border between two dongs is only as true as the shops on either side of it.
Outside the city boundary a square has no name."""
import json

import numpy as np
from scipy.spatial import cKDTree
from shapely import contains_xy
from shapely.geometry import box
from shapely.ops import transform

from tiles import GEODATA, NORTH, SIZE, WEST, forward

CELLS = 8
DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz"
CITY_CODE = "41610"  # 광주시 in the 상가정보 file


def tile_areas(index, shops, city):
    """`index` is the tiles' index.json, `shops` the rows of shops.json, `city` the city outline in EPSG:5186."""
    names = [""]
    def number(name):
        if name not in names:
            names.append(name)
        return names.index(name)
    regions = [(transform(forward, box(*region["bbox"])), number(region["title"])) for region in json.loads((GEODATA / "regions.json").read_text())]
    rows = [shop for shop in shops if shop.get("시군구코드") == CITY_CODE and shop.get("행정동명") and shop.get("경도") and shop.get("위도")]
    points = np.array([forward(float(shop["경도"]), float(shop["위도"])) for shop in rows])
    dongs = np.array([number(shop["행정동명"]) for shop in rows])
    if len(names) > len(DIGITS):
        raise SystemExit(f"{len(names)} names do not fit one character each")
    nearest = cKDTree(points)
    step = SIZE / CELLS
    found = {}
    for identity in sorted(index["tiles"], key=lambda key: tuple(map(int, key.split("_")))):
        east, south = map(int, identity.split("_"))
        # Row by row from the tile's north edge, west to east in each row, as the scene's x runs east and z south.
        x = WEST + SIZE * east + (np.arange(CELLS * CELLS) % CELLS + .5) * step
        y = NORTH - SIZE * south - (np.arange(CELLS * CELLS) // CELLS + .5) * step
        cell = np.where(contains_xy(city, x, y), dongs[nearest.query(np.column_stack([x, y]))[1]], 0)
        for outline, title in reversed(regions):
            cell = np.where(contains_xy(outline, x, y), title, cell)
        found[identity] = "".join(DIGITS[value] for value in cell)
    return {"schemaVersion": 1, "cells": CELLS, "names": names, "tiles": found}
