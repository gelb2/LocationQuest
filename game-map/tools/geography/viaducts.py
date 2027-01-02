#!/usr/bin/env python3
"""고가도로와 다리를 조각마다 만든다. 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리

  viaducts.py --zone <구역>    그 구역을 더한 지도의 고가와 다리를 만들고 그 구역의 장부를 적는다
  viaducts.py --all            지도에 있는 모든 조각

읽는 자료: OpenStreetMap bridge=yes 길(seoul/osm), 국토지리정보원 연속수치지도 교량 면 A0070000(seoul/ngii), 서울시 교량 상판(OA-11674),
지도 조각의 지면·물·건물·이미 선 다리. 항목마다 자료를 차례로 내려가며 채우고 어느 자료에서 왔는지 장부에 적는다.
  선과 윤곽: 서울시 상판 → 국토지리정보원 교량 면 → OSM bridge → 수치지도 도로면 가운데 물 위를 지나는 부분
  폭: 교량 면에서 잰 폭 → OSM width → 차로 수 × 3.5m + 길어깨
  높이: 상판 위에서 잰 표고점 → 전국교량표준데이터의 교량높이 → 같은 노선의 표고점 → layer 기준값(ABOVE). 30m 위성 표면 높이는 표고점과의 오차가 기준값의 두 배라 쓰지 않는다
쓰는 곳: game-map/src/world-real/viaducts/<조각>.json (지도 묶음이 조각을 열 때 하나씩 읽는다)
        <캐시>/seoul/factory/run/viaducts/<구역>.json (선 것, 이미 있던 것, 세우지 않은 것과 이유)
끝나는 코드: 0 모두 섰거나 이유가 적힘, 1 이유 없이 빠진 것이 있음, 2 자료나 조각이 없어 시작하지 못함."""
import argparse
import collections
import functools
import gzip
import heapq
import io
import json
import math
import os
import sys
import zipfile
from pathlib import Path

import numpy as np
from shapely import STRtree, contains_xy, make_valid, transform
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "factory" / "run"))
import zones  # noqa: E402
from paths import CACHE, F, GAME_MAP  # noqa: E402

SITE = GAME_MAP / "public" / "cities" / "seoul" / "tiles"
OUT = GAME_MAP / "src" / "world-real" / "viaducts"
SEOUL = CACHE / "seoul"

ABOVE = {1: 7.5, 2: 14.0, 3: 16.0}  # 표고점도 대장도 없을 때의 기준값: OSM layer마다 지면에서 상판까지(m). 표고점이 있는 상판의 layer별 가운데값과 맞춘 값
SLOPE = .055  # 만들 때 쓰는 종단경사 한도. 결과는 .06을 넘지 않는다
STEP = 12  # 높이를 푸는 간격(m)
DEPTH = {"viaduct": 1.8, "bridge": .82}  # 거더 바닥까지의 두께(m)
LOWEST = 3.0  # 가장 높은 곳이 지면에서 이만큼 뜨지 않는 다리는 고가가 아니라 둑에서 둑으로 건너는 다리다
APPROACH = 130  # 길을 넘는 짧은 다리가 높이에 이르지 못하면 이어진 길을 이만큼까지 옹벽 램프로 쓴다(m)
TAPER = 15  # 한쪽 가장자리는 길 15m에 1m까지만 넓어지거나 좁아진다
ROUND = math.radians(40)  # 이 이상 꺾인 마디는 호로 둥글린다
WEDGE = 14  # 비스듬한 상판 끝까지 고가를 늘리는 한도(m)
REST, STEP_UP = 20, 1.2  # 상판이 다리 길보다 이만큼(m) 일찍 끝나고, 그 끝이 땅보다 이만큼(m) 높으면 나머지를 잇는다
# 천호대교·한남대교·노량대교의 끝과 양평교 서쪽의 두 접속교(219812223, 1432508676). bridge-decks.mjs 가 상판에서 땅까지 진입로를 놓으므로 고가로 잇지 않는다.
SLOPED = {86099066, 86099068, 59054221, 524280032, 228476242, 1384129336, 219812223, 1432508676}
PIER, REACH = 32, 8  # 교각 간격과 자리를 옮기는 폭(m): 간격은 25~40m 안에 남는다
DRIVE = {"motorway", "trunk", "primary", "secondary", "tertiary", "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link",
         "residential", "unclassified", "living_street", "service", "busway"}
FOOT = {"footway", "path", "cycleway", "pedestrian", "steps"}
RAIL = {"rail", "subway", "light_rail"}
LEVEL = "찻길을 넘는데 이어진 길이 짧아 경사 6% 안에서 3m를 뜨지 못한다: 지면 높이의 상판만 놓고 방호벽을 세우지 않는다"
LANES = {"motorway": 3, "trunk": 3, "primary": 3, "secondary": 2}  # 한 방향 차로 수가 자료에 없을 때
LANE, SHOULDER = 3.5, 1.5  # 차로 폭과 한쪽 길어깨·방호벽(m)
# 원자료와 맞대 있지 않다고 판정한 것(verification/bridge-truth). footbridge 도보 링크의 육교, road 도로면 다리, approach 옹벽 진입로를 놓던 길 번호.
INVENTED = {"footbridge": [], "road": [], "approach": [], **json.loads((HERE / "invented-bridges.json").read_text())}


# 지도에 없던 육교 가운데 자료로 중심선·폭·통행 높이가 확인된 것(verification/bridge-truth/footbridges.py). 좌표는 EPSG:5186.
RECORDED = json.loads((HERE / "recorded-footbridges.json").read_text())


def read_json(path):
    # A layer with nothing in it (a tile of mountain without a building) is too small to pack and stays a plain file.
    path = path if path.is_file() or path.suffix != ".gz" else path.with_suffix("")
    raw = path.read_bytes()
    return json.loads(gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw)


# ------------------------------------------------------------------------------------------------ 지도 조각
class Tiles:
    """지도 조각의 지면·물·다리·건물·차도를 EPSG:5186 동·북 좌표로 읽는다."""

    def __init__(self, zone=None):
        work = F / "run" / "tiles"
        roots = ([work / zone / "public" / "tiles"] if zone else []) + [SITE]
        self.where, self.index = {}, {}
        for root in roots:
            if not (root / "index.json").is_file():
                continue
            index = read_json(root / "index.json")
            self.grid = index["grid"]
            for tile, entry in index["tiles"].items():
                if tile not in self.where and (root / tile).is_dir():
                    self.where[tile], self.index[tile] = root, entry

    def middle(self, tile):
        east, south = map(int, tile.split("_"))
        size = self.grid["size"]
        return self.grid["west"] + (east + .5) * size, self.grid["north"] - (south + .5) * size

    def at(self, east, north):
        size = self.grid["size"]
        return f"{math.floor((east - self.grid['west']) / size)}_{math.floor((self.grid['north'] - north) / size)}"

    # 서울 762조각을 모두 쥐면 7GB다. 이웃을 오가는 동안 다시 읽지 않을 만큼만 쥔다.
    @functools.lru_cache(maxsize=24)
    def layer(self, tile, name):
        return read_json(self.where[tile] / tile / f"{name}-{self.index[tile]['layers'][name][0][:12]}.json.gz")["data"]

    def polygons(self, tile, items):
        """(도형, 자료) 목록. 조각 좌표(동, 남)를 동·북으로 바꾼다."""
        mx, my = self.middle(tile)
        for item in items:
            ring = [(mx + x, my - z) for x, z in item["ring"]]
            if len(ring) < 4:
                continue
            geom = Polygon(ring, [[(mx + x, my - z) for x, z in hole] for hole in item.get("holes") or [] if len(hole) > 3])
            yield geom if geom.is_valid else make_valid(geom), item

    @functools.lru_cache(maxsize=None)
    def grid_of(self, tile):
        e = self.layer(tile, "elevation")
        return np.asarray(e["heights"], float).reshape(e["rows"], e["cols"]), e["origin"], e["pitch"]

    def ground(self, east, north):
        tile = self.at(east, north)
        if tile not in self.where:
            return None
        heights, origin, pitch = self.grid_of(tile)
        mx, my = self.middle(tile)
        u = min(max((east - mx - origin[0]) / pitch, 0), heights.shape[1] - 1.001)
        v = min(max((my - north - origin[1]) / pitch, 0), heights.shape[0] - 1.001)
        c, r = int(u), int(v)
        a, b = u - c, v - r
        return float((heights[r, c] * (1 - a) + heights[r, c + 1] * a) * (1 - b) + (heights[r + 1, c] * (1 - a) + heights[r + 1, c + 1] * a) * b)


class Few(dict):
    """조각마다 만든 것을 스물네 조각까지만 쥔다. 넘으면 먼저 넣은 것부터 놓는다."""

    def __setitem__(self, key, value):
        if len(self) >= 24:
            del self[next(iter(self))]
        super().__setitem__(key, value)


class Shapes:
    """공간 색인 하나와 그 자료."""

    def __init__(self, rows):
        rows = [(g, d) for g, d in rows if not g.is_empty]
        self.geoms, self.data = [g for g, _ in rows], [d for _, d in rows]
        self.tree = STRtree(self.geoms)

    def near(self, geom):
        return [(self.geoms[i], self.data[i]) for i in self.tree.query(geom, predicate="intersects")]

    def holds(self, east, north):
        return bool(len(self.tree.query(Point(east, north), predicate="intersects")))


# ------------------------------------------------------------------------------------------------ 원천
def osm_ways(area):
    """다리와 거기에 이어진 길. 마디 번호로 이어짐을 안다."""
    import osmium
    from pyproj import Transformer
    files = sorted((SEOUL / "osm").glob("seoul-*.osm.pbf"))
    if not files:
        raise SystemExit(2)
    into = Transformer.from_crs(4326, 5186, always_xy=True)
    west, south, east, north = area.bounds
    ways = []

    class Reader(osmium.SimpleHandler):
        def way(self, way):
            tags = way.tags
            kind = tags.get("highway") or (tags.get("railway") if tags.get("railway") in RAIL else None)
            if kind is None or kind not in DRIVE | FOOT | RAIL:
                return
            try:
                nodes, lon, lat = zip(*((n.ref, n.lon, n.lat) for n in way.nodes))
            except Exception:
                return
            x, y = into.transform(lon, lat)
            if max(x) < west or min(x) > east or max(y) < south or min(y) > north or len(nodes) < 2:
                return
            ways.append({"id": way.id, "kind": kind, "nodes": list(nodes), "p": list(zip(x, y)), "bridge": tags.get("bridge", "no") not in ("no", "false"), "tunnel": tags.get("tunnel", "no") not in ("no", "false"),
                         **{k: tags.get(k) for k in ("name", "layer", "lanes", "oneway", "width", "surface", "indoor", "covered")}})

    Reader().apply_file(str(files[-1]), locations=True)
    return ways


def shapefile_rows(path, member=None, crs=None):
    import shapefile
    from pyproj import CRS, Transformer
    with zipfile.ZipFile(path) as z:
        name = next(n[:-4] for n in z.namelist() if n.endswith(".shp") and (member is None or member in n))
        prj = next((n for n in z.namelist() if n == name + ".prj"), None)
        source = crs or CRS.from_wkt(z.read(prj).decode("utf-8", "replace"))
        into = Transformer.from_crs(source, 5186, always_xy=True)
        reader = shapefile.Reader(shp=io.BytesIO(z.read(name + ".shp")), dbf=io.BytesIO(z.read(name + ".dbf")), shx=io.BytesIO(z.read(name + ".shx")), encoding="cp949", encodingErrors="replace")
        for row, item in enumerate(reader.iterShapeRecords()):
            if item.shape.shapeType == 0 or not item.shape.points:
                continue
            geom = transform(make_valid(shape(item.shape)), lambda xy: np.column_stack(into.transform(xy[:, 0], xy[:, 1])))
            yield row, make_valid(geom), item.record.as_dict()


def ngii_bridges():
    """연속수치지도 교량 면. KIND BRK001 도로 다리, BRK002 보도 다리(이름과 위치로 확인: 살곶이다리·육교), BRK003 철도 다리."""
    files = sorted((SEOUL / "ngii").glob("continuous-5000-*/*A0070000.zip"))
    if not files:
        raise SystemExit(2)
    return [(geom, {"row": row, "kind": r["KIND"], "name": (r["NAME"] or "").strip() or None, "long": r["LENG"], "wide": r["WIDT"]}) for row, geom, r in shapefile_rows(files[-1])]


def road_surfaces(area):
    """연속수치지도 도로면 A0010000."""
    for path in sorted((SEOUL / "ngii").glob("continuous-5000-*/*N3A_A0010000.zip"))[-1:]:
        for row, geom, _ in shapefile_rows(path):
            if geom.intersects(area):
                yield row, geom


def city_decks():
    """서울시 교량 상판(OA-11674). 지도 조각의 다리 `bridges/<행>`과 같은 줄 번호다."""
    path = SEOUL / "seoul-open" / "OA-11674" / "TL_SPOT_BRIDGE.zip"
    return [(geom, {"row": row, "name": r.get("KOR_BRI_NM") or None}) for row, geom, r in shapefile_rows(path, "TL_SPOT_BRIDGE", 5186)]


def spot_heights(area):
    """수치지도와 국가기본도의 표고점. 상판 위에서 잰 점이 상판의 실제 해발고도다."""
    files = [*sorted((SEOUL / "ngii").glob("continuous-5000-*/*N3P_F0020000.zip"))[-1:], *(SEOUL / "vworld-all" / "국가기본도_표고점").glob("*.zip")]
    rows = []
    for path in files:
        for _, geom, r in shapefile_rows(path):
            z = r.get("NUME") if "NUME" in r else r.get("alpt_hg")
            if z and geom.intersects(area):
                rows.append((geom if geom.geom_type == "Point" else geom.geoms[0], float(z)))
    return rows


def plain(name):
    """다리 이름에서 꼬리말을 뗀 것: 서빙고고가차도와 서빙고고가교가 같은 이름이 된다."""
    name = (name or "").split("(")[0].replace(" ", "")
    for tail in ("고가차도교", "고가차도", "고가도로", "고가교", "고가", "차도교", "교"):
        if name.endswith(tail) and len(name) > len(tail) + 1:
            return name[:-len(tail)]
    return name


def register():
    """전국교량표준데이터의 교량높이. 좌표가 빈 줄이 많아 이름으로 찾는다."""
    path = SEOUL / "standard" / "std-15028196.json"
    out = {}
    for r in json.loads(path.read_text()) if path.is_file() else []:
        high = number(r.get("교량높이"))
        if high and high >= LOWEST:
            out.setdefault(plain(r["교량명"]), (high, r["교량명"]))
    return out


# ------------------------------------------------------------------------------------------------ 노선
def resampled(points, step=STEP):
    """꺾인 점을 남기고 사이를 step 이하로 나눈다. (점, 원래 점 번호 또는 None)"""
    out = [(points[0], 0)]
    for i, (a, b) in enumerate(zip(points, points[1:])):
        count = max(1, math.ceil(math.dist(a, b) / step))
        for k in range(1, count + 1):
            out.append(((a[0] + (b[0] - a[0]) * k / count, a[1] + (b[1] - a[1]) * k / count), i + 1 if k == count else None))
    return out


def number(text):
    try:
        return float(str(text).split(";")[0].replace("m", "").strip())
    except ValueError:
        return None


def lanes_of(way):
    lanes, one = number(way["lanes"]), way["oneway"] in ("yes", "1", "-1")
    if lanes:
        return max(1, int(lanes)), one, "OSM lanes"
    if way["kind"] in FOOT:
        return 0, False, "종류"
    count = 1 if way["kind"].endswith("_link") else LANES.get(way["kind"], 1)
    return (count if one or way["kind"].endswith("_link") else count * 2), one or way["kind"].endswith("_link"), "도로 종류"


def rounded(points, nodes, half, shared):
    """크게 꺾인 마디를 호로 바꾼다. 다른 길과 나누는 마디와 길의 끝은 그대로 둔다."""
    out, ids = [points[0]], [nodes[0]]
    for i in range(1, len(points) - 1):
        a, b, c = (np.array(points[k], float) for k in (i - 1, i, i + 1))
        back, ahead = a - b, c - b
        near, far = math.hypot(*back), math.hypot(*ahead)
        turn = math.pi - math.acos(float(np.clip(back @ ahead / max(near * far, 1e-9), -1, 1))) if near and far else 0
        if turn < ROUND or nodes[i] in shared:
            out.append(points[i])
            ids.append(nodes[i])
            continue
        back, ahead = back / near, ahead / far
        cut = min((half + 1.5) * math.tan(turn / 2), .45 * near, .45 * far)
        radius = cut / math.tan(turn / 2)
        if radius < .5:
            out.append(points[i])
            ids.append(nodes[i])
            continue
        bisect = (back + ahead) / math.hypot(*(back + ahead))
        centre = b + bisect * cut / math.sin(turn / 2)
        first, last = (math.atan2(*(b + side * cut - centre)[::-1]) for side in (back, ahead))
        sweep = (last - first + math.pi) % (2 * math.pi) - math.pi
        count = math.ceil(turn / math.radians(20))
        for k in range(count + 1):
            angle = first + sweep * k / count
            out.append((float(centre[0] + radius * math.cos(angle)), float(centre[1] + radius * math.sin(angle))))
            ids.append(None)
    out.append(points[-1])
    ids.append(nodes[-1])
    return out, ids


class Line:
    """세울 길 하나: 나눈 점, 방향, 좌우 폭, 높이."""

    def __init__(self, way, shared=frozenset()):
        self.way, self.id = way, way["id"]
        self.layer = max(1, min(3, int(number(way["layer"]) or 1)))
        self.lanes, self.oneway, self.width_from = lanes_of(way)
        given = number(way["width"])
        if way["kind"] in FOOT:
            self.width = given or 3.0
        elif given:
            self.width, self.width_from = given, "OSM width"
        else:
            self.width = max(6.5, self.lanes * LANE + 2 * SHOULDER)
        points, nodes = rounded(way["p"], way["nodes"], self.width / 2, shared)
        rows = resampled(points)
        self.p = np.array([p for p, _ in rows])
        self.node = [None if i is None else nodes[i] for _, i in rows]
        self.n = len(rows)
        self.along = np.r_[0, np.cumsum(np.hypot(*np.diff(self.p, axis=0).T))]
        self.length = float(self.along[-1])
        self.line = LineString(self.p)
        self.left = np.full(self.n, self.width / 2)
        self.right = self.left.copy()
        self.merged = np.zeros((self.n, 2), int)  # 0 바깥 가장자리, 1 갈라지고 모이는 곳이라 열린 가장자리, 2 맞붙은 가운데선과 그 방호벽, 3 맞붙은 가운데선(방호벽은 옆 상판이 세움)
        self.sunk = np.zeros(self.n)  # 넓은 상판과 겹친 곳은 그 아래로 5cm 내린다
        self.mate_width = np.zeros((self.n, 2))  # 맞붙은 상판의 폭: 교각 하나가 함께 받친다
        self.mates = {}  # 끝(0, 1) → 같은 방향으로 이어지는 길과 그 끝
        self.tangent()

    def tangent(self, before=None, after=None):
        p = self.p
        if before is not None:
            p = np.vstack([before, p])
        if after is not None:
            p = np.vstack([p, after])
        d = np.diff(p, axis=0)
        long = np.hypot(*d.T)
        d /= np.maximum(long, 1e-9)[:, None]
        # 짧은 토막이 방향을 흔들지 못하게 앞뒤 구간의 길이(3m까지)로 가중한다.
        weighed = d * np.minimum(long, 3)[:, None]
        t = np.vstack([d[:1], weighed[:-1] + weighed[1:], d[-1:]])
        t /= np.maximum(np.hypot(*t.T), 1e-9)[:, None]
        # 꺾인 곳에서 폭이 줄지 않게 벌린다.
        scale = np.r_[1, np.minimum(1 / np.maximum(.8, np.sqrt(np.maximum(0, (1 + (d[:-1] * d[1:]).sum(1)) / 2))), 1 + 1.7 / self.width), 1]
        first, last = int(before is not None), len(t) - int(after is not None)
        self.t, self.miter = t[first:last], scale[first:last]
        self.out = np.column_stack([-self.t[:, 1], self.t[:, 0]])  # 왼쪽
        self.unfold()

    def unfold(self):
        """급커브의 안쪽 가장자리가 뒤로 가면 상판이 꼬인다. 뒤로 가지 않을 때까지 안쪽 폭을 줄인다."""
        d = np.diff(self.p, axis=0)
        long = np.hypot(*d.T)
        d /= np.maximum(long, 1e-9)[:, None]
        for _ in range(50):
            narrowed = False
            for half, sign in ((self.left, 1), (self.right, -1)):
                reach = self.out * (sign * self.miter)[:, None]
                for i in np.flatnonzero(long > .05):
                    # 두 단면의 폭이 다르면 큰 폭으로도 본다.
                    most = max(half[i], half[i + 1])
                    fold = max(-float((reach[i + 1] * half[i + 1] - reach[i] * half[i]) @ d[i]), -float((reach[i + 1] - reach[i]) @ d[i]) * most)
                    if fold > .9 * long[i] + 1e-6:
                        half[i:i + 2] *= .9 * long[i] / fold
                        narrowed = True
            if not narrowed:
                break

    def extend(self, end, point, sunk):
        """끝에 점 하나를 폭과 방향 그대로 덧댄다. 옆은 열어 둔다."""
        at = self.n if end else 0
        put = lambda rows, value: np.insert(rows, at, value, axis=0)
        self.p, self.h = put(self.p, point), put(self.h, self.h[end])
        for name in ("t", "out", "miter", "left", "right", "mate_width", "ground"):
            setattr(self, name, put(getattr(self, name), getattr(self, name)[end]))
        self.merged, self.sunk = put(self.merged, (1, 1)), put(self.sunk, sunk)
        self.node.insert(at, None)
        self.n += 1
        self.along = np.r_[0, np.cumsum(np.hypot(*np.diff(self.p, axis=0).T))]

    def edges(self):
        return self.p + self.out * (self.left * self.miter)[:, None], self.p - self.out * (self.right * self.miter)[:, None]

    def quads(self):
        a, b = self.edges()
        return [Polygon([a[i], a[i + 1], b[i + 1], b[i]]) for i in range(self.n - 1)]


def ngii_width(line, surfaces):
    """중심선에 수직으로 잰 교량 면의 좌우 폭. 길이의 절반 이상이 면 위에 있을 때만 쓴다."""
    reach, found = 40, []
    for i in range(line.n):
        p, out = line.p[i], line.out[i]
        ray = LineString([p + out * reach, p - out * reach])
        for geom, data in surfaces.near(Point(p)):
            if data["kind"] == "BRK003":
                continue
            part = next((g for g in getattr(ray.intersection(geom), "geoms", [ray.intersection(geom)]) if g.geom_type == "LineString" and g.distance(Point(p)) < .1), None)
            if part:
                c = [(q[0] - p[0]) * out[0] + (q[1] - p[1]) * out[1] for q in part.coords]
                found.append((max(c), -min(c)))
                break
    if len(found) < line.n / 2:
        return None
    left, right = np.median(np.array(found), axis=0)
    return (float(left), float(right)) if 4 < left + right < 60 and left > 1 and right > 1 else None


def join_sides(lines):
    """나란한 상판끼리 맞닿게 하고, 겹친 곳에는 방호벽을 세우지 않는다. 높이를 같이 둘 점의 짝을 돌려준다."""
    pairs = []
    tree = STRtree([l.line for l in lines])
    for li, line in enumerate(lines):
        near = [lines[j] for j in tree.query(line.line.buffer(line.width / 2 + 14)) if j != li]
        ends = [(other, [other.along[other.node.index(n)] for n in set(line.way["nodes"]) & set(other.way["nodes"]) if n in other.node]) for other in near]
        for i in range(line.n):
            p, beside, open_ = Point(line.p[i]), {}, set()
            for other, shared in ends:
                gap = other.line.distance(p)
                reach = line.width / 2 + other.width / 2
                if gap > reach + 2.5:
                    continue
                at = other.line.project(p)
                k = int(np.argmin(np.abs(other.along - at)))
                if abs(float(line.t[i] @ other.t[k])) < .8 or line.layer != other.layer and not any(abs(at - e) < 220 for e in shared):
                    continue
                q = other.line.interpolate(at)
                away = np.array([q.x, q.y]) - line.p[i]
                side = 0 if float(away @ line.out[i]) > 0 else 1
                # 길이 다음 길로 이어지는 마디에서는 앞뒤 2.5m까지 옆에 있는 것으로 친다. 그보다 앞이나 뒤에 있는 길은 옆 상판이 아니다.
                level = abs(float(away @ line.t[i])) < 2.5
                if level:
                    pairs.append((li, i, other.key, k, gap))
                if not level or gap < .5:
                    continue
                # 램프는 본선의 차로를 깎지 않는다: 다 벗어나기 전에는 겹친 것으로 본다.
                ramps = line.way["kind"].endswith("_link") or other.way["kind"].endswith("_link")
                if gap > reach * (.93 if ramps else .62):
                    if side not in beside or gap < beside[side][0]:
                        beside[side] = (gap, other)
                    continue
                if (other.width, -other.key) > (line.width, -line.key):
                    line.sunk[i] = .05
                for edge in (0, 1):
                    e = line.p[i] + line.out[i] * line.width / 2 * (1 if edge == 0 else -1)
                    if other.line.distance(Point(e)) < other.width / 2 - .05:
                        open_.add(edge)
            for side, (gap, other) in beside.items():
                # 나란히 달리는 상판: 사이의 선까지 넓히거나 좁혀 맞닿게 한다.
                share = line.width / (line.width + other.width)
                (line.left if side == 0 else line.right)[i] = gap * share + .01
                line.merged[i, side] = 2 if line.key < other.key else 3
                line.mate_width[i, side] = gap * (1 - share) + other.width / 2
            for edge in open_ - set(beside):
                line.merged[i, edge] = 1
    return pairs


def carry(lines, rows, combine):
    """점마다의 값(왼쪽, 오른쪽)을 길을 따라 1/TAPER씩 줄이거나 늘리며 앞뒤와 이어진 길로 퍼뜨린다."""
    for _ in range(6):
        changed = False
        for line in lines:
            row = rows[line.key]
            before = row.copy()
            step = (np.diff(line.along) / TAPER)[:, None]
            for i in range(1, line.n):
                row[i] = combine(row[i], row[i - 1], step[i - 1])
            for i in range(line.n - 2, -1, -1):
                row[i] = combine(row[i], row[i + 1], step[i])
            changed |= not np.allclose(before, row, atol=1e-3)
            for end, (other, e) in line.mates.items():
                here = row[-end]
                if end == e:  # 같은 끝끼리 만나면 두 길의 방향이 반대라 좌우가 바뀐다
                    here = here[::-1]
                there = rows[other.key][-e]
                value = combine(there, here, 0)
                if not np.allclose(value, there, atol=1e-3):
                    rows[other.key][-e] = value
                    changed = True
        if not changed:
            break


def level_joints(lines, base):
    """두 갈래만 이어진 마디에서 두 끝의 반폭을 좁은 쪽에 맞춘다. 넓은 쪽은 TAPER에 1m씩 줄인다. base와 상판의 폭을 함께 줄인다."""
    ends = collections.Counter(node for line in lines for node in (line.way["nodes"][0], line.way["nodes"][-1]))
    joints = [(line, end, other, e) for line in lines for end, (other, e) in line.mates.items()
              if ends[line.way["nodes"][-end]] == 2 and other.mates.get(e) == (line, end)]
    cut = {line.key: np.zeros_like(base[line.key]) for line in lines}
    for _ in range(20):
        before = {k: v.copy() for k, v in cut.items()}
        for line, end, other, e in joints:
            mine, theirs = base[line.key][-end] - cut[line.key][-end], base[other.key][-e] - cut[other.key][-e]
            if end == e:  # 같은 끝끼리 만나면 두 길의 방향이 반대라 좌우가 바뀐다
                mine = mine[::-1]
            cut[other.key][-e] += np.maximum(theirs - mine, 0)
        for line in lines:
            row, step = cut[line.key], (np.diff(line.along) / TAPER)[:, None]
            for i in range(1, line.n):
                row[i] = np.maximum(row[i], row[i - 1] - step[i - 1])
            for i in range(line.n - 2, -1, -1):
                row[i] = np.maximum(row[i], row[i + 1] - step[i])
        if all(np.allclose(before[k], v, atol=1e-3) for k, v in cut.items()):
            break
    for line in lines:
        base[line.key] = base[line.key] - cut[line.key]
        # 옆 상판과 맞닿은 가장자리는 사이가 벌어지지 않게 둔다.
        for side, half in enumerate((line.left, line.right)):
            half -= np.where(line.merged[:, side] < 2, cut[line.key][:, side], 0)


def taper(lines, base):
    """맞붙으며 바뀐 폭을 한 구간에서 끊지 않는다. 넓힌 양은 바깥으로, 좁힌 양은 겹친 쪽으로 TAPER에 1m씩 퍼뜨린다."""
    level_joints(lines, base)
    half = {l.key: np.column_stack([l.left, l.right]) for l in lines}
    more = {k: np.maximum(half[k] - base[k], 0) for k in half}
    less = {k: np.maximum(base[k] - half[k], 0) for k in half}
    for amount in (more, less):
        carry(lines, amount, lambda own, near, step: np.maximum(own, near - step))
    # 넓은 상판에서 넘어온 좁힘이 좁은 길을 없애지 않게, 퍼뜨린 좁힘은 원래 폭의 60%에서 멈춘다.
    floor = {k: np.minimum(half[k], .6 * base[k]) for k in half}
    half = {k: np.maximum(base[k] + more[k] - less[k], floor[k]) for k in half}
    for _ in range(40):
        pinch = {}
        for line in lines:
            line.left[:], line.right[:] = half[line.key].T
            line.unfold()
            # 꺾인 마디는 마이터만큼 넓게 그려진다. 그린 폭이 한 구간에서 2m 넘게 바뀌지 않게 넓은 쪽을 줄인다.
            for i in range(line.n - 1):
                wide = (line.left[i:i + 2] + line.right[i:i + 2]) * line.miter[i:i + 2]
                if abs(wide[1] - wide[0]) > 1.9:
                    k = i + int(wide[1] > wide[0])
                    scale = (wide.min() + 1.9) / wide.max()
                    line.left[k] *= scale
                    line.right[k] *= scale
            pinch[line.key] = half[line.key] - np.column_stack([line.left, line.right])
        if all(v.max() < 1e-3 for v in pinch.values()):
            break
        # 접힘과 마이터 때문에 줄인 양만 앞뒤로 편다. 길마다 원래 폭이 다른 것은 줄이지 않는다.
        needed = {k: half[k] - v for k, v in pinch.items()}
        carry(lines, pinch, lambda own, near, step: np.maximum(own, near - step))
        half = {k: np.maximum(half[k] - pinch[k], np.minimum(needed[k], floor[k])) for k in half}


def clear_lanes(lines):
    """방호벽이 다른 상판의 차로 위에 서지 않게 지운다. 갈라지고 모이는 곳에서 길의 폭이 바뀌면 가장자리가 옆 상판 안으로 들어간다."""
    rows = [(make_valid(q), (line, i)) for line in lines for i, q in enumerate(line.quads())]
    decks = Shapes(rows)
    for line in lines:
        for i in range(line.n):
            for side, own, sign in ((0, line.left[i], 1), (1, line.right[i], -1)):
                if line.merged[i, side] not in (0, 2):
                    continue
                # 바깥 가장자리는 조금 밖에서, 가운데선은 그 자리에서 본다. 맞붙은 두 상판의 변은 안쪽이 아니다.
                at = Point(line.p[i] + line.out[i] * sign * (own * line.miter[i] + (.3 if line.merged[i, side] == 0 else 0)))
                if any(other is not line and abs(other.h[k] - line.h[i]) < 1.6 and geom.boundary.distance(at) > (.25 if line.merged[i, side] == 0 else 1.2) for geom, (other, k) in decks.near(at)):
                    line.merged[i, side] = 1
        # 열린 자리 사이에 남은 15m 아래의 토막도 지운다.
        for side in (0, 1):
            start = None
            for i in range(line.n + 1):
                stands = i < line.n and line.merged[i, side] in (0, 2)
                if stands and start is None:
                    start = i
                if not stands and start is not None:
                    if start > 0 and i < line.n and line.along[i - 1] - line.along[start] < 15 and line.merged[start - 1, side] == 1 and line.merged[i, side] == 1:
                        line.merged[start:i, side] = 1
                    start = None


# ------------------------------------------------------------------------------------------------ 높이
def envelope(values, links, cost):
    """이웃과의 차이가 cost를 넘지 않는 가장 큰 높이(values 이하)."""
    h = np.array(values, float)
    heap = [(v, i) for i, v in enumerate(h)]
    heapq.heapify(heap)
    while heap:
        v, i = heapq.heappop(heap)
        if v > h[i] + 1e-12:
            continue
        for j, length in links[i]:
            next_ = v + (cost * length if length > 0 else .02)
            if next_ < h[j] - 1e-9:
                h[j] = next_
                heapq.heappush(heap, (next_, j))
    return h


def smooth(values, links, rounds, fixed=None):
    a = np.array([i for i, row in enumerate(links) for _ in row], int)
    b = np.array([j for row in links for j, _ in row], int)
    w = np.array([1 / max(length, 1.5) for row in links for _, length in row], float)
    h = np.array(values, float)
    total = np.bincount(a, w, len(h)) + 1e-12
    for _ in range(rounds):
        mean = np.bincount(a, w * h[b], len(h)) / total
        new = np.where(total > 1e-9, .5 * h + .5 * mean, h)
        h = new if fixed is None else np.where(fixed, h, new)
    return h


def bank(tiles, water, p):
    """지면 높이. 물 위면 여덟 방향에서 처음 만나는 둑 높이의 가운데값."""
    if not water.holds(*p):
        return tiles.ground(*p)
    found = []
    for k in range(8):
        dx, dy = math.cos(k * math.pi / 4), math.sin(k * math.pi / 4)
        for reach in range(6, 400, 6):
            q = (p[0] + dx * reach, p[1] + dy * reach)
            if not water.holds(*q):
                g = tiles.ground(p[0] + dx * (reach + 6), p[1] + dy * (reach + 6))
                if g is not None:
                    found.append((reach, g))
                break
    found.sort()
    return float(np.median([g for _, g in found[:4]])) if found else tiles.ground(*p)


class Heights:
    """이어진 길 전체의 높이를 한꺼번에 푼다."""

    def __init__(self, lines, pairs, tiles, water, decks, roads_at):
        self.lines, self.tiles = lines, tiles
        self.number, points, self.at = {}, [], []
        for line in lines:
            row = []
            for i in range(line.n):
                key = line.node[i]
                if key is not None and key in self.number:
                    row.append(self.number[key])
                    continue
                if key is not None:
                    self.number[key] = len(points)
                row.append(len(points))
                points.append(line.p[i])
            self.at.append(row)
        self.points = np.array(points)
        n = len(points)
        self.links = [[] for _ in range(n)]
        self.road = [[] for _ in range(n)]  # 옆 상판과의 짝을 뺀 길
        for line, row in zip(lines, self.at):
            for i, (a, b) in enumerate(zip(row, row[1:])):
                length = float(line.along[i + 1] - line.along[i])
                for s, t in ((a, b), (b, a)):
                    self.links[s].append((t, length))
                    self.road[s].append((t, length))
        for li, i, lj, j, _ in pairs:
            a, b = self.at[li][i], self.at[lj][j]
            if a != b:
                # 짝이 된 점의 앞뒤 차이는 경사로 친다.
                off = abs(float((lines[lj].p[j] - lines[li].p[i]) @ lines[li].t[i]))
                self.links[a].append((b, off))
                self.links[b].append((a, off))
        ground = [bank(tiles, water, p) for p in points]
        known = [g for g in ground if g is not None]
        missing = np.array([g is None for g in ground])
        g = np.array([np.nan if v is None else v for v in ground], float)
        if missing.any() and known:
            g[missing] = np.median(known)
            g = np.where(missing, smooth(g, self.links, 400, ~missing), g)
        self.ground, self.missing = g, missing
        self.water = np.array([water.holds(*p) for p in points])
        # 길의 끝: 다리가 아닌 길과 만나면 지면, 이미 선 다리와 만나면 그 상판, 터널이면 낮은 쪽 지면.
        self.fixed = {}
        for line, row in zip(lines, self.at):
            for end, i in ((0, 0), (1, line.n - 1)):
                k = row[i]
                if sum(1 for j, length in self.road[k]) > 1:
                    continue
                node = line.way["nodes"][0 if end == 0 else -1]
                deck = next((d for geom, d in decks.near(Point(line.p[i]).buffer(6))), None)
                if deck is not None:
                    self.fixed[k] = deck["deckY"]
                    continue
                what = roads_at.get(node, set())
                if "tunnel" in what:
                    lows = [self.ground[row[j]] for j in range(line.n) if abs(line.along[j] - line.along[i]) < 70]
                    for j in range(line.n):
                        if abs(line.along[j] - line.along[i]) < 70:
                            self.ground[row[j]] = min(lows)
                if what and not self.missing[k]:
                    self.fixed[k] = self.ground[k] + .12

    def level(self, line):
        """둑에서 둑으로 건너는 다리 하나의 높이와 지면."""
        line.height_from = "양쪽 둑의 지면"
        return self.solve(np.zeros(len(self.points)))[self.at[0]], self.ground[self.at[0]]

    def known(self, spots, registers, names):
        """점마다 지면 위로 올릴 높이와, 표고점이 잰 해발고도. 대장 높이 → 표고점의 가운데값 → layer 기준값으로 채우고, 표고점이 있는 자리는 그 값에 맞춘다."""
        pins = {}
        for li, line in enumerate(self.lines):
            line.spots = []
            for k in spots.tree.query(line.line.buffer(line.width / 2 - .5), predicate="intersects"):
                p, z = spots.geoms[k], spots.data[k]
                i = int(np.argmin(np.hypot(*(line.p - [p.x, p.y]).T)))
                above = z - self.ground[self.at[li][i]]
                # 상판 아래 땅에서 잰 점과, 겹친 위쪽 상판에서 잰 점을 뺀다.
                if not 2.5 < above < 45 or any(o.layer > line.layer and o.line.distance(p) < o.width / 2 for o in self.lines if o is not line):
                    continue
                line.spots.append(above)
                pins.setdefault(self.at[li][i], []).append(z)
        by_name = collections.defaultdict(list)
        for line in self.lines:
            by_name[line.way["name"], line.layer].extend(line.spots)
        above = np.zeros(len(self.points))
        for line, row in zip(self.lines, self.at):
            listed = next((registers[plain(n)] for n in (line.way["name"], *names(line)) if plain(n) in registers), None)
            if line.spots:
                value, line.height_from = float(np.median(line.spots)), "표고점"
            elif listed:
                value, line.height_from = listed[0], f"전국교량표준데이터 {listed[1]}"
            elif line.way["name"] and by_name[line.way["name"], line.layer]:
                value, line.height_from = float(np.median(by_name[line.way["name"], line.layer])), "같은 노선의 표고점"
            else:
                value, line.height_from = ABOVE[line.layer], "layer 기준값"
            above[row] = np.maximum(above[row], value)
        return above, {k: float(np.median(v)) for k, v in pins.items()}

    def spread(self, target, pins):
        """표고점과의 차이를 길을 따라 300m까지 나눠 준다."""
        total, weight = np.zeros(len(target)), np.zeros(len(target))
        for k, z in pins.items():
            away, heap = {k: 0.}, [(0., k)]
            while heap:
                d, i = heapq.heappop(heap)
                if d > away[i]:
                    continue
                w = math.exp(-(d / 120) ** 2) / (d + 8) ** 2
                total[i] += w * (z - target[k])
                weight[i] += w
                for j, length in self.links[i]:
                    if d + length < 300 and d + length < away.get(j, 1e9):
                        away[j] = d + length
                        heapq.heappush(heap, (d + length, j))
        return target + total / (weight + math.exp(-4) / 130 ** 2)

    def solve(self, above, pins={}):
        """above: 점마다 지면 위로 올릴 높이. pins: 표고점이 잰 해발고도."""
        links, n = self.links, len(self.points)
        fixed = np.zeros(n, bool)
        low = smooth(self.ground, links, 6)
        target = smooth(low + above, links, 60)
        if pins:
            target = smooth(self.spread(target, pins), links, 6)
        for k, v in self.fixed.items():
            fixed[k], target[k] = True, v
        h = envelope(target, links, SLOPE)
        for _ in range(3):
            h = envelope(smooth(h, links, 14, fixed), links, SLOPE)
        floor = self.ground + .12
        for k, v in self.fixed.items():
            floor[k] = v
        under = -envelope(-floor, links, SLOPE)  # 땅속으로 들어가지 않는 가장 낮은 높이
        return np.maximum(h, under)


# ------------------------------------------------------------------------------------------------ 교각
def piers(line, h, tiles, blocked, streets, water, spacing=PIER):
    """상판 아래 교각 자리. 건물 위에는 세우지 않고 차도 가운데는 피할 수 있으면 피한다."""
    out, lost, last = [], 0, -99
    depth = DEPTH[line.type]
    if line.length < spacing * 1.3:
        spots = [] if line.length < 40 else [line.length / 2]
    else:
        count = max(1, round(line.length / spacing))
        spots = [(k + .5) * line.length / count for k in range(count)]
    for want in spots:
        best = None
        for shift in sorted(range(-REACH, REACH + 1, 2), key=abs):
            s = want + shift
            if not 1 < s < line.length - 1 or s - last < 20:
                continue
            i = min(line.n - 2, int(np.searchsorted(line.along, s, "right") - 1))
            part = (s - line.along[i]) / max(line.along[i + 1] - line.along[i], 1e-9)
            mix = lambda v: v[i] + (v[i + 1] - v[i]) * part
            sides = line.merged[i]
            if 1 in sides or 3 in sides:  # 옆 상판이 함께 받친다
                best = best or (9, None)
                continue
            left, right = float(mix(line.left)), float(mix(line.right))
            p, o = mix(line.p), mix(line.out)
            o = o / max(np.hypot(*o), 1e-9)
            if sides[0] == 2:
                left += line.mate_width[i, 0]
            elif sides[1] == 2:
                right += line.mate_width[i, 1]
            middle = p + o * (left - right) / 2
            top, wide = float(mix(h)) - depth, left + right
            g = tiles.ground(*middle)
            if g is None or top - g < 2.6 and not water.holds(*middle):
                best = best or (9, None)
                continue
            foot = box(middle[0] - 1.3, middle[1] - 1.3, middle[0] + 1.3, middle[1] + 1.3)
            if blocked.near(foot):
                continue
            cost = 1 if streets.near(foot) and not water.holds(*middle) else 0
            if best is None or best[1] is None or cost < best[0]:
                best = (cost, (middle, top, o, wide, g, s))
            if cost == 0:
                break
        if best is None:
            lost += 1
        elif best[1]:
            middle, top, o, wide, g, last = best[1]
            out.append((middle, top, o, wide, g))
    return out, lost


# ------------------------------------------------------------------------------------------------ 한 번 실행
def components(lines):
    group = list(range(len(lines)))

    def root(i):
        while group[i] != i:
            group[i] = group[group[i]]
            i = group[i]
        return i
    by = {}
    for i, line in enumerate(lines):
        for node in line.way["nodes"]:
            if node in by:
                group[root(i)] = root(by[node])
            else:
                by[node] = i
    # 마디를 나누지 않는 상행과 하행도 나란히 붙어 달리면 한 고가다.
    tree = STRtree([line.line for line in lines])
    for i, line in enumerate(lines):
        for j in tree.query(line.line.buffer(line.width / 2 + 12)):
            other = lines[j]
            if j > i and root(i) != root(j) and line.layer == other.layer and line.line.buffer((line.width + other.width) / 2 + 2).intersection(other.line).length > 30:
                group[root(i)] = root(j)
    out = collections.defaultdict(list)
    for i, line in enumerate(lines):
        out[root(i)].append(line)
    return list(out.values())


def approaches(group, joining, used, shared):
    """찻길을 넘는 짧은 다리의 양 끝에 이어진 길을 옹벽 램프로 더한다. 다른 길이 만나는 곳에서 멈춘다. 그 길은 지면에도 그대로 남는다."""
    out, inside = [], {line.way["id"] for line in group} | used
    for line in group:
        for end in (0, -1):
            node, here = line.way["nodes"][end], line.t[end] * (1 if end else -1)
            if any(node in o.way["nodes"] for o in group if o is not line):
                continue
            found = []
            for w in joining.get(node, []):
                if w["id"] in inside or w["bridge"] or w["tunnel"] or node not in (w["nodes"][0], w["nodes"][-1]):
                    continue
                flip = w["nodes"][0] != node
                points, nodes = (w["p"][::-1], w["nodes"][::-1]) if flip else (w["p"], w["nodes"])
                first = np.subtract(points[1], points[0]) / max(math.dist(points[0], points[1]), 1e-9)
                found.append((float(first @ here), points, nodes, w))
            found = [f for f in found if f[0] > .8]
            if not found:
                continue
            _, points, nodes, w = max(found, key=lambda f: f[0])
            p, ids, long = [points[0]], [nodes[0]], 0.
            for q, n in zip(points[1:], nodes[1:]):
                step = math.dist(p[-1], q)
                if long + step >= APPROACH:
                    part = (APPROACH - long) / step
                    p.append((p[-1][0] + (q[0] - p[-1][0]) * part, p[-1][1] + (q[1] - p[-1][1]) * part))
                    ids.append(f"ramp {w['id']}")
                    break
                p.append(q)
                ids.append(n)
                long += step
                if any(o is not w and (o["kind"] != "service" or w["kind"] == "service") for o in joining.get(n, [])):
                    break
            ramp = Line({**w, "id": f"ramp/{w['id']}", "p": p, "nodes": ids, "layer": line.way["layer"], "lanes": w["lanes"] or line.way["lanes"], "width": str(line.width)}, shared)
            out.append(ramp)
            inside.add(w["id"])
    return out


def axis_of(geom):
    """다리 면의 긴 축과 폭."""
    part = max(getattr(geom, "geoms", [geom]), key=lambda g: g.area)
    rect = list(part.minimum_rotated_rectangle.exterior.coords)
    mid = lambda p, q: ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
    i = min(range(2), key=lambda k: math.dist(rect[k], rect[k + 1]))
    axis = [mid(rect[i], rect[i + 1]), mid(rect[i + 2], rect[(i + 3) % 4])]
    return axis, part.area / max(math.dist(*axis), 1e-9)


def covered(geom, shapes, grow=.5):
    """선이나 면이 도형들에 덮인 비율."""
    near = [g.buffer(grow) for g, _ in shapes.near(geom.buffer(grow))]
    size = geom.length if geom.geom_type.endswith("LineString") else geom.area
    if not near or not size:
        return 0.
    part = geom.intersection(unary_union(near))
    return (part.length if geom.geom_type.endswith("LineString") else part.area) / size


def beyond(way, official, tiles):
    """상판 자료가 다리 길보다 일찍 끝난 구간. 상판 끝이 땅보다 STEP_UP 넘게 높은 곳만 고가로 잇는다."""
    if way["kind"] not in DRIVE or way["kind"] == "service" or way["id"] in SLOPED:
        return []
    line = LineString(way["p"])
    near = official.near(line)
    rest = line.difference(unary_union([g.buffer(1) for g, _ in near]))
    out = []
    for k, part in enumerate(getattr(rest, "geoms", [rest])):
        if part.length < REST:
            continue
        points = list(part.coords)
        ends = [min(((g.distance(Point(p)), d["deckY"]) for g, d in near), default=(math.inf, 0)) for p in (points[0], points[-1])]
        inner = [part.interpolate(at) for at in (10, part.length - 10)]
        lows = [tiles.ground(p.x, p.y) for p in inner]
        if not any(away < 2 and low is not None and deck - low > STEP_UP for (away, deck), low in zip(ends, lows)):
            continue
        where = {tuple(p): node for p, node in zip(map(tuple, way["p"]), way["nodes"])}
        nodes = [where.get(tuple(p), f"part/{way['id']}/{k}/{i}") for i, p in enumerate(points)]
        out.append({**way, "id": f"part/{way['id']}/{k}", "p": points, "nodes": nodes, "state": None})
    return out


def tuck(line, official):
    """상판 끝이 길과 비스듬하면 네모난 고가 끝과의 사이에 쐐기 꼴 틈이 남는다. 두 모서리가 상판에 들 때까지 고가 끝을 5cm 낮춰 늘린다."""
    tucked = 0
    for end in (0, -1):
        middle, h = Point(line.p[end]), float(line.h[end])
        decks = [g for g, d in official.near(middle.buffer(20)) if abs(d["deckY"] - h) < .6]
        if not decks or min(g.distance(middle) for g in decks) > 3:
            continue
        deck = unary_union([make_valid(g) for g in decks])
        step = line.t[end] * (1 if end else -1)
        corners = [row[end] for row in line.edges()]
        out = lambda far: sum(deck.distance(Point(q + step * far)) > .05 for q in corners)
        far = min(np.arange(0, WEDGE + .5, .5), key=lambda d: (out(d), d))
        if not far:
            continue
        # 방호벽은 제 끝에서 멈추고, 늘린 자리는 옆이 열린 바닥이다.
        for go in (.1, float(far) + .4):
            line.extend(end, line.p[end] + step * go, .05)
        tucked += 1
    return tucked


def make(tiles, wanted):
    size = tiles.grid["size"]
    have = sorted(tiles.where)
    square = lambda tile: box(*(v + s * size / 2 for v, s in zip(tiles.middle(tile) * 2, (-1, -1, 1, 1))))
    city = unary_union([square(t) for t in have])
    zone = unary_union([square(t) for t in wanted])  # 장부에 적을 범위. 만드는 일은 구역과 관계없이 지도에 있는 조각 전체에서 해야 조각마다 같은 결과가 나온다
    say = lambda *words: print(*words, flush=True)
    ways = osm_ways(city)
    surfaces = Shapes([(g, d) for g, d in ngii_bridges() if g.intersects(city)])
    heights_at = spot_heights(city)
    spots = Shapes(heights_at)
    registers = register()
    raw_decks = [(g, d) for g, d in city_decks() if g.intersects(city)]
    deck_names = Shapes([(g, d["name"]) for g, d in [*raw_decks, *zip(surfaces.geoms, surfaces.data)] if d["name"]])
    names = lambda line: [n for g, n in deck_names.near(line.line) if line.line.intersection(g).length > line.length * .3]
    layer_rows = lambda layer, name, keep=lambda item: True: [row for t in have for row in tiles.polygons(t, [i for i in tiles.layer(t, layer).get(name) or [] if keep(i)])]
    water = Shapes(layer_rows("surface", "water"))
    drawn_rows = layer_rows("mobility", "bridges")
    official = Shapes([r for r in drawn_rows if r[1]["source"] == "bridges"])
    walks = Shapes([r for r in drawn_rows if r[1]["source"] != "bridges" and r[1]["role"] in FOOT])
    crossings = []
    for t in have:
        mx, my = tiles.middle(t)
        crossings += [(LineString([(mx + x, my - z) for x, z in row["path"]]).buffer(6), row) for row in tiles.layer(t, "street").get("footbridges") or []]
    crossings = Shapes(crossings)
    say(f"조각 {len(have)}개, OSM 다리 {sum(w['bridge'] for w in ways)}구간, 국토지리정보원 교량 면 {len(surfaces.geoms)}개, 서울시 상판 {len(raw_decks)}개")

    roads_at = collections.defaultdict(set)
    for w in ways:
        if w["kind"] in DRIVE:
            for node in (w["nodes"] if not w["bridge"] else ()):
                roads_at[node].add("tunnel" if w["tunnel"] else "road")
    ledger = []  # (자료, 번호, 이름, 길이, 결과, 이유)

    def note(source, geom, number_, name, long, state, why=None, kind=None):
        if not geom.intersects(zone):
            return
        ledger.append({"source": source, "id": number_, "name": name, "lengthM": round(long), "state": state, **({"why": why} if why else {}), **({"kind": kind} if kind else {})})

    # 1. OSM 찻길 다리 가운데 서울시 상판으로 이미 선 것을 빼고 나머지를 모은다.
    picked = []
    for w in ways:
        if not w["bridge"]:
            continue
        line = LineString(w["p"])
        if not line.intersects(city):
            continue
        if w["kind"] in RAIL:
            w["state"] = ("철로 층", "철도 다리: 선로와 자갈은 철로 층이 그린다")
        elif covered(line, official) >= .5:
            w["state"] = ("이미 있음", None)
            picked += beyond(w, official, tiles)
        elif w["id"] in SLOPED:
            w["state"] = ("이미 있음", "상판 끝에서 땅까지 내려가는 진입로")
        elif w["kind"] in FOOT:
            w["state"] = None
        elif w["tunnel"]:
            w["state"] = ("다리 아님", "터널로 적힌 길")
        else:
            picked.append(w)
            continue
    # 다리 사이의 짧은 땅 구간(150m 아래)은 고가가 이어지는 곳이다. 지면으로 내렸다 다시 올리지 않는다.
    ends = collections.Counter(n for w in picked for n in (w["nodes"][0], w["nodes"][-1]))
    gaps = [w for w in ways if not w["bridge"] and not w["tunnel"] and w["kind"].split("_")[0] in ("motorway", "trunk") and ends[w["nodes"][0]] and ends[w["nodes"][-1]]
            and LineString(w["p"]).length < 150 and LineString(w["p"]).intersects(city)]
    for w in gaps:
        for node in w["nodes"]:
            roads_at[node].discard("road")
    used = collections.Counter(n for w in ways for n in w["nodes"])
    shared = frozenset(n for n, count in used.items() if count > 1)
    lines = [Line(w, shared) for w in picked + gaps]
    groups = components(lines)
    built, strips, columns, skipped = [], [], [], []
    blocked_rows, street_rows = Few(), Few()

    def around(lines_, layer, cache, name, keep=lambda item: True):
        """길 둘레 조각의 도형만 읽는다."""
        out = []
        for t in {tiles.at(*p) for l in lines_ for p in l.p}:
            if t in tiles.where:
                if t not in cache:
                    cache[t] = list(tiles.polygons(t, [i for i in tiles.layer(t, layer)[name] if keep(i)]))
                out += cache[t]
        return Shapes(out)

    def solve(group):
        """나란한 상판을 맞대고 이어진 길의 높이를 함께 푼다."""
        for line in group:
            line.lost = 0
            line.left[:] = line.right[:] = line.width / 2  # 앞 풀이에서 바꾼 폭을 남기지 않는다
            line.tangent()
            measured = ngii_width(line, surfaces)
            if measured and .7 * line.width < sum(measured) < 1.7 * line.width:
                line.left[:], line.right[:] = measured
                line.width, line.width_from = sum(measured), "국토지리정보원 교량 면"
        by_end = collections.defaultdict(list)
        for key, line in enumerate(group):
            line.key, line.type = key, "viaduct"
            line.merged[:], line.sunk[:] = 0, 0
            by_end[line.way["nodes"][0]].append((line, 0))
            by_end[line.way["nodes"][-1]].append((line, 1))
        # 끝이 이어진 길과 같은 방향으로 자른다.
        for line in group:
            extra, line.mates = {}, {}
            for end in (0, 1):
                node = line.way["nodes"][-end]
                here = line.t[-end] * (-1 if end else 1)  # 마디에서 길 안쪽으로
                # 두 길의 안쪽 방향이 마주 서야 이어진 길이다. 같은 쪽으로 갈라지는 램프는 아니다.
                best = max(((-float(o.t[-e] @ here) * (-1 if e else 1), o, e) for o, e in by_end[node] if o is not line), key=lambda r: r[0], default=None)
                if best and best[0] > .7:
                    _, o, e = best
                    line.mates[end] = (o, e)
                    extra[end] = o.p[1] if e == 0 else o.p[-2]
            line.extra = extra
        for line in group:
            line.tangent(line.extra.get(0), line.extra.get(1))
        base = {line.key: np.column_stack([line.left, line.right]) for line in group}
        pairs = join_sides(group)
        taper(group, base)
        heights = Heights(group, pairs, tiles, water, official, roads_at)
        return heights, heights.solve(*heights.known(spots, registers, names))

    ramped, flattened = set(), []  # flattened: 놓지 않는 진입로. 뒤 단계가 그 자리를 새 다리로 채우지 않게 자리만 남긴다.
    joining = collections.defaultdict(list)
    for w in ways:
        if w["kind"] in DRIVE:
            for node in w["nodes"]:
                joining[node].append(w)
    drives = Shapes([(LineString(w["p"]), w) for w in ways if w["kind"] in DRIVE | RAIL and not w["tunnel"] and w["kind"] != "service"])
    over_road = lambda line, layer: any(g.crosses(line) and (number(d["layer"]) or 0) < layer for g, d in drives.near(line))
    for group in groups:
        heights, h = solve(group)
        clear = h - heights.ground
        if clear.max() < LOWEST and any(over_road(l.line, l.layer) for l in group):
            more = approaches(group, joining, ramped, shared)
            if more:
                for ramp in more:
                    roads_at[ramp.way["nodes"][-1]].add("road")
                longer, high = solve(group + more)
                adopted = (high - longer.ground).max() >= LOWEST
                if adopted:
                    ramped |= {int(ramp.way["id"].removeprefix("ramp/")) for ramp in more}
                # 빌린 진입로가 모두 옹벽도 표고점도 없고 상판의 높이가 layer 기준값뿐이면, 들어 올린 근거가 없는 묶음이다. 땅 높이로 둔다.
                # 진입로나 상판에 하나라도 자료가 있으면 묶음을 그대로 둔다.
                if adopted and all(int(r.way["id"].removeprefix("ramp/")) in INVENTED["approach"] for r in more) and all(l.height_from == "layer 기준값" for l in group):
                    for ramp, row in zip(more, longer.at[len(group):]):
                        ramp.h = high[row]
                    flattened += more
                    adopted = False
                if adopted:
                    group, heights, h = group + more, longer, high
                else:
                    heights, h = solve(group)
            clear = h - heights.ground
        low = float(clear.max()) < LOWEST
        if low:
            h = heights.solve(np.zeros(len(h)))
            for line in group:
                line.height_from = "양쪽 둑의 지면"
            clear = h - heights.ground
        for line, row in zip(group, heights.at):
            line.h, line.ground = h[row], heights.ground[row]
        clear_lanes(group)
        for line in group:
            line.type = "bridge" if low else "viaduct"
            wet = line.line.intersection(unary_union([g for g, _ in water.near(line.line)])).length if water.near(line.line) else 0
            if low and wet < 2 and over_road(line.line, line.layer):
                line.way["state"] = ("세움", LEVEL)
                line.merged[:] = 1
                built.append(line)
                continue
            line.way["state"] = ("세움", None)
            built.append(line)
        here = [l for l in group if l.way["state"] == ("세움", None)]
        if not here:
            continue
        blocked = around(here, "structures", blocked_rows, "buildings")
        streets = around(here, "street", street_rows, "roadSurfaces", lambda i: i["role"] != "sidewalk")
        for line in here:
            found, lost = piers(line, line.h, tiles, blocked, streets, water)
            line.lost = lost
            columns += [(line, *row) for row in found]

    # 2. 국토지리정보원 면만 있는 다리: 물을 건너면 면의 긴 축을 따라 세운다.
    stood = Shapes([(q, l) for l in [*built, *flattened] for q in l.quads() if q.is_valid])
    rails = Shapes([(LineString(w["p"]).buffer(6), w) for w in ways if w["kind"] in RAIL])
    foot_ways = Shapes([(LineString(w["p"]).buffer(2.5), w) for w in ways if w["bridge"] and w["kind"] in FOOT])
    in_tiles = {i.get("sourceId") for _, i in drawn_rows}
    faces = [("서울시 상판", g, {**d, "kind": "BRK001", "long": math.sqrt(g.area)}) for g, d in raw_decks]
    faces += [("국토지리정보원", g, d) for g, d in zip(surfaces.geoms, surfaces.data)]
    overpasses = []
    for source, geom, data in faces:
        note_ = functools.partial(note, source, geom)
        if source == "서울시 상판" and (f"bridges/{data['row']}" in in_tiles or covered(geom, official) > .5):
            note_(data["row"], data["name"], data["long"], "이미 있음")
            continue
        if geom.intersection(city).area < geom.area / 2:
            note_(data["row"], data["name"], data["long"] or 0, "지도 밖", "절반 이상이 지도 조각 밖이다")
            continue
        label = (data["name"], max(data["long"] or 0, 1))
        seen = [covered(geom, s) for s in (official, walks, crossings, stood)]
        if max(sum(seen), 0) >= .3:
            note_(data["row"], *label, "세움" if seen[3] >= max(seen[:3]) and seen[3] > 0 else "이미 있음", kind=data["kind"])
            continue
        if data["kind"] == "BRK003" or covered(geom, rails) > .5:
            note_(data["row"], *label, "철로 층", "철도 다리: 선로와 자갈은 철로 층이 그린다", data["kind"])
            continue
        wet = geom.intersection(unary_union([g for g, _ in water.near(geom)] or [Point(0, 0)])).area
        if wet < 4:
            axis, wide = axis_of(geom)
            if data["kind"] == "BRK002" and math.dist(*axis) >= 12 and over_road(LineString(axis), 1):
                overpasses.append({"id": f"ngii/{data['row']}", "p": axis, "name": data["name"]})
                note_(data["row"], *label, "세움", kind=data["kind"])
                continue
            if data["kind"] == "BRK002":
                note_(data["row"], *label, "다리 아님", "물도 찻길도 건너지 않는 보도 다리: 지면의 보행로로 그린다", data["kind"])
                continue
        axis, wide = axis_of(geom)
        if math.dist(*axis) < 3 or wide < 1:
            note_(data["row"], *label, "다리 아님", "길이 3m나 폭 1m에 못 미치는 조각", data["kind"])
            continue
        flush = None
        if wet < 4:
            # 물이 지도에 없는 짧은 다리는 긴 축이 길과 엇갈리기 쉽다. 면 위를 지나는 길이 있으면 그 길을 중심선으로 쓴다.
            carried = max((g.intersection(geom) for g, d in drives.near(geom) if d["kind"] not in RAIL), key=lambda g: g.length, default=None)
            carried = max(getattr(carried, "geoms", [carried]), key=lambda g: g.length) if carried is not None and not carried.is_empty else None
            if carried is not None and carried.geom_type == "LineString" and carried.length > min(math.dist(*axis), wide) * .5:
                axis, wide = [carried.coords[0], carried.coords[-1]], min(40., geom.area / carried.length)
            flush = LEVEL if over_road(LineString(axis), 1) else None
        way = {"id": f"{'bridges' if source == '서울시 상판' else 'ngii'}/{data['row']}", "kind": "residential" if data["kind"] == "BRK001" else "footway", "nodes": [f"n{data['row']}a", f"n{data['row']}b"], "p": axis, "name": data["name"], "layer": None, "lanes": None, "oneway": None, "width": str(round(wide, 2)), "state": ("세움", None)}
        line = Line(way)
        line.key, line.type, line.width_from, line.lost = 0, "bridge", source, 0
        solved = Heights([line], [], tiles, water, Shapes([]), {n: {"road"} for n in way["nodes"]})
        line.h, line.ground = solved.level(line)
        above, pins = solved.known(spots, registers, names) if line.length > 60 and data["kind"] == "BRK001" else (None, {})
        if pins:
            # 면만 있는 다리도 상판 위의 표고점이 있으면 그 높이로 세운다.
            h = solved.solve(above, pins)[solved.at[0]]
            if (h - line.ground).max() >= LOWEST:
                line.h, line.type, flush = h, "viaduct", None
                found, line.lost = piers(line, h, tiles, around([line], "structures", blocked_rows, "buildings"), around([line], "street", street_rows, "roadSurfaces", lambda i: i["role"] != "sidewalk"), water)
                columns += [(line, *row) for row in found]
        if line.type == "bridge":
            line.height_from = "양쪽 둑의 지면"
        if flush:
            line.merged[:] = 1
        built.append(line)
        stood = Shapes([*zip(stood.geoms, stood.data), *((q, line) for q in line.quads() if q.is_valid)])
        note_(data["row"], *label, "세움", flush, data["kind"])

    # 넷째 자료: 수치지도 도로면 가운데 물 위를 지나는데 위 세 자료에 다리가 없는 부분.
    standing = Shapes([*zip(stood.geoms, stood.data), *zip(official.geoms, official.data), *zip(walks.geoms, walks.data)])
    for row, geom in road_surfaces(city):
        wet = [g for g, _ in water.near(geom)]
        if not wet:
            continue
        over = geom.intersection(unary_union(wet)).difference(unary_union([g.buffer(2) for g, _ in standing.near(geom)] or [Point(0, 0)]))
        for k, part in enumerate(g for g in getattr(over, "geoms", [over]) if g.geom_type == "Polygon" and g.area > 60 and g.buffer(-1.8).area > 20):
            axis, wide = axis_of(part)
            banks = [p for p in axis if not water.holds(*(np.array(p) + (np.array(p) - np.array(part.centroid.coords[0])) * 6 / max(math.dist(p, part.centroid.coords[0]), 1)))]
            if len(banks) < 2 or wide > 60 or part.area / part.minimum_rotated_rectangle.area < .6 or math.dist(*axis) < 5:
                continue  # 강을 따라 물가에 걸친 도로면은 건너는 다리가 아니다
            if f"road/{row}-{k}" in INVENTED["road"]:
                note("수치지도 도로면", part, f"{row}-{k}", None, math.dist(*axis), "다리 아님", "교량 자료 어느 것에도 없는 자리다")
                continue
            way = {"id": f"road/{row}-{k}", "kind": "residential", "nodes": ["a", "b"], "p": axis, "name": None, "layer": None, "lanes": None, "oneway": None, "width": str(round(wide, 2)), "state": ("세움", None)}
            line = Line(way)
            line.key, line.type, line.width_from, line.lost = 0, "bridge", "수치지도 도로면", 0
            solved = Heights([line], [], tiles, water, Shapes([]), {n: {"road"} for n in way["nodes"]})
            line.h, line.ground = solved.level(line)
            built.append(line)
            note("수치지도 도로면", line.line, f"{row}-{k}", None, line.length, "세움")

    # 3. OSM 보행 다리: 물을 건너면 세우고, 찻길 위면 육교로 세운다.
    stood = Shapes([(q, l) for l in [*built, *flattened] for q in l.quads() if q.is_valid])
    for w in ways:
        if not w["bridge"] or w["kind"] not in FOOT or w.get("state"):
            continue
        line = LineString(w["p"])
        if not line.intersects(city):
            continue
        if covered(line, walks) + covered(line, crossings) + covered(line, stood) >= .5:
            w["state"] = ("이미 있음", None)
        elif covered(line, stood, 7) + covered(line, official, 7) >= .5:
            w["state"] = ("이미 있음", "찻길 다리에 붙은 보도")
        if w.get("state"):
            continue
        wet = line.intersection(unary_union([g for g, _ in water.near(line)] or [Point(0, 0)])).length
        if wet >= 2:
            one = Line(w)
            one.key, one.type, one.lost = 0, "bridge", 0
            solved = Heights([one], [], tiles, water, Shapes([]), {n: {"road"} for n in w["nodes"]})
            one.h, one.ground = solved.level(one)
            built.append(one)
            w["state"] = ("세움", None)
        elif w["indoor"] == "yes" or w["covered"] == "yes" or covered(line, around([Line(w)], "structures", blocked_rows, "buildings")) > .2:
            w["state"] = ("다리 아님", "건물과 건물을 잇는 통로: 건물 모형에 붙는 자리다")
        elif w["kind"] == "steps":
            w["state"] = ("다리 아님", "계단: 육교는 제 계단을 달고 서고, 산과 공원의 계단은 지면의 길로 그린다")
        elif line.length >= 12 and over_road(line, number(w["layer"]) or 1):
            overpasses.append(w)
            w["state"] = ("세움", None)
        else:
            w["state"] = ("다리 아님", "물도 찻길도 건너지 않는 산책로 데크: 지면의 보행로로 그린다")

    for w in ways:
        if w["bridge"]:
            line = LineString(w["p"])
            if line.intersects(city):
                state, why = w.get("state") or ("빠짐", None)
                note("OpenStreetMap", line, w["id"], w["name"], line.length, state, why, w["kind"])
    print("비스듬한 상판 끝까지 늘린 고가 끝", sum(tuck(line, official) for line in built if line.type == "viaduct" and line.way["kind"] in DRIVE))
    return built, columns, overpasses, ledger, gaps, zone


# ------------------------------------------------------------------------------------------------ 쓰기
def thinned(line):
    """곧은 구간의 점을 줄인다: 평면 6cm, 높이 5cm, 폭 5cm 안에서 빼도 되는 점."""
    a, b = line.edges()
    rows = np.column_stack([a, b, line.h])
    wide = np.hypot(*(a - b).T)
    keep = {0, line.n - 1}

    def cut(i, j):
        if j - i < 2:
            return
        t = ((line.along[i + 1:j] - line.along[i]) / (line.along[j] - line.along[i]))[:, None]
        off = np.abs(rows[i + 1:j] - rows[i] - (rows[j] - rows[i]) * t).max(1)
        changed = [k for k in range(i + 1, j) if (line.merged[k] != line.merged[k - 1]).any()]
        if changed:
            k = changed[0]
        elif abs(wide[j] - wide[i]) > 1.7:
            k = (i + j) // 2
        elif off.max() > .055 or line.along[j] - line.along[i] > 60:
            k = i + 1 + int(off.argmax()) if off.max() > .055 else (i + j) // 2
        else:
            return
        keep.add(k)
        cut(i, k)
        cut(k, j)
    cut(0, line.n - 1)
    return sorted(keep)


def twisted(rows):
    """쓸 단면에서 꼬인 사각형, 뒤로 가는 가장자리, 2m 넘게 바뀌는 폭을 찾는다. 세는 법은 viaduct-audit.mjs와 같다."""
    turn = lambda a, b, c: np.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
    cross = lambda a, b, c, d: turn(a, b, c) * turn(a, b, d) < 0 and turn(c, d, a) * turn(c, d, b) < 0
    for i, (one, two) in enumerate(zip(rows, rows[1:]), 1):
        l, r, m, s = (np.array(v, float) for v in (one[:2], one[2:4], two[:2], two[2:4]))
        ahead = (m + s - l - r) / 2
        long = math.hypot(*ahead) or 1
        if cross(l, m, s, r) or cross(m, s, r, l):
            yield i, "자기교차"
        if min(float((m - l) @ ahead), float((s - r) @ ahead)) / long < -2:
            yield i, "가장자리 후퇴"
        if abs(math.dist(m, s) - math.dist(l, r)) >= 200:
            yield i, f"폭 {abs(math.dist(m, s) - math.dist(l, r)) / 100:.2f}m 점프"


def write(tiles, built, columns, overpasses, whole):
    half = tiles.grid["size"] / 2
    files = collections.defaultdict(lambda: {"v": 1, "tile": None, "hide": set(), "strips": [], "piers": [], "footbridges": []})
    cm = lambda v: int(round(v * 100))
    total, carried = 0., collections.defaultdict(list)
    for line in built:
        a, b = line.edges()
        rows = thinned(line)
        run = None
        for i, j in zip(rows, rows[1:]):
            # 조각의 변을 넘는 구간은 변에서 가르지 않고 가운데가 든 조각에 준다. 두 조각은 같은 점에서 만난다.
            middle = (line.p[i] + line.p[j]) / 2
            t = tiles.at(*middle)
            if t not in tiles.where:
                run = None
                continue
            mx, my = tiles.middle(t)
            point = lambda k: [cm(a[k, 0] - mx), cm(my - a[k, 1]), cm(b[k, 0] - mx), cm(my - b[k, 1]), cm(line.h[k] - line.sunk[k]), int(line.merged[k, 0] * 4 + line.merged[k, 1])]
            if run is None or run[0] != t:
                run = (t, {"id": line.id, "name": line.way["name"], "kind": line.type, **({"foot": 1} if line.way["kind"] in FOOT else {}), "lanes": line.lanes, "oneway": int(line.oneway), "from": round(float(line.along[i]), 1),
                           "ends": [int(i == 0 and 0 not in getattr(line, "extra", {})), 0], "p": [point(i)]})
                files[t]["strips"].append(run[1])
            run[1]["p"].append(point(j))
            run[1]["ends"][1] = int(j == line.n - 1 and 1 not in getattr(line, "extra", {}))
            total += float(line.along[j] - line.along[i])
        near = {tiles.at(p[0] + dx, p[1] + dy) for p in line.p for dx in (-40, 40) for dy in (-40, 40)} & set(tiles.where)
        for t in near if isinstance(line.id, int) else ():
            files[t]["hide"].add(line.id)
        if str(line.id).startswith("part/"):
            carried[f"osm/way/{line.id.split('/')[1]}"].append(line)
            for t in near:
                files[t].setdefault("trim", {})
    # 상판 끝을 이은 구간은 그 길의 나머지가 땅이나 다른 상판에 남아 있다. 고가에 덮인 외곽과 중심선만 땅에서 뺀다.
    for t in [t for t in files if "trim" in files[t]]:
        mx, my = tiles.middle(t)
        local = lambda points: [[round(x - mx, 2), round(my - y, 2)] for x, y in points]
        for road in tiles.layer(t, "mobility")["roads"]:
            if road["sourceId"] not in carried:
                continue
            over = unary_union([make_valid(q) for line in carried[road["sourceId"]] for q in line.quads()]).buffer(.6)
            geom = next((g for g, _ in tiles.polygons(t, [road])), Polygon())
            left = geom.difference(over)
            lines = [part for path in road.get("centerlines") or [] if len(path) > 1
                     for part in (lambda rest: getattr(rest, "geoms", [rest]))(LineString([(mx + x, my - z) for x, z in path]).difference(over)) if part.length > 1]
            files[t]["trim"][road["id"]] = [{"ring": local(g.exterior.coords), "holes": [local(h.coords) for h in g.interiors], "centerlines": [local(p.coords) for p in lines]}
                                            for g in getattr(left, "geoms", [left]) if g.geom_type == "Polygon" and g.area > 2]
        if not files[t]["trim"]:
            del files[t]["trim"]
    # 도보 링크의 육교는 조각의 거리 층에 있다. 층과 해시는 두고, 있지 않은 것의 번호를 조각별 파일에 적는다.
    gone = set(INVENTED["footbridge"])
    for t in sorted(tiles.where) if gone else ():
        found = sorted(row["id"] for row in tiles.layer(t, "street").get("footbridges") or [] if row["id"] in gone)
        if found:
            files[t]["noFoot"] = found
    for row in RECORDED:
        line = LineString(row["path"])
        middle = line.interpolate(.5, normalized=True)
        t = tiles.at(middle.x, middle.y)
        if t in tiles.where:
            mx, my = tiles.middle(t)
            levels = [tiles.ground(*line.interpolate(k / 20, normalized=True).coords[0]) for k in range(21)]
            # 자료의 높이는 상판 밑의 틈이다. 상판 두께를 더해 윗면을 잡는다.
            files[t]["footbridges"].append({"id": row["id"], "path": [[round(x - mx, 2), round(my - y, 2)] for x, y in line.coords],
                                            "deckY": round(max(g for g in levels if g is not None) + row["clearanceM"] + DEPTH["bridge"], 2), "wideM": row["widthM"]})
    for line, middle, top, o, wide, _ in columns:
        t = tiles.at(*middle)
        if t in tiles.where:
            mx, my = tiles.middle(t)
            files[t]["piers"].append([cm(middle[0] - mx), cm(my - middle[1]), cm(top), round(math.degrees(math.atan2(-o[1], o[0])) % 180, 1), cm(wide)])
    for w in overpasses:
        line = LineString(w["p"]).simplify(.1)
        middle = line.interpolate(.5, normalized=True)
        t = tiles.at(middle.x, middle.y)
        if t in tiles.where:
            mx, my = tiles.middle(t)
            levels = [tiles.ground(*line.interpolate(k / 20, normalized=True).coords[0]) for k in range(21)]
            files[t]["footbridges"].append({"id": w["id"] if isinstance(w["id"], str) else f"osm/way/{w['id']}", "path": [[round(x - mx, 2), round(my - y, 2)] for x, y in line.coords], "deckY": round(max(g for g in levels if g is not None) + 5.5, 2)})
    bad = [f"{t}/{strip['id']}#{i} {what}" for t, data in sorted(files.items()) for strip in data["strips"] for i, what in twisted(strip["p"])]
    if bad:
        raise SystemExit("꼬인 상판이 있어 쓰지 않는다:\n  " + "\n  ".join(bad))
    OUT.mkdir(parents=True, exist_ok=True)
    touched = set(files) | {p.stem for p in OUT.glob("*.json") if whole or p.stem in tiles.where}
    for t in sorted(touched):
        path = OUT / f"{t}.json"
        if t not in files:
            path.unlink(missing_ok=True)
            continue
        data = files[t]
        data["tile"], data["hide"] = t, sorted(data["hide"])
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
    return total, files


def steepest(lines):
    worst = (0, None)
    for line in lines:
        rise = np.abs(np.diff(line.h)) / np.maximum(np.diff(line.along), 1e-9)
        if line.n > 1 and rise.max() > worst[0]:
            worst = (float(rise.max()), f"{line.id} {line.way['name'] or ''}".strip())
    return worst


def pierced(tiles, built):
    """고가 상판과 같은 높이까지 올라와 겹친 건물."""
    found = {}
    cache = Few()
    for line in (l for l in built if l.type == "viaduct"):
        for i, quad in enumerate(line.quads()):
            t = tiles.at(*line.p[i])
            if t not in tiles.where:
                continue
            if t not in cache:
                cache[t] = Shapes(tiles.polygons(t, tiles.layer(t, "structures")["buildings"]))
            quad = make_valid(quad)
            for geom, item in cache[t].near(quad):
                if item["baseY"] + item["heightM"] > line.h[i] - DEPTH["viaduct"] and geom.intersection(quad).area > 2:
                    found[item["sourceId"]] = item.get("name")
    return found


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--zone")
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--run")
    parser.add_argument("--report", type=Path, default=F / "run" / "viaducts", help="장부를 쓸 폴더")
    args = parser.parse_args()
    if bool(args.zone) == args.all:
        parser.error("--zone <구역>이나 --all 가운데 하나를 준다")
    tiles = Tiles(args.zone)
    wanted = [t for t in (sorted(tiles.where) if args.all else zones.tiles_of(args.zone)) if t in tiles.where]
    if not wanted:
        print("이 구역의 조각이 없다. 조각을 먼저 만든다", file=sys.stderr)
        return 2
    built, columns, overpasses, ledger, gaps, zone = make(tiles, wanted)
    total, files = write(tiles, built, columns, overpasses, args.all)
    built = [l for l in built if l.line.intersects(zone)]
    columns, overpasses = [c for c in columns if c[0] in built], [w for w in overpasses if LineString(w["p"]).intersects(zone)]
    high = [l for l in built if l.type == "viaduct"]
    states = collections.Counter((r["source"], r["state"]) for r in ledger)
    lost = [r for r in ledger if r["state"] == "빠짐"]
    worst, where = steepest(built)
    hit = pierced(tiles, built)
    name = args.zone or "all"
    report = {"v": 1, "zone": name, "tiles": len(wanted), "files": sorted(t for t in files if t in wanted), "viaducts": {"ways": len(high), "lengthM": round(sum(l.length for l in high))},
              "bridges": {"ways": len(built) - len(high), "lengthM": round(sum(l.length for l in built if l.type == "bridge"))}, "drawnM": round(total), "gapsJoined": [w["id"] for w in gaps],
              "overpasses": len(overpasses), "piers": len(columns), "piersLost": sum(l.lost for l in built), "steepest": [round(worst, 4), where],
              "widthFrom": dict(collections.Counter(l.width_from for l in built)), "heightFrom": dict(collections.Counter(l.height_from for l in built)),
              "items": [{"id": l.id, "name": l.way["name"], "type": l.type, "lengthM": round(l.length), "widthM": round(float(np.median(l.left + l.right)), 1), "aboveGroundM": round(float(np.median(l.h - l.ground)), 1),
                         "from": {"중심선": "국토지리정보원 교량 면" if str(l.id).startswith("ngii") else "서울시 상판" if str(l.id).startswith("bridges") else "수치지도 도로면" if str(l.id).startswith("road") else "OSM",
                                  "폭": l.width_from, "높이": l.height_from, "표고점": len(getattr(l, "spots", [])), "교각": f"규칙 {PIER}m 간격", "이름": "자료" if l.way["name"] else "없음"}} for l in built], "pierced": hit, "missing": lost, "ledger": ledger}
    path = args.report / f"{name}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n")
    print(f"고가 {len(high)}구간 {report['viaducts']['lengthM']}m, 물을 건너는 다리 {report['bridges']['ways']}곳 {report['bridges']['lengthM']}m, 육교 {len(overpasses)}곳, 교각 {len(columns)}개(건물 때문에 세우지 못한 자리 {report['piersLost']}곳)")
    print(f"가장 가파른 곳 {worst * 100:.1f}% {where} · 폭의 근거 {report['widthFrom']} · 높이의 근거 {dict(collections.Counter(l.height_from.split()[0] for l in built))} · 상판에 닿는 건물 {len(hit)}채")
    for (source, state), count in sorted(states.items()):
        print(f"  {source}: {state} {count}")
    for why, count in collections.Counter(r.get("why") for r in ledger if r.get("why")).most_common():
        print(f"  {count}건: {why}")
    for r in lost:
        print(f"  빠짐: {r['source']} {r['id']} {r['name'] or ''} {r['lengthM']}m")
    print(f"파일 {len(files)}개 {OUT} · 장부 {path}")
    return 1 if lost else 0


if __name__ == "__main__":
    sys.exit(main())
