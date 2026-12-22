#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["shapely==2.1.2"]
# ///
"""산 터널의 묻힌 구간을 도로 포장에서 뺀다. 정본: design/GRAPHICS-RENDERING-CANON.md#계단사면터널-입구공사장

  uv run game-map/tools/geography/tunnel_paving.py

읽는 자료: 서울 지도 조각의 포장 외곽과 수치지도 터널 면. 묻힌 구간은 tunnel-bodies.mjs가 입구를 내는 코드와 같은 함수로 구한다.
빼는 포장: 넓이의 절반 이상이 묻힌 구간에 있거나 입구를 지나 산속으로 이어지는 것. 산 위를 건너는 다른 길은 그대로 둔다.
쓰는 곳: game-map/src/world-real/tunnel-paving.json. 조각마다 고친 포장의 id와 땅 위에 남는 외곽을 적는다."""
import json
import subprocess
from pathlib import Path

from shapely import make_valid
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[2]
BESIDE = 3     # 포장이 굴의 외곽보다 넓게 적힌 만큼
LEAST = 12     # 이보다 작은 조각은 버린다(m2)


def parts(shape):
    return [p for p in getattr(shape, "geoms", [shape]) if p.geom_type == "Polygon" and p.area >= LEAST and p.buffer(-.6).area > 0]


def ring(line):
    return [[round(x, 1), round(z, 1)] for x, z in line.coords]


def main():
    tiles = json.loads(subprocess.run(["node", str(ROOT / "tools/geography/tunnel-bodies.mjs")], check=True, capture_output=True).stdout)
    out, cut, area = {}, 0, 0
    for tile, row in sorted(tiles.items()):
        bodies = [(make_valid(Polygon(b["ring"])).buffer(BESIDE, cap_style="flat", join_style="mitre"), [Point(d) for d in b["doors"]]) for b in row["bodies"]]
        kept = {}
        for item in row["surfaces"]:
            shape = make_valid(Polygon(item["ring"], item["holes"]))
            under = [body for body, doors in bodies if body.intersects(shape) and (body.intersection(shape).area >= shape.area * .5 or any(shape.distance(d) < .5 for d in doors))]
            if not under:
                continue
            rest = shape.difference(unary_union(under))
            if shape.area - rest.area < 1:
                continue
            kept[item["id"]] = [{"ring": ring(p.exterior), "holes": [ring(h) for h in p.interiors]} for p in parts(rest)]
            cut, area = cut + 1, area + shape.area - rest.area
        if kept:
            out[tile] = kept
    path = ROOT / "src/world-real/tunnel-paving.json"
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"조각 {len(out)}개, 포장 {cut}개에서 {area:.0f}m2를 뺐다. {path.stat().st_size / 1000:.0f}kB")


if __name__ == "__main__":
    main()
