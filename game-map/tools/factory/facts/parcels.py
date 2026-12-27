"""연속지적도의 필지 번호와 경계를 확인한다. 번호가 바뀐 사실만으로 철거를 단정하지 않는다."""
from functools import lru_cache

from pyproj import CRS, Transformer
from shapely import make_valid, union_all
from shapely.geometry import Polygon

from . import paths
from .shp import open_folder
from .vworld import polygons


@lru_cache(maxsize=1)
def book():
    return open_folder(paths.PARCELS)


@lru_cache(maxsize=1)
def live():
    """필지 번호에서 지적도 행을 찾는다. 같은 번호가 여러 행에 있으면 모두 쓴다."""
    if not paths.PARCELS.is_dir():
        return None
    data = book()
    at, width = data.fields["PNU"]
    start, line = data.header_end, data.line
    result = {}
    for i in range(data.rows):
        pos = start + i * line + at
        pnu = bytes(data.dbf[pos:pos + width]).decode("ascii").strip()
        if pnu not in result:
            result[pnu] = i
        else:
            old = result[pnu]
            result[pnu] = (*old, i) if isinstance(old, tuple) else (old, i)
    return result


def gone(pnu):
    known = live()
    return bool(known and pnu and pnu not in known)


@lru_cache(maxsize=1)
def coordinates():
    source = CRS.from_wkt((paths.PARCELS / (paths.PARCELS.name + ".prj")).read_text())
    return Transformer.from_crs(source, 5186, always_xy=True)


@lru_cache(maxsize=4096)
def boundary(pnu):
    rows = (live() or {}).get(pnu)
    if rows is None:
        return None, ()
    rows = rows if isinstance(rows, tuple) else (rows,)
    project = coordinates().transform

    def ring(coords):
        return list(zip(*project(coords[:, 0], coords[:, 1])))

    parts = []
    for row in rows:
        kind, _, rings = book().shape(row)
        if kind != 5:
            continue
        for outer, holes in polygons(rings):
            part = Polygon(ring(outer), [ring(h) for h in holes])
            parts.append(part if part.is_valid else make_valid(part))
    return union_all(parts) if parts else None, rows


LOT_COVER = 0.3  # 외필지가 있는 대장: 윤곽이 대표 필지를 이만큼 덮으면 합쳐 지은 그 건물로 본다


def check(pnu, outline, outer_lots=0):
    """새 건물 외곽의 내부점이 같은 필지 안에 있어야 지번과 외곽을 연결한다.
    여러 필지를 합쳐 지은 건물(대장의 외필지)은 내부점이 옆 필지에 있어도 대표 필지를 넓게 덮으면 연결한다."""
    parcel, rows = boundary(pnu)
    evidence = {"rows": list(rows), "pnu": pnu}
    if parcel is None or parcel.is_empty:
        return {**evidence, "ok": False, "reason": "no_parcel_boundary"}
    if outline.is_empty or not outline.area:
        return {**evidence, "ok": False, "reason": "empty_polygon"}
    area = parcel.intersection(outline).area
    ok = area > 0 and parcel.covers(outline.representative_point())
    joined = not ok and outer_lots > 0 and area >= LOT_COVER * parcel.area
    return {**evidence, "ok": ok or joined, "reason": "on_parcel" if ok else "on_joined_lots" if joined else "outside_parcel",
            "share": round(area / outline.area, 6), "distanceM": round(parcel.distance(outline), 2)}
