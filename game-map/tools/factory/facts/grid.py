"""The city's tile grid (geodata/cities.json), in EPSG:5186 like game-map/tools/geography/tiles.py.

A tile id is "<col>_<row>". Local coordinates are as in the map files: x east and z south of the tile's middle."""
import json
import math

from .paths import GAME_MAP

_GRID = json.loads((GAME_MAP / "geodata" / "cities.json").read_text())["cities"]["seoul"]["grid"]
SIZE, WEST, NORTH = _GRID["size"], _GRID["west"], _GRID["north"]
BBOX_WGS = json.loads((GAME_MAP / "geodata" / "cities.json").read_text())["cities"]["seoul"]["bbox"]


def tile_of(east, north):
    return math.floor((east - WEST) / SIZE), math.floor((NORTH - north) / SIZE)


def tile_id(col, row):
    return f"{col}_{row}"


def parse(identity):
    col, row = identity.split("_")
    return int(col), int(row)


def center(col, row):
    return WEST + SIZE * col + SIZE / 2, NORTH - SIZE * row - SIZE / 2


def bounds(col, row, grow=0.0):
    """(west, south, east, north) of the tile in EPSG:5186, widened by `grow` metres."""
    x, y = center(col, row)
    half = SIZE / 2 + grow
    return x - half, y - half, x + half, y + half


def tiles_touching(west, south, east, north):
    """Every (col, row) whose square meets the box."""
    c0, r0 = tile_of(west, north)
    c1, r1 = tile_of(east, south)
    return [(c, r) for r in range(r0, r1 + 1) for c in range(c0, c1 + 1)]


def to_local(col, row, east, north):
    cx, cy = center(col, row)
    return round(east - cx, 2), round(cy - north, 2)


def from_local(col, row, x, z):
    cx, cy = center(col, row)
    return cx + x, cy - z
