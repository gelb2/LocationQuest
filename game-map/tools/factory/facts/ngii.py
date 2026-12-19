"""국토지리정보원 연속수치지도 1/5000 건물 (서울 2024, N3A_B0010000): outline, 층수 (NMLY), 종류, 이름 (ANNO)."""
import numpy as np
from pyproj import CRS, Transformer

from . import shards, shp
from .paths import NGII_BUILDING
from .vworld import polygons

FIELDS = ("UFID", "BJCD", "NAME", "DIVI", "KIND", "SERV", "ANNO", "NMLY", "RDNM", "BONU", "BUNU", "POST")
NAME = "ngii"


def cut():
    sf, prj = shp.open_zip(NGII_BUILDING, "B0010000")
    to_grid = Transformer.from_crs(CRS.from_wkt(prj), "EPSG:5186", always_xy=True)
    spill = shards.Spill(NAME)
    kept = 0
    for row in range(len(sf)):
        kind, bbox, parts = sf.shape(row)
        if kind != 5:
            continue
        found = []
        for outer, holes in polygons(parts):
            ring = np.column_stack(to_grid.transform(outer[:, 0], outer[:, 1]))
            found.append([np.round(ring, 2).tolist(), [np.round(np.column_stack(to_grid.transform(h[:, 0], h[:, 1])), 2).tolist() for h in holes]])
        if not found:
            continue
        rec = sf.record(row, FIELDS)
        xs = [p[0] for ring, _ in found for p in ring]
        ys = [p[1] for ring, _ in found for p in ring]
        rec["NMLY"] = int(float(rec["NMLY"] or 0))
        spill.add(min(xs), min(ys), max(xs), max(ys), {"row": row, "a": rec, "p": found})
        kept += 1
    spill.close()
    return kept


def load(tile):
    return shards.read(NAME, tile)
