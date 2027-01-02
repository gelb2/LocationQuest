"""지도에 없는 육교 가운데 자료로 위치·모양·폭·높이가 모두 확인되는 것을 적는다. 정본: design/TERRAIN-DATA-CANON.md#자료값과-표현값

  python verification/bridge-truth/footbridges.py <sources.py가 쓴 파일> <judge.py가 쓴 파일> <서울시 육교정보 OA-22361 csv> <넣을 목록.json> <전체 표.json>

대상은 1:5,000 육교 면(N3A_A0063321) 가운데 지도의 상판이 5분의 1도 덮지 않는 것이다.
넣는 조건: 면이 곧고(최소 사각형의 7할 이상, 긴 변 8m 이상), 면의 짧은 변이 자료의 폭과 1m 안, 긴 변이 자료의 연장과 3m(또는 1할) 안이고,
높이가 있으며 자료끼리 0.3m 안이다. 높이는 1:5,000 HEIG, 1:1,000 `높이`, 서울시 `통행제한높이`이고 상판 밑의 틈이다.
긴 변이 짧은 변의 2배가 안 되면 건너는 방향을 정하지 못해 남긴다. 중심선의 1할 넘게 지도 건물에 들거나, 지도에 선 육교와 3m 안에서 겹쳐도 남긴다.

계단까지 한 면에 그려 곧지 않은 면은 면 안의 가장 긴 곧은 살(rib)을 중심선으로 본다. 살의 길이가 연장과 3m(또는 1할) 안, 폭 8m 이하, 높이 4m 이상이고
살이 차도를 건너며 면의 절반 넘게가 국가기본도에도 있고, 건물이나 선 육교와 부딪치지 않으며 양 끝에 만들어질 계단이 건물에 닿지 않아야 넣는다."""
import collections
import csv
import json
import math
import pickle
import re
import sys
from pathlib import Path

from shapely import STRtree
from shapely import affinity
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "game-map" / "tools" / "geography"))
import viaducts  # noqa: E402


def num(value):
    try:
        value = float(value)
    except (TypeError, ValueError):
        return None
    return value if value > 0 else None


def plain(name):
    return re.sub(r"(보도|육교|\s|\(.*?\))", "", name or "")


def standing(tiles, tile):
    """그 조각에 이미 선 육교의 중심선과 윗면. 이 도구가 넣은 것은 뺀다."""
    path = viaducts.OUT / f"{tile}.json"
    made = json.loads(path.read_text()) if path.is_file() else {}
    gone = set(made.get("noFoot", []))
    mx, my = tiles.middle(tile)
    rows = [r for r in [*(tiles.layer(tile, "street").get("footbridges") or []), *made.get("footbridges", [])] if r["id"] not in gone and not r["id"].startswith("ngii/footbridge/")]
    return [(LineString([(mx + x, my - z) for x, z in r["path"]]), r["deckY"]) for r in rows]


def clashes(tiles, path, clearance):
    """지도의 건물이나 선 육교와 부딪치는 까닭."""
    line = LineString(path)
    middle = line.interpolate(.5, normalized=True)
    tile = tiles.at(middle.x, middle.y)
    if tile not in tiles.where:
        return ["지도 밖"]
    levels = [tiles.ground(*line.interpolate(k / 20, normalized=True).coords[0]) for k in range(21)]
    top = max(g for g in levels if g is not None) + clearance + viaducts.DEPTH["bridge"]
    inside = [g for g, item in tiles.polygons(tile, tiles.layer(tile, "structures")["buildings"]) if item["baseY"] + item["heightM"] > top - viaducts.DEPTH["bridge"] and g.intersects(line)]
    why = []
    if inside and viaducts.unary_union(inside).intersection(line).length > .1 * line.length:
        why.append("지도 건물과 겹침")
    if any(abs(y - top) < 2 and line.intersection(other.buffer(3)).length > .25 * line.length for other, y in standing(tiles, tile)):
        why.append("지도에 선 육교와 겹침")
    return why


def rib(face, width):
    """폭 `width`m의 곧은 띠가 면 안에 가장 길게 눕는 중심선의 두 끝. 면을 2도씩 돌려 가로로 0.5m마다 자른다."""
    erode = max(.3, width / 2 - .7)
    core = face.buffer(-erode, join_style=2)
    if core.is_empty:
        return None
    best, middle = None, face.centroid
    for angle in range(0, 180, 2):
        turned = affinity.rotate(core, -angle, origin=middle)
        x0, y0, x1, y1 = turned.bounds
        y = y0 + .05
        while y < y1:
            hit = turned.intersection(LineString([(x0 - 1, y), (x1 + 1, y)]))
            for part in getattr(hit, "geoms", [hit]):
                if part.geom_type == "LineString" and (best is None or part.length > best[0]):
                    best = part.length, affinity.rotate(part, angle, origin=middle)
            y += .5
    if not best:
        return None
    (ax, ay), (bx, by) = best[1].coords[0], best[1].coords[-1]
    long = best[0] or 1
    ux, uy = (bx - ax) / long, (by - ay) / long
    return [[round(ax - ux * erode, 2), round(ay - uy * erode, 2)], [round(bx + ux * erode, 2), round(by + uy * erode, 2)]]


def stairs_hit(tiles, path, clearance):
    """다리 양 끝 밖의 계단(mapped/footbridges.js의 stairPlan: 디딤판 0.3m, 단높이 0.15m, 참 2.4m, 폭 2.4m)이 지도 건물에 닿는지."""
    line = LineString(path)
    levels = [tiles.ground(*line.interpolate(k / 20, normalized=True).coords[0]) for k in range(21)]
    top = max(g for g in levels if g is not None) + clearance + viaducts.DEPTH["bridge"]
    for end, other in ((path[0], path[-1]), (path[-1], path[0])):
        long = math.dist(end, other)
        ux, uy = (end[0] - other[0]) / long, (end[1] - other[1]) / long
        run = 2.4
        for count in range(2, 401):
            run = count * .3 + 2.4
            ground = tiles.ground(end[0] + ux * run, end[1] + uy * run)
            if ground is None or (top - ground) / count <= .15:
                break
        side = (-uy * 1.2, ux * 1.2)
        far = (end[0] + ux * run, end[1] + uy * run)
        area = Polygon([(end[0] + side[0], end[1] + side[1]), (far[0] + side[0], far[1] + side[1]), (far[0] - side[0], far[1] - side[1]), (end[0] - side[0], end[1] - side[1])])
        tile = tiles.at(*far)
        if tile not in tiles.where:
            return True
        near = {tile, tiles.at(*end)}
        if any(g.intersection(area).area > .5 for t in near if t in tiles.where for g, _ in tiles.polygons(t, tiles.layer(t, "structures")["buildings"])):
            return True
    return False


DRIVEN = re.compile(r"^(motorway|trunk|primary|secondary|tertiary)(_link)?$|^(unclassified|residential|living_street|service)$")


def main():
    sources, judged, register, listed, table = sys.argv[1:]
    s = pickle.load(open(sources, "rb"))
    five = {d["row"]: (g, d) for g, d in s["n5walk"]}
    one, tree = s["n1walk"], STRtree([g for g, _ in s["n1walk"]])
    named = collections.defaultdict(list)
    for row in csv.DictReader(open(register, encoding="cp949")):
        if plain(row["육교명"]):
            named[plain(row["육교명"])].append(row)
    keep, rows, tiles = [], [], viaducts.Tiles()
    basic, based = [g for g, _ in s["basic"]], STRtree([g for g, _ in s["basic"]])
    driven = [g for g, d in s["roads"] if DRIVEN.match(d["kind"] or "")]
    ways = STRtree(driven)
    for back in json.load(open(judged))["back"]:
        if back["from"] != "n5walk" or back["drawn"] >= .2:
            continue
        face, d = five[back["row"]]
        hits = [(one[i][0].intersection(face).area, i) for i in tree.query(face, predicate="intersects")]
        fine = one[max(hits)[1]][1] if hits else {}
        name = fine.get("명칭") or d.get("NAME") or ""
        same = named.get(plain(name), [])
        city = same[0] if len(same) == 1 else {}
        corners = list(face.minimum_rotated_rectangle.exterior.coords)
        first, second = math.dist(corners[0], corners[1]), math.dist(corners[1], corners[2])
        long, wide = max(first, second), min(first, second)
        fill = face.area / face.minimum_rotated_rectangle.area
        widths = [num(d["WIDT"]), num(fine.get("폭")), num(city.get("육교폭"))]
        heights = [num(d["HEIG"]), num(fine.get("높이")), num(city.get("통행제한높이"))]
        width, length = next((v for v in widths if v), None), num(d["LENG"]) or num(fine.get("연장"))
        found = [v for v in heights if v]
        why = []
        if fill < .7 or long < 8:
            why.append("면이 곧지 않음")
        if not width:
            why.append("폭 없음")
        elif abs(wide - width) > 1:
            why.append("면의 폭과 자료 폭이 다름")
        if not length:
            why.append("연장 없음")
        elif abs(long - length) > max(3, .1 * length):
            why.append("면의 길이와 연장이 다름")
        if not found:
            why.append("높이 없음")
        elif max(found) - min(found) > .3:
            why.append("자료의 높이가 다름")
        if not why and long < 2 * wide:
            why.append("건너는 방향을 정하지 못함")
        # 최소 사각형의 짧은 두 변 가운데를 잇는 선이 중심선이다.
        i = 0 if first < second else 1
        middle = lambda k: [round((corners[k][0] + corners[k + 1][0]) / 2, 2), round((corners[k][1] + corners[k + 1][1]) / 2, 2)]
        path = [middle(i), middle(i + 2)]
        if not why:
            why += clashes(tiles, path, found[0])
        elif "면이 곧지 않음" in why and width and width <= 8 and length and found and min(found) >= 4 and max(found) - min(found) <= .3:
            line = rib(face, width)
            if line and abs(math.dist(*line) - length) <= max(3, .1 * length):
                doubts = clashes(tiles, line, found[0])
                if not len(ways.query(LineString(line), predicate="intersects")):
                    doubts.append("살이 차도를 건너지 않음")
                if unary_union([basic[i] for i in based.query(face, predicate="intersects")]).intersection(face).area < .5 * face.area:
                    doubts.append("국가기본도에 없음")
                if not doubts and stairs_hit(tiles, line, found[0]):
                    doubts.append("계단이 건물에 닿음")
                why, path = doubts, line
                long = math.dist(*line)
        c = face.centroid
        rows.append({"n5": d["UFID"], "n1": fine.get("UFID"), "seoul": city.get("육교명"), "name": name, "at": [round(c.x, 1), round(c.y, 1)], "lengthM": round(long, 1), "faceWidthM": round(wide, 1), "fill": round(fill, 2),
                     "width": widths, "height": heights, "length": length, "why": why})
        if not why:
            keep.append({"id": f"ngii/footbridge/{d['UFID']}", "name": name or None, "path": path, "widthM": width, "clearanceM": found[0]})
    json.dump(sorted(keep, key=lambda row: row["id"]), open(listed, "w"), ensure_ascii=False, indent=1)
    json.dump(rows, open(table, "w"), ensure_ascii=False, indent=0)
    print("지도에 없는 육교 면", len(rows), "넣음", len(keep), "남김", collections.Counter(w for r in rows for w in r["why"]).most_common())


if __name__ == "__main__":
    main()
