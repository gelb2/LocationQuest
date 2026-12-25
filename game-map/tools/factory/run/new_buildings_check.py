"""새 건물(new-buildings.json)이 도로, 물, 다른 건물, 게임 길과 겹치지 않는지 센다. 지도에 걸기 전에 돌리고 모두 0일 때만 건다.

  python run/new_buildings_check.py <조각 폴더> [new-buildings.json] [--drop <겹치는 것을 뺀 목록>]

뺄 옛 도형 가운데 수치지도나 OSM에 지금도 있는 이웃 건물이 섞였는지도 센다(굽기 전 조각을 줄 때만 셀 수 있다. 구운 조각에는 그 도형이 없다).
구운 조각을 주면(--placed) 목록의 건물이 모두 제 조각에 섰는지 센다.
윤곽은 자료마다 1m 안팎 어긋나므로 벽에서 1.5m 안쪽만 견준다. 정본: design/TERRAIN-DATA-CANON.md"""
import argparse
import collections
import gzip
import json
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from new_buildings import surveyed  # noqa: E402

DRIVEN = {"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link"}
INSET = 1.5      # 벽에서 이만큼 안쪽만 견준다
SPOT = 4.0       # 넓이가 이보다 작게 닿은 것은 윤곽 오차다(㎡)
LENGTH = 1.0     # 길이가 이보다 짧게 스친 것은 윤곽 오차다(m)


def load(path):
    zipped = Path(str(path) + ".gz")
    return json.loads(gzip.open(zipped).read() if zipped.is_file() else path.read_text())


def game_roads(path):
    """전투의 도로망(navigation/roads.bin.gz)의 길을 EPSG:5186의 선으로 푼다. 형식은 src/battle/navigation-data.js에 있다."""
    data, at = gzip.open(path).read(), 0

    def integer():
        nonlocal at
        n = shift = 0
        while True:
            byte = data[at]
            at += 1
            n |= (byte & 127) << shift
            shift += 7
            if byte < 128:
                return n >> 1 ^ -(n & 1)

    def series(stride):
        out = []
        for i in range(integer()):
            out.append(integer() + (out[i - stride] if i >= stride else 0))
        return out
    west, north = integer(), integer()
    nodes, links = series(2), series(3)
    return west, north, nodes, links


def iou(a, b):
    cut = a.intersection(b).area
    return cut / (a.area + b.area - cut) if cut else 0


def near_tiles(tile):
    c, r = map(int, tile.split("_"))
    return [f"{c + i}_{r + j}" for i in (-1, 0, 1) for j in (-1, 0, 1)]


class Survey:
    """한 조각의 수치지도와 OSM 윤곽. 조각의 좌표(동쪽 +, 남쪽 +)로 옮긴다."""

    def __init__(self, tile, west, north):
        rows = surveyed(tile)
        self.keys = [q["key"] for q in rows]
        self.shapes = [shapely.transform(q["g"], lambda p: np.column_stack((p[:, 0] - west, north - p[:, 1]))) for q in rows]
        self.tree = STRtree(self.shapes)

    def around(self, shape, but=None):
        """닿는 윤곽. 옛 도형이 바로 그 OSM 윤곽에서 왔으면(but) 저 자신은 지금도 있다는 근거가 못 된다."""
        return [self.shapes[i] for i in self.tree.query(shape, predicate="intersects") if self.keys[i] != but]


def main():
    ask = argparse.ArgumentParser()
    ask.add_argument("tiles", type=Path)
    ask.add_argument("listed", nargs="?", type=Path, default=Path(__file__).parent / "new-buildings.json")
    ask.add_argument("--drop", type=Path)
    ask.add_argument("--placed", action="store_true")
    a = ask.parse_args()
    index = json.loads((a.tiles / "index.json").read_text())
    size, book = index["grid"]["size"], json.loads(a.listed.read_text())
    layers = {}

    def layer(tile, name):
        if (tile, name) not in layers:
            row = index["tiles"].get(tile, {}).get("layers", {}).get(name)
            layers[tile, name] = load(a.tiles / tile / f"{name}-{row[0][:12]}.json")["data"] if row else {}
        return layers[tile, name]

    def shape(item, tile):
        c, r = map(int, tile.split("_"))
        put = lambda ring: [((c + .5) * size + x, (r + .5) * size + z) for x, z in ring]
        g = Polygon(put(item["ring"]), [put(h) for h in item.get("holes") or [] if len(h) > 3])
        return g if g.is_valid else g.buffer(0)
    fresh = [b for b in book["buildings"] if b.get("parts")]
    keys, gone = {b["key"] for b in fresh}, {k for b in fresh for k in b.get("gone", [])}
    west, north, nodes, links = game_roads(a.tiles.parent / "navigation/roads.bin.gz")
    # 도로망의 점은 도시 격자의 북서쪽 모서리에서 잰 미터이고 z는 남쪽이 +다.
    routes = [LineString([(nodes[p * 2], nodes[p * 2 + 1]), (nodes[q * 2], nodes[q * 2 + 1])]) for p, q in zip(links[::3], links[1::3]) if p != q]
    ways = STRtree(routes)
    survey = lru_cache(maxsize=64)(lambda t: Survey(t, west, north))
    outlines = {b["key"]: unary_union([shape(p, b["tile"]) for p in b["parts"]]) for b in fresh}
    order = list(outlines)
    among = STRtree([outlines[k] for k in order])
    rows, met = [], collections.Counter()
    for b in fresh:
        g, inner = outlines[b["key"]], outlines[b["key"]].buffer(-INSET)
        c, r = map(int, b["tile"].split("_"))
        x0, z0, x1, z1 = g.bounds
        near = {f"{i}_{j}" for i in range(int(x0 // size), int(x1 // size) + 1) for j in range(int(z0 // size), int(z1 // size) + 1)}
        water = sum(shape(w, t).intersection(inner).area for t in near for w in layer(t, "surface").get("water", []))
        roads = 0
        for t in near:
            i, j = map(int, t.split("_"))
            for road in layer(t, "mobility").get("roads", []):
                if road["role"] in DRIVEN:
                    for line in road["centerlines"]:
                        if len(line) > 1:
                            roads += LineString([((i + .5) * size + x, (j + .5) * size + z) for x, z in line]).intersection(inner).length
        seen, others = set(), {}
        for t in near:
            for old in layer(t, "structures").get("buildings", []):
                if old["sourceId"] in keys or old["sourceId"] in gone or old["id"] in seen:
                    continue
                seen.add(old["id"])
                area = shape(old, t).intersection(inner).area
                if area > SPOT:
                    others[old["sourceId"]] = round(others.get(old["sourceId"], 0) + area, 1)
        twins = {order[i]: round(outlines[order[i]].intersection(inner).area, 1) for i in among.query(inner, predicate="intersects") if order[i] != b["key"]}
        twins = {k: v for k, v in twins.items() if v > SPOT}
        route = sum(routes[i].intersection(inner).length for i in ways.query(inner, predicate="intersects"))
        still = {}
        if not a.placed:
            for t in near_tiles(b["tile"]):
                for old in layer(t, "structures").get("buildings", []):
                    if old["sourceId"] in b.get("gone", []):
                        s = shape(old, t)
                        # 새 건물과 거의 겹치지 않는데 제 윤곽이 지금의 자료에 그대로 있으면 헐린 건물이 아니다.
                        if s.intersection(g).area < .2 * s.area and any(iou(s, q) >= .5 for q in survey(t).around(s, old["sourceId"])):
                            still[old["sourceId"]] = old.get("floors")
        stood = not a.placed or any(old["sourceId"] == b["key"] for old in layer(b["tile"], "structures")["buildings"])
        hit = {"안 섬": not stood, "지금도 있는 건물을 뺌": still, "물": round(water, 1) if water > SPOT else 0, "도로": round(roads, 1) if roads > LENGTH else 0, "게임 길": round(route, 1) if route > LENGTH else 0, "선 건물": others, "새 건물끼리": twins}
        met.update(name for name, value in hit.items() if value)
        if any(hit.values()):
            rows.append({"key": b["key"], "tile": b["tile"], "name": b.get("name"), "floors": b["floors"], "area": round(g.area), **{k: v for k, v in hit.items() if v}})
    print(json.dumps({"새 건물": len(fresh), "겹치는 건물": len(rows), **{k: met[k] for k in ("안 섬", "지금도 있는 건물을 뺌", "물", "도로", "게임 길", "선 건물", "새 건물끼리")}}, ensure_ascii=False))
    for row in rows:
        print(json.dumps(row, ensure_ascii=False))
    if a.drop:
        bad = {row["key"] for row in rows}
        line = lambda value: json.dumps(value, ensure_ascii=False, separators=(",", ":"))
        a.drop.write_text('{"v":1,"note":' + line(book["note"]) + ',"buildings":[\n' + ",\n".join(line(b) for b in book["buildings"] if b["key"] not in bad) + "\n]}\n")
    raise SystemExit(1 if rows else 0)


if __name__ == "__main__":
    main()
