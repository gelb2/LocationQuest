"""Spatial inputs cut into one line file per tile. A record is written to every tile whose square, widened by BAND metres,
meets its box, so a tile job finds what crosses its edge without reading its neighbours."""
import json
import shutil

from . import grid
from .paths import OUT

BAND = 90.0  # metres past the tile; 80 for the buildings of the neighbours plus the reach of an entrance or a shop point


def folder(name):
    return OUT / "work" / "shards" / name


class Spill:
    def __init__(self, name, flush=200000):
        self.dir = folder(name)
        if self.dir.exists():
            shutil.rmtree(self.dir)
        self.dir.mkdir(parents=True)
        self.held, self.size, self.limit = {}, 0, flush
        self.counts = {}

    def add(self, west, south, east, north, item):
        line = json.dumps(item, ensure_ascii=False, separators=(",", ":"))
        for tile in grid.tiles_touching(west - BAND, south - BAND, east + BAND, north + BAND):
            wx0, wy0, wx1, wy1 = grid.bounds(*tile, BAND)
            if west > wx1 or east < wx0 or south > wy1 or north < wy0:
                continue
            self.held.setdefault(tile, []).append(line)
            self.counts[tile] = self.counts.get(tile, 0) + 1
            self.size += 1
        if self.size >= self.limit:
            self.flush()

    def flush(self):
        for tile, lines in self.held.items():
            with (self.dir / f"{grid.tile_id(*tile)}.ndjson").open("a", encoding="utf-8") as stream:
                stream.write("\n".join(lines) + "\n")
        self.held, self.size = {}, 0

    def close(self):
        self.flush()
        return sum(self.counts.values())


def read(name, tile):
    path = folder(name) / f"{grid.tile_id(*tile)}.ndjson"
    if not path.exists():
        return []
    with path.open(encoding="utf-8") as stream:
        return [json.loads(line) for line in stream if line.strip()]
