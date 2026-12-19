"""Cut one zone out of every Seoul source file: count what the file holds and what lies in the zone, keep the zone's rows.

For each registered file of a `use: true` group the cut reads the file to the end and writes
  F/sources/zone/<zone>/results/<n>.json   rows, inZone, adopted (non-empty values of the in-zone rows per column), nearest distance, method
  F/sources/zone/<zone>/data/<n>.ndjson.gz the in-zone rows: {"i": row number, "x": east, "y": north (EPSG:5186, m), "g": geometry (EPSG:5186), "f": {column: value}}
and one line per file and layer to F/sources/reads.jsonl through track.py (reader `sources`).
A row is inside the zone when its coordinates (a point, or a shape's box) fall in the zone's box; a row without coordinates (a list of addresses,
an index of photos) is inside when its text names one of the zone's 법정동 (with its 구) or a landmark of the zone; a photo, log or document file is
inside when its path or text names the zone, a dong or a landmark.
Usage: zonecut.py --zone <zone> [--jobs 2] [--only SUBSTRING]
"""
import argparse
import csv
import gzip
import io
import json
import os
import re
import sys
import tarfile
import zipfile
from collections import Counter
from functools import lru_cache
from multiprocessing import Pool
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import probe as P
import registry as R
import track

csv.field_size_limit(1 << 30)
HERE = Path(__file__).resolve().parent
GRID_ORIGIN = (210240, 551040, 960)


# ------------------------------------------------------------------ zones

def zone_manifests(cache):
    out = {}
    for path in sorted((cache / "seoul" / "places").glob("*-manifest.json")):
        z = json.loads(path.read_text(encoding="utf-8"))["zone"]
        out[z["name"]] = z
    return out


def zone_box(z):
    e0, e1 = z["tiles_east"]
    s0, s1 = z["tiles_south"]
    ox, oy, size = GRID_ORIGIN
    return (ox + e0 * size, oy - (s1 + 1) * size, ox + (e1 + 1) * size, oy - s0 * size)


@lru_cache(maxsize=None)
def transformer(src, dst):
    from pyproj import Transformer
    return Transformer.from_crs(src, dst, always_xy=True)


def box_in(box, epsg):
    """The zone box as a box in another coordinate system (corners and edge middles), widened by 0.2 %."""
    if epsg == 5186:
        return box
    t = transformer(5186, epsg)
    x0, y0, x1, y1 = box
    pts = [(x, y) for x in (x0, (x0 + x1) / 2, x1) for y in (y0, (y0 + y1) / 2, y1)]
    xs, ys = zip(*[t.transform(x, y) for x, y in pts])
    w, h = max(xs) - min(xs), max(ys) - min(ys)
    return (min(xs) - w * .002, min(ys) - h * .002, max(xs) + w * .002, max(ys) + h * .002)


def to5186(epsg, x, y):
    return (x, y) if epsg == 5186 else transformer(epsg, 5186).transform(x, y)


def gap(b, box, epsg):
    """Distance in metres from a point or box b=(x0,y0,x1,y1) to a box, both in the source system (degrees are scaled to metres)."""
    dx = max(box[0] - b[2], 0, b[0] - box[2])
    dy = max(box[1] - b[3], 0, b[1] - box[3])
    if epsg == 4326:
        dx, dy = dx * 88300, dy * 111000
    return (dx * dx + dy * dy) ** .5


def zone_context(cache, zone):
    """Names that tie a row without coordinates to the zone: (구, 법정동) pairs, landmark names, the zone's own name."""
    import shapefile
    z = zone_manifests(cache)[zone]
    box = zone_box(z)
    ctx = {"zone": zone, "box": box, "dongs": set(), "names": set(), "tiles": z}
    admin = json.loads((cache / "seoul/admin/HangJeongDong_ver20261001.geojson").read_text(encoding="utf-8"))
    b4326 = box_in(box, 4326)
    for f in admin["features"]:
        p = f["properties"]
        if p.get("sido") != "11":
            continue
        pts = [c for ring in (f["geometry"]["coordinates"] if f["geometry"]["type"] == "Polygon" else [r for poly in f["geometry"]["coordinates"] for r in poly]) for c in ring]
        xs, ys = [c[0] for c in pts], [c[1] for c in pts]
        if max(xs) < b4326[0] or min(xs) > b4326[2] or max(ys) < b4326[1] or min(ys) > b4326[3]:
            continue
        # the polygon's box meets the zone; keep it when a vertex or the zone's centre lies in it (coarse, the names only widen the text match)
        cx, cy = (b4326[0] + b4326[2]) / 2, (b4326[1] + b4326[3]) / 2
        if any(b4326[0] <= x <= b4326[2] and b4326[1] <= y <= b4326[3] for x, y in pts) or (min(xs) <= cx <= max(xs) and min(ys) <= cy <= max(ys)):
            parts = p["adm_nm"].split()
            ctx["dongs"].add((parts[1], parts[2]))
    # 법정동 (the register names these, not the 행정동): the NGII 읍면동 shapes that meet the zone, named with their 구 from the 시군구 shapes
    import io as _io, zipfile as _zf
    ngii = cache / "seoul/ngii/continuous-5000-2024"

    def shapes_of(code):
        z = _zf.ZipFile(next(ngii.glob(f"*_{code}.zip")))
        names = P.zip_names(z)
        stem = next(n[:-4] for n in names if n.lower().endswith(".shp"))
        rd = shapefile.Reader(shp=_io.BytesIO(z.read(names[stem + ".shp"])), shx=_io.BytesIO(z.read(names[stem + ".shx"])), dbf=_io.BytesIO(z.read(names[stem + ".dbf"])), encoding="cp949", encodingErrors="replace")
        return rd

    b5179 = box_in(box, 5179)
    gus = {}
    for rec in shapes_of("N3A_G0100000").iterShapeRecords():
        d = rec.record.as_dict()
        gus[str(d["BJCD"])[:5]] = d["NAME"]
    for rec in shapes_of("N3A_G0110000").iterShapeRecords():
        x0, y0, x1, y1 = rec.shape.bbox
        if x1 >= b5179[0] and x0 <= b5179[2] and y1 >= b5179[1] and y0 <= b5179[3]:
            d = rec.record.as_dict()
            ctx["dongs"].add((gus.get(str(d["BJCD"])[:5], ""), d["NAME"]))
    lm = cache / "seoul/places" / f"{zone}-landmarks.json"
    if lm.exists():
        ctx["names"] |= {x["name"] for x in json.loads(lm.read_text(encoding="utf-8")).get("landmarks", []) if len(x.get("name", "")) >= 3}
    ctx["names"] |= {d[1] for d in ctx["dongs"] if len(d[1]) >= 3}
    ctx["names"].add(zone)
    return ctx


GU = re.compile(r"[가-힣]{2,}구(?![가-힣])")


COORD_PAIR = re.compile(r"(?<![\d.])(3[3-8]\.\d{3,})[\s,;/]+(12[4-9]\.\d{3,})(?![\d])")


def coords_in_text(text, ctx):
    """None when the text holds no latitude-longitude pairs; else whether one of them lies in the zone box. A row that gives its place as coordinates is decided by them."""
    pairs = COORD_PAIR.findall(text)
    if not pairs:
        return None
    b = box_in(ctx["box"], 4326)
    return any(b[0] <= float(lo) <= b[2] and b[1] <= float(la) <= b[3] for la, lo in pairs)


def text_in_zone(text, ctx):
    """A row names one of the zone's 법정동 together with its 구, or names the dong in a row that names no 구 at all."""
    c = coords_in_text(text, ctx)
    if c is not None:
        return c
    no_gu = GU.search(text) is None
    for gu, dong in ctx["dongs"]:
        if dong in text and (gu in text or no_gu):
            return True
    return False


def keyword_in_zone(text, ctx):
    return coords_in_text(text, ctx) is None and any(n in text for n in ctx["names"])


# ------------------------------------------------------------------ sinks and totals

class Cut:
    def __init__(self, zone, n, out_dir):
        self.rows = 0
        self.in_zone = 0
        self.adopted = Counter()
        self.nearest = None
        self.methods = []
        self.zone = zone
        self.path = Path(out_dir) / "data" / f"{n}.ndjson.gz"
        self._fh = None
        self.kept = 0

    def method(self, text):
        if text not in self.methods:
            self.methods.append(text)

    def near(self, d):
        if d is not None and (self.nearest is None or d < self.nearest):
            self.nearest = d

    def keep(self, i, x, y, g, fields):
        if self._fh is None:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            self._fh = gzip.GzipFile(filename="", mode="wb", fileobj=open(self.path, "wb"), mtime=0)
        rec = {"i": i}
        if x is not None:
            rec["x"], rec["y"] = round(x, 1), round(y, 1)
        if g:
            rec["g"] = g
        clean = {k: (v if isinstance(v, (int, float)) else str(v).strip()[:200]) for k, v in fields.items() if v is not None and str(v).strip() != ""}
        rec["f"] = clean
        for k in clean:
            self.adopted[k] += 1
        self.in_zone += 1
        self.kept += 1
        self._fh.write((json.dumps(rec, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8"))

    def close(self):
        if self._fh:
            f = self._fh.fileobj
            self._fh.close()
            f.close()


# ------------------------------------------------------------------ tables

XN = re.compile(r"경도|longitude|lng|(^|[^a-z])lon([^a-z]|$)|(^|[^a-z가-힣])x\s*좌표|^x$", re.I)
YN = re.compile(r"위도|latitude|(^|[^a-z])lat([^a-z]|$)|(^|[^a-z가-힣])y\s*좌표|^y$", re.I)
NUM = re.compile(r"-?\d+(?:\.\d+)?")


def num(v):
    try:
        return float(str(v).strip().replace(",", ""))
    except (TypeError, ValueError):
        return None


def median(vals):
    vals = sorted(vals)
    return vals[len(vals) // 2] if vals else None


def classify(xs, ys, hint):
    """('ll', swap) | ('grid', epsg) | None from sample coordinate values."""
    mx, my = median(xs), median(ys)
    if mx is None or my is None:
        return None
    if 120 <= mx <= 135 and 30 <= my <= 40:
        return ("ll", False)
    if 30 <= mx <= 40 and 120 <= my <= 135:
        return ("ll", True)
    if 100000 <= mx <= 400000:
        if 500000 <= my <= 700000:
            return ("grid", 5186)
        if 380000 <= my < 500000:
            return ("grid", hint if hint in (5174, 5181) else 5174)
    if 800000 <= mx <= 1200000 and 1800000 <= my <= 2200000:
        return ("grid", 5179)
    return None


class Table:
    """Decides, from the header and the first rows, how rows of a table are placed."""

    def __init__(self, header, sample, hint=None):
        self.header = [str(h).strip() if h is not None else "" for h in header]
        self.pairs = []
        self.wkt = []
        xs = [i for i, h in enumerate(self.header) if XN.search(h)]
        ys = [i for i, h in enumerate(self.header) if YN.search(h)]
        for a, b in zip(xs, ys):
            c = classify([num(r[a]) for r in sample if a < len(r) and num(r[a]) is not None], [num(r[b]) for r in sample if b < len(r) and num(r[b]) is not None], hint)
            if c:
                self.pairs.append((a, b, c))
        self.wkt = [i for i, h in enumerate(self.header) if re.search(r"WKT", h)]

    def spatial(self):
        return bool(self.pairs or self.wkt)

    def place(self, row):
        """[(epsg, x0, y0, x1, y1)] of the coordinates a row carries."""
        out = []
        for a, b, (kind, v) in self.pairs:
            if a >= len(row) or b >= len(row):
                continue
            x, y = num(row[a]), num(row[b])
            if x is None or y is None:
                continue
            if kind == "ll":
                if v:
                    x, y = y, x
                if 120 <= x <= 135 and 30 <= y <= 40:
                    out.append((4326, x, y, x, y))
            else:
                out.append((v, x, y, x, y))
        for i in self.wkt:
            if i < len(row) and row[i]:
                n = [float(v) for v in NUM.findall(row[i])]
                xs, ys = n[0::2], n[1::2]
                if xs and ys and len(xs) == len(ys):
                    epsg = 4326 if 120 <= xs[0] <= 135 else 5186
                    out.append((epsg, min(xs), min(ys), max(xs), max(ys)))
        return out


def cut_table(cut, ctx, header, rows, hint=None, label=""):
    """rows: iterator of lists of cells."""
    rows = iter(rows)
    sample = []
    for r in rows:
        sample.append(r)
        if len(sample) >= 300:
            break
    t = Table(header, sample, hint)
    box = ctx["box"]
    boxes = {}
    cut.method(f"{label}: 좌표 열 {[(t.header[a], t.header[b]) for a, b, _ in t.pairs]} {['WKT ' + t.header[i] for i in t.wkt]}" if t.spatial() else f"{label}: 좌표 열이 없어 주소·이름에 구역의 법정동 {len(ctx['dongs'])}곳과 명소 이름이 있는 행을 센다")
    n = 0

    def handle(r):
        nonlocal n
        n += 1
        cut.rows += 1
        hit, x, y = False, None, None
        if t.spatial():
            for epsg, x0, y0, x1, y1 in t.place(r):
                b = boxes.get(epsg) or boxes.setdefault(epsg, box_in(box, epsg))
                if x1 >= b[0] and x0 <= b[2] and y1 >= b[1] and y0 <= b[3]:
                    hit = True
                    x, y = to5186(epsg, (x0 + x1) / 2, (y0 + y1) / 2)
                    break
                cut.near(gap((x0, y0, x1, y1), b, epsg))
        else:
            text = " ".join(str(c) for c in r)
            hit = text_in_zone(text, ctx) or keyword_in_zone(text, ctx)
        if hit:
            cut.keep(n, x, y, None, {h: (r[i] if i < len(r) else None) for i, h in enumerate(t.header) if h})

    for r in sample:
        handle(r)
    for r in rows:
        handle(r)


def read_csv_rows(opener, enc, delimiter=","):
    with opener() as raw:
        text = io.TextIOWrapper(raw, encoding=enc, errors="replace", newline="")
        reader = csv.reader(text, delimiter=delimiter)
        header = next(reader, [])
        yield [h.lstrip("\ufeff") for h in header]
        for row in reader:
            if any(c.strip() for c in row):
                yield row


def cut_csv(cut, ctx, opener, inv, label):
    enc, _ = P.encoding_of(opener)
    with opener() as raw:
        first = raw.read(65536).decode(enc, errors="replace").split("\n", 1)[0]
    delim = max((",", "\t", ";"), key=first.count)
    it = read_csv_rows(opener, enc, delim)
    header = next(it)
    epsg = (inv.get("crs") or {}).get("epsg")
    cut_table(cut, ctx, header, it, epsg, label)


def cut_xlsx(cut, ctx, opener, inv, label):
    import openpyxl
    with opener() as raw:
        data = io.BytesIO(raw.read())
    wb = openpyxl.load_workbook(data, read_only=True, data_only=True)
    for ws in wb.worksheets:
        rows = ws.iter_rows(values_only=True)
        buf = []
        for r in rows:
            buf.append(r)
            if len(buf) >= 10:
                break
        if not buf:
            continue
        best = max(range(len(buf)), key=lambda i: (sum(1 for v in buf[i] if v not in (None, "")), -i))
        header = ["" if v is None else str(v) for v in buf[best]]

        def gen():
            for r in buf[best + 1:]:
                if any(v not in (None, "") for v in r):
                    yield ["" if v is None else v for v in r]
            for r in rows:
                if any(v not in (None, "") for v in r):
                    yield ["" if v is None else v for v in r]

        cut_table(cut, ctx, header, gen(), None, f"{label} 시트 {ws.title}")
    wb.close()


# ------------------------------------------------------------------ shapes

def safe_shapes(r):
    """(index, shape) for every shape; a shape pyshp cannot parse (an empty polygon) comes as None and the walk goes on by index."""
    import shapefile
    it = r.iterShapes()
    i = 0
    while True:
        try:
            shp = next(it)
        except StopIteration:
            return
        except shapefile.ShapefileException:
            yield i, None
            for j in range(i + 1, len(r)):
                try:
                    yield j, r.shape(j)
                except shapefile.ShapefileException:
                    yield j, None
            return
        yield i, shp
        i += 1


def guess_epsg(bbox, label, cut):
    """A shapefile without .prj: the coordinate system from the size of its box (recorded in the method)."""
    x0, y0, x1, y1 = bbox
    if -180 <= x0 and x1 <= 180 and -90 <= y0 and y1 <= 90:
        e = 4326
    elif 100000 <= x0 and x1 <= 400000 and 500000 <= y0 and y1 <= 700000:
        e = 5186
    elif 100000 <= x0 and x1 <= 400000 and 380000 <= y0 and y1 < 500000:
        e = 5174
    elif abs(x0) > 1e6 and abs(x1) < 2.1e7:
        e = 3857
    else:
        raise ValueError(f"{label}: 좌표계를 모른다(상자 {bbox})")
    cut.method(f"{label}: .prj가 없어 도형 상자 {tuple(round(v) for v in bbox)}의 크기로 EPSG:{e}라고 정했다")
    return e


def line_touches(shp, box):
    """A line shape counts only when one of its segments meets the box: its bounding box covering the zone while the line runs far away does not. Other shapes keep the bounding-box test."""
    if getattr(shp, "shapeType", None) not in (3, 13, 23) or len(shp.points) < 2:
        return True
    from shapely.geometry import MultiLineString, box as sbox
    pts, parts = shp.points, list(shp.parts) + [len(shp.points)]
    lines = [pts[parts[i]:parts[i + 1]] for i in range(len(parts) - 1) if parts[i + 1] - parts[i] >= 2]
    return bool(lines) and MultiLineString(lines).intersects(sbox(*box))


def line_gap(shp, box, epsg):
    """Metres from a line shape to the box (a line whose bounding box meets the box but whose segments do not)."""
    from shapely.geometry import MultiLineString, box as sbox
    pts, parts = shp.points, list(shp.parts) + [len(shp.points)]
    lines = [pts[parts[i]:parts[i + 1]] for i in range(len(parts) - 1) if parts[i + 1] - parts[i] >= 2]
    d = MultiLineString(lines).distance(sbox(*box))
    return d / 1.2638 if epsg == 3857 else d  # web mercator metres stretch by 1 / cos(latitude 37.58)


def cut_shapefile(cut, ctx, files, inv, label):
    import shapefile
    epsg = (inv.get("crs") or {}).get("epsg")
    last = None
    for enc, mode in [("cp949", "replace")] if inv.get("encoding", "").startswith("cp949") else [("utf-8", "strict"), ("cp949", "replace")]:
        try:
            opened = {s: files[s]() for s in (".shp", ".shx", ".dbf") if s in files}
            for s in opened:
                if not (hasattr(opened[s], "seekable") and opened[s].seekable()) or opened[s].__class__.__name__ == "ZipExtFile":
                    opened[s] = io.BytesIO(opened[s].read())
            r = shapefile.Reader(shp=opened.get(".shp"), shx=opened.get(".shx"), dbf=opened.get(".dbf"), encoding=enc, encodingErrors=mode)
            names = [f[0] for f in r.fields if f[0] != "DeletionFlag"]
            if epsg is None:
                epsg = guess_epsg(r.bbox, label, cut)
            box = box_in(ctx["box"], epsg)
            cut.method(f"{label}: 도형 상자가 구역 상자(EPSG:{epsg}로 바꿔)와 겹치는 도형을 센다(선 도형은 선분이 상자에 닿는 것만)")
            for i, shp in safe_shapes(r):
                cut.rows += 1
                if shp is None or not getattr(shp, "points", None):
                    continue
                b = shp.bbox if hasattr(shp, "bbox") and shp.bbox is not None and len(shp.points) > 1 else (shp.points[0][0], shp.points[0][1], shp.points[0][0], shp.points[0][1])
                near_line = None
                if b[2] >= box[0] and b[0] <= box[2] and b[3] >= box[1] and b[1] <= box[3] and not line_touches(shp, box):
                    near_line = line_gap(shp, box, epsg)
                if near_line is None and b[2] >= box[0] and b[0] <= box[2] and b[3] >= box[1] and b[1] <= box[3]:
                    cx, cy = to5186(epsg, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2)
                    pts = shp.points[:400]
                    g = [[round(v, 1) for v in to5186(epsg, px, py)] for px, py in pts] if epsg != 5186 else [[round(px, 1), round(py, 1)] for px, py in pts]
                    rec = r.record(i)
                    cut.keep(i, cx, cy, g, dict(zip(names, list(rec))))
                elif near_line is not None:
                    cut.near(near_line)  # the bounding box meets the zone but the line itself runs this far away
                else:
                    d = gap(b, box, epsg)
                    if d is not None and d < 6000 and getattr(shp, "shapeType", None) in (3, 13, 23) and len(shp.points) >= 2 and (cut.nearest is None or d < cut.nearest):
                        d = max(d, line_gap(shp, box, epsg))  # a line's bounding box is nearer than the line: measure the line
                    cut.near(d)
            return
        except UnicodeDecodeError as e:
            last = e
            cut.rows = 0
            cut.in_zone = 0
            cut.adopted.clear()
            continue
    raise last


# ------------------------------------------------------------------ json

def cut_json(cut, ctx, data, inv, name, label):
    try:
        obj = json.loads(data.decode("utf-8-sig"))
    except UnicodeDecodeError:
        obj = json.loads(data.decode("cp949", errors="replace"))
    except json.JSONDecodeError:
        obj = [json.loads(l) for l in data.decode("utf-8", errors="replace").splitlines() if l.strip()]
    rows, shape = P.json_rows(obj)
    if rows is None:
        text = json.dumps(obj, ensure_ascii=False)
        cut.rows += 1
        cut.method(f"{label}: 한 덩어리 JSON이라 본문에 구역 이름·법정동이 있는지 본다")
        if text_in_zone(text, ctx) or keyword_in_zone(text, ctx):
            cut.keep(1, None, None, None, {"본문 길이": len(text)})
        return
    epsg = (inv.get("crs") or {}).get("epsg")
    box = box_in(ctx["box"], 4326)
    n = 0
    spatial = False
    for i, row in enumerate(rows):
        cut.rows += 1
        if not isinstance(row, dict):
            if isinstance(row, (list, tuple)) and len(row) >= 2 and all(isinstance(v, (int, float)) for v in row[:2]):
                # [lat, lon, ...] rows (committed landmark lists)
                a, b = row[0], row[1]
                spatial = True
                if 30 <= a <= 40 and 120 <= b <= 135 and box[0] <= b <= box[2] and box[1] <= a <= box[3]:
                    x, y = to5186(4326, b, a)
                    cut.keep(i + 1, x, y, None, {f"c{j}": v for j, v in enumerate(row)})
                elif 30 <= a <= 40:
                    cut.near(gap((b, a, b, a), box, 4326))
                continue
            text = json.dumps(row, ensure_ascii=False)
            if text_in_zone(text, ctx) or keyword_in_zone(text, ctx):
                cut.keep(i + 1, None, None, None, {"본문": text[:200]})
            continue
        props = row.get("properties") if isinstance(row.get("properties"), dict) else row
        geom = row.get("geometry")
        placed = None
        if isinstance(geom, dict):
            pts = list(P.walk_coords(geom))
            if pts:
                xs, ys = [p[0] for p in pts], [p[1] for p in pts]
                src = 4326 if max(abs(v) for v in xs) < 200 else (epsg or 5186)
                placed = (src, min(xs), min(ys), max(xs), max(ys), pts)
        if placed is None:
            flat = {k: v for k, v in props.items() if not isinstance(v, (dict, list))}
            t = Table(list(flat), [list(flat.values())], epsg)
            got = t.place(list(flat.values())) if t.spatial() else []
            if got:
                placed = (*got[0], None)
        if placed:
            spatial = True
            src, x0, y0, x1, y1, pts = placed
            b = box_in(ctx["box"], src)
            if x1 >= b[0] and x0 <= b[2] and y1 >= b[1] and y0 <= b[3]:
                cx, cy = to5186(src, (x0 + x1) / 2, (y0 + y1) / 2)
                g = [[round(v, 1) for v in to5186(src, px, py)] for px, py in (pts or [])[:400]] if pts else None
                cut.keep(i + 1, cx, cy, g, {k: (v if not isinstance(v, (dict, list)) else json.dumps(v, ensure_ascii=False)[:200]) for k, v in props.items()})
            else:
                cut.near(gap((x0, y0, x1, y1), b, src))
        else:
            text = json.dumps(row, ensure_ascii=False)
            if text_in_zone(text, ctx) or keyword_in_zone(text, ctx):
                cut.keep(i + 1, None, None, None, {k: (v if not isinstance(v, (dict, list)) else json.dumps(v, ensure_ascii=False)[:200]) for k, v in props.items()})
    cut.method(f"{label}: " + ("도형·좌표 값이 구역 상자 안인 행을 센다" if spatial else "좌표가 없어 행 본문에 구역의 법정동·명소 이름이 있는 행을 센다"))


# ------------------------------------------------------------------ OSM and raster

def cut_pbf(cut, ctx, path, inv, label, nodes_only=False):
    import osmium
    box = ctx["box"]
    b = box_in(box, 4326)
    cut.method(f"{label}: " + ("노드의 좌표가 구역 상자 안인 것을 센다(길·관계는 좌표가 없어 세지 않는다)" if nodes_only else "노드와 길(첫 노드 좌표)이 구역 상자 안인 것을 센다"))
    kinds = osmium.osm.NODE if nodes_only else osmium.osm.NODE | osmium.osm.WAY | osmium.osm.RELATION
    fp = osmium.FileProcessor(str(path), kinds)
    if not nodes_only:
        fp = fp.with_locations()
    n = 0
    for o in fp:
        cut.rows += 1
        n += 1
        loc = None
        if o.is_node():
            if o.location.valid():
                loc = o.location
        elif o.is_way():
            loc = next((nd.location for nd in o.nodes if nd.location.valid()), None)
        if loc is None:
            continue
        if b[0] <= loc.lon <= b[2] and b[1] <= loc.lat <= b[3]:
            if o.tags:
                x, y = to5186(4326, loc.lon, loc.lat)
                cut.keep(n, x, y, None, {"종류": "node" if o.is_node() else "way", "id": o.id, **{k: v for k, v in o.tags}})
            else:
                cut.in_zone += 1
        else:
            if cut.nearest is None or n % 50000 == 0:
                cut.near(gap((loc.lon, loc.lat, loc.lon, loc.lat), b, 4326))


def cut_parquet(cut, ctx, path, inv, label):
    """GlobalBuildingAtlas-style tiles: a `bbox` struct (xmin, ymin, xmax, ymax in degrees), a `geometry` column of WKB, and attribute columns."""
    import pyarrow.parquet as pq
    from shapely import wkb
    f = pq.ParquetFile(path)
    b = box_in(ctx["box"], 4326)
    cols = [c for c in f.schema_arrow.names if c not in ("geometry", "bbox")]
    cut.method(f"{label}: 건물 상자(bbox)가 구역 상자(EPSG:4326 {tuple(round(v, 4) for v in b)})와 겹치는 건물을 센다")
    n = 0
    for g in range(f.num_row_groups):
        t = f.read_row_group(g, columns=cols + ["bbox", "geometry"]).to_pydict()
        for i in range(len(t["bbox"])):
            n += 1
            cut.rows += 1
            bb = t["bbox"][i]
            if bb["xmax"] >= b[0] and bb["xmin"] <= b[2] and bb["ymax"] >= b[1] and bb["ymin"] <= b[3]:
                geom = wkb.loads(t["geometry"][i])
                ring = list(geom.exterior.coords) if geom.geom_type == "Polygon" else list(geom.geoms[0].exterior.coords)
                pts = [[round(v, 1) for v in to5186(4326, x, y)] for x, y in ring[:400]]
                cx, cy = to5186(4326, (bb["xmin"] + bb["xmax"]) / 2, (bb["ymin"] + bb["ymax"]) / 2)
                cut.keep(n, cx, cy, pts, {c: t[c][i] for c in cols})
            else:
                cut.near(gap((bb["xmin"], bb["ymin"], bb["xmax"], bb["ymax"]), b, 4326)) if n % 20000 == 0 else None


def cut_tif(cut, ctx, path, inv, label):
    import rasterio
    from rasterio.windows import from_bounds
    box = box_in(ctx["box"], 4326)
    with rasterio.open(path) as ds:
        cut.rows = ds.width * ds.height
        w = from_bounds(*box, transform=ds.transform).round_offsets().round_lengths()
        try:
            w = w.intersection(rasterio.windows.Window(0, 0, ds.width, ds.height)) if w.width > 0 and w.height > 0 else None
        except rasterio.errors.WindowError:
            w = None
        cut.method(f"{label}: 격자 {ds.width}×{ds.height}에서 구역 상자(EPSG:4326 {tuple(round(v, 4) for v in box)})의 칸을 센다")
        if w is None or w.width <= 0 or w.height <= 0:
            return
        data = ds.read(1, window=w, masked=True)
        valid = int(data.count())
        cut.in_zone = int(w.width * w.height)
        if valid:
            cut.adopted["높이"] += valid
            cut.kept = valid


# ------------------------------------------------------------------ documents, photos, logs

def cut_doc(cut, ctx, path, rel, inv, label, text_ok=True):
    """A file that is not a table: read it through and look for the zone's name, a dong or a landmark in its path and its text."""
    keys = ctx["names"]
    hit_path = any(k in rel for k in keys)
    hits = 0
    lines = 0
    tail = b""
    needles = [k.encode("utf-8") for k in keys]
    size = 0
    with open(path, "rb") as f:
        while True:
            block = f.read(8 << 20)
            if not block:
                break
            size += len(block)
            data = tail + block
            if text_ok:
                hits += sum(data.count(n) for n in needles)
                lines += data.count(b"\n")
            tail = data[-64:]
    kind = inv.get("kind")
    cut.rows += max(1, lines if kind in ("text", "json", "csv", "ndjson") else 1)
    cut.method(f"{label}: 파일을 끝까지 읽고 경로와 본문에 구역 이름·법정동·명소 이름 {len(keys)}개가 있는지 본다")
    if hit_path or hits:
        cut.in_zone += 1
        cut.adopted["파일"] += 1
        cut.kept = 1


def process_zip(fileobj, prefix, depth, handler):
    """Calls handler(name, what, payload) for every leaf of a ZIP while the archive is open: what is `shape` (payload: openers by suffix) or `file` (bytes)."""
    zf = zipfile.ZipFile(fileobj)
    names = P.zip_names(zf)
    done = set()
    for stem, parts in P.shape_sets(list(names)).items():
        handler(prefix + stem, "shape", {s: (lambda n=n: zf.open(names[n])) for s, n in parts.items()})
        done.update(parts.values())
    for n, info in names.items():
        if n in done or n.endswith("/"):
            continue
        if n.lower().endswith(".zip") and depth < 2:
            process_zip(io.BytesIO(zf.read(names[n])), prefix + n + "/", depth + 1, handler)
        else:
            handler(prefix + n, "file", (lambda n=n: zf.open(names[n])))


def member_info(inv, name):
    """The probe's entry of a ZIP member (nested archives included) by its name."""
    for m in inv.get("members", []):
        if m.get("member") == name or (name.endswith("/" + (m.get("member") or "\0"))) or (m.get("member") or "").endswith("/" + name.rsplit("/", 1)[-1]):
            return m
        deeper = member_info(m, name)
        if deeper:
            return deeper
    return {}


def run_file(args):
    root, rel, base, zone, out_dir, n = args
    ctx = CTX
    path = Path(base[root]) / rel
    inv = INV[f"{root}:{rel}"]
    cut = Cut(zone, n, out_dir)
    low = rel.lower()
    opener = lambda: open(path, "rb")
    err = None
    try:
        kind = inv.get("kind")
        if low.endswith(".shp"):
            files = {s: (lambda s=s: open(path.with_suffix(s), "rb")) for s in (".shp", ".shx", ".dbf", ".prj", ".cpg") if path.with_suffix(s).exists()}
            cut_shapefile(cut, ctx, files, inv, rel.rsplit("/", 1)[-1])
        elif low.endswith((".shx", ".dbf", ".prj", ".cpg", ".sbn", ".sbx")):
            cut.rows = inv.get("rows") or 1
            cut.method("딸린 파일: 같은 이름의 .shp를 읽을 때 함께 읽는다. 이 줄은 파일을 끝까지 읽어 크기만 센다")
            with open(path, "rb") as fh:
                while fh.read(8 << 20):
                    pass
        elif low.endswith(".osm.pbf"):
            cut_pbf(cut, ctx, path, inv, rel.rsplit("/", 1)[-1], nodes_only="south-korea" in rel)
        elif low.endswith(".parquet"):
            cut_parquet(cut, ctx, path, inv, rel.rsplit("/", 1)[-1])
        elif low.endswith((".tif", ".tiff")):
            cut_tif(cut, ctx, path, inv, rel.rsplit("/", 1)[-1])
        elif low.endswith(".zip") or (low.endswith(".bin") and kind == "zip"):
            def handler(name, what, payload):
                label = f"{rel.rsplit('/', 1)[-1]}:{name}"
                member_inv = member_info(inv, name)
                if what == "shape":
                    cut_shapefile(cut, ctx, payload, member_inv, label)
                    return
                ln = name.lower()
                o = payload
                if ln.endswith(".csv") or (ln.endswith(".txt") and member_inv.get("kind") == "csv"):
                    cut_csv(cut, ctx, o, member_inv, label)
                elif ln.endswith((".xlsx", ".xlsm")):
                    cut_xlsx(cut, ctx, o, member_inv, label)
                elif ln.endswith((".json", ".geojson")):
                    with o() as fh:
                        cut_json(cut, ctx, fh.read(), member_inv, name, label)
                # other members (.xls, .qmd, .hwpx, .txt notes) hold no rows of their own and are read as bytes

            with opener() as raw:
                process_zip(raw, "", 0, handler)
        elif low.endswith(".csv") or (low.endswith(".bin") and kind == "csv"):
            cut_csv(cut, ctx, opener, inv, rel.rsplit("/", 1)[-1])
        elif low.endswith((".xlsx", ".xlsm")):
            cut_xlsx(cut, ctx, opener, inv, rel.rsplit("/", 1)[-1])
        elif low.endswith((".json", ".geojson")) and kind in ("json", "geojson", "ndjson"):
            cut_json(cut, ctx, path.read_bytes(), inv, rel, rel.rsplit("/", 1)[-1])
        else:
            cut_doc(cut, ctx, path, rel, inv, rel.rsplit("/", 1)[-1])
    except Exception as e:  # the failure is recorded on the file, the run goes on
        err = f"{type(e).__name__}: {e}"[:300]
    finally:
        cut.close()
    return {"key": f"{root}:{rel}", "n": n, "rows": cut.rows, "inZone": cut.in_zone, "adopted": dict(cut.adopted), "nearestM": None if cut.nearest is None else round(cut.nearest),
            "methods": cut.methods[:6], "data": str(cut.path.relative_to(out_dir)) if cut.path.exists() else None, "error": err}


INV = {}
CTX = {}


def init(inv, ctx):
    global INV, CTX
    INV, CTX = inv, ctx


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--zone", required=True)
    ap.add_argument("--jobs", type=int, default=2)
    ap.add_argument("--only")
    ap.add_argument("--redo", action="store_true")
    args = ap.parse_args()
    reg = R.load()
    rts = R.root_paths(reg)
    f = R.factory_dir(reg)
    out_dir = f / "sources" / "zone" / args.zone
    (out_dir / "results").mkdir(parents=True, exist_ok=True)
    inv = json.loads((HERE / "inventory.json").read_text(encoding="utf-8"))["files"]
    use = {g["id"]: g for g in reg["groups"] if g.get("use")}
    jobs = []
    for key, v in inv.items():
        if v["group"] not in use:
            continue
        root, rel = key.split(":", 1)
        if args.only and args.only not in rel:
            continue
        n = f"{abs(hash_name(key)):012d}"
        res = out_dir / "results" / f"{n}.json"
        if res.exists() and not args.redo and not json.loads(res.read_text(encoding="utf-8")).get("error"):
            continue
        jobs.append((v["bytes"], (root, rel, {k: str(p) for k, p in rts.items()}, args.zone, str(out_dir), n)))
    jobs.sort(key=lambda j: -j[0])
    ctx = zone_context(rts["cache"], args.zone)
    (out_dir / "context.json").write_text(json.dumps({"zone": args.zone, "box5186": ctx["box"], "tiles": ctx["tiles"], "dongs": sorted(ctx["dongs"]), "names": sorted(ctx["names"])}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(jobs)} files; zone box {ctx['box']}; dongs {sorted(ctx['dongs'])}", file=sys.stderr)
    with Pool(args.jobs, initializer=init, initargs=(inv, ctx), maxtasksperchild=1) as pool:
        for i, r in enumerate(pool.imap_unordered(run_file, [j[1] for j in jobs]), 1):
            (out_dir / "results" / f"{r['n']}.json").write_text(json.dumps(r, ensure_ascii=False), encoding="utf-8")
            if i % 50 == 0 or r["error"]:
                print(f"{i}/{len(jobs)} {r['key']}" + (f" ERROR {r['error']}" if r["error"] else ""), file=sys.stderr)
    print("done", file=sys.stderr)


def hash_name(key):
    import hashlib
    return int(hashlib.sha1(key.encode("utf-8")).hexdigest()[:12], 16)


if __name__ == "__main__":
    main()
