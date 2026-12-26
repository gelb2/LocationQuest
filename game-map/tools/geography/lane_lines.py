#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["numpy", "shapely==2.2.0", "pyproj", "pyshp"]
# ///
"""집을 지나는 이면도로를 측량한 길로 옮기고 띠를 다시 만든다. 정본: design/TERRAIN-DATA-CANON.md#이면도로의-선

  uv run game-map/tools/geography/lane_lines.py -11_0,-18_0 [--dry] [--out 폴더] [--cache .terrain-cache] [--report 결과.json]
  (이름을 `all`로 주면 서울 조각 전체)

읽는 자료: 조각의 mobility·street·structures 층과 이웃 여덟, 수치지형도 1:5,000의 도로면(A0010000)·도로중심선(A0020000).
선: 도로면 위에서 건물을 지나지 않는 점은 그대로 둔다. 벗어났거나 건물을 지나는 토막은 12m 안의 같은 방향 중심선으로 토막째 옮긴다. 새로 건물을 지나거나 8m 넘게 벌어지는 길은 고르지 않는다.
갈림점은 한 번만 옮겨 함께 쓴다. 조각 가장자리의 점은 가장자리를 따라서만 옮겨 이웃 조각과 같은 자리가 된다.
칠: 화면의 포장이 8m 넘게 받치지 않는 토막만 건물을 뺀 띠로 남긴다. 띠 사이가 24m보다 짧으면 이어 칠하고, 길의 선이 지나지 않는 20㎡ 아래 자투리는 뺀다. widthM은 바꾸지 않는다. 처리한 줄에는 surveyedLine을 적어 다시 옮기지 않는다.
`--out`은 바뀐 mobility 층만 그 폴더에 쓴다. `--dry`는 세기만 한다. 둘 다 없으면 조각을 고쳐 쓴다."""
import argparse
import gzip
import io
import json
import math
import sys
import zipfile
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path

import shapely
from shapely import STRtree, make_valid, prepare, union_all
from shapely.affinity import translate
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.geometry.polygon import orient
from shapely.ops import substring

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import join_water  # noqa: E402
from geometry import coordinates, parts  # noqa: E402

PROJECT = HERE.parents[1]
LANES = {"residential", "living_street", "service", "unclassified"}
PATHS = {"cycleway", "footway", "steps", "path", "pedestrian"}
BLOCKS = json.loads((PROJECT / "src" / "mapped" / "lane-paving.json").read_text())  # 손으로 그린 블록 골목은 건드리지 않는다
DONE = "surveyedLine"
REACH = 12     # 중심선을 찾는 거리(m)
ALIGN = .82    # 같은 방향으로 보는 코사인
STEP = 2       # 선을 재는 간격(m)
JUMP = 8       # 옮긴 이웃한 점이 벌어질 수 있는 거리(m)
GAP = 8        # 포장이 이보다 길게 비면 띠를 남긴다(m)
JOIN = 24      # 띠와 띠 사이가 이보다 짧으면 이어 칠한다(m). 갈림목에서 칠이 토막 나지 않는다
SCRAP = 20     # 길의 선이 지나지 않는 자투리는 이보다 넓어야 칠한다(㎡)
SLIT = 1.5     # 굽은 자리와 갈림점에서 띠 사이에 벌어진 틈을 메우는 반지름(m)
SIMPLE = .25   # 옮긴 선을 고르는 허용 오차(m)
OFF = 10       # 도로면 밖에 그대로 두는 점의 값. 옮긴 점(1~2.2)과 비스듬히 옮겨 가는 점(5)보다 크다
RAMP = 5
BATCH = 40     # 도로면·중심선을 함께 읽는 조각 수
HOUSE = 6      # 선분이 건물 하나를 지날 때 더하는 값. 지나지 않는 길이 있으면 그 길을 고른다
EDGE = .02


def base(identity):
    return identity.split("~")[0]


def target(tile, row):
    return row["role"] in LANES and row.get("source") == "osm" and len(row["ring"]) > 3 and not row.get(DONE) and row["id"] not in BLOCKS.get(tile, {})


def poly(row):
    return make_valid(Polygon(row["ring"], [h for h in row.get("holes", []) if len(h) > 3]))


def key(point):
    """내는 값과 같은 1cm 자리. 고른 점을 처음부터 이 값으로 두고 건물과 견준다."""
    return (round(point[0], 2), round(point[1], 2))


def on_edge(point, half):
    return abs(abs(point[0]) - half) <= EDGE or abs(abs(point[1]) - half) <= EDGE


def framed(line, half):
    """조각 틀을 넘는 자리에 점을 넣는다. 그 점은 이웃 조각의 가장자리 점과 같다."""
    out = [tuple(line[0])]
    for a, b in zip(line, line[1:]):
        cuts = []
        for axis in (0, 1):
            for side in (-half, half):
                if (a[axis] - side) * (b[axis] - side) < 0:
                    t = (side - a[axis]) / (b[axis] - a[axis])
                    cuts.append((t, tuple(side if i == axis else round(a[i] + t * (b[i] - a[i]), 2) for i in (0, 1))))
        out += [p for _, p in sorted(cuts)] + [tuple(b)]
    return [p for i, p in enumerate(out) if not i or math.dist(p, out[i - 1]) > 1e-6]


def direction(line, at):
    a, b = line.interpolate(max(0, at - 1.5)), line.interpolate(min(line.length, at + 1.5))
    n = math.hypot(b.x - a.x, b.y - a.y) or 1
    return (b.x - a.x) / n, (b.y - a.y) / n


class Sheets:
    """면 여러 장. 서울 조각의 면을 모두 합친 뒤 넓히면 느려, 필요한 둘레의 장만 쓴다."""

    def __init__(self, faces):
        self.faces = [p for f in faces for p in parts(f, "Polygon")]
        self.tree = STRtree(self.faces)
        self.wide = {}

    def near(self, point, far):
        return len(self.tree.query(point, predicate="dwithin", distance=far)) > 0

    def around(self, geometry, far=1):
        """`geometry` 둘레의 면을 `far`만큼 넓혀 합친 것."""
        found = []
        for k in self.tree.query(geometry, predicate="dwithin", distance=far):
            if (k, far) not in self.wide:
                self.wide[k, far] = self.faces[k].buffer(far, quad_segs=2)
            found.append(self.wide[k, far])
        return union_all(found)


class Ground:
    """한 조각의 셈에 쓰는 바뀌지 않는 자료: 도로면, 중심선, 건물, 화면의 포장."""

    def __init__(self, face=(), mids=(), houses=(), paved=(), half=480):
        self.half = half
        self.face = Sheets(face)
        self.mids = list(mids)
        self.midtree = STRtree(self.mids)
        self.houses = list(houses)
        inner = [h.buffer(-.5) for h in self.houses]
        self.inner = STRtree(inner)
        self.paved = Sheets(paved)

    def covered(self, point):
        return self.face.near(Point(point), .05)

    def crossed(self, points):
        """선이 지나는 건물. 가장자리 0.5m만 스치는 것은 세지 않는다."""
        if len(points) < 2 or points[0] == points[-1] and len(points) == 2:
            return set()
        return set(self.inner.query(LineString(points), predicate="intersects").tolist())

    def snaps(self, point, ways):
        """12m 안의 같은 방향 중심선 위의 점. 가까운 것부터."""
        here, found = Point(point), []
        for k in self.midtree.query(here, predicate="dwithin", distance=REACH):
            line = self.mids[k]
            at = line.project(here)
            near, way = line.interpolate(at), direction(line, at)
            if any(abs(way[0] * u + way[1] * v) > ALIGN for u, v in ways):
                found.append((here.distance(near), key((near.x, near.y))))
        return sorted(found)

    def node(self, point, ways, crossed_before=frozenset()):
        """갈림점과 끝점이 옮겨 갈 자리. 원래 자리에서 그 자리까지 곧게 가도 건물이 없는 곳만 고른다."""
        if self.covered(point):
            return point
        if on_edge(point, self.half):
            # 가장자리를 따라 옮긴다. 이웃 조각도 같은 자료로 같은 자리를 고른다.
            axis = 0 if abs(abs(point[0]) - self.half) <= EDGE else 1
            low, high = list(point), list(point)
            low[1 - axis] -= REACH
            high[1 - axis] += REACH
            edge, found = LineString([low, high]), []
            for k in self.midtree.query(edge, predicate="intersects"):
                line = self.mids[k]
                for q in parts(line.intersection(edge), "Point"):
                    way = direction(line, line.project(q))
                    if any(abs(way[0] * u + way[1] * v) > ALIGN for u, v in ways):
                        q = key(tuple(point[i] if i == axis else q.coords[0][i] for i in (0, 1)))
                        found.append((math.dist(point, q), q))
            found.sort()
        else:
            found = self.snaps(point, ways)
        # 가장자리의 점은 두 조각이 같은 답을 내야 하므로 건물이 하나도 없어야 한다. 안쪽 점은 이미 선이 지나던 건물은 지나도 된다.
        allowed = set() if on_edge(point, self.half) else crossed_before
        hits = [(self.crossed([point, q]), far, q) for far, q in found]
        hits = [(len(hit), far, q) for hit, far, q in hits if not hit - allowed]
        return min(hits)[2] if hits else point


def densify(points):
    out = [points[0]]
    for a, b in zip(points, points[1:]):
        n = max(1, math.ceil(math.dist(a, b) / STEP))
        out += [key((a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) for i in range(1, n + 1)]
    return out


def widest(points):
    return max((math.dist(a, b) for a, b in zip(points, points[1:])), default=0)


def tidy(points):
    return [p for i, p in enumerate(points) if not i or math.dist(p, points[i - 1]) > .02]


def stretch(ground, points, start, end, allowed):
    """갈림점 사이의 한 토막을 통째로 옮긴다. 점마다의 후보를 이어 값이 가장 작은 길을 고른다."""
    samples = densify(points)
    line = LineString(samples)
    layers, at = [], 0
    for i, p in enumerate(samples):
        at += math.dist(samples[i - 1], p) if i else 0
        if i in (0, len(samples) - 1):
            q = start if not i else end
            layers.append([(q, 0, q != p)])
            continue
        near = [samples[i - 1], p, samples[i + 1]]
        if ground.covered(p) and not ground.crossed(near):
            layers.append([(p, 0, False)])
            continue
        options, taken = [(p, 0 if ground.covered(p) else OFF, False)], []
        for far, q in ground.snaps(p, [direction(line, at)]):
            if any(math.dist(q, other) < 1 for other in taken):
                continue
            taken.append(q)
            options.append((q, 1 + far * .1, True))
            options += [(key((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)), RAMP, True) for t in (1 / 3, 2 / 3)]
            if len(taken) == 3:
                break
        layers.append(options)
    scores, back = [layers[0][0][1]], []
    for i in range(1, len(layers)):
        ax, ay = samples[i][0] - samples[i - 1][0], samples[i][1] - samples[i - 1][1]
        was = math.hypot(ax, ay)
        row, chosen = [], []
        for q, cost, moved in layers[i]:
            steps = []
            for j, (p, _, before) in enumerate(layers[i - 1]):
                if scores[j] == math.inf:
                    continue
                long = math.dist(p, q)
                if (moved or before) and long > JUMP:
                    continue
                turn = 20 if (q[0] - p[0]) * ax + (q[1] - p[1]) * ay < 0 else 0
                steps.append((scores[j] + min(20, .5 * (long - was) ** 2) + turn + 2 * (moved != before), j, moved or before))
            best = (math.inf, 0)
            for score, j, shifted in sorted(steps):
                if score >= best[0]:
                    break
                hit = ground.crossed([layers[i - 1][j][0], q])
                if not shifted or not hit - allowed:
                    best = min(best, (score + HOUSE * len(hit), j))
            row.append(best[0] + cost)
            chosen.append(best[1])
        scores = row
        back.append(chosen)
    if scores[0] == math.inf:
        # 옮긴 갈림점까지 곧게 잇는다. node()가 그 선분에 건물이 없는 것을 확인했다.
        path, moved = densify([start, samples[0]]) + samples[1:-1] + densify([samples[-1], end]), start != samples[0] or end != samples[-1]
        return (tidy(path) if moved else points), moved, widest(path) if moved else 0
    pick, path, moved = 0, [], False
    for i in range(len(layers) - 1, -1, -1):
        path.append(layers[i][pick][0])
        moved |= layers[i][pick][2]
        pick = back[i - 1][pick] if i else 0
    if not moved:
        return points, False, 0
    path = tidy(path[::-1])
    if len(path) < 2:
        return [start, end], True, math.dist(start, end)
    simple = list(LineString(path).simplify(SIMPLE).coords)
    return (simple if not ground.crossed(simple) - ground.crossed(path) else path), True, widest(path)


def relay_lines(ground, lines, fixed):
    """선마다 옮긴 선을 돌려준다. `lines`는 점 목록의 목록, `fixed(point)`는 움직이지 않는 자리다."""
    lines = [framed([tuple(p) for p in line], ground.half) for line in lines]
    seen, ways = Counter(), defaultdict(list)
    for line in lines:
        for i, p in enumerate(line):
            seen[key(p)] += 1
            for other in (line[i - 1] if i else None, line[i + 1] if i + 1 < len(line) else None):
                if other is not None and other != p:
                    n = math.dist(p, other)
                    ways[key(p)].append(((other[0] - p[0]) / n, (other[1] - p[1]) / n))
    nodes, was = {}, set().union(*[ground.crossed(line) for line in lines if len(line) > 1])
    for line in lines:
        for i, p in enumerate(line):
            k = key(p)
            if k not in nodes and (i in (0, len(line) - 1) or seen[k] > 1 or on_edge(p, ground.half) or fixed(p)):
                nodes[k] = p if fixed(p) else ground.node(p, ways[k], was)
    after, log = [], []
    for line in lines:
        cuts = [i for i, p in enumerate(line) if key(p) in nodes]
        whole = []
        for a, b in zip(cuts, cuts[1:]):
            path, moved, step = stretch(ground, line[a:b + 1], nodes[key(line[a])], nodes[key(line[b])], was)
            whole += path if not whole else path[1:]
            log.append((line[a:b + 1], path, moved, step))
        after.append(tidy([(round(x, 2), round(z, 2)) for x, z in whole]))
    return lines, after, nodes, log


def runs(geometry):
    return [g for g in parts(geometry, "LineString") if g.length > 0]


def bare(lines, cover):
    """포장이 받치지 않는 구간을 이어지는 것끼리 묶어, GAP보다 긴 묶음만 (선 번호, 선분)으로 돌려준다. 갈림점을 사이에 둔 것도 한 묶음이다."""
    found = [(i, run) for i, line in enumerate(lines) if len(line) > 1 for run in runs(uncovered(LineString(line), cover))]
    if not found:
        return []
    tree, group = STRtree([r for _, r in found]), list(range(len(found)))

    def root(i):
        while group[i] != i:
            group[i] = group[group[i]]
            i = group[i]
        return i
    for i, (_, run) in enumerate(found):
        for end in (run.coords[0], run.coords[-1]):
            for j in tree.query(Point(end), predicate="dwithin", distance=.05):
                group[root(int(j))] = root(i)
    total = Counter()
    for i, (_, run) in enumerate(found):
        total[root(i)] += run.length
    return [item for i, item in enumerate(found) if total[root(i)] >= GAP]


def longer(line, by=1):
    """양 끝을 곧게 by미터 늘인 선."""
    points = list(line.coords)

    def beyond(near, end):
        step = by / max(math.dist(near, end), 1e-9)
        return end[0] + (end[0] - near[0]) * step, end[1] + (end[1] - near[1]) * step
    return LineString([beyond(points[1], points[0]), *points, beyond(points[-2], points[-1])])


def uncovered(line, *covers):
    """면(Sheets)이나 면 목록이 1m 안에서 받치지 않는 부분."""
    for cover in covers:
        sheets = cover if isinstance(cover, Sheets) else Sheets(cover)
        line = line.difference(sheets.around(line))
        if line.is_empty:
            break
    return line


def between(lines, drawn, half, paved):
    """띠와 띠 사이에 남은 짧은 구간. 화면의 포장이 띠 너비를 거의 다 받치는 자리는 뺀다."""
    if not drawn:
        return []
    rest, ends = runs(union_all(lines).difference(union_all([d.buffer(.02) for d in drawn]))), STRtree(drawn)
    group, found = list(range(len(rest))), defaultdict(list)

    def root(i):
        while group[i] != i:
            i = group[i]
        return i
    for i, a in enumerate(rest):
        for j in range(i):
            if a.distance(rest[j]) < .03:
                group[root(j)] = root(i)
    for i, run in enumerate(rest):
        found[root(i)].append(run)
    out = []
    for group in found.values():
        whole = union_all(group)
        if whole.length > JOIN or len(ends.query(whole, predicate="dwithin", distance=.05)) < 2:
            continue
        band = whole.buffer(half, cap_style="flat", quad_segs=2)
        if band.difference(paved.around(band, 0)).area > .1 * band.area:
            out += [longer(run) for run in group]
    return out


def ring_of(polygon):
    polygon = orient(polygon, sign=1.0)
    point = polygon.representative_point()
    return dict(ring=coordinates(polygon.exterior.coords), holes=[coordinates(h.coords) for h in polygon.interiors if Polygon(h).area >= 1],
                point=[round(point.x, 2), round(point.y, 2)])


def clip_marks(marks, road):
    """기록된 좌표는 그대로 두고 새 차도 밖으로 나간 부분만 뺀다."""
    out = []
    for mark in marks:
        points = mark["points"]
        if mark["type"] in ("text", "fill"):
            middle = [sum(p[i] for p in points) / len(points) for i in (0, 1)]
            if road.covers(Point(middle)):
                out.append(mark)
            continue
        line = LineString(points)
        if road.covers(line):
            out.append(mark)
        else:
            out += [{**mark, "points": coordinates(run.coords)} for run in runs(line.intersection(road)) if run.length >= .5]
    return out


def relay(tile, roads, ground, fixed=lambda p: False):
    """조각의 길 목록을 받아 (새 목록, 잰 값)을 돌려준다. 처리한 줄만 남은 목록을 다시 주면 바뀌지 않는다."""
    groups = {}
    for row in roads:
        if target(tile, row):
            groups.setdefault(base(row["id"]), []).append(row)
    if not groups:
        return roads, None
    names = list(groups)
    owner, source = [], []
    for name in names:
        seen = set()
        for row in groups[name]:
            for line in row.get("centerlines", []):
                text = json.dumps(line)
                if len(line) > 1 and text not in seen:
                    seen.add(text)
                    owner.append(name)
                    source.append(line)
    before, after, nodes, log = relay_lines(ground, source, fixed)
    widths = [groups[name][0]["widthM"] for name in owner]
    half = ground.half
    tilebox = box(-half, -half, half, half)
    drawn = defaultdict(list)
    for i, run in bare(after, ground.paved):
        line = LineString(after[i])
        a, b = sorted((line.project(Point(run.coords[0])), line.project(Point(run.coords[-1]))))
        if b - a < run.length - .5:  # 닫힌 선은 처음과 끝이 같은 점이다
            a, b = 0, line.length
        # 고리에서 빈 구간이 시작점에 닿거나 넘으면 두 거리 사이는 그 반대쪽이다. 그때는 빈 구간을 그대로 쓴다.
        piece = longer(run) if b - a > run.length + .5 else substring(line, max(0, a - 1), min(line.length, b + 1))
        drawn[owner[i]].append(piece)
    routes = {name: union_all([LineString(after[i]) for i, o in enumerate(owner) if o == name and len(after[i]) > 1]) for name in drawn}
    bands = {}
    for name, found in drawn.items():
        half = groups[name][0]["widthM"] / 2
        found = found + between(runs(routes[name]), found, half, ground.paved)
        area = union_all([piece.buffer(half, cap_style="flat", quad_segs=2) for piece in found])
        bands[name] = area.buffer(SLIT, join_style="mitre").buffer(-SLIT, join_style="mitre")
    houses = STRtree(ground.houses)

    def frame(name):
        # 옮긴 갈림점과 원래 틀 밖까지 온 길은 띠도 그만큼 나간다.
        return tilebox.union(union_all([poly(r) for r in groups[name]]).buffer(REACH))

    def less_houses(area):
        near = houses.query(area, predicate="intersects")
        return area.difference(union_all([ground.houses[k] for k in near])) if len(near) else area
    # 집 사이로 떨어져 나간 작은 자투리에는 길의 선이 지나지 않는다. 칠하지 않는다.
    painted = {name: [p for p in parts(less_houses(area).intersection(frame(name)).simplify(SIMPLE), "Polygon") if p.area >= SCRAP or p.area >= 2 and p.intersection(routes[name]).length >= 1] for name, area in bands.items()}
    carriageway = Sheets([*ground.paved.faces, *[p for found in painted.values() for p in found]])
    made = {}
    for name in names:
        rows = groups[name]
        first = {k: v for k, v in rows[0].items() if k != "recorded"}
        first[DONE] = 1
        own = [i for i, o in enumerate(owner) if o == name]
        # 양 끝이 한 자리로 옮겨 점 하나만 남은 짧은 선은 뺀다. 이어짐은 그 자리에서 그대로다.
        first["centerlines"] = [[list(p) for p in after[i]] for i in own if len(after[i]) > 1]
        if first.get("markings"):
            road = union_all([carriageway.around(LineString(m["points"]), .3) for m in first["markings"]])
            first["markings"] = clip_marks(first["markings"], road)
        pieces = painted.get(name)
        if not pieces:
            # 띠가 없다: 선이 포장 위에 있거나 띠가 모두 건물 자리다. 윤곽은 나무와 소품이 피하는 자리로 남긴다.
            first["recorded"] = True
            ribbon = union_all([LineString(after[i]).buffer(first["widthM"] / 2, cap_style="flat", quad_segs=2) for i in own if len(after[i]) > 1]).intersection(frame(name))
            pieces = [p for p in parts(ribbon.simplify(SIMPLE), "Polygon") if p.area >= 2]
        if not pieces:
            made[name] = [{**first, "id": row["id"], "ring": row["ring"], "holes": row["holes"], "point": row["point"], "recorded": True} for row in rows[:1]]
            continue
        made[name] = []
        for n, piece in enumerate(sorted(pieces, key=lambda p: (-p.area, p.bounds))):
            item = {**first, **ring_of(piece), "id": name if len(pieces) == 1 else f"{name}~{n}"}
            if n:
                item["centerlines"] = []
                item.pop("markings", None)
            made[name].append(item)
    out, written = [], set()
    for row in roads:
        if not target(tile, row):
            out.append(row)
        elif base(row["id"]) not in written:
            written.add(base(row["id"]))
            out += made[base(row["id"])]
    return out, measure(tile, ground, roads, groups, before, after, nodes, log, painted)


def measure(tile, ground, roads, groups, before, after, nodes, log, painted):
    """앞뒤를 센다. `길에 든 건물`은 윤곽의 절반 넘게 지금 이면도로 띠에 든 건물이고, 뒤는 그 가운데 도로면과 새 띠에도 절반 넘게 드는 수다.
    `칠 위 건물`은 그 건물 가운데 화면의 칠에 절반 넘게 드는 수다."""
    count = Counter()
    was = set().union(*[ground.crossed(line) for line in before if len(line) > 1])
    now = set().union(*[ground.crossed(line) for line in after if len(line) > 1])
    count["선이 지나는 건물 앞"], count["선이 지나는 건물 뒤"], count["새로 지나는 건물"] = len(was), len(now), len(now - was)
    lanes = [poly(r) for rows in groups.values() for r in rows]
    other = [poly(r) for r in roads if not target(tile, r) and not r.get("recorded") and r.get("source") == "osm" and r["role"] not in PATHS]
    painted = [p for found in painted.values() for p in found]
    old = [*ground.paved.faces, *other, *[g for g, r in zip(lanes, [r for rows in groups.values() for r in rows]) if not r.get("recorded")]]
    sheets = {"lane": lanes, "old": old, "new": [*ground.paved.faces, *other, *painted], "road": [*ground.face.faces, *painted]}
    trees = {name: STRtree(faces) for name, faces in sheets.items()}

    def half_in(house, name):
        near = trees[name].query(house, predicate="intersects")
        return len(near) > 0 and house.intersection(union_all([sheets[name][k] for k in near])).area > .5 * house.area
    for house in ground.houses:
        inner = house.representative_point()
        if house.area > 0 and max(abs(inner.x), abs(inner.y)) <= ground.half and half_in(house, "lane"):
            count["길에 든 건물 앞"] += 1
            count["길에 든 건물 뒤"] += half_in(house, "road")
            count["칠 위 건물 앞"] += half_in(house, "old")
            count["칠 위 건물 뒤"] += half_in(house, "new")
    for points, path, moved, step in log:
        long = LineString(points).length
        count["선 길이 m"] += long
        if moved:
            count["옮긴 토막 길이 m"] += long
        count["8m 넘게 벌어진 자리"] += step > JUMP
    ends = defaultdict(list)
    for points, path, _, _ in log:
        ends[key(points[0])].append(path[0])
        ends[key(points[-1])].append(path[-1])
    count["갈림점"] = sum(len(v) > 1 for v in ends.values())
    count["1m 넘게 갈라진 갈림점"] = sum(len(v) > 1 and max(math.dist(v[0], p) for p in v) > 1 for v in ends.values())
    shown, faces = Sheets([*ground.paved.faces, *painted]), Sheets([*ground.face.faces, *painted])
    for name, cover in (("화면 칠 없는 8m 구간", shown), ("도로면·띠 없는 8m 구간", faces), ("띠를 걷으면 끊기는 8m 구간", ground.face)):
        found = [run for line in after if len(line) > 1 for run in runs(uncovered(LineString(line), cover)) if run.length >= GAP]
        count[name], count[name + " m"] = len(found), sum(r.length for r in found)
    built = STRtree(ground.houses)
    count["건물 밖에서 칠 없는 8m 구간"] = 0
    for line in (LineString(l) for l in after if len(l) > 1):
        for run in runs(uncovered(line, shown)):
            near = built.query(run, predicate="intersects")
            left = run.difference(union_all([ground.houses[k] for k in near]).buffer(1)) if len(near) else run
            count["건물 밖에서 칠 없는 8m 구간"] += any(r.length >= GAP for r in runs(left))
    edges = [[list(p), list(nodes[key(p)])] for line in before for p in line if key(p) in nodes and on_edge(p, ground.half)]
    return dict(count={k: round(v) for k, v in count.items()}, edges=edges)


# ---- 자료 읽기 ----

def around(tile, name):
    """조각과 이웃 여덟의 층. (dx, dz, data)를 돌려준다."""
    col, row = map(int, tile.split("_"))
    for down in (-1, 0, 1):
        for east in (-1, 0, 1):
            other = f"{col + east}_{row + down}"
            if name in join_water.INDEX["tiles"].get(other, {}).get("layers", {}):
                yield east * join_water.SIZE, down * join_water.SIZE, join_water.read(other, name)["data"], other


def centre(tile):
    grid, (east, south) = join_water.INDEX["grid"], map(int, tile.split("_"))
    size = grid["size"]
    return grid["west"] + size * east + size / 2, grid["north"] - size * south - size / 2


def survey(cache, tiles):
    """도로면과 중심선을 EPSG:5186으로 읽는다. 받은 조각 둘레의 것만 남긴다."""
    import shapefile
    from pyproj import Transformer
    half = join_water.SIZE / 2 + 60
    wanted = [box(x - half, y - half, x + half, y + half) for x, y in map(centre, tiles)]
    wtree = STRtree(wanted)
    to, back = Transformer.from_crs(5179, 5186, always_xy=True), Transformer.from_crs(5186, 5179, always_xy=True)
    bounds = back.transform_bounds(*union_all(wanted).bounds)
    asked = STRtree([box(*back.transform_bounds(*w.bounds)) for w in wanted])
    out = {}
    for name, code in (("face", "N3A_A0010000"), ("mid", "N3L_A0020000")):
        archive = zipfile.ZipFile(cache / "seoul" / "ngii" / "continuous-5000-2024" / f"(B021)연속수치지도(서울특별시)_{code}.zip")
        entries = {n.lower(): n for n in archive.namelist()}
        stem = next(n for n in archive.namelist() if n.lower().endswith(".shp"))[:-4]
        reader = shapefile.Reader(encoding="cp949", encodingErrors="replace",
                                  **{p: io.BytesIO(archive.read(entries[f"{stem}.{p}".lower()])) for p in ("shp", "shx")})
        found = []
        for record in reader.iterShapes(bbox=list(bounds)):
            if not record.points or not len(asked.query(box(*record.bbox))):
                continue
            geometry = shapely.transform(shape(record.__geo_interface__), to.transform, interleaved=False)
            if len(wtree.query(geometry, predicate="intersects")):
                found += list(parts(make_valid(geometry), "Polygon" if name == "face" else "LineString"))
        out[name] = (found, STRtree(found))
    return out


def load(tile, measured):
    """한 조각의 Ground, 움직이지 않는 자리, mobility 문서."""
    half = join_water.SIZE / 2
    x, y = centre(tile)
    near = box(-half - 40, -half - 40, half + 40, half + 40)
    wide = box(x - half - 40, y - half - 40, x + half + 40, y + half + 40)

    def local(geometry):
        return shapely.transform(geometry, lambda xy: (xy - (x, y)) * (1, -1))

    def surveyed(name):
        items, tree = measured[name]
        return [local(items[k]) for k in tree.query(wide, predicate="intersects")]
    face = [make_valid(g).intersection(near) for g in surveyed("face")]
    houses, paved, fixed_lines, decks = [], [], [], []
    for dx, dz, data, _ in around(tile, "structures"):
        for row in data["buildings"]:
            if len(row["ring"]) > 3:
                g = translate(poly(row), dx, dz)
                if g.intersects(near):
                    houses.append(g)
    for dx, dz, data, _ in around(tile, "street"):
        for row in [r for r in data["roadSurfaces"] if r["role"] != "sidewalk"] + data["crosswalks"]:
            if len(row["ring"]) > 3:
                g = translate(poly(row), dx, dz)
                if g.intersects(near):
                    paved.append(g)
    for dx, dz, data, other in around(tile, "mobility"):
        for row in data["roads"]:
            if row["role"] in PATHS or row["role"] in LANES and row["id"] not in BLOCKS.get(other, {}):
                continue
            fixed_lines += [translate(LineString(l), dx, dz) for l in row.get("centerlines", []) if len(l) > 1]
            # 큰길의 띠는 화면이 그대로 칠한다.
            if not row.get("recorded") and row.get("source") == "osm" and len(row["ring"]) > 3:
                paved.append(translate(poly(row), dx, dz))
        decks += [translate(poly(row), dx, dz) for row in data["bridges"] if len(row["ring"]) > 3]
    # 큰길·블록 골목과 만나는 점, 다리 상판의 점은 움직이지 않는다.
    tree, deck = STRtree(fixed_lines), union_all(decks).buffer(1)
    prepare(deck)

    def fixed(point):
        here = Point(point)
        return deck.covers(here) or len(tree.query(here, predicate="dwithin", distance=.05)) > 0
    paved = [p for p in paved if p.intersects(near)]
    ground = Ground(face, surveyed("mid"), houses, paved, half)
    return ground, fixed, join_water.read(tile, "mobility")


def apart(results):
    """두 조각이 함께 가진 가장자리 점이 1m 넘게 다른 자리로 갔는지 센다."""
    size = join_water.SIZE
    seen = defaultdict(dict)
    for tile, result in results.items():
        col, row = map(int, tile.split("_"))
        for p, q in result["edges"]:
            seen[(round(col * size + p[0], 1), round(row * size + p[1], 1))][tile] = (col * size + q[0], row * size + q[1])
    shared = [list(v.values()) for v in seen.values() if len(v) > 1]
    return len(shared), sum(max(math.dist(v[0], q) for q in v) > 1 for v in shared)


def main(argv=None):
    ask = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ask.add_argument("tiles", help="쉼표로 잇는 조각 이름, 또는 all")
    ask.add_argument("--dry", action="store_true")
    ask.add_argument("--out", type=Path)
    ask.add_argument("--cache", type=Path, default=PROJECT / ".terrain-cache")
    ask.add_argument("--report", type=Path)
    # 조각 이름이 `-`로 시작한다. 선택지로 읽히지 않게 따로 뺀다.
    argv = list(sys.argv[1:] if argv is None else argv)
    named = [a for a in argv if a == "all" or a.lstrip("-")[:1].isdigit() and "_" in a]
    ask = ask.parse_args([a for a in argv if a not in named] + ["--", *named])
    index = join_water.INDEX["tiles"]
    chosen = sorted(index, key=lambda t: tuple(map(int, t.split("_")))) if ask.tiles == "all" else ask.tiles.split(",")
    missing = [t for t in chosen if t not in index]
    if missing:
        raise SystemExit(f"목록에 없는 조각: {missing}")
    results, total, changed, old, packed = {}, Counter(), [], [], []
    # 조각의 결과는 그 조각의 길과 바뀌지 않는 자료로만 정해진다. 차례와 묶음에 상관없이 같다.
    # 바로 써도 된다. 이웃에서 읽는 큰길·블록 골목·다리는 이 도구가 바꾸지 않는다.
    measured = None
    for at, tile in enumerate(chosen):
        if not at % BATCH:
            measured = None
            measured = survey(ask.cache, chosen[at:at + BATCH])
        if "mobility" not in index[tile]["layers"]:
            continue
        ground, fixed, document = load(tile, measured)
        rows, result = relay(tile, document["data"]["roads"], ground, fixed)
        if result is None:
            continue
        results[tile] = result
        total.update(result["count"])
        changed.append(tile)
        document["data"]["roads"] = rows
        if ask.out:
            content = join_water.encoded(document)
            (ask.out / tile).mkdir(parents=True, exist_ok=True)
            (ask.out / tile / f"mobility-{sha256(content).hexdigest()[:12]}.json.gz").write_bytes(gzip.compress(content, 9, mtime=0))
        elif not ask.dry:
            bound = len(index[tile]["layers"]["mobility"]) > 2
            gone = join_water.write(tile, document, "mobility")
            old += gone
            packed += [[tile, "mobility"]] if bound and gone else []
    if old:
        join_water.finish(old, packed)
    shared, split = apart(results)
    print(f"바뀌는 조각 {len(changed)}/{len(chosen)}개, 이웃과 함께 쓰는 가장자리 점 {shared}곳 중 1m 넘게 어긋난 곳 {split}")
    print(json.dumps(dict(total), ensure_ascii=False))
    if ask.report:
        ask.report.write_text(json.dumps(dict(changed=changed, shared=shared, split=split, total=dict(total), tiles={t: r["count"] for t, r in results.items()}), ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
