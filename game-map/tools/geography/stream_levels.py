#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["numpy", "scipy", "shapely==2.2.0", "pyproj==3.8.0", "pyshp==3.1.11", "osmium==4.4.0"]
# ///
"""고가도로에 덮인 하천의 물 높이와 둘레 땅을 등고선과 표고점으로 바로잡는다. 정본: design/TERRAIN-DATA-CANON.md#고가도로에-덮인-하천

  uv run game-map/tools/geography/stream_levels.py <서울.osm.pbf> <서울시 등고선.zip> <수치지도 표고점 N3P_F0020000.zip> [--dry]

조각의 물 높이(level)는 위성 표면 모형에서 읽어, 고가도로가 덮은 홍제천·청계천에서는 상판 높이가 적혔다. 땅도 그 높이로 끌어올려졌다.
등고선이 물길을 가로지르는 점의 높이를 이은 선이 물 높이다. 조각의 level은 게임이 섞는 식(tiles.river_level)이 이 선에 가장 가깝도록 정한다.
땅은 지을 때의 셈(elevation.py)을 옛 물 높이와 새 물 높이로 한 번씩 돌려 그 차이만 더한다. 둔치에는 표고점도 넣는다. 땅에 선 것의 바닥 높이도 같은 만큼 옮긴다.
이미 고친 조각에 다시 돌리면 멈춘다."""
import argparse
from collections import Counter
from itertools import combinations
import json
import math
from pathlib import Path
import sys

import numpy as np
import osmium
from pyproj import Transformer
from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator
from scipy.ndimage import gaussian_filter
from shapely import STRtree, box, distance, points, union_all
from shapely.geometry import LineString, Point
from shapely.ops import linemerge

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import join_water as tiles_of  # noqa: E402
from tiles import NORTH, SIZE, WEST, river_level  # noqa: E402
from zipped import zipped_reader  # noqa: E402

# 하천마다 물 높이를 다시 정할 조각. 옛 값은 상판이 섞인 위성 표면 높이다.
STREAMS = {
    "홍제천": {"-17_-3": 35.67, "-17_-2": 32.24, "-18_-3": 31.9, "-18_-2": 29.05, "-19_-2": 25.52, "-19_-1": 25.22, "-20_-1": 22.74},
    "청계천": {"-8_-2": 17.83},
}
GROW, SPACING, PITCH = 160, 8, 12  # build_tiles.py, elevation.py와 같은 값
NEAR = 60  # 물에서 이 안의 표고점을 땅에 넣는다(m)
ON_DECK = 3  # 등고선이 만든 땅보다 이만큼 높은 표고점은 상판이나 둑 위 도로를 잰 것이다(m)


def middle(identity):
    col, row = map(int, identity.split("_"))
    return WEST + SIZE * (col + .5), NORTH - SIZE * (row + .5)


def around(identity, reach=1):
    col, row = map(int, identity.split("_"))
    return [f"{col + a}_{row + b}" for b in range(-reach, reach + 1) for a in range(-reach, reach + 1) if f"{col + a}_{row + b}" in tiles_of.INDEX["tiles"]]


class Sources:
    def __init__(self, contours, spots, area):
        to = Transformer.from_crs(5174, 5186, always_xy=True)
        window = to.transform_bounds(*area.bounds, direction="INVERSE")
        self.lines, self.heights = [], []
        for record in zipped_reader(contours, encoding="cp949").iterShapeRecords():
            left, low, right, top = record.shape.bbox
            if left > window[2] or right < window[0] or low > window[3] or top < window[1]:
                continue
            corners, starts = np.array(record.shape.points), [*record.shape.parts, len(record.shape.points)]
            for first, last in zip(starts, starts[1:]):
                if last - first > 1:
                    self.lines.append(LineString(np.column_stack(to.transform(corners[first:last, 0], corners[first:last, 1]))))
                    self.heights.append(float(record.record["HEIGHT"]))
        self.tree = STRtree(self.lines)
        rows = [(*record.shape.points[0], float(record.record["NUME"])) for record in zipped_reader(spots, encoding="cp949").iterShapeRecords()]
        # 수치지도의 좌표계는 5179다. 받은 파일에 적힌 대로 바꿔 읽는다.
        rows = np.array(rows)
        if rows[:, 0].max() > 600000:
            rows[:, 0], rows[:, 1] = Transformer.from_crs(5179, 5186, always_xy=True).transform(rows[:, 0], rows[:, 1])
        self.spots = rows[(rows[:, 0] > area.bounds[0]) & (rows[:, 0] < area.bounds[2]) & (rows[:, 1] > area.bounds[1]) & (rows[:, 1] < area.bounds[3])]

    def samples(self, identity):
        """elevation.py contour_ground가 등고선에서 뽑는 점(조각의 좌표)."""
        x, y = middle(identity)
        reach = SIZE / 2 + GROW
        frame, at, levels = box(x - reach, y - reach, x + reach, y + reach), [], []
        for index in self.tree.query(frame, "intersects"):
            for line in tiles_of.parts(self.lines[index].intersection(frame), "LineString"):
                for step in range(max(1, int(line.length // SPACING)) + 1):
                    point = line.interpolate(min(line.length, step * SPACING))
                    at.append((point.x - x, y - point.y))
                    levels.append(self.heights[index])
        return at, levels


def courses(pbf):
    """하천 이름마다 가운데 선(EPSG:5186)."""
    to, found = Transformer.from_crs(4326, 5186, always_xy=True), {name: [] for name in STREAMS}
    for way in osmium.FileProcessor(str(pbf), osmium.osm.NODE | osmium.osm.WAY).with_locations().with_filter(osmium.filter.KeyFilter("waterway")):
        if way.is_way() and way.tags.get("name") in found and way.tags["waterway"] in ("river", "stream", "canal"):
            corners = [(node.location.lon, node.location.lat) for node in way.nodes if node.location.valid()]
            found[way.tags["name"]].append(LineString([to.transform(*corner) for corner in corners]))
    joined = {name: union_all(lines) for name, lines in found.items()}
    joined = {name: linemerge(line) if line.geom_type == "MultiLineString" else line for name, line in joined.items()}
    return {name: max(getattr(line, "geoms", [line]), key=lambda part: part.length) for name, line in joined.items()}


def faces_of(chosen):
    """조각의 넓은 물(EPSG:5186)."""
    faces = []
    for identity in chosen:
        x, y = middle(identity)
        out = lambda path: [(x + a, y - b) for a, b in path]
        faces += [tiles_of.only(tiles_of.shape({"ring": out(row["ring"]), "holes": [out(hole) for hole in row["holes"]]})) for row in tiles_of.read(identity, "surface")["data"]["water"] if row["role"] != "stream"]
    return union_all(faces)


def profile(line, sources):
    """물길을 따라간 거리와 물 높이. 등고선이 물길을 가로지르는 점이다."""
    found = []
    for index in sources.tree.query(line, "intersects"):
        crossing = line.intersection(sources.lines[index])
        found += [(line.project(point), sources.heights[index]) for point in getattr(crossing, "geoms", [crossing]) if point.geom_type == "Point"]
    found.sort()
    if found[0][1] < found[-1][1]:
        raise SystemExit("물길이 거꾸로 이어졌다")
    # 다리 밑에서 등고선이 되돌아온 곳은 하류로 갈수록 낮아지게 고른다.
    at, height = zip(*found)
    return np.array(at), np.minimum.accumulate(height)


def weights(x, y, known):
    """river_level이 이 점에서 조각마다 주는 무게."""
    u, v = (x - WEST) / SIZE - .5, (NORTH - y) / SIZE - .5
    col, row = math.floor(u), math.floor(v)
    a, b = u - col, v - row
    found = {f"{col + dc}_{row + dr}": w for dc, dr, w in ((0, 0, (1 - a) * (1 - b)), (1, 0, a * (1 - b)), (0, 1, (1 - a) * b), (1, 1, a * b)) if w > 0 and f"{col + dc}_{row + dr}" in known}
    total = sum(found.values())
    return {key: w / total for key, w in found.items()} if total else {}


def solve(name, line, sources, levels):
    """조각마다의 물 높이. 물길 20m마다의 높이에 가장 가깝게 맞춘다."""
    chosen = list(STREAMS[name])
    water = faces_of(chosen)
    at, height = profile(line, sources)
    known, rows, want = set(levels), [], []
    square = union_all([box(x - SIZE / 2, y - SIZE / 2, x + SIZE / 2, y + SIZE / 2) for x, y in map(middle, chosen)]).intersection(water.buffer(5))
    for along in np.arange(at[0], at[-1], 20):
        point = line.interpolate(along)
        if square.distance(point) > 1:
            continue
        share = weights(point.x, point.y, known)
        rows.append([share.get(key, 0) for key in chosen])
        want.append(np.interp(along, at, height) - sum(levels[key] * w for key, w in share.items() if key not in chosen))
    # 물길이 거의 닿지 않는 조각은 가장 가까운 자리의 물 높이로 끌어 둔다.
    pull = .15
    for index, key in enumerate(chosen):
        rows.append([pull if other == index else 0 for other in range(len(chosen))])
        want.append(pull * np.interp(line.project(Point(middle(key))), at, height))
    fitted = np.linalg.lstsq(np.array(rows), np.array(want), rcond=None)[0]
    left = np.array(rows[:-len(chosen)]) @ fitted - want[:-len(chosen)]
    print(name, f"물길 {line.length:.0f}m, 등고선 교차 {[(int(a), float(h)) for a, h in zip(at, height)]}")
    print("  조각의 물 높이", {key: (STREAMS[name][key], round(float(value), 2)) for key, value in zip(chosen, fitted)}, f"선과의 차이 가운데 {np.median(abs(left)):.2f}m, 최대 {abs(left).max():.2f}m")
    return {key: round(float(value), 2) for key, value in zip(chosen, fitted)}, water


def lattice(document):
    x, z = np.meshgrid(document["origin"][0] + np.arange(document["cols"]) * PITCH, document["origin"][1] + np.arange(document["rows"]) * PITCH)
    return np.column_stack([x.ravel(), z.ravel()])


def rebuilt(identity, document, samples, wets, levels, local):
    """지은 그대로의 땅. 구역을 나눠 지어 이웃 조각의 물 높이가 아직 없던 때가 있으므로, 빠진 이웃을 바꿔 가며 물가의 실제 땅과 가장 맞는 것을 고른다.
    이웃에만 있는 물은 이 조각에서 좁은 하천으로 보였을 수도 있어, 제 물만 넣은 것도 견준다(`wets`)."""
    wet = wets[0]
    nearby = [key for key in around(identity) if key in levels and key != identity]
    if wet.is_empty or not nearby:
        return ground(document, samples, wet, local(river_level(levels))), (), wet
    grid, half = lattice(document), SIZE / 2
    away, own = distance(wet, points(grid)), (abs(grid) < half).all(axis=1)
    close = own & (away < max(30, away[own].min() + 60))
    if not close.any():
        return ground(document, samples, wet, local(river_level(levels))), (), wet
    real, best = np.array(document["heights"]), None
    for size in range(len(nearby) + 1):
        for missing in combinations(nearby, size):
            for held in wets if not size or not wets[-1].is_empty else wets[:1]:
                values = ground(document, samples, held, local(river_level({key: value for key, value in levels.items() if key not in missing})))
                error = float(abs(values - real)[close].mean())
                if best is None or error < best[0] - .01:
                    best = error, values, missing, held
    return best[1:]


def ground(document, samples, wet, level, extra=()):
    """elevation.py의 contour_ground와 clear_surface."""
    at, levels = list(samples[0]), list(samples[1])
    for part in tiles_of.faces(wet):
        for x, z in part.exterior.segmentize(SPACING).coords:
            at.append((x, z))
            levels.append(level(x, z))
    at += [(x, z) for x, z, _ in extra]
    levels += [height for _, _, height in extra]
    grid = lattice(document)
    values = LinearNDInterpolator(at, levels)(grid)
    missing = np.isnan(values)
    values[missing] = NearestNDInterpolator(at, levels)(grid[missing])
    values = gaussian_filter(values.reshape(document["rows"], document["cols"]), 18 / PITCH, mode="nearest").ravel()
    if not wet.is_empty:
        blend = np.minimum(1, distance(wet, points(grid)) / 15.6)
        values = (np.array([level(x, z) for x, z in grid]) - .55) * (1 - blend) + values * blend
    return values


def sampler(document, heights):
    """elevation.py의 ground_at."""
    cols, rows, (west, north) = document["cols"], document["rows"], document["origin"]

    def at(x, z):
        col, row = (x - west) / PITCH, (z - north) / PITCH
        c, r = min(cols - 2, max(0, int(col))), min(rows - 2, max(0, int(row)))
        u, v, first = min(1, max(0, col - c)), min(1, max(0, row - r)), r * cols + c
        a, b, c, d = (heights[first + offset] for offset in (0, 1, cols, cols + 1))
        return a + u * (b - a) + v * (c - a) if u + v <= 1 else d + (1 - u) * (c - d) + (1 - v) * (b - d)
    return at


def moved(value, was, now, count):
    """땅에 선 것마다 제 자리의 땅이 바뀐 만큼 바닥을 옮긴다. 상판은 양 끝 땅에 맞춰 둔 것이라 둘레 땅의 80% 자리로 옮긴다(layers.street_level)."""
    if isinstance(value, list):
        for item in value:
            moved(item, was, now, count)
    elif isinstance(value, dict):
        ring = value.get("ring")
        if "baseY" in value and (ring or "point" in value):
            corners = ring[:-1] if ring else [value["point"]]
            change = float(np.median([now(*p[:2]) for p in corners]) - np.median([was(*p[:2]) for p in corners]))
            if abs(change) >= .01:
                value["baseY"] = round(value["baseY"] + change, 2)
                count["바닥"] += 1
        if "deckY" in value and (ring or value.get("path")):
            edge = LineString(ring or value["path"])
            places = [edge.interpolate(step).coords[0] for step in range(0, int(edge.length) + 1, 6)]
            change = float(np.percentile([now(*p) for p in places], 80) - np.percentile([was(*p) for p in places], 80))
            if abs(change) >= .01:
                value["deckY"] = round(value["deckY"] + change, 2)
                count["상판"] += 1
        for item in value.values():
            if isinstance(item, (list, dict)):
                moved(item, was, now, count)


def main():
    ask = argparse.ArgumentParser()
    ask.add_argument("osm", type=Path), ask.add_argument("contours", type=Path), ask.add_argument("spots", type=Path), ask.add_argument("--dry", action="store_true"), ask.add_argument("--keep", type=Path)
    ask = ask.parse_args()
    index = tiles_of.INDEX
    before = {identity: tile["level"] for identity, tile in index["tiles"].items() if tile.get("level") is not None}
    chosen = {key: value for tiles in STREAMS.values() for key, value in tiles.items()}
    if any(before.get(key) != value for key, value in chosen.items()):
        raise SystemExit("물 높이가 이미 바뀌었다")
    touched = sorted({other for one in chosen for other in around(one)})
    area = union_all([box(*Point(middle(key)).buffer(SIZE / 2 + GROW + 100).bounds) for key in touched])
    sources = Sources(ask.contours, ask.spots, area)
    after, rivers, lines = dict(before), [], courses(ask.osm)
    for name in STREAMS:
        fitted, water = solve(name, lines[name], sources, before)
        after |= fitted
        rivers.append(water)
    rivers = union_all(rivers)
    tiles_of.AROUND = GROW
    documents, changes = {}, {}
    for identity in touched:
        x, y = middle(identity)
        document = tiles_of.read(identity, "elevation")
        data = document["data"]
        samples = sources.samples(identity)
        found = [(geometry, own) for row, geometry, own in tiles_of.around(identity, "surface", lambda data: data["water"]) if row["role"] != "stream"]
        wet, mine = tiles_of.only(union_all([geometry for geometry, _ in found])), tiles_of.only(union_all([geometry for geometry, own in found if own]))
        local = lambda level: lambda a, b: level(x + a, y - b)
        old, missing, wet = rebuilt(identity, data, samples, (wet, mine), before, local)
        # 둔치의 표고점. 상판과 둑길을 잰 것은 뺀다.
        close = sources.spots[(abs(sources.spots[:, 0] - x) < SIZE / 2 + GROW) & (abs(sources.spots[:, 1] - y) < SIZE / 2 + GROW)]
        close = close[distance(rivers, points(close[:, 0], close[:, 1])) < NEAR] if len(close) else close
        extra = []
        if len(close):
            level, bare = river_level(after), LinearNDInterpolator(*samples)(np.column_stack([close[:, 0] - x, y - close[:, 1]]))
            extra = [(px - x, y - py, height) for (px, py, height), soil in zip(close, bare) if level(px, py) - .5 < height < soil + ON_DECK]
        new = ground(data, samples, wet, local(river_level(after)), extra)
        documents[identity] = document
        changes[identity] = np.where(abs(new - old) < .02, 0, new - old)
        error = abs(np.array(data["heights"]) - old)
        if changes[identity].any():
            close = distance(wet, points(lattice(data))) < 60 if not wet.is_empty else np.zeros(len(error), bool)
            print(f"  {identity} 지을 때 없던 이웃 {list(missing)}, 물가 60m 안의 차이 95% {np.percentile(error[close], 95) if close.any() else 0:.2f}m, 옛 땅 되짚기 차이 50% {np.percentile(error, 50):.2f}m 95% {np.percentile(error, 95):.2f}m, 넣은 표고점 {len(extra)}, 바뀐 격자 {int((changes[identity] != 0).sum())}, {changes[identity].min():.1f}~{changes[identity].max():.1f}m")
    # 조각이 겹치는 격자점은 그 점을 담은 조각의 값을 쓴다(build_tiles.py stitch).
    cells, owned = SIZE // PITCH, {}
    place = lambda identity, data: (int(identity.split("_")[0]) * cells + round((data["origin"][0] + SIZE / 2) / PITCH), int(identity.split("_")[1]) * cells + round((data["origin"][1] + SIZE / 2) / PITCH))
    for identity, change in changes.items():
        data, (col, row) = documents[identity]["data"], map(int, identity.split("_"))
        first = place(identity, data)
        for number, value in enumerate(change):
            gc, gr = first[0] + number % data["cols"], first[1] + number // data["cols"]
            if gc // cells == col and gr // cells == row:
                owned[(gc, gr)] = data["heights"][number] + value, value
    total, old_files, packed = Counter(), [], []
    outside = [identity for identity in {other for one in touched for other in around(one)} if identity not in documents]
    for identity in outside:
        documents[identity] = tiles_of.read(identity, "elevation")
    left = 0
    for identity, document in documents.items():
        data = document["data"]
        first = place(identity, data)
        # 겹치는 가장자리가 지을 때부터 이웃과 달랐던 조각도 있어, 바뀐 양이 아니라 담은 조각의 새 높이를 받는다.
        found = [owned.get((first[0] + number % data["cols"], first[1] + number // data["cols"])) for number in range(len(data["heights"]))]
        # 땅을 고치는 조각은 이웃과 어긋나 있던 가장자리도 함께 맞춘다.
        own = identity in changes and changes[identity].any()
        change = np.array([value[0] - height if value and (value[1] or own) else 0.0 for value, height in zip(found, data["heights"])])
        if identity in outside:
            left = max(left, float(abs(change).max()))
        if not (abs(change) > .005).any() and after.get(identity) == before.get(identity):
            continue
        was = list(data["heights"])
        data["heights"] = [round(height + float(value), 2) for height, value in zip(was, change)]
        data["rawRangeM"] = [min(data["heights"]), max(data["heights"])]
        if identity in after and after[identity] != before.get(identity):
            # 조각 안에 넓은 물이 없으면 waterY는 지을 때 정한 대로(가장 낮은 땅보다 1m 아래) 둔다.
            if data["waterY"] == before[identity]:
                data["waterY"] = index["tiles"][identity]["waterY"] = after[identity]
            index["tiles"][identity]["level"] = after[identity]
        total["조각"] += 1
        layers = {"elevation": document}
        before_at, now_at = sampler(data, was), sampler(data, data["heights"])
        for name in ("structures", "mobility", "vegetation", "street", "edge"):
            layer, count = tiles_of.read(identity, name), Counter()
            moved(layer["data"], before_at, now_at, count)
            if count:
                layers[name] = layer
                total += count
        if ask.dry:
            continue
        for name, layer in layers.items():
            bound = len(index["tiles"][identity]["layers"][name]) > 2
            gone = tiles_of.write(identity, layer, name)
            old_files += gone
            packed += [[identity, name]] if bound and gone else []
    print(dict(total), f"고친 조각 밖으로 넘어간 땅의 변화 최대 {left:.2f}m")
    if ask.keep:
        ask.keep.write_text(json.dumps({key: value for key, value in after.items() if before[key] != value}))
    if not ask.dry:
        tiles_of.finish(old_files, packed)


if __name__ == "__main__":
    main()
