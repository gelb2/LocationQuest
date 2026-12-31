#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["numpy", "shapely==2.2.0", "pyproj==3.8.0", "pyshp==3.1.11", "osmium==4.4.0"]
# ///
"""땅까지 내려가는 접속교를 본교와 한 높이로 적은 1:5,000 교량 면에서 접속교를 떼어 낸다. 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리

  uv run game-map/tools/geography/cut_approaches.py <TL_SPOT_BRIDGE.zip> <연속수치지도 N3A_A0070000.zip>

서울시 교량 상판(OA-11674)이 끝나는 변에서 자른다. 번호와 높이(deckY)는 그대로 두고 고리와 폭, 길이만 바꾼다.
떼어 낸 접속교의 외곽은 approach-faces.json에 도시 격자(동, 남 m)로 적는다. bridge-decks.mjs가 그 외곽 안의 길을 상판 높이에서
땅까지 내린다(deck-fixes.mjs의 FORKS). 외곽은 수치지도의 원본에서 읽으므로, 이미 자른 상판에 다시 돌려도 같다."""
import json
import math
from hashlib import sha256
from pathlib import Path
import sys

import numpy as np
from pyproj import Transformer
from shapely import make_valid, transform
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.ops import split

sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import coordinates  # noqa: E402
from han_banks import TILES, Tiles, encoded, pack  # noqa: E402
from zipped import zipped_reader  # noqa: E402

# 교량 면 번호 → 상판이 적힌 조각, 서울시 상판의 줄 번호, 그 상판이 끝나는 변의 두 모서리, 접속교의 갈래 사이에서 메울 홈의 두 어깨(EPSG:5186).
CUTS = {
    # 양평교: 국가기본도 교량 면(TRN0600000008SJ1X)도 같은 변에서 끝난다. 그 서쪽은 목동서로와 양평로로 갈라져 땅으로 내려가는 길이다.
    # 두 갈래 사이의 홈은 도로면(A0010000)이 이어진 차도라, 비워 두면 차도 한가운데에 30cm 턱이 선다.
    "bridges/ngii-bridge_area/A0070000-221": ("-22_2", 329, ((189872.0, 548850.6), (189880.3, 548832.9)), ((189836.35, 548823.87), (189836.54, 548815.45))),
}

FACES = Path(__file__).resolve().parent / "approach-faces.json"
TUCK = .3  # 접속교의 외곽을 상판 밑으로 넣는 길이(m). 상판 끝과 땅의 이음매에 틈이 나지 않는다.


def sides(face):
    ring = list(face.minimum_rotated_rectangle.exterior.coords)
    return sorted(math.dist(ring[i], ring[i + 1]) for i in (0, 1))


def halves(face, a, b):
    """`face`를 변 a-b를 지나는 선에서 나눈 조각들."""
    reach = [5 * (q - p) / math.dist(a, b) for p, q in zip(a, b)]
    return split(face, LineString([(a[0] - reach[0], a[1] - reach[1]), (b[0] + reach[0], b[1] + reach[1])])).geoms


def main():
    outlines, tiles, old, packed = zipped_reader(sys.argv[1], encoding="cp949"), Tiles(), [], []
    survey, onto, faces = zipped_reader(sys.argv[2], encoding="cp949"), Transformer.from_crs(5179, 5186, always_xy=True), {}
    for key, (identity, row, (a, b), notch) in CUTS.items():
        city, (x, y) = make_valid(shape(outlines.shape(row).__geo_interface__)), tiles.middle(identity)
        assert all(any(math.dist(p, q[:2]) < .2 for q in city.exterior.coords) for p in (a, b)), f"{key}: 서울시 상판 {row}의 모서리가 아니다"
        layer = tiles.read(identity, "mobility")
        deck = next(item for item in layer["data"]["bridges"] if item["id"] == key)
        face = Polygon([(x + u, y - v) for u, v in deck["ring"]], [[(x + u, y - v) for u, v in hole] for hole in deck["holes"]])
        whole = transform(make_valid(shape(survey.shape(int(key.rsplit("-", 1)[1])).__geo_interface__)), lambda xy: np.column_stack(onto.transform(xy[:, 0], xy[:, 1])))
        _, *arms = sorted(halves(whole, a, b), key=lambda piece: -piece.intersection(city).area)
        arm, west, north = max(arms, key=lambda piece: piece.area), tiles.grid["west"], tiles.grid["north"]
        ring = list(arm.exterior.coords)[:-1]
        first, last = sorted(min(range(len(ring)), key=lambda i: math.dist(ring[i], shoulder)) for shoulder in notch)
        arm = arm.union(Polygon(ring[first:last + 1])).union(LineString([a, b]).buffer(TUCK, cap_style="flat").intersection(whole))
        faces[key] = coordinates([(u - west, north - v) for u, v in arm.exterior.coords])
        print(f"{key} 접속교의 외곽: {arm.area:.0f}㎡, 점 {len(faces[key])}개")
        kept = max(halves(face, a, b), key=lambda piece: piece.intersection(city).area)
        assert kept.contains(Point(x + deck["point"][0], y - deck["point"][1])), f"{key}: 대표점이 남은 상판 밖이다"
        wide, long = sides(kept)
        print(f"{identity} {key} {deck['name']} {deck['deckY']}m: {face.area:.0f}㎡ → {kept.area:.0f}㎡, 폭 {deck['widthM']} → {wide:.1f}, 길이 {deck['lengthM']} → {long:.1f}")
        if face.area - kept.area < 1:
            continue
        local = lambda ring: coordinates([(u - x, y - v) for u, v in ring.coords])
        deck.update(ring=local(kept.exterior), holes=[local(hole) for hole in kept.interiors], widthM=round(wide, 1), lengthM=round(long, 1))
        packed += [[identity, "mobility"]] * (len(tiles.index["tiles"][identity]["layers"]["mobility"]) > 2)
        old += tiles.write(identity, "mobility", layer)
    FACES.write_text(json.dumps(faces, separators=(",", ":")) + "\n")
    if not old:
        return
    (TILES / "index.json").write_bytes(encoded(tiles.index).rstrip(b"\n"))
    pack(packed)
    index = json.loads((TILES / "index.json").read_text())
    index["revision"] = sha256(encoded(index["tiles"])).hexdigest()
    (TILES / "index.json").write_bytes(encoded(index).rstrip(b"\n"))
    for path in old:
        path.unlink()


if __name__ == "__main__":
    main()
