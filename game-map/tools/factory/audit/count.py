# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""자료 파일에서 구역이나 건물에 걸리는 행을 처음부터 다시 센다. '참고할 데이터 없음'이라는 말은 이 수가 0일 때만 받는다."""
import csv
import io
import json
from pathlib import Path
import re
from zipfile import BadZipFile, ZipFile

from pyproj import CRS, Transformer
import rasterio
import shapefile
from shapely.geometry import Point, box, shape
from shapely.ops import transform
from shapely.prepared import prep

from raw import GRID

shapefile.VERBOSE = False
GRIDS = ("EPSG:4326", "EPSG:5186", "EPSG:5181", "EPSG:5174", "EPSG:5179", "EPSG:3857")
SEOUL = {"EPSG:4326": (126.7, 37.4, 127.3, 37.75), "EPSG:5179": (930000, 1930000, 975000, 1972000), "EPSG:3857": (14100000, 4490000, 14175000, 4545000)}


def text_of(data):
    for name in ("utf-8-sig", "cp949"):
        try:
            return data.decode(name)
        except UnicodeDecodeError:
            pass
    return data.decode("cp949", "replace")


def sheet_rows(archive):
    words = [re.sub(r"<[^>]+>", "", one) for one in re.findall(r"<si>(.*?)</si>", archive.read("xl/sharedStrings.xml").decode("utf-8"), re.S)] if "xl/sharedStrings.xml" in archive.namelist() else []
    for name in archive.namelist():
        if name.startswith("xl/worksheets/sheet"):
            for row in re.findall(r"<row[ >].*?</row>", archive.read(name).decode("utf-8"), re.S):
                cells = []
                for kind, body in re.findall(r"<c\b([^>]*?)(?:/>|>(.*?)</c>)", row, re.S):
                    value = re.search(r"<(?:v|t)[^>]*>(.*?)</(?:v|t)>", body or "", re.S)
                    value = value.group(1) if value else ""
                    cells.append(words[int(value)] if 't="s"' in kind and value.isdigit() and int(value) < len(words) else value)
                yield cells


def tables(path):
    """(행 목록) 하나씩. 표가 아니면 아무것도 내지 않는다."""
    with open(path, "rb") as stream:
        head = stream.read(4)
    if head[:2] == b"PK":
        with ZipFile(path) as archive:
            names = archive.namelist()
            if "xl/workbook.xml" in names:
                yield sheet_rows(archive)
            for name in names:
                if name.lower().endswith(".csv"):
                    yield csv.reader(io.StringIO(text_of(archive.read(name))))
                elif name.lower().endswith(".xlsx"):
                    with ZipFile(io.BytesIO(archive.read(name))) as inner:
                        yield sheet_rows(inner)
    elif path.suffix.lower() in (".csv", ".bin") and head[:1] not in (b"{", b"[", b"\x89", b"%"):
        yield csv.reader(io.StringIO(text_of(path.read_bytes())))


def layers(path):
    """(도형 읽기, 좌표계) 하나씩."""
    if path.suffix.lower() == ".shp":
        with shapefile.Reader(str(path), encoding="cp949", encodingErrors="replace") as reader:
            yield reader, CRS.from_wkt(path.with_suffix(".prj").read_text(errors="replace"))
        return
    with open(path, "rb") as stream:
        if stream.read(2) != b"PK":
            return
    yield from packed(path)


def packed(source):
    with ZipFile(source) as archive:
        for name in archive.namelist():
            if name.lower().endswith(".zip"):
                yield from packed(io.BytesIO(archive.read(name)))
        names = {name.lower(): name for name in archive.namelist()}
        for low, name in names.items():
            if low.endswith(".shp"):
                stem = low[:-4]
                if stem + ".shx" in names and (stem + ".dbf" in names or stem + ".dbf.dbf" in names):
                    part = lambda kind: io.BytesIO(archive.read(names[stem + kind]))
                    with shapefile.Reader(shp=part(".shp"), shx=part(".shx"), dbf=part(".dbf") if stem + ".dbf" in names else part(".dbf.dbf"), encoding="cp949", encodingErrors="replace") as reader:
                        yield reader, CRS.from_wkt(archive.read(names[stem + ".prj"]).decode("utf-8", "replace")) if stem + ".prj" in names else CRS(GRID)


class Area:
    """구역이나 건물 자리(EPSG:5186 면)와 그 안의 동 이름·지번."""

    def __init__(self, shape, towns=(), lots=(), roads=(), districts=()):
        self.shape, self.towns, self.lots = shape, {name for name in towns if name}, {re.sub(r"\s", "", lot) for lot in lots if lot}
        self.roads, self.districts = {name for name in roads if name}, {name for name in districts if name}
        self.held = {}

    def within(self, crs):
        if crs not in self.held:
            back = Transformer.from_crs(GRID, crs, always_xy=True).transform
            here = transform(back, self.shape)
            self.held[crs] = here, prep(here), here.bounds
        return self.held[crs]


def number(value):
    try:
        return float(str(value).replace(",", ""))
    except ValueError:
        return None


def in_table(rows, area):
    """좌표 열이 있으면 자리로, 없으면 지번·동 이름으로 센다. 셀 단서가 없으면 None."""
    rows = [row for row in rows if row]
    # 좌표가 한 칸에 글(WKT)로 든 표.
    written = [re.search(r"(?:POINT|LINESTRING|POLYGON)\s*Z?\s*\(+\s*([\d.]+)\s+([\d.]+)", " ".join(row)) for row in rows[1:]]
    if sum(map(bool, written)) >= max(1, .5 * len(written)):
        _, held, _ = area.within("EPSG:4326" if float(next(filter(None, written)).group(1)) < 180 else GRID)
        return sum(1 for one in written if one and held.contains(Point(float(one.group(1)), float(one.group(2))))), "좌표"
    sample, columns = rows[1:400], range(max(map(len, rows[:400]), default=0))
    best = None
    for crs in GRIDS:
        west, south, east, north = SEOUL.get(crs, (180000, 530000 if crs == GRID else 430000, 220000, 570000 if crs == GRID else 470000))
        def share(low, high):
            found = {}
            for at in columns:
                good = sum(1 for row in sample if at < len(row) and (value := number(row[at])) is not None and low <= value <= high)
                if good >= max(1, .3 * len(sample)):
                    found[at] = good
            return found
        xs, ys = share(west, east), share(south, north)
        pairs = [(xs[x] + ys[y], x, y) for x in xs for y in ys if x != y]
        if pairs and (best is None or max(pairs)[0] > best[0]):
            best = *max(pairs), crs
    if best:
        _, x, y, crs = best
        _, held, (west, south, east, north) = area.within(crs)
        count = 0
        for row in rows[1:]:
            if max(x, y) < len(row):
                a, b = number(row[x]), number(row[y])
                if a is not None and b is not None and west <= a <= east and south <= b <= north and held.contains(Point(a, b)):
                    count += 1
        return count, "좌표"
    if not area.towns and not area.roads:
        return None
    lots = named = streets = wide = 0
    for row in rows[1:]:
        line = " ".join(row)
        districts = set(re.findall(r"[가-힣]{2,}구(?![가-힣])", line))
        ours = not districts or bool(districts & area.districts) or not area.districts
        if not ours:
            continue  # 다른 구나 다른 도시의 같은 이름이다.
        if set(re.findall(r"[가-힣]+\d*(?:동|가)(?:\d+가)?", line)) & area.towns:
            named += 1
            lots += any(re.sub(r"\s", "", found) in area.lots for found in re.findall(r"[가-힣]+\d*동\d*가?\s*\d+(?:-\d+)?", line))
        elif set(re.findall(r"[가-힣.\d]+(?:로|길)", line)) & area.roads:
            streets += 1
        elif districts:
            wide += 1
    if lots or named:
        return (lots, "지번") if lots else (named, "동 이름")
    if streets:
        return streets, "도로명"
    # 구 이름만 있으면 이 자리에 걸리는지 알 수 없다. 사람이 열어 본다.
    return (None, f"구 이름만 있는 행 {wide}개") if wide else (0, "이름")


def rows_in(path, area):
    """(걸리는 행 수, 센 방법). 프로그램으로 셀 수 없는 파일은 (None, 이유)."""
    path, total, how = Path(path), 0, []
    kind = path.suffix.lower()
    try:
        if kind in (".tif", ".tiff"):
            with rasterio.open(path) as image:
                here, _, _ = area.within(image.crs.to_string())
                return int(box(*image.bounds).intersects(here)), "격자 범위"
        if kind == ".pbf":
            return 1, "서울 전체 추출본"
        if kind in (".shp", ".zip", ".bin"):
            for reader, crs in layers(path):
                here, held, bounds = area.within(crs.to_wkt())
                total += sum(1 for one in reader.iterShapes(bbox=bounds) if one.points and held.intersects(shape(one.__geo_interface__)))
                how.append("도형")
        if not how and kind in (".json", ".geojson"):
            value = json.loads(path.read_text(encoding="utf-8"))
            items = next((one for one in value.values() if isinstance(one, list)), []) if isinstance(value, dict) else value
            places = [one["geometry"] for one in items if isinstance(one, dict) and one.get("geometry")]
            if places:
                _, held, _ = area.within("EPSG:4326")
                return sum(1 for one in places if held.intersects(shape(one))), "도형"
            names = sorted({key for one in items if isinstance(one, dict) for key in one})
            counted = in_table([names, *([json.dumps(one.get(key), ensure_ascii=False).strip('"') if isinstance(one.get(key), (list, dict)) else str(one.get(key, "")) for key in names] for one in items if isinstance(one, dict))], area) if names else (0, "빈 목록")
            return counted or (None, "자리를 알 수 있는 열이 없다")
        if not how:
            for rows in tables(path):
                counted = in_table(list(rows), area)
                if counted and counted[0] is None:
                    return counted
                if counted:
                    total, how = total + counted[0], [*how, counted[1]]
    except (OSError, ValueError, KeyError, BadZipFile, shapefile.ShapefileException, UnicodeDecodeError) as error:
        return None, f"열지 못함 {type(error).__name__} {error}"
    return (total, "·".join(sorted(set(how)))) if how else (None, "표나 도형이 아니다")
