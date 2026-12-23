#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["osmium==4.0.2", "pyproj==3.7.1"]
# ///
"""산 터널의 면이 토막으로 적혀 굴 가운데에 난 입구를 고른다. 정본: design/GRAPHICS-RENDERING-CANON.md#계단사면터널-입구공사장

  uv run game-map/tools/geography/tunnel_inner.py [서울 OSM 파일]

읽는 자료: 서울 지도 조각과 터널 목록(입구 자리는 tunnel-bodies.mjs), OpenStreetMap의 차가 다니는 터널 길.
고르는 입구: 터널 길에서 20m 안에 있고 그 길들의 가장 가까운 끝(갱구)에서 100m 넘게 안쪽인 것.
쓰는 곳: game-map/src/world-real/tunnel-inner.json(터널 면 id마다 조각 안 좌표). 그다음 tunnel_paving.py를 돌린다."""
import collections
import json
import math
import subprocess
import sys
from pathlib import Path

import osmium
from pyproj import Transformer

ROOT = Path(__file__).resolve().parents[2]
NEAR, DEEP = 20, 100
DRIVE = {"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "busway",
         "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link"}


def away(q, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    long = dx * dx + dy * dy
    t = max(0, min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / long)) if long else 0
    return math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy)


def main():
    osm = sys.argv[1] if len(sys.argv) > 1 else str(ROOT / ".terrain-cache/seoul/osm/seoul-261211.osm.pbf")
    into = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True)
    ways = []
    for way in osmium.FileProcessor(osm).with_locations().with_filter(osmium.filter.KeyFilter("tunnel")):
        if not way.is_way() or way.tags.get("highway") not in DRIVE or way.tags.get("tunnel") == "no":
            continue
        line = [(n.lon, n.lat) for n in way.nodes if n.location.valid()]
        if len(line) > 1:
            x, y = into.transform([p[0] for p in line], [p[1] for p in line])
            ways.append([(round(a, 1), round(b, 1)) for a, b in zip(x, y)])
    ends = collections.Counter(p for line in ways for p in (line[0], line[-1]))
    portals = [p for p, count in ends.items() if count == 1]

    path = ROOT / "src/world-real/tunnel-inner.json"
    path.write_text("{}\n")  # 거르기 전의 입구를 구한다
    tiles = json.loads(subprocess.run(["node", str(ROOT / "tools/geography/tunnel-bodies.mjs")], check=True, capture_output=True).stdout)
    grid = json.loads((ROOT / "public/cities/seoul/tiles/index.json").read_text())["grid"]
    size, out, count = grid["size"], {}, 0
    for tile, row in sorted(tiles.items()):
        col, line_row = map(int, tile.split("_"))
        for body in row["bodies"]:
            for x, z in body["doors"]:
                q = (grid["west"] + (col + .5) * size + x, grid["north"] - (line_row + .5) * size - z)
                if min(away(q, a, b) for line in ways for a, b in zip(line, line[1:])) < NEAR and min(math.dist(q, p) for p in portals) > DEEP:
                    out.setdefault(body["id"], []).append([round(x, 1), round(z, 1)])
                    count += 1
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"굴 가운데 입구 {count}곳, 터널 면 {len(out)}개.")


if __name__ == "__main__":
    main()
