# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""원자료를 처음부터 다시 읽는다. 제작기와 tools/geography의 코드는 부르지 않는다(같은 실수를 두 번 통과시키지 않으려고 따로 쓴다)."""
from collections import defaultdict
import codecs
import csv
from functools import cached_property
from hashlib import file_digest
import json
import mmap
from pathlib import Path
import re
import struct
from zipfile import BadZipFile, ZipFile

import numpy as np
import osmium
import shapefile
from pyproj import CRS, Transformer
from shapely import from_wkb, make_valid, union_all
from shapely.geometry import Polygon
from shapely.ops import transform
from shapely.strtree import STRtree

GRID = "EPSG:5186"
VWORLD = "vworld/*/AL_D010_11_*.shp"
REGISTER = "seoul-open/OA-22424/*.csv"
NGII = "ngii/*/*N3A_B0010000.zip"


def digest(path):
    with open(path, "rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


def day(text):
    """20190305, 2019-03-05 → 2019-03-05. 날짜가 아니면 빈 글."""
    digits = re.sub(r"\D", "", str(text or ""))[:8]
    return f"{digits[:4]}-{digits[4:6]}-{digits[6:]}" if len(digits) == 8 and "1300" < digits[:4] < "2100" else ""


def number(text):
    try:
        return float(str(text).strip() or 0)
    except ValueError:
        return 0.0


def ring_polygon(points, starts):
    """쉐이프파일 고리 묶음 → 면. 첫 고리를 바깥, 그 안에 든 고리를 구멍으로 본다."""
    ends = [*starts[1:], len(points)]
    rings = [points[a:b] for a, b in zip(starts, ends) if b - a >= 4]
    if not rings:
        return Polygon()
    outer = make_valid(Polygon(rings[0]))
    for ring in rings[1:]:
        part = make_valid(Polygon(ring))
        outer = outer.difference(part) if outer.contains(part.representative_point()) else outer.union(part)
    return outer


to_grid = Transformer.from_crs("EPSG:4326", GRID, always_xy=True).transform
to_degrees = Transformer.from_crs(GRID, "EPSG:4326", always_xy=True).transform


def grid_box(bbox):
    xs, ys = zip(*(to_grid(x, y) for x in (bbox[0], bbox[2]) for y in (bbox[1], bbox[3])))
    return min(xs), min(ys), max(xs), max(ys)


def tiles_box(west, east, north, south, size=960):
    """지도 조각 범위(양 끝 포함) → EPSG:5186 상자. 조각의 원점은 지도 격자와 같다."""
    return 210240 + west * size, 551040 - (south + 1) * size, 210240 + (east + 1) * size, 551040 - north * size


class Raw:
    """한 구역(EPSG:5186의 서·남·동·북)의 원자료. cache는 game-map/.terrain-cache/seoul 폴더다."""

    def __init__(self, cache, box):
        self.cache, self.box = Path(cache), tuple(box)

    def file(self, pattern):
        found = sorted(self.cache.glob(pattern))
        if not found:
            raise FileNotFoundError(f"원자료 없음 {self.cache}/{pattern}")
        return found[-1]

    @cached_property
    def buildings(self):
        """GIS 식별자 → 브이월드 윤곽과 속성. 대표점이 구역 안인 것만. 식별자 = 시군구 5자리 + A0 여덟 자리 + 파일에서 되풀이된 순번."""
        path, found, seen, towns = self.file(VWORLD), {}, defaultdict(int), {}
        with open(path.with_suffix(".dbf"), "rb") as handle, mmap.mmap(handle.fileno(), 0, access=mmap.ACCESS_READ) as table, \
                shapefile.Reader(str(path), encoding="cp949", encodingErrors="replace") as reader, open(path, "rb") as shapes_file, \
                mmap.mmap(shapes_file.fileno(), 0, access=mmap.ACCESS_READ) as shapes:
            count, header, width = struct.unpack_from("<IHH", table, 4)
            columns, at = {}, 1
            for base in range(32, header - 1, 32):
                if table[base] == 13:
                    break
                columns[table[base:base + 11].split(b"\0")[0].decode()] = at, table[base + 16]
                at += table[base + 16]
            def cell(row, name):
                start, size = columns[name]
                begin = header + row * width + start
                return table[begin:begin + size].replace(b"\0", b"").decode("cp949", "replace").strip()
            index = path.with_suffix(".shx").read_bytes()
            for row in range(count):
                pnu = cell(row, "A2")
                key = pnu[:5] + cell(row, "A0").zfill(8)
                key, seen[key] = f"{key}{seen[key]}", seen[key] + 1
                if cell(row, "A3") not in towns:
                    towns[cell(row, "A3")] = cell(row, "A4")
                begin = struct.unpack_from(">I", index, 100 + row * 8)[0] * 2 + 8
                if struct.unpack_from("<i", shapes, begin)[0] != 5:
                    continue
                west, south, east, north = struct.unpack_from("<4d", shapes, begin + 4)
                if east < self.box[0] or west > self.box[2] or north < self.box[1] or south > self.box[3]:
                    continue
                shape = reader.shape(row)
                outline = ring_polygon(shape.points, list(shape.parts))
                if outline.is_empty:
                    continue
                # 구역 경계에 걸친 건물은 이웃 구역의 것일 수 있어, 통째로 든 건물만 반드시 있어야 하는 것으로 센다.
                found[key] = {"pnu": pnu, "outline": outline, "inside": self.box[0] <= west and east <= self.box[2] and self.box[1] <= south and north <= self.box[3],
                              "height": round(number(cell(row, "A16")), 2), "floors": int(number(cell(row, "A26"))),
                              "name": cell(row, "A24"), "block": cell(row, "A25"), "use": cell(row, "A9"), "row": row, "approved": cell(row, "A13") if "A13" in columns else "",
                              "district": cell(row, "A4").split()[1] if len(cell(row, "A4").split()) > 1 else "",
                              "lot": f"{cell(row, 'A4').split()[-1]} {cell(row, 'A5')}" if cell(row, "A4") and "A5" in columns else ""}
        self.towns = {name: code for code, name in towns.items()}
        return found

    @cached_property
    def register(self):
        """필지(PNU) → 건축물대장 표제부의 주건축물. 법정동 코드는 브이월드 A3·A4에서 얻는다."""
        wanted, found = {item["pnu"] for item in self.buildings.values()}, defaultdict(list)
        with open(self.file(REGISTER), encoding="cp949", errors="replace", newline="") as stream:
            for row in csv.DictReader(stream):
                code = self.towns.get(f"{row['시군구코드명']} {row['법정동코드명']}")
                if not code or row["주부속구분코드명"] != "주건축물":
                    continue
                pnu = code + ("2" if row["대지구분코드명"] == "산" else "1") + row["주지번"].zfill(4) + row["부지번"].zfill(4)
                if pnu in wanted:
                    found[pnu].append({"block": row["동명"].strip(), "floors": int(number(row["지상층수"])), "height": round(number(row["높이"]), 2),
                                       "area": number(row["건축면적"]), "structure": row.get("구조코드명"), "roof": row.get("지붕코드명"), "road": row.get("새주소도로코드명"),
                                       "approved": day(row.get("사용승인일자"))})
        return found

    @cached_property
    def survey(self):
        """국토지리정보원 수치지도 건물 면 [(윤곽, 층수)]. 구역에 걸치는 것만."""
        found = []
        with shapefile.Reader(str(self.file(NGII)), encoding="cp949", encodingErrors="replace") as reader:
            names = ZipFile(self.file(NGII)).namelist()
            source = CRS.from_wkt(ZipFile(self.file(NGII)).read(next(n for n in names if n.endswith(".prj"))).decode("utf-8", "replace"))
            back = Transformer.from_crs(GRID, source, always_xy=True)
            ahead = Transformer.from_crs(source, GRID, always_xy=True)
            box = back.transform_bounds(*self.box)
            for item in reader.iterShapeRecords(bbox=box, fields=["NMLY"]):
                if item.shape.points:
                    points = list(zip(*ahead.transform(*zip(*item.shape.points))))
                    outline = ring_polygon(points, list(item.shape.parts))
                    if not outline.is_empty:
                        found.append((outline, int(item.record["NMLY"] or 0)))
        return found

    @cached_property
    def survey_tree(self):
        return STRtree([outline for outline, _ in self.survey])

    def overlap(self, outline):
        """수치지도에서 가장 많이 겹치는 건물의 (층수, 겹침 비율)."""
        best = 0, 0.0
        for index in self.survey_tree.query(outline, predicate="intersects"):
            other, floors = self.survey[index]
            ratio = outline.intersection(other).area / outline.union(other).area
            if ratio > best[1]:
                best = floors, ratio
        return best

    @cached_property
    def mapped(self):
        """OpenStreetMap 건물 [(윤곽, 층수, 식별자, 편집일, 이름)]. 추출본이 없으면 빈 목록."""
        files, found, make = sorted(self.cache.glob("osm/seoul-*.pbf")), [], osmium.geom.WKBFactory()
        if not files:
            return found
        low, high = to_degrees(*self.box[:2]), to_degrees(*self.box[2:])
        only = osmium.filter.KeyFilter("building")
        for item in osmium.FileProcessor(str(files[-1])).with_areas(only).with_filter(only):
            if not item.is_area():
                continue
            try:
                outline = from_wkb(make.create_multipolygon(item))
            except (RuntimeError, ValueError):
                continue
            west, south, east, north = outline.bounds
            if east < low[0] or west > high[0] or north < low[1] or south > high[1]:
                continue
            outline = make_valid(transform(to_grid, outline))
            levels = number(item.tags.get("building:levels")) or number(str(item.tags.get("height") or "").split(" ")[0]) / 3.3
            found.append((outline, round(levels), f"osm/{'way' if item.from_way() else 'relation'}/{item.orig_id()}", str(item.timestamp)[:10], item.tags.get("name") or ""))
        return found

    @cached_property
    def mapped_tree(self):
        return STRtree([item[0] for item in self.mapped])

    @cached_property
    def tree(self):
        """(건물 윤곽 색인, 같은 차례의 식별자)."""
        return STRtree([item["outline"] for item in self.buildings.values()]), list(self.buildings)

    @cached_property
    def mates(self):
        """필지 → 그 필지의 건물 식별자."""
        found = defaultdict(list)
        for key, item in self.buildings.items():
            found[item["pnu"]].append(key)
        return found

    @cached_property
    def parcels(self):
        count = defaultdict(int)
        for item in self.buildings.values():
            count[item["pnu"]] += 1
        return count

    def facts(self, key):
        """한 건물의 자료별 층수·높이. 없으면 0. 대장은 같은 동이거나 필지에 건물과 대장이 하나씩일 때만 같은 건물로 본다."""
        item = self.buildings[key]
        rows = self.register.get(item["pnu"], [])
        same = [row for row in rows if row["block"] and row["block"] == item["block"]]
        row = same[0] if len(same) == 1 else rows[0] if len(rows) == 1 and self.parcels[item["pnu"]] == 1 else {}
        floors, ratio = self.overlap(item["outline"])
        return {"vworld": {"height": item["height"], "floors": item["floors"]},
                "register": {"height": row.get("height", 0), "floors": row.get("floors", 0)},
                "ngii": {"height": 0, "floors": floors if ratio >= .9 else 0}, "ngiiOverlap": round(ratio, 3)}



def outside(path, boxes):
    """(건물 도형 수, 가운데가 어느 상자에도 들지 않는 수)."""
    data = path.read_bytes()
    index = np.frombuffer(path.with_suffix(".shx").read_bytes()[100:], ">i4").reshape(-1, 2)[:, 0].astype(int) * 2 + 8
    index = index[[data[at] == 5 for at in index]]
    bounds = np.frombuffer(b"".join(data[at + 4:at + 36] for at in index), "<f8").reshape(-1, 4)
    x, y = (bounds[:, 0] + bounds[:, 2]) / 2, (bounds[:, 1] + bounds[:, 3]) / 2
    held = np.zeros(len(x), bool)
    for west, south, east, north in boxes:
        held |= (west <= x) & (x < east) & (south <= y) & (y < north)
    return len(x), int((~held).sum())


def covered(outline, tree):
    """그린 윤곽들이 이 윤곽을 절반 넘게 덮는가."""
    over = [tree.geometries[index] for index in tree.query(outline, predicate="intersects")]
    return bool(over) and union_all(over).intersection(outline).area >= .5 * outline.area


def odd(height, floors, use, rules):
    """높이와 층수가 함께 있을 때 층높이가 용도의 범위를 벗어나는가."""
    if not height or not floors:
        return False
    low, high = rules["oneStorey"] if floors == 1 else next((low, high) for word, low, high in rules["storey"] if re.search(word, use or ""))
    return not low <= height / floors <= high


def annex(truth, key, field):
    """브이월드가 본동의 값을 붙여 둔 부속동인가: 같은 필지에 같은 값이고 넓이가 두 배 넘는 도형이 있다.
    대장에 이 동이 따로 있거나 수치지도 층수가 브이월드와 1층 차 안이면 진짜 동이다."""
    own = truth.buildings[key]
    if not own[field] or not any(other != key and truth.buildings[other][field] == own[field] and own["outline"].area < .5 * truth.buildings[other]["outline"].area for other in truth.mates[own["pnu"]]):
        return False
    if own["block"] and any(row["block"] == own["block"] for row in truth.register.get(own["pnu"], [])):
        return False
    floors, ratio = truth.overlap(own["outline"])
    return not (ratio >= .5 and floors and own["floors"] and abs(floors - own["floors"]) <= 1)


def kept_row(truth, key):
    """대장에 이 브이월드 건물의 행이 그대로 남아 있는가(준공일이 같거나, 층수가 같고 건축면적이 10% 안)."""
    own = truth.buildings[key]
    return any(own["approved"] and row["approved"] == day(own["approved"]) or row["floors"] == own["floors"] and row["area"] and abs(row["area"] / own["outline"].area - 1) < .1
               for row in truth.register.get(own["pnu"], []))


def replaced_signs(truth, key):
    """이 브이월드 건물이 헐렸다고 볼 만한 것. register: 대장에 더 늦은 다른 건물만 있다. gone: 대장에 이 필지의 행이 없다.
    cleared: 수치지도에 이 자리 건물이 없다. ngii·osm: 그 지도에는 훨씬 높거나 큰 건물이 서 있다."""
    own, signs = truth.buildings[key], set()
    size, floors, rows = own["outline"].area, own["floors"], truth.register.get(own["pnu"], [])
    if kept_row(truth, key):
        return signs
    if own["approved"] and any(row["approved"] > day(own["approved"]) and (abs(row["floors"] - floors) >= max(2, .5 * floors) or row["area"] and not .6 <= row["area"] / size <= 1.67) for row in rows):
        signs.add("register")
    if not rows and own["approved"] and floors:
        signs.add("gone")
    for name, shapes, tree in (("ngii", truth.survey, truth.survey_tree), ("osm", truth.mapped, truth.mapped_tree)):
        share = 0
        for index in tree.query(own["outline"], predicate="intersects") if shapes else []:
            other, levels = shapes[index][:2]
            part = other.intersection(own["outline"]).area / size
            share += part
            if part >= .3 and other.area >= 1.5 * size and levels >= max(5, 2 * floors):
                signs.add(name)
        if name == "ngii" and share < .1:
            signs.add("cleared")
    return signs


def demolished(signs):
    return "register" in signs or len(signs) >= 2


def settle(truth, key, rules):
    """한 건물의 채택값 {"floors": (값, 자료), "height": (값, 자료)}. 세 자료에서 못 얻으면 (None, None).
    브이월드에 값이 있으면 다른 자료와 달라도 브이월드다. 본동 값이 붙은 부속동만 다음 자료로 내려간다."""
    facts, use, result = truth.facts(key), truth.buildings[key]["use"], {}
    differs = facts["vworld"]["floors"] and facts["register"]["floors"] and facts["vworld"]["floors"] != facts["register"]["floors"]
    for field in ("height", "floors"):
        choices = []
        for name in ("vworld", "register", "ngii"):
            value = facts[name][field]
            # 대장 층수가 브이월드와 다르면 그 대장 높이는 쓰지 않는다. 수치지도 층수는 알려진 높이와 맞을 때만 쓴다.
            if not value or name == "vworld" and annex(truth, key, field) or name == "register" and field == "height" and differs \
                    or name == "ngii" and odd((result.get("height") or (0,))[0], value, use, rules):
                continue
            choices.append((value, name))
        result[field] = choices[0] if choices else (None, None)
    return result


# ---- 파일별 행 수: 제작기가 적은 '읽은 행'과 맞춰 본다.

def _table_rows(stream):
    return struct.unpack("<I", stream.read(32)[4:8])[0]


def _csv_rows(stream):
    # cp949의 뒤쪽 바이트는 따옴표·쉼표·줄바꿈과 겹치지 않아 한 바이트 글자로 읽어도 행 수가 같다.
    return max(0, sum(1 for row in csv.reader(codecs.iterdecode(stream, "latin-1")) if row) - 1)


def _json_rows(data):
    value = json.loads(data)
    if isinstance(value, dict):
        value = next((item for item in value.values() if isinstance(item, list)), None)
    return len(value) if isinstance(value, list) else None


def count_rows(path):
    """dbf·shp는 행, csv는 머리줄을 뺀 줄, xlsx는 모든 시트의 행(머리줄 포함), json은 가장 바깥 목록의 길이, zip은 안의 합. 그 밖은 None."""
    path = Path(path)
    with open(path, "rb") as stream:
        head = stream.read(4)
        if head[:2] == b"PK":
            try:
                with ZipFile(path) as archive:
                    names = archive.namelist()
                    if "xl/workbook.xml" in names:
                        return sum(len(re.findall(rb"<row[ >]", archive.read(name))) for name in names if name.startswith("xl/worksheets/sheet"))
                    total = [_table_rows(archive.open(name)) if name.lower().endswith(".dbf") else _csv_rows(archive.open(name))
                             for name in names if name.lower().endswith((".dbf", ".csv"))]
                    return sum(total) if total else None
            except BadZipFile:
                return None
        stream.seek(0)
        kind = path.suffix.lower()
        if kind in (".shp", ".shx", ".dbf"):
            with open(path.with_suffix(".dbf"), "rb") as table:
                return _table_rows(table)
        if kind in (".json", ".geojson") or head.lstrip()[:1] in (b"{", b"["):
            try:
                return _json_rows(stream.read())
            except ValueError:
                return None
        if kind == ".csv":
            return _csv_rows(stream)
        if kind == ".bin" and head[:1] not in (b"\x89", b"%", b"\xd0"):
            return _csv_rows(stream)
    return None

