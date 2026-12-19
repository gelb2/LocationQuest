"""국토교통부 GIS건물통합정보 AL_D010_11 (V-World, 서울 전체) as the building list.

A building's number is the one the map files carry (sourceId "gis_buildings/<number>"): the 시군구 code, the row's
A0 shape number padded to 8 digits, and how often that pair came before in the file, as build_tiles.split_inputs numbers them.
The index (one pass over the shapefile) holds, per row, its box, its number and its tile, so a tile reads only its own rows."""
import gzip
import json

import numpy as np
from pyproj import Transformer

from . import grid, shp
from .paths import OUT, VWORLD

FIELDS = ("A0", "A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9", "A10", "A11", "A12", "A13", "A14", "A15", "A16", "A17",
          "A18", "A19", "A20", "A21", "A22", "A23", "A24", "A25", "A26", "A27", "A28")
INDEX = OUT / "work" / "vworld-index.npz"
forward = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True).transform


def number(text, default=0.0):
    try:
        return float(text)
    except ValueError:
        return default


def build_index(path=INDEX):
    """One pass: the number, box and tile of every polygon row that the map's collect step keeps."""
    sf = shp.open_folder(VWORLD)
    west, south = forward(grid.BBOX_WGS[0], grid.BBOX_WGS[1])
    east, north = forward(grid.BBOX_WGS[2], grid.BBOX_WGS[3])
    count = len(sf)
    box = np.zeros((count, 4))
    keep = np.zeros(count, dtype=bool)
    seen, keys = {}, np.empty(count, dtype="U22")
    tiles = np.zeros((count, 2), dtype=np.int32)
    for row in range(count):
        kind, bbox = sf.bbox(row)
        if kind != 5:
            continue
        x0, y0, x1, y1 = bbox
        # build_tiles keeps what the whole-city file's box meets (collect_city.buildings).
        if x0 > east or x1 < west or y0 > north or y1 < south:
            continue
        rec = sf.record(row, ("A0", "A2"))
        city = rec["A2"][:5]
        base = f"{city}{int(float(rec['A0'] or 0)):08d}"
        seen[base] = seen.get(base, -1) + 1
        keys[row] = f"{base}{seen[base]}"
        box[row] = bbox
        keep[row] = True
        tiles[row] = grid.tile_of((x0 + x1) / 2, (y0 + y1) / 2)
    path.parent.mkdir(parents=True, exist_ok=True)
    np.savez(path, box=box, keep=keep, keys=keys, tiles=tiles)
    return int(keep.sum())


class Index:
    def __init__(self, path=INDEX):
        data = np.load(path)
        self.box, self.keep, self.keys, self.tiles = data["box"], data["keep"], data["keys"], data["tiles"]
        self.sf = shp.open_folder(VWORLD)
        self.row_of = None

    def tile_ids(self):
        rows = np.flatnonzero(self.keep)
        found = {}
        for r in rows:
            found.setdefault((int(self.tiles[r][0]), int(self.tiles[r][1])), []).append(int(r))
        return found

    def rows_near(self, col, row, grow):
        west, south, east, north = grid.bounds(col, row, grow)
        b = self.box
        hit = self.keep & (b[:, 0] <= east) & (b[:, 2] >= west) & (b[:, 1] <= north) & (b[:, 3] >= south)
        return [int(i) for i in np.flatnonzero(hit)]

    def find(self, key):
        if self.row_of is None:
            self.row_of = {k: i for i, k in zip(np.flatnonzero(self.keep), self.keys[self.keep])}
        return self.row_of.get(key)

    def read(self, row):
        props = self.sf.record(row, FIELDS)
        return {"row": row, "key": str(self.keys[row]), "props": props, "parts": polygons(self.sf.shape(row)[2])}


def polygons(parts):
    """[(outer ring, [holes])] from a shapefile's rings: clockwise rings start a polygon, counter-clockwise ones are its holes."""
    found = []
    for index, ring in enumerate(parts):
        if len(ring) < 4 and not (len(ring) == 3 and (ring[0] != ring[-1]).any()):
            continue
        outer = index == 0 or not found or shp.signed_area(ring) < 0
        if outer:
            found.append((ring, []))
        else:
            found[-1][1].append(ring)
    return found


def properties(props):
    """The row's fields as the map's collect step names them, in numbers where they are numbers."""
    out = {
        "pnu": props["A2"], "dongCode": props["A3"], "address": props["A4"], "lot": props["A5"], "landType": props["A6"],
        "ledger": props["A7"], "useCode": props["A8"], "use": props["A9"], "structureCode": props["A10"], "structure": props["A11"],
        "footprintM2": number(props["A12"]), "approved": props["A13"], "totalM2": number(props["A14"]), "lotM2": number(props["A15"]),
        "heightM": number(props["A16"]), "coveragePct": number(props["A17"]), "farPct": number(props["A18"]), "buildingNo": props["A19"], "violation": props["A20"], "ufid": props["A21"],
        "stamp": props["A22"], "sigungu": props["A23"], "name": props["A24"], "block": props["A25"],
        "floors": int(number(props["A26"])), "basement": int(number(props["A27"])), "updated": props["A28"],
    }
    return out
