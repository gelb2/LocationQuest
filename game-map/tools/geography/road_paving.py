#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["shapely==2.1.2"]
# ///
"""차선은 있는데 포장이 빠진 지면 도로를 채울 면을 만든다. 정본: design/TERRAIN-DATA-CANON.md#포장이-빠진-도로

  uv run game-map/tools/geography/road_paving.py [bare-roads.mjs가 낸 파일]

읽는 자료: 서울 지도 조각의 포장, 자동차전용도로 면(TL_SPRD_MTRWY), 지면 도로의 가운데 선. bare-roads.mjs가 조각마다 낸다.
채우는 곳: 자동차전용도로 면 안에서 차로가 지나는 자리, 그리고 가운데 선이 포장을 8m 넘게 벗어나고 그 구간의 절반 넘게 빈 도로.
덮인 상판: 땅이 상판보다 높아 상판을 덮은 자리에는 상판의 길을 땅 위 차도로 잇는다. bridge-decks.mjs를 돌린 다음에 이 도구를 돌린다.
빼는 곳: 이미 포장된 곳, 물, 산속, 건물, 길이 따라 올라간 상판의 밑. 상판이 길을 가로지르면 그 밑은 잇는다.
쓰는 곳: game-map/src/world-real/road-paving.json."""
import json
import subprocess
import sys
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from shapely import STRtree, difference, intersection, make_valid, union_all
from shapely.geometry import LineString, Polygon, box

ROOT = Path(__file__).resolve().parents[2]
SIDE = 4       # 자동차전용도로의 차로 끝에서 갓길까지(m)
GAP = 8        # 가운데 선이 포장을 벗어난 길이가 이보다 짧으면 두고 본다(m)
CROSS = 40     # 길이 상판과 겹친 길이가 이보다 짧으면 상판이 길 위를 가로지른다(m)
SEAM = .3      # 이웃한 포장과 겹치는 폭. 사이에 풀 틈이 남지 않는다(m)
THIN = .4      # 이보다 좁은 틈은 버린다(반폭, m)
LEAST = 6      # 이보다 작은 조각은 버린다(m2)
MARKED = {"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified"}  # 차선을 그리는 등급. 연결로를 포함한다
GRID = .01     # 겹치기 계산의 격자(m)


def surface(shape):
    """면만 남긴다. 겹친 외곽을 바로잡을 때 생기는 선과 점은 버린다."""
    return union_all([p for p in getattr(shape, "geoms", [shape]) if p.area > 0], grid_size=GRID)


def cut(a, b):
    return surface(difference(a, b, grid_size=GRID))


def meet(a, b):
    return surface(intersection(a, b, grid_size=GRID))


def faces(items):
    return [surface(make_valid(Polygon(i["ring"], i["holes"]))) for i in items if len(i["ring"]) > 3]


def ring(line):
    """10cm 정수로 x, z를 번갈아 적는다. 끝점은 첫 점과 같아 뺀다."""
    return [round(v * 10) for x, z in line.coords[:-1] for v in (x, z)]


def polygons(shape):
    return [p for p in getattr(shape, "geoms", [shape]) if p.geom_type == "Polygon" and p.area >= LEAST]


def fill(text):
    row = json.loads(text)
    lanes = [(l, LineString(l["line"]), l["width"] or 6) for l in row["lanes"] if len(l["line"]) > 1 and not l["tunnel"] and not l["bridge"] and l["role"].removesuffix("_link") in MARKED]
    dry = [s for s in faces(row["paved"] + row["off"]) if not s.is_empty]
    taken = dry + [s for s in faces(row["water"]) if not s.is_empty]
    found, tally, tile = [], defaultdict(float), box(*[-row["half"]] * 2, *[row["half"]] * 2)
    for deck in row["buried"]:
        # 2m 칸의 톱니를 펴고 상판의 외곽에 맞춘다. 상판보다 높은 땅은 물 외곽 안이라도 마른 땅이다.
        over = meet(union_all([box(*r) for r in deck["rows"]]).buffer(3).buffer(-2), meet(faces([deck])[0], tile))
        bare = [p for p in polygons(cut(over, union_all([s for s in dry if s.intersects(over)])).buffer(-THIN).buffer(THIN)) if p.area >= 4 * LEAST]
        tally["덮인 상판"] += sum(p.area for p in bare)
        found += bare
    if not lanes and not found:
        return None
    decks = faces([{"ring": d, "holes": []} for d in row["decks"]])
    tree = STRtree(taken)
    motorway = surface(union_all(faces(row["motorways"]), grid_size=GRID)) if row["motorways"] else None
    for lane, line, width in lanes:
        reach = meet(line.buffer(width / 2 + SIDE, cap_style="flat"), tile)
        if reach.is_empty:
            continue
        above = [d for d in decks if intersection(line, d).length > CROSS]
        near = union_all([*[taken[i] for i in tree.query(reach, predicate="intersects")], *above], grid_size=GRID)
        parts = []
        if motorway:
            parts.append(meet(reach, motorway))
        out = difference(line.intersection(tile), near)
        for run in getattr(out, "geoms", [out]):
            if run.geom_type != "LineString" or run.length < GAP:
                continue
            bed = meet(run.buffer(width / 2, cap_style="flat"), tile)
            if cut(bed, near).area >= bed.area / 2:
                parts.append(bed)
        for part in parts:
            bare = polygons(cut(part, near).buffer(-THIN).buffer(THIN))
            if bare:
                tally[lane["role"]] += sum(p.area for p in bare)
                found += [meet(p.buffer(SEAM, join_style="mitre"), part) for p in bare]
    laid = polygons(union_all(found, grid_size=GRID).simplify(.2)) if found else []
    return (row["id"], sum(p.area for p in laid), dict(tally), [[ring(p.exterior), *[ring(h) for h in p.interiors if Polygon(h).area >= 1]] for p in laid]) if laid else None


def main():
    text = Path(sys.argv[1]).read_text() if len(sys.argv) > 1 else subprocess.run(["node", str(ROOT / "tools/geography/bare-roads.mjs")], check=True, capture_output=True, text=True).stdout
    with ProcessPoolExecutor(6) as pool:
        found = sorted((r for r in pool.map(fill, text.splitlines(), chunksize=4) if r), key=lambda r: r[0])
    path = ROOT / "src/world-real/road-paving.json"
    path.write_text(json.dumps({r[0]: r[3] for r in found}, separators=(",", ":")) + "\n")
    roles = defaultdict(float)
    for r in found:
        for role, area in r[2].items():
            roles[role] += area
    print(f"조각 {len(found)}개에 면 {sum(len(r[3]) for r in found)}개, {sum(r[1] for r in found):.0f}m2를 채운다. {path.stat().st_size / 1000:.0f}kB")
    print({k: round(v) for k, v in sorted(roles.items(), key=lambda x: -x[1])})
    print([(r[0], round(r[1])) for r in sorted(found, key=lambda r: -r[1])[:15]])


if __name__ == "__main__":
    main()
