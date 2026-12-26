"""옹벽 진입로로 들린 상판 밑을 지나는 것을 센다. 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리

  python verification/bridge-truth/under.py <목록.json> <전체 표.json>

대상은 빌린 진입로와 상판의 높이가 모두 자료 없이(`layer` 기준값) 정해진 묶음이다. 상판 폭 안에서 도로·보행로·철길(OpenStreetMap), 자전거길·물(지도 조각),
지하차도 입구(터널 길의 끝)를 센다. 상판의 길, 진입로의 길, 상판에 마디로 이어진 길, 같은 층 이상의 다리는 뺀다.
하나라도 있는 묶음은 그대로 두고, 아무것도 없는 묶음의 진입로만 목록에 적는다."""
import json
import sys
from pathlib import Path

from shapely.geometry import LineString, Point

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "game-map" / "tools" / "geography"))
import viaducts as v  # noqa: E402


def main():
    listed, table = sys.argv[1:]
    v.INVENTED["approach"] = []
    borrowed, ways, real, read = [], [], v.approaches, v.osm_ways

    def approaches(group, joining, used):
        out = real(group, joining, used)
        if out:
            borrowed.append((list(group), [int(r.way["id"].removeprefix("ramp/")) for r in out]))
        return out

    def osm_ways(area):
        ways.extend(read(area))
        return ways

    v.approaches, v.osm_ways = approaches, osm_ways
    tiles = v.Tiles()
    built = {l.id for l in v.make(tiles, sorted(tiles.where))[0]}
    drives = v.Shapes([(LineString(w["p"]), w) for w in ways])
    cache = {}

    def areas(footprint, layer, name):
        x0, y0, x1, y1 = footprint.bounds
        for t in {tiles.at(x, y) for x in (x0, x1) for y in (y0, y1)}:
            if t not in tiles.where:
                continue
            if (t, name) not in cache:
                cache[t, name] = v.Shapes(list(tiles.polygons(t, tiles.layer(t, layer).get(name) or [])))
            yield from cache[t, name].near(footprint)

    groups = []
    for group, ramps in borrowed:
        # 진입로를 받아 올린 묶음만 본다. 상판에 자료가 있는 묶음은 그대로 둔다.
        if not all(f"ramp/{i}" in built for i in ramps) or any(l.height_from != "layer 기준값" for l in group):
            continue
        own = {l.way["id"] for l in group} | set(ramps)
        nodes = {n for l in group for n in l.way["nodes"]}
        decks = []
        for line in group:
            footprint = v.unary_union([q for q in line.quads() if q.is_valid])
            under = []
            for geom, w in drives.near(footprint):
                if w["id"] in own or nodes & set(w["nodes"]) or w.get("indoor") not in (None, "no"):
                    continue
                if w["tunnel"]:
                    if w["kind"] not in v.RAIL and any(footprint.intersects(Point(w["p"][k])) for k in (0, -1)):
                        under.append(["지하차도 입구", w["id"]])
                    continue
                if (w["bridge"] and (v.number(w["layer"]) or 1) >= line.layer) or geom.intersection(footprint).length < 1:
                    continue
                under.append(["철길" if w["kind"] in v.RAIL else "보행로" if w["kind"] in v.FOOT else "도로", w["id"], geom.crosses(line.line)])
            for kind, layer, name in (("물", "surface", "water"), ("자전거길", "mobility", "bikePaths")):
                under += [[kind, d["id"]] for g, d in areas(footprint, layer, name) if g.intersection(footprint).area >= 4]
            middle = line.line.interpolate(.5, normalized=True)
            decks.append({"id": line.way["id"], "name": line.way["name"], "layer": line.layer, "above": v.ABOVE.get(int(line.layer)), "from": line.height_from,
                          "ground": [round(float(line.ground.min()), 1), round(float(line.ground.max()), 1)], "top": round(float(line.h.max()), 1),
                          "clear": round(float((line.h - line.ground).max()), 1), "at": [round(middle.x, 1), round(middle.y, 1)], "under": under})
        groups.append({"ramps": ramps, "decks": decks})
    flat = [g for g in groups if not any(d["under"] for d in g["decks"])]
    json.dump(sorted({i for g in flat for i in g["ramps"]}), open(listed, "w"))
    json.dump(groups, open(table, "w"), ensure_ascii=False)
    print("묶음", len(groups), "내림", len(flat), "남김", len(groups) - len(flat), "진입로", len({i for g in flat for i in g["ramps"]}))


if __name__ == "__main__":
    main()
