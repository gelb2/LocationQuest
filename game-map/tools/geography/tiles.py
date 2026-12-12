# 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
"""The grid of square tiles that covers a city in one EPSG:5186 frame, and the river level shared by all of them.
Every city uses the same national grid (geodata/cities.json), so a place has the same tile number whichever city builds it.
Numbers west or north of the grid's corner are negative."""
import math
from pathlib import Path

from pyproj import Transformer
from shapely.geometry import box
from shapely.ops import transform

from city import CITY

GEODATA = Path(__file__).resolve().parents[2] / "geodata"
GRID = CITY["grid"]
SIZE, WEST, NORTH = GRID["size"], GRID["west"], GRID["north"]
forward = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True).transform
backward = Transformer.from_crs("EPSG:5186", "EPSG:4326", always_xy=True).transform


def tile_id(east, south):
    return f"{east}_{south}"


def parse(identity):
    east, south = identity.split("_")
    return int(east), int(south)


def center(east, south):
    """EPSG:5186 easting and northing of the middle of a tile."""
    return WEST + SIZE * east + SIZE / 2, NORTH - SIZE * south - SIZE / 2


def square(east, south, grow=0):
    """The tile, widened by `grow` metres, in EPSG:5186."""
    x, y = center(east, south)
    half = SIZE / 2 + grow
    return box(x - half, y - half, x + half, y + half)


def wgs_bounds(east, south, grow=0):
    """A WGS84 box that holds the tile widened by `grow` metres."""
    west, south_, east_, north = transform(backward, square(east, south, grow)).bounds
    return [round(west - 1e-5, 6), round(south_ - 1e-5, 6), round(east_ + 1e-5, 6), round(north + 1e-5, 6)]


def covering(projected):
    """Every tile that a shape in EPSG:5186 touches."""
    west, south, east, north = projected.bounds
    found = []
    for row in range(math.floor((NORTH - north) / SIZE), math.floor((NORTH - south) / SIZE) + 1):
        for col in range(math.floor((west - WEST) / SIZE), math.floor((east - WEST) / SIZE) + 1):
            if square(col, row).intersects(projected):
                found.append((col, row))
    return found


def river_level(levels):
    """The level of wide water at any EPSG:5186 point: the tiles' own levels, blended between their middles.
    `levels` maps tile ids to metres or None. The map does the same in src/world-real/tile-index.js."""
    known = {parse(identity): value for identity, value in levels.items() if value is not None}

    def level(x, y):
        u, v = (x - WEST) / SIZE - .5, (NORTH - y) / SIZE - .5
        col, row = math.floor(u), math.floor(v)
        a, b = u - col, v - row
        total = weight = 0
        for dc, dr, w in ((0, 0, (1 - a) * (1 - b)), (1, 0, a * (1 - b)), (0, 1, (1 - a) * b), (1, 1, a * b)):
            value = known.get((col + dc, row + dr))
            if value is not None and w > 0:
                total, weight = total + value * w, weight + w
        if weight > 1e-9:
            return total / weight
        near = min(known, key=lambda key: (key[0] - u) ** 2 + (key[1] - v) ** 2, default=None)
        return known[near] if near else None

    return level
