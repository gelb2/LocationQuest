"""Reads the facts files (F/facts/<tile>.json.gz): one building by its key, or every building of a tile."""
import gzip
import json
from functools import lru_cache

from .paths import OUT

IDS = "ids.tsv.gz"


class Facts:
    def __init__(self, root=OUT):
        self.root = root
        self._tile_of = None

    def tile(self, tile_id):
        return _read(str(self.root / f"{tile_id}.json.gz"))

    def tiles(self):
        return sorted(p.name[:-8] for p in self.root.glob("*.json.gz") if not p.name.startswith(("ids", "to_find", "mismatch")))

    def tile_of(self, key):
        if self._tile_of is None:
            self._tile_of = {}
            path = self.root / IDS
            if path.exists():
                with gzip.open(path, "rt", encoding="utf-8") as stream:
                    for line in stream:
                        ident, tile = line.rstrip("\n").split("\t")
                        self._tile_of[ident] = tile
        return self._tile_of.get(key)

    def get(self, key):
        """The entry of a building key: "gis_buildings/11140000070710", "osm/way/<n>". A bare 14-digit number is a gis_buildings key."""
        if key.isdigit():
            key = "gis_buildings/" + key
        tile = self.tile_of(key)
        return self.tile(tile)["buildings"].get(key) if tile else None


@lru_cache(maxsize=8)
def _read(path):
    with gzip.open(path, "rt", encoding="utf-8") as stream:
        return json.load(stream)
