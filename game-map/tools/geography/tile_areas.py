# 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
"""Names the neighbourhood under each part of the tiles, for the title of the 3D map as the camera moves.

A tile is cut into CELLS × CELLS squares. A square whose middle lies in a course region's frame (the city's region list, the
first one as regions.js picks it) takes that region's title. Elsewhere it takes the administrative dong (행정동) whose
boundary holds its middle, from the SGIS boundaries as vuski/admdongkor publishes them (ADMIN in the raw folder).
Outside every dong of the city a square has no name. Each square is the number of its name in base 36, in the city's
areaDigits characters (geodata/cities.json): one for Gwangju, two for Seoul's 427 dongs. A file of more than one carries "digits"."""
import json

import numpy as np
from shapely import contains_xy
from shapely.geometry import box, shape
from shapely.ops import transform

from city import CITY, regions as city_regions
from tiles import NORTH, SIZE, WEST, forward

CELLS = 8
DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz"
# 행정동 boundaries of the whole country, 2026-10-01, as GeoJSON in WGS84. A city's rows carry its 시군구 codes.
ADMIN = "admin/HangJeongDong_ver20261001.geojson"
CITY_CODES = CITY["sigungu"]
WIDTH = CITY["areaDigits"]


def city_dongs(raw):
    """The dongs of the city in EPSG:5186, as (name, outline), from ADMIN in the raw folder."""
    rows = json.loads((raw / ADMIN).read_text(encoding="utf-8"))["features"]
    found = [(row["properties"]["adm_nm"].split()[-1], transform(forward, shape(row["geometry"])))
             for row in rows if any(row["properties"]["sgg"].startswith(code) for code in CITY_CODES)]
    if not found:
        raise SystemExit(f"no dong of {CITY_CODES} in {ADMIN}")
    return found


def code(value):
    """A name's number in WIDTH base-36 characters."""
    text = ""
    for _ in range(WIDTH):
        value, digit = divmod(value, len(DIGITS))
        text = DIGITS[digit] + text
    return text


def tile_areas(index, dongs):
    """`index` is the tiles' index.json, `dongs` the city's (name, outline in EPSG:5186) from city_dongs."""
    names = [""]
    def number(name):
        if name not in names:
            names.append(name)
        return names.index(name)
    regions = [(transform(forward, box(*region["bbox"])), number(region["title"])) for region in city_regions()]
    outlines = [(outline, number(name)) for name, outline in dongs]
    if len(names) > len(DIGITS) ** WIDTH:
        raise SystemExit(f"{len(names)} names do not fit {WIDTH} characters each")
    step = SIZE / CELLS
    found = {}
    for identity in sorted(index["tiles"], key=lambda key: tuple(map(int, key.split("_")))):
        east, south = map(int, identity.split("_"))
        # Row by row from the tile's north edge, west to east in each row, as the scene's x runs east and z south.
        x = WEST + SIZE * east + (np.arange(CELLS * CELLS) % CELLS + .5) * step
        y = NORTH - SIZE * south - (np.arange(CELLS * CELLS) // CELLS + .5) * step
        cell = np.zeros(CELLS * CELLS, dtype=int)
        for outline, name in outlines:
            cell = np.where(contains_xy(outline, x, y), name, cell)
        for outline, title in reversed(regions):
            cell = np.where(contains_xy(outline, x, y), title, cell)
        found[identity] = "".join(code(value) for value in cell)
    return {"schemaVersion": 1, "cells": CELLS, **({"digits": WIDTH} if WIDTH > 1 else {}), "names": names, "tiles": found}
