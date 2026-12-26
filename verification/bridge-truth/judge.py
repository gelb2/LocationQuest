"""지도에 선 다리를 하나씩 원자료와 맞대 적는다. 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리

  python verification/bridge-truth/judge.py <decks.mjs가 쓴 파일> <sources.py가 쓴 파일> <쓸 파일.json>

같은 자료 번호의 조각은 한 다리로 묶는다. 다리마다 자료별로 덮인 비율, 건너는 것(물·개울·도로·선로), 겹친 다른 상판, 자료 도형과의 폭·방향 차이를 적는다."""
import collections
import json
import math
import pickle
import sys

import numpy as np
from shapely import STRtree, make_valid
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

ONE = ("서초", "성북", "은평")


class Rows:
    def __init__(self, rows):
        self.g, self.d = [g for g, _ in rows], [d for _, d in rows]
        self.tree = STRtree(self.g)

    def near(self, geom):
        return [(self.g[i], self.d[i]) for i in self.tree.query(geom, predicate="intersects")]


def axis(geom):
    rect = list(geom.minimum_rotated_rectangle.exterior.coords)
    i = max(range(2), key=lambda k: math.dist(rect[k], rect[k + 1]))
    mid = lambda a, b: ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    return LineString([mid(rect[i - 1], rect[i]), mid(rect[i + 1], rect[(i + 2) % 4])]), math.dist(rect[1 - i], rect[2 - i])


def turn(line):
    (ax, ay), (bx, by) = line.coords[0], line.coords[-1]
    return math.degrees(math.atan2(by - ay, bx - ax)) % 180


def apart(a, b):
    d = abs(a - b) % 180
    return min(d, 180 - d)


def polygons(geom):
    return [g for g in getattr(geom, "geoms", [geom]) if g.geom_type == "Polygon" and g.area > .01]


def lines(geom):
    return [g for g in getattr(geom, "geoms", [geom]) if g.geom_type == "LineString" and g.length > .1]


def main():
    s = pickle.load(open(sys.argv[2], "rb"))
    area = {k: Rows(s[k]) for k in ("city", "n5", "n1", "n1high", "basic", "n5walk", "n1walk")}
    water, brooks, flows = Rows(s["water"]), Rows([*s["brooks"], *s["n1brooks"]]), Rows(s["flows"])
    spans, roads, rails = Rows(s["osm"]), Rows([r for r in s["roads"] if r[1]["tunnel"] in (None, "no")]), Rows([r for r in s["rails"] if r[1]["kind"] in ("rail", "subway", "light_rail") and r[1]["tunnel"] in (None, "no")])
    units = collections.OrderedDict()
    for text in open(sys.argv[1]):
        r = json.loads(text)
        if r["layer"] == "strip":
            rows = r["line"]
            shape = unary_union([make_valid(Polygon([a[:2], b[:2], b[2:4], a[2:4]])) for a, b in zip(rows, rows[1:])])
            centre, y, ground = [[(a[0] + a[2]) / 2, (a[1] + a[3]) / 2] for a in rows], [a[4] for a in rows], r["ground"]
        elif r["layer"] == "bridge":
            shape, centre, y, ground = make_valid(Polygon(r["ring"], r["holes"])), None, [r["y"]], [r["ground"][1]]
        else:
            line = LineString(r["path"])
            shape, centre, y, ground = line.buffer((r.get("width") or 3) / 2, cap_style="flat"), r["path"], [r["y"]], []
        key = f'{r["layer"]}:{r["key"]}'
        u = units.setdefault(key, {"key": key, "layer": r["layer"], "name": r.get("name"), "kind": r.get("kind") or r.get("role"), "foot": r.get("foot"), "lanes": r.get("lanes"), "stones": r.get("stones"), "tiles": [], "shapes": [], "centres": [], "y": [], "ground": [], "water": set()})
        u["tiles"] = sorted({*u["tiles"], r["tile"]})
        u["shapes"].append(shape)
        if centre:
            u["centres"].append(LineString(centre))
        u["y"] += y
        u["ground"] += ground
        u["water"] |= set(r.get("water") or [])
    units = list(units.values())
    for u in units:
        u["shape"] = make_valid(unary_union(u.pop("shapes")))
    tree = STRtree([u["shape"] for u in units])
    for n, u in enumerate(units):
        shape, size = u["shape"], u["shape"].area or 1e-9
        main_ = max(polygons(shape), key=lambda g: g.area, default=None)
        if main_ is None:
            u["bad"] = True
            continue
        line, wide = axis(main_)
        centres = u.pop("centres")
        middle = unary_union(centres) if centres else line
        u["length"], u["width"], way = round(middle.length, 1), round(size / max(middle.length, 1), 1), turn(line)
        c = shape.representative_point()
        u["at"] = [round(c.x, 1), round(c.y, 1)]
        u["area"], u["above"] = round(size), round(float(np.median(u["y"]) - np.median(u["ground"])), 1) if u["ground"] else None
        # 자료별로 덮인 비율
        u["cover"], u["match"] = {}, {}
        for name, rows in area.items():
            hits = [(g, d) for g, d in rows.near(shape) if not (name == "n1high" and "지하" in d.get("구분", ""))]
            if not hits:
                continue
            share = shape.intersection(unary_union([g.buffer(.5) for g, _ in hits])).area / size
            u["cover"][name] = round(share, 2)
            best = max(hits, key=lambda h: h[0].intersection(shape).area)
            both = best[0].intersection(shape).area
            told = max(polygons(best[0]), key=lambda g: g.area, default=None)
            if both > .2 * min(size, best[0].area) and told is not None:
                other, w = axis(told)
                d = best[1]
                u["match"][name] = {"iou": round(both / (size + best[0].area - both), 2), "row": d.get("row", d.get("UFID")), "name": d.get("name") or d.get("NAME") or d.get("명칭") or d.get("arrfc_nm") or None, "kind": d.get("KIND") or d.get("종류") or d.get("arrfckd_se"),
                                    "length": round(other.length, 1), "width": round(w, 1), "turn": round(apart(turn(other), way), 1)}
        on = []
        for g, d in spans.near(shape):
            for part in lines(g.intersection(shape.buffer(2))):
                if part.length > 4 and (apart(turn(part), way) < 30 or part.length > .6 * middle.length):
                    on.append((part, d))
        sure = [g for name, rows in area.items() for g, d in rows.near(shape) if not (name == "n1high" and "지하" in d.get("구분", ""))]
        u["inside"] = round(shape.intersection(unary_union([g.buffer(.5) for g in sure])).area / size, 2) if sure else 0
        walks = [part for rows in (roads, spans) for g, _ in rows.near(shape) for part in lines(g.intersection(shape.buffer(2))) if apart(turn(part), way) < 30]
        u["way"] = round(min(1, unary_union(walks).length / max(middle.length, 1)), 2) if walks else 0
        u["gap"] = {name: round(min((shape.distance(rows.g[i]) for i in rows.tree.query(shape.buffer(40))), default=99), 1) for name, rows in {**area, "osm": spans}.items()}
        if on:
            u["cover"]["osm"] = round(min(1, unary_union([p for p, _ in on]).length / max(middle.length, 1)), 2)
            u["osm"] = sorted({(d["id"], d["kind"], d["layer"] or "1") for _, d in on})
        # 건너는 것
        inner, along_ = shape.buffer(.1), set()
        for rows in (spans, roads):
            for g, d in rows.near(shape):
                if any(p.length > .5 * middle.length and apart(turn(p), way) < 30 for p in lines(g.intersection(inner))):
                    along_ |= {tuple(round(v, 1) for v in p) for p in g.coords}
        def crossing(rows, own=False):
            found = []
            for g, d in rows.near(shape):
                for p in lines(g.intersection(inner)):
                    if apart(turn(p), way) > 25 and p.length > .55 * min(u["width"], wide) and not (own and {tuple(round(v, 1) for v in q) for q in g.coords} & along_ and any(shape.buffer(1).contains(Point(q)) for q in along_ & {tuple(round(v, 1) for v in q) for q in g.coords})):
                        found.append(d)
                        break
            return found
        wet = water.near(shape)
        u["wet"] = round(shape.intersection(unary_union([g for g, _ in wet])).area) if wet else 0
        u["wetFrom"] = sorted({d["from"] for _, d in wet})
        u["brook"], u["flow"] = len(crossing(brooks)), sorted({d["name"] or "" for d in crossing(flows)})
        u["road"] = sorted({d["kind"] for d in [*crossing(roads, True), *crossing(spans, True)] if d["kind"] not in ("rail", "subway", "light_rail")})
        u["rail"] = len(crossing(rails))
        # 겹친 다른 상판
        u["twins"] = []
        for m in tree.query(shape, predicate="intersects"):
            o = units[m]
            if m == n or o.get("bad"):
                continue
            both = shape.intersection(o["shape"]).area
            if both > .3 * min(size, o["shape"].area) and abs(np.median(u["y"]) - np.median(o["y"])) < 4:
                u["twins"].append([o["key"], round(both / size, 2), round(float(np.median(o["y"]) - np.median(u["y"])), 1)])
    # 거꾸로: 자료의 다리마다 지도의 상판이 덮는 비율
    back = []
    for name, rows in area.items():
        for g, d in zip(rows.g, rows.d):
            if name == "n1high" and "지하" in d.get("구분", "") or g.area < 20:
                continue
            hit = [units[m] for m in tree.query(g, predicate="intersects") if not units[m].get("bad")]
            share = g.intersection(unary_union([o["shape"] for o in hit])).area / g.area if hit else 0
            c = g.representative_point()
            back.append({"from": name, "row": d.get("row", d.get("UFID")), "name": d.get("name") or d.get("NAME") or d.get("명칭") or d.get("arrfc_nm") or None, "kind": d.get("KIND") or d.get("종류") or d.get("arrfckd_se"), "area": round(g.area), "drawn": round(share, 2), "at": [round(c.x, 1), round(c.y, 1)]})
    for u in units:
        u["y"], u["water"] = [round(min(u["y"]), 1), round(max(u["y"]), 1)], sorted(u["water"])
        u.pop("ground", None)
        u.pop("centres", None)
        u["ring"] = [[round(x, 1), round(y, 1)] for g in polygons(u["shape"].simplify(.5)) for x, y in g.exterior.coords]
        u.pop("shape")
    json.dump({"units": units, "back": back}, open(sys.argv[3], "w"), ensure_ascii=False)
    print(len(units), collections.Counter((u["layer"], u["key"].split(":")[1].split("/")[0] if "/" in u["key"] else "osm") for u in units))


if __name__ == "__main__":
    main()
