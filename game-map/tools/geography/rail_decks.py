#!/usr/bin/env python3
"""지상 고가 선로의 상판과 교각을 조각마다 만든다. 정본: design/TERRAIN-DATA-CANON.md#고가-선로

  rail_decks.py    지도에 있는 모든 조각의 고가 선로를 다시 만들고 장부를 적는다
  이어서 node game-map/tools/geography/pier-spots.mjs --rail 로 교각을 차도 밖으로 옮긴다
  rail_decks.py --edges   이미 있는 파일에서 조각 가장자리의 이웃 상판만 다시 적는다

읽는 자료: OpenStreetMap 철도의 bridge=yes(선과 역 구간), 국토지리정보원 교량 면 A0070000의 철도 다리 BRK003(선),
역 구역 A0191221·A0201222(승강장과 지붕의 폭, 지붕만 있는 역의 승강장), 표고점 F0020000·국가기본도(상판의 높이), 지도 조각의 지면·물·건물·이미 선 다리.
  폭: 나란한 선로의 가운데에서 3.6m → 역에서는 승강장과 지붕의 폭까지
  높이: 상판 위 표고점 → 같은 고가의 앞뒤 표고점을 이은 값 → 붙어 있는 고가 → OSM layer마다의 기준값(viaducts.ABOVE)
한강 다리에 놓인 선로는 뺀다. 그 자리는 street-rails.js가 다리에 맞춰 그린다. 지도에 상판이 없는 철교는 강 위까지 잇는다. 지도에 있던 철도 상판은 땅 높이에 깔려 있어 새 상판으로 바꾼다.
쓰는 곳: game-map/src/world-real/rail-decks/<조각>.json, 장부 <캐시>/seoul/factory/run/viaducts/rails.json"""
import collections
import json
import math
import sys

import numpy as np
from shapely.geometry import LineString, MultiLineString, Point, Polygon, box
from shapely.ops import linemerge, substring, unary_union

import viaducts as v

OUT = v.GAME_MAP / "src" / "world-real" / "rail-decks"
EDGE = 3.6        # 바깥 선로의 가운데에서 상판 끝까지(m): 차량 한계 1.6m, 자갈 어깨, 난간
BESIDE = 7.5      # 이보다 가까운 나란한 선로는 한 상판에 놓는다(m)
ISLAND = 18       # 섬식 승강장을 사이에 둔 두 선로의 간격(m)
SHORTEST = 60     # 이보다 짧은 다리는 둑 사이의 굴다리다. 고가로 세우지 않는다(m)
PLATFORM = 1.7    # 선로 가운데에서 승강장 끝까지(m)
STEP_LEFT = 1.5   # 상판 끝이 땅에서 이만큼 뜬 채 선로가 땅 위로 이어지면 둑을 마저 잇는다(m)
GRADE = .035      # 전철 본선의 종단경사 한도
OVER_ROAD = 4.7   # 차도를 건너는 상판의 밑면과 길 사이(m). 도로의 시설한계 4.5m에 포장의 굴곡을 더했다
CLEAR = 4.0       # 땅에서 이만큼 뜬 표고점만 상판에서 잰 점으로 본다(m)
PLAIN = 200       # 표고점도 역도 없는 다리는 이보다 길 때만 세운다(m). 짧은 것은 둑 사이의 굴다리다
HAN = "streams/water/434"
MARGIN = 2400     # 조각의 가장자리에서 이만큼 밖에 있는 이웃의 상판까지 높이를 안다(cm). 단면 사이는 길어야 24m다


def parts_of(geom):
    if geom.is_empty:
        return []
    merged = linemerge(geom) if geom.geom_type == "MultiLineString" else geom
    return [g for g in getattr(merged, "geoms", [merged]) if g.geom_type == "LineString" and g.length > .5]


def chains(lines):
    """끝이 만나고 곧게 이어지는 선을 하나로 잇는다."""
    lines, ends = [list(l.coords) for l in lines], collections.defaultdict(list)
    key = lambda p: (round(p[0], 1), round(p[1], 1))
    for i, line in enumerate(lines):
        ends[key(line[0])].append((i, 0))
        ends[key(line[-1])].append((i, 1))
    turn = lambda a, b: float(np.dot(a, b))

    def way(i, end, reach=8):
        g = LineString(lines[i])
        a, b = (g.interpolate(0), g.interpolate(min(reach, g.length))) if end == 0 else (g.interpolate(g.length), g.interpolate(max(0, g.length - reach)))
        d = np.array([a.x - b.x, a.y - b.y])
        return d / max(np.hypot(*d), 1e-9)  # 끝에서 밖으로
    mate = {}
    for here in ends.values():
        pairs = sorted(((turn(way(*a), way(*b)), a, b) for n, a in enumerate(here) for b in here[n + 1:] if a[0] != b[0]), key=lambda r: r[0])
        for cos, a, b in pairs:
            if cos < -.9 and a not in mate and b not in mate:
                mate[a], mate[b] = b, a
    out, used = [], set()
    for start in range(len(lines)):
        if start in used:
            continue
        # 한쪽 끝까지 거슬러 간 뒤 앞으로 잇는다.
        at, seen = (start, 0), {start}
        while at in mate and mate[at][0] not in seen:
            i, end = mate[at]
            seen.add(i)
            at = (i, 1 - end)
        points, i, end = [], *at
        while i not in used:
            used.add(i)
            row = lines[i] if end == 0 else lines[i][::-1]
            points += row if not points else row[1:]
            follow = mate.get((i, 1 - end))
            if not follow:
                break
            i, end = follow
        out.append(LineString(points))
    return out


def crossings(ray, origin, out, lines, along):
    """수직선이 나란한 선로와 만나는 자리의 옆 거리(왼쪽이 +)."""
    found = []
    for line, _ in lines.near(ray):
        hit = ray.intersection(line)
        for p in getattr(hit, "geoms", [hit]):
            if p.geom_type != "Point":
                continue
            s = line.project(p)
            a, b = line.interpolate(max(0, s - 1)), line.interpolate(min(line.length, s + 1))
            d = np.array([b.x - a.x, b.y - a.y])
            if abs(float(d @ along)) > .9 * max(np.hypot(*d), 1e-9):
                found.append(float((np.array([p.x, p.y]) - origin) @ out))
    return sorted(found)


def load():
    tiles = v.Tiles()
    size = tiles.grid["size"]
    square = lambda t: box(*(w + s * size / 2 for w, s in zip(tiles.middle(t) * 2, (-1, -1, 1, 1))))
    city = unary_union([square(t) for t in tiles.where])
    ways = [w for w in v.osm_ways(city) if w["kind"] in v.RAIL]
    folder = sorted((v.SEOUL / "ngii").glob("continuous-5000-*"))[-1]
    stations = [(g, {"name": r.get("NAME") or None, "roof": code == "A0201222"}) for code in ("A0191221", "A0201222")
                for _, g, r in v.shapefile_rows(next(folder.glob(f"*N3A_{code}.zip"))) if g.intersects(city)]
    faces = [g for g, d in v.ngii_bridges() if d["kind"] == "BRK003" and g.intersects(city)]
    return tiles, city, ways, stations, faces, v.spot_heights(city)


def read_map(tiles, tracks):
    """고가 둘레의 조각에서 물, 다리, 건물, 차도를 읽는다. 읽은 조각의 원본은 바로 놓는다."""
    near = {tiles.at(*p) for l, w in tracks for p in l.segmentize(120).coords}
    near = {f"{x + dx}_{y + dy}" for x, y in (map(int, t.split("_")) for t in near) for dx in (-1, 0, 1) for dy in (-1, 0, 1)} & set(tiles.where)
    settled = json.loads((v.GAME_MAP / "src" / "world-real" / "bridges.json").read_text())
    water, decks, tall, streets, rails = [], [], [], [], []
    for t in sorted(near):
        water += tiles.polygons(t, tiles.layer(t, "surface")["water"])
        fix = settled.get(t, {})
        for g, i in tiles.polygons(t, tiles.layer(t, "mobility")["bridges"]):
            key = i.get("sourceId") or i["id"]
            if key not in fix.get("drop", []) and i.get("deckY") is not None:
                decks.append((g, {"tile": t, "key": key, "name": i.get("name"), "sourceId": i.get("sourceId"), "crossesWater": i.get("crossesWater"), "deckY": fix.get("level", {}).get(key, i["deckY"])}))
        # 역 안의 낮은 건물은 승강장 밑의 역사다. 교각은 그 속에 선다.
        tall += [(g, None) for g, _ in tiles.polygons(t, [i for i in tiles.layer(t, "structures")["buildings"] if i["heightM"] > 13])]
        streets += [(g, None) for g, _ in tiles.polygons(t, [i for i in tiles.layer(t, "street")["roadSurfaces"] if i["role"] != "sidewalk"])]
        mx, my = tiles.middle(t)
        rails += [(LineString([(mx + x, my - z) for x, z in row["path"]]), None) for row in tiles.layer(t, "street").get("records") or [] if row.get("role") == "rail_line" and len(row.get("path") or []) > 1]
        tiles.layer.cache_clear()
    return v.Shapes(water), decks, v.Shapes(tall), v.Shapes(streets), v.Shapes(rails)


def make(tiles, city, ways, stations, faces, spots):
    tracks = [(LineString(w["p"]), w) for w in ways if not w["tunnel"] and LineString(w["p"]).intersects(city)]
    facing = v.Shapes([(f, None) for f in faces])
    # OSM에 bridge가 없어도 수치지도의 철도 다리 면 위에 있으면 고가다. 지하 선로는 이미 뺐다.
    raised = [l for l, w in tracks if w["bridge"]] + [p for l, w in tracks if not w["bridge"] for f, _ in facing.near(l) for p in parts_of(l.intersection(f))]
    water, decks, tall, streets, rails = read_map(tiles, [(l, None) for l in raised])
    han = unary_union([g for g, i in zip(water.geoms, water.data) if i.get("sourceId") == HAN])
    up = v.Shapes([(p, None) for p in parts_of(unary_union(raised))])
    over_han = collections.defaultdict(bool)
    for g, d in decks:
        over_han[d["key"]] |= g.intersection(han).area > g.area * .3
    kept, flat = [], []
    for g, d in decks:
        if not carries(g, up):
            continue
        # 지도의 철도 다리 면은 둑의 땅 높이에 깔려 있다. 한강 다리만 그대로 쓴다.
        (kept if over_han[d["key"]] else flat).append((g, d))
    kept = v.Shapes(kept)
    # 지도에 상판이 없는 철교(당산철교, 마곡대교)는 이 도구가 강 위까지 잇는다. 옆에 긴 다리가 있는 잠실철교는 street-rails.js가 그린다.
    long = v.Shapes([(g, None) for g, d in decks if d.get("crossesWater") and g.length > 520] + [(g, None) for g in kept.geoms])
    bare = [p for l in raised for p in parts_of(l.intersection(han)) if p.length > 100 and not any(g.distance(p.interpolate(.5, normalized=True)) < 40 for g, _ in long.near(p.buffer(40)))]
    open_water = han.difference(unary_union([p.buffer(25) for p in bare])) if bare else han
    held = unary_union([open_water, *(g.buffer(.5) for g in kept.geoms)])
    lost = {"표고점 없는 짧은 다리": 0.}
    context = (tiles, stations, v.Shapes(spots), kept, v.Shapes(decks), han, lost, streets)
    built, *_ = lay(raised, tracks, held, context, [])
    # 표고점이 있는 고가가 땅 위 선로로 이어지면 그 끝을 땅까지 내리는 둑을 더한다.
    built, high, land = lay(raised, tracks, held, context, ramps_of(built, tracks, raised))
    built += landings(built, tracks, raised, tiles, land, high)
    columns = []
    for line in built:
        found, line.lost = v.piers(line, line.h, tiles, tall, streets, water)
        columns += [(line, *row) for row in found]
    hides = collections.defaultdict(list)
    stood = v.Shapes([(l.body, l) for l in built])
    for g, d in flat:
        if v.covered(g, stood) > .4:
            hides[d["tile"]].append(d["key"])
    # 수치지도는 역과 다리 자리의 선로를 뺀다. 빠진 자리는 OSM 선로로 채운다.
    tracks = []
    for line, _ in zip(land.geoms, land.data):
        for piece in [p for l in built if l.line.distance(line) < 60 for p in parts_of(line.intersection(l.body))]:
            known = unary_union([g.buffer(1.4) for g, _ in rails.near(piece.buffer(2))])
            tracks += [p for p in parts_of(piece.difference(known)) if p.length > 3]
    # 지붕만 적힌 고가역은 지붕에서 선로 자리를 뺀 면이 승강장이다.
    platforms, rows = [], list(zip(high.geoms, high.data))
    paths = v.Shapes([(t, None) for t in tracks])
    for geom, data in rows:
        if not data["roof"] or any(not d["roof"] and g.intersection(geom).area > 5 for g, d in rows):
            continue
        near = geom.buffer(3)
        cut = unary_union([t.buffer(PLATFORM, cap_style=2) for t, _ in paths.near(near)] + [r.buffer(PLATFORM - .72, cap_style=2) for r, _ in rails.near(near)])
        for part in getattr(geom.difference(cut).buffer(-.6).buffer(.6, join_style=2), "geoms", None) or [geom.difference(cut).buffer(-.6).buffer(.6, join_style=2)]:
            if part.geom_type == "Polygon" and part.area > 30:
                platforms.append((part.simplify(.1), data["name"]))
    return built, columns, tracks, platforms, high, hides, lost, [d for g, d in flat if d["key"] not in hides[d["tile"]]]


def carries(geom, up):
    """선로와 나란한 상판만 선로를 받친다. 가로지르는 상판은 선로 위의 길이다."""
    axis, _ = v.axis_of(geom)
    d = np.subtract(axis[1], axis[0])
    part = max((p for l, _ in up.near(geom) for p in parts_of(l.intersection(geom))), key=lambda g: g.length, default=None)
    if part is None or part.length < min(20, math.dist(*axis) * .4):
        return False
    e = np.subtract(part.coords[-1], part.coords[0])
    return abs(float(d @ e)) > .85 * np.hypot(*d) * np.hypot(*e)


def lay(raised, tracks, held, context, ramps):
    """고가 선로를 상판으로 묶고 높이를 정한다."""
    tiles, stations, spots, kept, decks, han, lost, streets = context
    whole = unary_union(raised + ramps)
    layers = v.Shapes([(l, int(w["layer"])) for l, w in tracks if w["bridge"] and str(w["layer"] or "").lstrip("-").isdigit()])
    lines = chains(parts_of(whole.difference(held)))
    beside, up = v.Shapes([(l, None) for l in lines]), v.Shapes([(p, None) for p in parts_of(whole)])
    plain = v.Shapes([(p, None) for l, _ in tracks for p in parts_of(l.difference(unary_union([u.buffer(.3) for u, _ in up.near(l)])))])
    # 역 구역: 그 둘레 6m를 지나는 지상 선로의 절반 넘게가 고가이면 고가역이다.
    high = []
    for geom, data in stations:
        around = geom.buffer(6)
        over, flat = (sum(l.intersection(around).length for l, _ in rows.near(around)) for rows in (beside, plain))
        if over > 20 and over > flat:
            high.append((geom, data))
    high, built = v.Shapes(high), []
    for line in sorted(lines, key=lambda l: -l.length):
        area = line.buffer(1)
        taken = [l.body for l in built if l.body.intersects(area)]
        for part in parts_of(line.difference(unary_union(taken)) if taken else line):
            if part.length < (SHORTEST if part.length > line.length - 1 else 25):
                continue
            made = widen(part, beside, high)
            made.layer = layer_of(made, layers)
            made.body = unary_union([q.buffer(.3) for q in made.quads() if q.area > .01])
            built.append(made)
    levels(built, tiles, spots, kept, decks, han, plain, streets)
    keep = []
    for line in built:
        if line.height_from == "기준값" and line.length < PLAIN and not line.station.any():
            lost["표고점 없는 짧은 다리"] += line.length
        else:
            keep.append(line)
    return keep, high, beside


def layer_of(line, layers):
    """상판에 놓인 OSM 선로의 층(1~3). 적히지 않았으면 1이다."""
    found = collections.Counter()
    for i in range(0, line.n, 4):
        p = Point(*line.p[i])
        for g, layer in layers.near(p.buffer(6)):
            if g.distance(p) < 6:
                found[min(3, max(1, layer))] += 1
    return found.most_common(1)[0][0] if found else 1


def ramps_of(built, tracks, raised):
    """땅에 닿지 못한 끝에서 이어진 땅 위 선로를 종단경사로 내려올 만큼 고른다."""
    up = v.Shapes([(p, None) for p in parts_of(unary_union(raised))])
    ground = v.Shapes([(l, None) for l in chains([p for l, _ in tracks for p in parts_of(l.difference(unary_union([u.buffer(.3) for u, _ in up.near(l)])))])])
    out = []
    for line in built:
        if line.height_from == "기준값":
            continue
        for end, (_, _, why) in line.ends.items():
            left = float(line.h[end] - line.low[end])
            if why != "땅" or left < 1:
                continue
            p, away = Point(*line.p[end]), line.t[end] * (1 if end else -1)
            # 한 상판의 선로마다 이어 내린다.
            for l, _ in ground.near(p.buffer(max(line.left[end], line.right[end]) + 1)):
                s = l.project(p)
                for way in (1, -1):
                    q = l.interpolate(min(max(s + way * 12, 0), l.length))
                    a = l.interpolate(s)
                    d = np.array([q.x - a.x, q.y - a.y])
                    if a.distance(p) < max(line.left[end], line.right[end]) + 1 and np.hypot(*d) > 6 and float(d @ away) > .9 * np.hypot(*d):
                        out += parts_of(substring(l, s, min(max(s + way * (left / GRADE + 24), 0), l.length)))
    return out


def landings(built, tracks, raised, tiles, beside, high):
    """둑을 이어도 땅 위에 뜬 채 끝난 상판을, 이어진 땅 위 선로를 따라 종단경사로 땅에 닿을 때까지 내린다. 닿기 전에 선로가 끝나면 세우지 않는다.
    상판이 서지 않는 25m 미만의 다리(lay)는 땅 위 선로로 본다."""
    up = v.Shapes([(p, None) for p in parts_of(unary_union(raised)) if p.length >= 25])
    ground = v.Shapes([(l, None) for l in chains([p for l, _ in tracks for p in parts_of(l.difference(unary_union([u.buffer(.3) for u, _ in up.near(l)])))])])
    out = []
    for line in sorted(built, key=lambda l: -l.length):
        for end, (_, _, why) in line.ends.items():
            p, away = Point(*line.p[end]), line.t[end] * (1 if end else -1)
            top, reach = float(line.h[end]), max(line.left[end], line.right[end]) + 1
            here = tiles.ground(p.x, p.y)
            probe = Point(p.x + away[0] * 4, p.y + away[1] * 4)
            if why != "땅" or here is None or top - here < STEP_LEFT or any(o is not line and o.body.distance(probe) < 2 for o in built + out):
                continue
            for l, _ in ground.near(p.buffer(reach)):
                if l.distance(p) >= reach:
                    continue
                s = l.project(p)
                way = next((w for w in (1, -1) if heads(l, s, w, away)), None)
                if way is None:
                    continue
                landed = None
                for far in range(4, int((l.length - s if way > 0 else s)) + 1, 4):
                    q = l.interpolate(s + way * far)
                    g = tiles.ground(q.x, q.y)
                    if g is None:
                        break
                    if top - GRADE * far <= g + .3:
                        landed = far
                        break
                if landed is None:
                    continue
                part = substring(l, s, s + way * landed)
                ramp = widen(part, beside, high)
                ramp.ground = np.array([tiles.ground(*q) for q in ramp.p], float)
                ramp.low, ramp.h = ramp.ground, top - GRADE * ramp.along
                ramp.h[-1] = max(ramp.h[-1], ramp.ground[-1] + .1)
                ramp.layer, ramp.height_from, ramp.ends, ramp.station[:] = line.layer, "둑", {}, False
                ramp.body = unary_union([q.buffer(.3) for q in ramp.quads() if q.area > .01])
                out.append(ramp)
                break
    return out


def heads(line, s, way, away):
    """선의 s 자리에서 way(1, -1) 쪽 12m가 away 방향인지."""
    a, q = line.interpolate(s), line.interpolate(min(max(s + way * 12, 0), line.length))
    d = np.array([q.x - a.x, q.y - a.y])
    return np.hypot(*d) > 6 and float(d @ away) > .9 * np.hypot(*d)


def widen(part, tracks, high):
    """선 하나를 따라가며 나란한 선로와 승강장을 담는 폭을 잰다."""
    line = v.Line({"id": "", "kind": "rail", "p": list(part.coords), "nodes": [None] * len(part.coords), "layer": None, "lanes": None, "oneway": "yes", "width": str(EDGE * 2), "name": None})
    line.type, line.station = "viaduct", np.zeros(line.n, bool)
    for i in range(line.n):
        p, out, t = line.p[i], line.out[i], line.t[i]
        ray = LineString([p + out * 45, p - out * 45])
        inside = []
        for geom, _ in high.near(ray):
            for g in getattr(ray.intersection(geom), "geoms", [ray.intersection(geom)]):
                if .5 < g.length < 45:
                    s = sorted(float((np.array(q) - p) @ out) for q in (g.coords[0], g.coords[-1]))
                    inside.append(s)
        between = lambda a, b: any(lo <= a + 3 and hi >= b - 3 or a <= (lo + hi) / 2 <= b for lo, hi in inside)
        off = crossings(ray, p, out, tracks, t)
        lo = hi = 0.
        for x in [x for x in off if x > 0]:
            if x - hi <= BESIDE or x - hi <= ISLAND and between(hi, x):
                hi = x
        for x in reversed([x for x in off if x < 0]):
            if lo - x <= BESIDE or lo - x <= ISLAND and between(x, lo):
                lo = x
        left, right = hi + EDGE, -lo + EDGE
        for a, b in inside:
            if a < left + 3 and b > -right - 3:
                left, right, line.station[i] = max(left, b + .3), max(right, -a + .3), True
        line.left[i], line.right[i] = left, right
    return line


def levels(built, tiles, spots, carried, decks, river, plain, streets):
    """상판 윗면의 높이. 표고점을 지나고, 끝은 이어진 상판이나 땅에 맞춘다."""
    for line in built:
        line.ground = np.array([tiles.ground(*p) if tiles.ground(*p) is not None else np.nan for p in line.p])
        # 강 위에서는 양쪽 둑의 높이를 잇는다.
        if not river.is_empty and river.intersects(line.line):
            line.ground[[river.contains(Point(*p)) for p in line.p]] = np.nan
        ok = np.isfinite(line.ground)
        line.ground = np.interp(line.along, line.along[ok], line.ground[ok]) if ok.any() else np.zeros(line.n)
        # 건물과 상판이 그늘에 둔 얕은 웅덩이는 40m로 고른다.
        line.low = np.array([np.median(line.ground[np.abs(line.along - s) < 20]) for s in line.along])
        found = []
        for p, d in spots.near(line.body):
            s = line.line.project(p)
            z, g = d, float(np.interp(s, line.along, line.low))
            if CLEAR < z - g < 32:
                found.append((s, z))
        line.spots = sorted(found)
    for line in built:
        pins = {}
        for s, z in line.spots:
            pins.setdefault(round(s / 24), []).append((s, z))
        pins = sorted((float(np.median([s for s, _ in row])), float(np.median([z for _, z in row]))) for row in pins.values())
        # 앞뒤의 점과 전철 경사로 이어지지 않는 점은 지붕이나 방음벽, 밑의 길에서 잰 것이다.
        while len(pins) > 2:
            bad = [sum(abs(z - y) > GRADE * 1.6 * abs(s - r) + 1.2 for r, y in pins if abs(r - s) < 400) for s, z in pins]
            if max(bad) == 0:
                break
            del pins[int(np.argmax(bad))]
        line.pins, ends = pins, {}
        for end, at in ((0, 0.), (-1, line.length)):
            p = Point(*line.p[end])
            deck = min(((g.distance(p), d) for g, d in carried.near(p.buffer(4))), key=lambda r: r[0], default=None)
            if deck:
                ends[end] = (at, deck[1]["deckY"], "이어진 상판")
            elif not river.is_empty and river.distance(p) < 4:
                beside = [d["deckY"] for g, d in decks.near(p.buffer(40)) if d.get("crossesWater") and g.length > 520]
                if beside:
                    ends[end] = (at, max(beside), "나란한 한강 다리")
            elif any(l.distance(p) < 1 for l, _ in plain.near(p.buffer(2))):
                ends[end] = (at, float(line.low[end]) + .3, "땅")
        line.ends = ends
        # 땅에 닿는 끝은 경사 한도 안에서만 내린다. 모자란 만큼은 ramps_of가 둑을 잇는다.
        reach = lambda at, z: next((max(z, y - GRADE * abs(s - at)) for s, y in sorted(pins, key=lambda r: abs(r[0] - at))), z)
        ends = line.ends = {end: (at, reach(at, z) if why == "땅" else z, why) for end, (at, z, why) in ends.items()}
        anchors = pins + [(at, z) for at, z, why in ends.values() if pins or why != "땅"]
        anchors.sort()
        if anchors:
            clear = np.interp(line.along, [s for s, _ in anchors], [z - float(np.interp(s, line.along, line.low)) for s, z in anchors])
            # 지도의 한강 철교 상판은 둑 높이에 깔려 있기도 하다. 그 높이를 그대로 끌고 가면 땅에 붙으므로 층의 기준값까지 경사 한도 안에서 올린다.
            if not pins:
                clear = np.where(clear < v.ABOVE[1], v.ABOVE[line.layer], clear)
            line.height_from = "표고점" if pins else "이어진 상판"
            h = np.interp(line.along, [s for s, _ in anchors], [z for _, z in anchors])
            # 마지막 표고점 밖은 땅에서 뜬 높이를 지킨다.
            out = (line.along < anchors[0][0]) | (line.along > anchors[-1][0])
            h[out] = (line.low + clear)[out]
            if not pins:
                h = np.maximum(h, base(line, river) + clear) if len(anchors) == 1 else h
        else:
            line.height_from = ""
            h = base(line, river) + v.ABOVE[line.layer]
        line.h = h
    neighbours(built)
    done = v.Shapes([(l.line, l) for l in built])
    for line in sorted(built, key=lambda l: -l.length):
        # 먼저 정한 긴 상판에 닿는 끝은 그 높이에 맞춘다.
        for end, at in ((0, 0.), (-1, line.length)):
            p = Point(*line.p[end])
            close = [(g.distance(p), o, float(np.interp(g.project(p), o.along, o.h))) for g, o in done.near(p.buffer(8)) if getattr(o, "settled", False) and g.distance(p) < 8]
            if close:
                line.ends[end] = (at, min(close, key=lambda r: r[0])[2], "맞닿은 고가")
        line.settled, h = True, line.h
        for _ in range(4):  # 48m로 고르고 경사를 지킨다
            h = np.array([np.average(h, weights=np.maximum(0, 1 - np.abs(line.along - s) / 48)) for s in line.along])
            h = graded(h, line.along)
        need = line.ground.copy()
        for i in range(line.n):
            across = LineString([line.p[i] + line.out[i] * line.left[i], line.p[i] - line.out[i] * line.right[i]])
            if any(g.intersects(across) for g, _ in streets.near(across)):
                need[i] += OVER_ROAD + v.DEPTH["viaduct"]
        h = np.maximum(h, envelope(need, line.along))
        # 끝의 높이와 땅을 모두 경사 한도 안에서 지킨다. 한도를 지키는 두 선의 큰 값과 작은 값도 한도를 지킨다.
        for at, z, _ in line.ends.values():
            away = GRADE * np.abs(line.along - at)
            h = np.clip(h, z - away, z + away)
        line.h = np.maximum(h, envelope(line.ground + .2, line.along))


def base(line, river):
    """높이를 재는 땅. 강을 건너는 상판은 둔치로 내려가지 않게 양쪽 둑의 꼭대기를 잇는다."""
    if river.is_empty or not river.intersects(line.line):
        return line.low
    top = []
    for x, y in zip(line.along, line.low):
        while len(top) > 1 and (top[-1][1] - top[-2][1]) * (x - top[-2][0]) <= (y - top[-2][1]) * (top[-1][0] - top[-2][0]):
            top.pop()
        top.append((x, y))
    return np.interp(line.along, [x for x, _ in top], [y for _, y in top])


def neighbours(built):
    """표고점이 없는 상판은 붙어 있는 상판의 높이를 잇고, 그것도 없으면 기준값을 쓴다."""
    tree = v.Shapes([(l.line, l) for l in built])
    waiting = [l for l in built if not l.height_from]
    for _ in range(4):
        for line in list(waiting):
            found = {}
            for end, at in ((0, 0.), (-1, line.length)):
                p = Point(*line.p[end])
                for g, o in tree.near(p.buffer(14)):
                    if o is not line and o.height_from:
                        found[at] = float(np.interp(g.project(p), o.along, o.h)) - float(line.low[end])
            if found:
                keys = sorted(found)
                line.h = line.low + np.interp(line.along, keys, [found[k] for k in keys])
                line.height_from = "양옆 고가"
                waiting.remove(line)
    for line in waiting:
        line.height_from = "기준값"
        for end, (at, z, why) in line.ends.items():
            line.h = np.minimum(line.h, z + GRADE * np.abs(line.along - at))


def envelope(h, along):
    """h보다 낮지 않으면서 경사 한도를 지키는 가장 낮은 선."""
    out, step = h.copy(), np.diff(along) * GRADE
    for i in range(1, len(h)):
        out[i] = max(out[i], out[i - 1] - step[i - 1])
    for i in range(len(h) - 2, -1, -1):
        out[i] = max(out[i], out[i + 1] - step[i])
    return out


def graded(h, along):
    """경사 한도 안에서 위로 당긴 값과 아래로 당긴 값의 가운데."""
    return (envelope(h, along) - envelope(-h, along)) / 2


def edges(files, size):
    """상판의 토막은 가운데가 든 조각 하나에만 적힌다. 옆 조각의 선로가 그 위에서도 상판의 높이를 알게 가장자리의 토막을 `beyond`에 적는다. 그리지는 않는다."""
    half, beyond = size * 50, collections.defaultdict(list)
    for t in sorted(files):
        x, y = map(int, t.split("_"))
        for strip in files[t]["strips"]:
            for dx, dy in ((i, j) for i in (-1, 0, 1) for j in (-1, 0, 1) if i or j):
                run, near = None, f"{x + dx}_{y + dy}"
                rows = [[a - dx * half * 2, b - dy * half * 2, c - dx * half * 2, d - dy * half * 2, h, 0] for a, b, c, d, h, _ in strip["p"]]
                for a, b in zip(rows, rows[1:]):
                    if any(min(a[k], a[k + 2], b[k], b[k + 2]) > half + MARGIN or max(a[k], a[k + 2], b[k], b[k + 2]) < -half - MARGIN for k in (0, 1)):
                        run = None
                        continue
                    if run is None:
                        run = {"rail": 1, "p": [a]}
                        beyond[near].append(run)
                    run["p"].append(b)
    return beyond


def write(tiles, built, columns, tracks, platforms, hides):
    """조각마다 상판, 교각, 수치지도에 없는 선로, 새 상판으로 바꾼 납작한 상판의 번호를 적는다."""
    files = collections.defaultdict(lambda: {"v": 1, "tile": None, "drop": [], "strips": [], "piers": [], "tracks": [], "platforms": []})
    cm = lambda value: int(round(value * 100))
    for number, line in enumerate(sorted(built, key=lambda l: tuple(np.round(l.p[0], 1)))):
        a, b = line.edges()
        rows, run = v.thinned(line), None
        for i, j in zip(rows, rows[1:]):
            t = tiles.at(*((line.p[i] + line.p[j]) / 2))
            if t not in tiles.where:
                run = None
                continue
            mx, my = tiles.middle(t)
            point = lambda k: [cm(a[k, 0] - mx), cm(my - a[k, 1]), cm(b[k, 0] - mx), cm(my - b[k, 1]), cm(line.h[k]), 0]
            if run is None or run[0] != t:
                run = (t, {"id": f"rail/{number}/{i}", "name": None, "kind": "viaduct", "rail": 1, "lanes": 0, "oneway": 1, "from": round(float(line.along[i]), 1), "ends": [0, 0], "p": [point(i)]})
                files[t]["strips"].append(run[1])
            run[1]["p"].append(point(j))
    for line, middle, top, o, wide, _ in columns:
        t = tiles.at(*middle)
        if t in tiles.where:
            mx, my = tiles.middle(t)
            files[t]["piers"].append([cm(middle[0] - mx), cm(my - middle[1]), cm(top), round(math.degrees(math.atan2(-o[1], o[0])) % 180, 1), cm(wide)])
    for track in tracks:
        # 40m마다 끊어 가운데가 든 조각에 준다.
        for k in range(count := max(1, round(track.length / 40))):
            part = substring(track, track.length * k / count, track.length * (k + 1) / count).simplify(.03)
            middle = part.interpolate(.5, normalized=True)
            t = tiles.at(middle.x, middle.y)
            if t in tiles.where:
                mx, my = tiles.middle(t)
                files[t]["tracks"].append([value for x, y in part.coords for value in (cm(x - mx), cm(my - y))])
    for geom, name in platforms:
        middle = geom.representative_point()
        t = tiles.at(middle.x, middle.y)
        if t in tiles.where:
            mx, my = tiles.middle(t)
            ring = lambda r: [[round(x - mx, 2), round(my - y, 2)] for x, y in r.coords]
            files[t]["platforms"].append({"name": name, "point": [round(middle.x - mx, 2), round(my - middle.y, 2)], "ring": ring(geom.exterior), "holes": [ring(r) for r in geom.interiors]})
    for t, keys in hides.items():
        files[t]["drop"] = sorted(keys)
    save(files, tiles.grid["size"], set(tiles.where))
    return files


def save(files, size, known):
    for t, runs in edges(files, size).items():
        if t in known:
            files.setdefault(t, {"v": 1, "tile": None, "drop": [], "strips": [], "piers": [], "tracks": [], "platforms": []})["beyond"] = runs
    OUT.mkdir(parents=True, exist_ok=True)
    for path in OUT.glob("*.json"):
        if path.stem not in files:
            path.unlink()
    for t, data in files.items():
        data["tile"] = t
        (OUT / f"{t}.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")


def main():
    if sys.argv[1:] == ["--edges"]:
        files, tiles = {p.stem: json.loads(p.read_text()) for p in OUT.glob("*.json")}, v.Tiles()
        alone = {t for t, data in files.items() if data.pop("beyond", None) and not any(data[key] for key in ("strips", "piers", "tracks", "platforms", "drop"))}
        files = {t: data for t, data in files.items() if t not in alone}
        return save(files, tiles.grid["size"], set(tiles.where))
    if len(sys.argv) > 1:
        raise SystemExit(__doc__)
    tiles, *rest = load()
    built, columns, tracks, platforms, high, hides, lost, stay = make(tiles, *rest)
    files = write(tiles, built, columns, tracks, platforms, hides)
    ledger = {
        "상판 길이(m)": round(sum(l.length for l in built)), "교각": len(columns), "지붕에서 만든 승강장": len(platforms), "채운 선로 길이(m)": round(sum(t.length for t in tracks)), "조각": len(files), "고가역 구역": len(high.geoms),
        "높이 근거(m)": {k: round(sum(l.length for l in built if l.height_from == k)) for k in sorted({l.height_from for l in built})},
        "가장 가파른 경사(%)": round(max(float((np.abs(np.diff(l.h)) / np.maximum(np.diff(l.along), .01)).max()) for l in built) * 100, 1),
        "바꾼 납작한 상판": sum(map(len, hides.values())), "그대로 둔 상판": [[d["tile"], d["key"]] for d in stay], "세우지 않은 짧은 다리(m)": round(sum(lost.values())),
    }
    path = v.CACHE / "seoul" / "factory" / "run" / "viaducts" / "rails.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(ledger, ensure_ascii=False, indent=1) + "\n")
    print(json.dumps(ledger, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
