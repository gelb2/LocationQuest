"""전용 모형 하나가 대신하는 건물들의 윤곽을 하나로 합쳐 목록(models/links/<묶음>.json)의 outline에 적는다.

전투의 충돌과 체력, 바닥 그림이 대표 건물의 윤곽을 쓴다. 윤곽은 건물 가운데 점에서 잰 동·남 cm이다(설정의 facts.outline).
떨어진 채 CLOSE_M(목록의 close) 안에 있는 건물은 사이를 메워 잇고, 더 떨어진 작은 건물은 대표 건물의 윤곽을 바꾸지 않고 지도에서만 뺀다.
목록에 foot이 적힌 줄의 윤곽은 모형의 발자국이라 바꾸지 않는다.

cd game-map && node tools/factory/run/absorb-rings.mjs faith | uv run --offline --no-project --with shapely python tools/factory/run/absorb.py
"""
import json
import sys
from pathlib import Path

from shapely.geometry import Polygon
from shapely.ops import unary_union

CLOSE_M = 1.5
LINKS = Path(__file__).resolve().parent.parent / "models" / "links"


def joined(rings, close=CLOSE_M):
    """첫 윤곽을 품은 합친 윤곽."""
    parts = [Polygon(ring).buffer(0) for ring in rings]
    body = unary_union(parts).buffer(close, join_style=2).buffer(-close, join_style=2)
    pieces = list(getattr(body, "geoms", [body]))
    main = max(pieces, key=lambda piece: piece.intersection(parts[0]).area)
    return Polygon(main.exterior).simplify(.05), [round(part.intersection(main).area / part.area, 2) for part in parts]


def centimetres(shape, point):
    ring = [[round((x - point[0]) * 100), round((z - point[1]) * 100)] for x, z in shape.exterior.coords]
    ring[-1] = ring[0]
    return ring


def main():
    made = {}
    for row in json.load(sys.stdin):
        shape, inside = joined(row["rings"], row.get("close") or CLOSE_M)
        made[(row["batch"], row["key"])] = centimetres(shape, row["point"])
        print(row["batch"], row["key"], f"{shape.area:.1f}㎡", "덮은 비율", inside, file=sys.stderr)
    for batch in {batch for batch, _ in made}:
        path, lines = LINKS / f"{batch}.json", []
        for line in path.read_text().split("\n"):
            text = line.strip().rstrip(",")
            row = json.loads(text) if text.startswith("{") else None
            if row and not row.get("foot") and (batch, row["key"]) in made:
                row["outline"] = made[(batch, row["key"])]
                line = " " + json.dumps(row, ensure_ascii=False, separators=(",", ":")) + ("," if line.rstrip().endswith(",") else "")
            lines.append(line)
        path.write_text("\n".join(lines))


main()
