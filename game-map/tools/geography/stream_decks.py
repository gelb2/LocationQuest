#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["numpy", "shapely==2.2.0", "pyproj==3.8.0", "pyshp==3.1.11", "scipy"]
# ///
"""홍제천·청계천·정릉천 위 상판을 양 끝에서 잇는 길의 높이에 놓는다. 정본: design/TERRAIN-DATA-CANON.md#고가도로에-덮인-하천

  uv run game-map/tools/geography/stream_decks.py [--dry]

stream_levels.py가 강바닥을 제 높이로 내린 다음에 돌린다. 상판 둘레는 대부분 물 위라 둘레 땅을 따라가면 상판이 길보다 깊이 꺼진다.
상판을 지나는 길(middles)이나 다리의 두 끝(endpoints)을 밖으로 뻗은 자리의 땅을 읽고, 두 끝의 가운데 높이에 놓되 높은 쪽 길보다 1.5m 넘게 낮추지 않는다.
다시 돌려도 결과가 같다."""
import argparse
from pathlib import Path
import sys

import numpy as np
from shapely import union_all
from shapely.geometry import LineString, Point, Polygon

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import join_water as tiles_of  # noqa: E402
from stream_levels import STREAMS, around, sampler  # noqa: E402
from tiles import SIZE  # noqa: E402

OUTWARD = (4, 8, 12)  # 상판 끝에서 이만큼 밖의 땅을 읽는다(m)
DEEPEST = 1.5  # 높은 쪽 길보다 이만큼 넘게 낮추지 않는다(m). bridge-decks.mjs는 2.5m까지 길을 깎아 잇는다.
OFFICIAL = [465, 466, 467, 517, 519, 207, 468, 208, 210, 249, 250, 251, 639, 661, 662, 663, 667, 212, 213]
MAPPED = [327917406, 327917407, 1442862643, 313518672, 1087705747, 669004516, 1495318077, 64986736, 293012819, 361867799, 537813373, 1430770011, 1500271201, 334288422]
DECKS = {*(f"bridges/{number}:0" for number in OFFICIAL), *(f"osm/way/{number}:0" for number in MAPPED)}


def ends_of(shape, lines):
    """상판의 두 끝에서 밖을 보는 (자리, 방향) 묶음 둘. 상판을 지나는 길이 없으면 외곽을 감싼 직사각형의 짧은 변 가운데를 쓴다."""
    box = list(shape.minimum_rotated_rectangle.exterior.coords)
    sides = sorted(((Point(a).distance(Point(b)), a, b) for a, b in zip(box, box[1:])), key=lambda side: side[0])
    halves = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for _, a, b in sides[:2]]
    if not lines:
        lines = [halves]
    centre, found = shape.centroid, ([], [])
    first = lines[0]
    axis = np.subtract(first[-1], first[0])
    for line in lines:
        for tip, back in ((line[0], line[min(2, len(line) - 1)]), (line[-1], line[max(-3, -len(line))])):
            way = np.subtract(tip, back)
            way = way / (np.hypot(*way) or 1)
            # 길이 상판 안에서 끝나면 상판을 벗어날 때까지 뻗는다.
            out = next((step for step in range(0, 60, 2) if not shape.contains(Point(*(np.add(tip, way * step))))), 60)
            found[int(np.dot(np.subtract(tip, (centre.x, centre.y)), axis) > 0)].append((np.add(tip, way * out), way))
    return found


def main():
    ask = argparse.ArgumentParser()
    ask.add_argument("--dry", action="store_true")
    ask = ask.parse_args()
    identities = sorted({other for tiles in STREAMS.values() for one in tiles for other in around(one)})
    corner = {identity: tuple(SIZE * (int(part) + .5) for part in identity.split("_")) for identity in identities}
    ground, decks, layers = {}, {}, {}
    for identity in identities:
        elevation = tiles_of.read(identity, "elevation")["data"]
        ground[identity] = sampler(elevation, elevation["heights"])
        for name in ("mobility", "edge"):
            layers[identity, name] = tiles_of.read(identity, name)
        x, z = corner[identity]
        for deck in layers[identity, "mobility"]["data"]["bridges"]:
            if deck["id"] in DECKS:
                row = decks.setdefault(deck["id"], {"name": deck.get("name", ""), "rings": [], "lines": [], "was": deck["deckY"]})
                out = lambda points: [(a + x, b + z) for a, b in points]
                row["rings"].append(Polygon(out(deck["ring"])).buffer(.3))
                row["lines"] += [out(way["path"]) for way in deck.get("middles") or []] or ([out(deck["endpoints"])] if deck.get("endpoints") else [])

    def height(point):
        identity = f"{int(point[0] // SIZE)}_{int(point[1] // SIZE)}"
        return ground[identity](point[0] - corner[identity][0], point[1] - corner[identity][1]) if identity in ground else None

    placed = {}
    for identity, row in sorted(decks.items()):
        levels = []
        for tips in ends_of(union_all(row["rings"]), row["lines"]):
            # 상판 위에서 끊긴 차로는 물 위에서 끝난다. 같은 끝의 길 가운데 가장 높은 것이 물가의 길이다.
            read = [[value for step in OUTWARD if (value := height(np.add(at, way * step))) is not None] for at, way in tips]
            if any(read):
                levels.append(max(float(np.median(values)) for values in read if values))
        placed[identity] = round(max(sum(levels) / len(levels), max(levels) - DEEPEST) + .04, 2)
        print(f"  {identity} {row['name']} 두 끝 {'/'.join(f'{level:.1f}' for level in levels)} 상판 {row['was']} → {placed[identity]}")
    old_files, packed, count = [], [], 0
    for (identity, name), document in layers.items():
        changed = 0
        for deck in document["data"].get("bridges") or []:
            if deck.get("id") in placed and abs(deck["deckY"] - placed[deck["id"]]) > .005:
                deck["deckY"] = placed[deck["id"]]
                changed += 1
        count += changed
        if changed and not ask.dry:
            bound = len(tiles_of.INDEX["tiles"][identity]["layers"][name]) > 2
            gone = tiles_of.write(identity, document, name)
            old_files += gone
            packed += [[identity, name]] if bound and gone else []
    print(f"상판 {len(placed)}개, 고친 기록 {count}건")
    if not ask.dry and old_files:
        tiles_of.finish(old_files, packed)


if __name__ == "__main__":
    main()
