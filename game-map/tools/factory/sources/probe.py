"""Open every source file and record what it is: row count, column names, coordinate system, encoding.

Usage: probe.py [--out FILE] [--jobs N] [--only SUBSTRING] [--skip-done]
Reads each file the registry covers (registry.walk), writes one JSON line per file
to FILE (default: F/sources/probe.jsonl). Nothing under the source folders is changed.

A file is opened with the reader for its real content, not its extension (a `.bin` may be a ZIP, a CSV or a JSON).
Every file is read to the end: every row is counted and every column's filled cells are counted.
"""
import argparse
import codecs
import csv
import gzip
import hashlib
import io
import json
import re
import subprocess
import sys
import tarfile
import zipfile
from multiprocessing import Pool
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import registry as reg_lib
import groups

csv.field_size_limit(1 << 30)
CHUNK = 8 << 20

LON = re.compile(r"(경도|lon|lng|longitude)", re.I)
LAT = re.compile(r"(위도|lat|latitude)", re.I)
GX = re.compile(r"^(x좌표|x|좌표x|xcoord|x_coord|경도\(x\)|x\(m\)|grid_x)$", re.I)
GY = re.compile(r"^(y좌표|y|좌표y|ycoord|y_coord|위도\(y\)|y\(m\)|grid_y)$", re.I)

PRJ_NAMES = [
    ("Korea_2000_Korea_Central_Belt_2010", 5186), ("Korea_2000_Central_Belt_2010", 5186),
    ("Korean_1985_Modified_Central_Belt", 5174), ("Korean_1985_Korea_Central_Belt", 5174),
    ("Korea_2000_Korea_Central_Belt", 5181), ("Korea_2000_Central_Belt", 5181),
    ("Korea_2000_Korea_Unified_Coordinate_System", 5179), ("UTM-K", 5179),
    ("WGS_1984_Web_Mercator", 3857), ("Popular_Visualisation", 3857), ("Mercator_Auxiliary_Sphere", 3857),
    ("GCS_WGS_1984", 4326), ("GCS_Korea_2000", 4737), ("GCS_Korean_1985", 4162),
]


def utf8_ok(read):
    decoder = codecs.getincrementaldecoder("utf-8")()
    try:
        while True:
            block = read(CHUNK)
            if not block:
                decoder.decode(b"", final=True)
                return True
            decoder.decode(block)
    except UnicodeDecodeError:
        return False


def encoding_of(opener):
    """utf-8-sig when the whole file decodes as UTF-8, else cp949 (errors counted)."""
    with opener() as f:
        head = f.read(4)
    if head[:3] == codecs.BOM_UTF8:
        return "utf-8-sig", 0
    if head[:2] in (codecs.BOM_UTF16_LE, codecs.BOM_UTF16_BE):
        return "utf-16", 0
    with opener() as f:
        if utf8_ok(f.read):
            return "utf-8", 0
    bad = 0
    decoder = codecs.getincrementaldecoder("cp949")(errors="replace")
    with opener() as f:
        while True:
            block = f.read(CHUNK)
            if not block:
                break
            bad += decoder.decode(block).count("\ufffd")
    return "cp949", bad


def number(value):
    try:
        return float(str(value).strip().replace(",", ""))
    except (TypeError, ValueError):
        return None


class Columns:
    """Counts filled cells per column and the range of coordinate-looking columns."""

    def __init__(self, names):
        self.names = [str(n).strip() if n is not None else "" for n in names][:200]
        self.filled = [0] * len(self.names)
        self.rows = 0
        self.ranges = {}
        self.pairs = {}
        for i, name in enumerate(self.names):
            if LON.search(name) or LAT.search(name) or GX.match(name) or GY.match(name):
                self.ranges[i] = [None, None, 0, [], 1]

    def add(self, row):
        self.rows += 1
        n = len(self.names)
        for i, value in enumerate(row[:n]):
            if value is None:
                continue
            if isinstance(value, str):
                if value.strip() == "":
                    continue
            self.filled[i] += 1
            r = self.ranges.get(i)
            if r is not None:
                v = number(value)
                if v is not None:
                    r[0] = v if r[0] is None or v < r[0] else r[0]
                    r[1] = v if r[1] is None or v > r[1] else r[1]
                    r[2] += 1
                    if r[2] % r[4] == 0:
                        r[3].append(v)
                        if len(r[3]) >= 8000:
                            r[3] = r[3][::2]
                            r[4] *= 2

    def result(self):
        cols = [{"name": n, "filled": c} for n, c in zip(self.names, self.filled)]
        coords = {}
        for i, r in self.ranges.items():
            if not r[2]:
                continue
            vals = sorted(r[3])
            coords[self.names[i]] = {"min": r[0], "max": r[1], "n": r[2], "p01": vals[int(len(vals) * .01)], "p99": vals[min(len(vals) - 1, int(len(vals) * .99))]}
        return cols, coords


def guess_crs(coords):
    """EPSG guess from the numeric range of the coordinate columns (evidence string included)."""
    lon = [(n, r) for n, r in coords.items() if LON.search(n)]
    lat = [(n, r) for n, r in coords.items() if LAT.search(n)]
    if lon and lat:
        a, b = lon[0][1], lat[0][1]
        if 124 <= a["p01"] and a["p99"] <= 132 and 33 <= b["p01"] and b["p99"] <= 39:
            return {"epsg": 4326, "how": f"{lon[0][0]} {a['p01']:.4f}..{a['p99']:.4f} (1-99%), {lat[0][0]} {b['p01']:.4f}..{b['p99']:.4f} (1-99%)"}
    gx = [(n, r) for n, r in coords.items() if GX.match(n)]
    gy = [(n, r) for n, r in coords.items() if GY.match(n)]
    if gx and gy:
        x, y = gx[0][1], gy[0][1]
        text = f"{gx[0][0]} {x['p01']:.0f}..{x['p99']:.0f} (1-99%), {gy[0][0]} {y['p01']:.0f}..{y['p99']:.0f} (1-99%)"
        if 100000 <= x["p01"] and x["p99"] <= 400000:
            if 500000 <= y["p01"] and y["p99"] <= 700000:
                return {"epsg": 5186, "how": text}
            if 380000 <= y["p01"] and y["p99"] <= 500000:
                return {"epsg": 5174, "how": text, "ambiguous_with": 5181}
        if 900000 <= x["p01"] <= 1100000:
            return {"epsg": 5179, "how": text}
        return {"epsg": None, "how": text}
    return None


def wkt_epsg(text):
    try:
        from pyproj import CRS
        crs = CRS.from_wkt(text)
        name = crs.name
        epsg = crs.to_epsg(min_confidence=70)
        if epsg:
            return name, epsg, "pyproj"
    except Exception:
        name = None
    for key, code in PRJ_NAMES:
        if key.lower() in text.lower():
            return name or key, code, "name"
    return name, None, "unknown"


def zip_names(zf):
    """Member names with Korean names repaired (ZIP stores CP949 names without the UTF-8 flag)."""
    out = {}
    for info in zf.infolist():
        name = info.filename
        if not (info.flag_bits & 0x800):
            try:
                name = info.filename.encode("cp437").decode("cp949")
            except (UnicodeEncodeError, UnicodeDecodeError):
                pass
        out[name] = info
    return out


# ---------------------------------------------------------------- tables

def csv_probe(opener, full=True):
    enc, bad = encoding_of(opener)
    out = {"kind": "csv", "encoding": enc}
    if bad:
        out["decode_errors"] = bad
    with opener() as raw:
        head = raw.read(65536).decode(enc if enc != "utf-8" else "utf-8", errors="replace")
    first = head.split("\n", 1)[0]
    delimiter = "\t" if first.count("\t") > first.count(",") else ","
    with opener() as raw:
        text = io.TextIOWrapper(raw, encoding=enc, errors="replace", newline="")
        reader = csv.reader(text, delimiter=delimiter)
        header = next(reader, [])
        header = [h.lstrip("\ufeff") for h in header]
        stats = Columns(header)
        sample = None
        for row in reader:
            if not any(c.strip() for c in row if isinstance(c, str)):
                continue
            if sample is None:
                sample = row[:len(header)]
            stats.add(row)
            if not full and stats.rows >= 2000:
                out["truncated_at"] = stats.rows
                break
    cols, coords = stats.result()
    out.update(rows=stats.rows, columns=cols)
    if coords:
        out["coord_ranges"] = coords
        crs = guess_crs(coords)
        if crs:
            out["crs"] = crs
    wkt = [i for i, h in enumerate(header) if re.search(r"WKT|geometry|geom", h, re.I)]
    if wkt:
        out["wkt_columns"] = [header[i] for i in wkt]
        if sample:
            out["wkt_sample"] = str(sample[wkt[0]])[:120]
    out["sample"] = {h: (str(v)[:60]) for h, v in zip(header[:40], sample or [])}
    return out


def xlsx_probe(opener):
    import openpyxl
    with opener() as raw:
        data = io.BytesIO(raw.read())
    wb = openpyxl.load_workbook(data, read_only=True, data_only=True)
    sheets = []
    for ws in wb.worksheets:
        head = None
        head_row = None
        buffer = []
        stats = None
        rows = 0
        for number_, row in enumerate(ws.iter_rows(values_only=True), 1):
            if head is None:
                buffer.append((number_, row))
                filled = sum(1 for v in row if v not in (None, ""))
                if len(buffer) >= 10:
                    best = max(buffer, key=lambda b: (sum(1 for v in b[1] if v not in (None, "")), -b[0]))
                    head_row, head = best[0], list(best[1])
                    stats = Columns(["" if v is None else v for v in head])
                    for n2, r2 in buffer:
                        if n2 > head_row and any(v not in (None, "") for v in r2):
                            stats.add(r2)
                            rows += 1
                continue
            if any(v not in (None, "") for v in row):
                stats.add(row)
                rows += 1
        if head is None and buffer:
            best = max(buffer, key=lambda b: (sum(1 for v in b[1] if v not in (None, "")), -b[0]))
            head_row, head = best[0], list(best[1])
            stats = Columns(["" if v is None else v for v in head])
            for n2, r2 in buffer:
                if n2 > head_row and any(v not in (None, "") for v in r2):
                    stats.add(r2)
                    rows += 1
        if stats is None:
            sheets.append({"name": ws.title, "rows": 0})
            continue
        cols, coords = stats.result()
        sheet = {"name": ws.title, "header_row": head_row, "rows": rows, "columns": cols}
        if coords:
            sheet["coord_ranges"] = coords
            crs = guess_crs(coords)
            if crs:
                sheet["crs"] = crs
        sheets.append(sheet)
    wb.close()
    return {"kind": "xlsx", "sheets": sheets, "rows": sum(s.get("rows", 0) for s in sheets)}


def json_rows(obj):
    """(rows, description) of a parsed JSON value."""
    if isinstance(obj, list):
        return obj, "list"
    if isinstance(obj, dict):
        if obj.get("type") == "FeatureCollection" and isinstance(obj.get("features"), list):
            return obj["features"], "FeatureCollection"
        for key in ("features", "items", "data", "rows", "records", "results", "buildings", "shops", "stops", "landmarks", "places"):
            if isinstance(obj.get(key), list):
                return obj[key], f"dict.{key}"
    return None, "dict" if isinstance(obj, dict) else type(obj).__name__


def walk_coords(geometry):
    if not isinstance(geometry, dict):
        return
    stack = [geometry.get("coordinates")]
    while stack:
        item = stack.pop()
        if isinstance(item, (list, tuple)):
            if len(item) >= 2 and isinstance(item[0], (int, float)):
                yield item[0], item[1]
            else:
                stack.extend(item)


def json_probe(opener, name):
    with opener() as raw:
        data = raw.read()
    enc = "utf-8"
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        text, enc = data.decode("cp949", errors="replace"), "cp949"
    out = {"kind": "geojson" if "geojson" in name.lower() else "json", "encoding": enc}
    try:
        obj = json.loads(text)
    except json.JSONDecodeError:
        try:
            obj = [json.loads(l) for l in text.splitlines() if l.strip()]
            out["kind"] = "ndjson"
        except json.JSONDecodeError:
            lines = text.splitlines()
            out.update(kind="text", rows=len(lines), first_line=(next((l for l in lines if l.strip()), "") or "")[:100], note="JSON이 아니라 받기 실패 안내문이다")
            return out
    rows, shape = json_rows(obj)
    out["shape"] = shape
    if rows is None:
        out["top_keys"] = {k: (len(v) if isinstance(v, (list, dict)) else str(v)[:40]) for k, v in list(obj.items())[:40]} if isinstance(obj, dict) else {}
        out["rows"] = 1
        return out
    out["rows"] = len(rows)
    keys = {}
    geo = {}
    lon = [None, None]
    lat = [None, None]
    for r in rows:
        if not isinstance(r, dict):
            continue
        props = r.get("properties") if isinstance(r.get("properties"), dict) else r
        for k, v in props.items():
            keys[k] = keys.get(k, 0) + (0 if v in (None, "", [], {}) else 1)
        g = r.get("geometry")
        if isinstance(g, dict):
            geo[g.get("type")] = geo.get(g.get("type"), 0) + 1
            for x, y in walk_coords(g):
                lon = [x if lon[0] is None or x < lon[0] else lon[0], x if lon[1] is None or x > lon[1] else lon[1]]
                lat = [y if lat[0] is None or y < lat[0] else lat[0], y if lat[1] is None or y > lat[1] else lat[1]]
        else:
            for k in props:
                if LON.search(k) or k.lower() in ("lon", "lng", "x"):
                    v = number(props.get(k))
                    if v is not None:
                        lon = [v if lon[0] is None or v < lon[0] else lon[0], v if lon[1] is None or v > lon[1] else lon[1]]
                if LAT.search(k) or k.lower() in ("lat", "y"):
                    v = number(props.get(k))
                    if v is not None:
                        lat = [v if lat[0] is None or v < lat[0] else lat[0], v if lat[1] is None or v > lat[1] else lat[1]]
    out["columns"] = [{"name": k, "filled": c} for k, c in list(keys.items())[:200]]
    if geo:
        out["geometry_types"] = geo
    if lon[0] is not None:
        out["bbox"] = [lon[0], lat[0], lon[1], lat[1]]
        if 124 <= lon[0] and lon[1] <= 132 and 33 <= lat[0] and lat[1] <= 39:
            out["crs"] = {"epsg": 4326, "how": f"bbox {lon[0]:.4f},{lat[0]:.4f}..{lon[1]:.4f},{lat[1]:.4f}"}
        elif 100000 <= lon[0] and lon[1] <= 400000 and 400000 <= lat[0] <= 700000:
            out["crs"] = {"epsg": 5186 if lat[0] >= 500000 else 5174, "how": f"bbox x {lon[0]:.0f}..{lon[1]:.0f} y {lat[0]:.0f}..{lat[1]:.0f}"}
        elif -20037508 <= lon[0] <= 20037508 and abs(lon[0]) > 1000:
            out["crs"] = {"epsg": 3857, "how": f"bbox x {lon[0]:.0f}..{lon[1]:.0f}"}
    return out


# ---------------------------------------------------------------- shapefiles

def shapefile_probe(files, full):
    """files: dict suffix -> bytes-like opener returning a binary file (shp, shx, dbf, prj, cpg)."""
    import shapefile
    out = {"kind": "shapefile"}
    cpg = files.get(".cpg")
    prj = files.get(".prj")
    if prj:
        with prj() as f:
            text = f.read().decode("utf-8", errors="replace")
        name, epsg, how = wkt_epsg(text)
        out["crs"] = {"epsg": epsg, "name": name, "how": f"prj {how}"}
    encodings = []
    if cpg:
        with cpg() as f:
            code = f.read().decode("ascii", errors="replace").strip().lower()
        encodings.append("cp949" if code in ("949", "cp949", "euc-kr", "ms949") else code if code else "utf-8")
    encodings += ["utf-8", "cp949"]
    errors = None
    attempts = [(e, "strict") for e in dict.fromkeys(encodings)] + [("cp949", "replace")]
    for enc, mode in attempts:
        try:
            handles = {s: files[s]() for s in (".shp", ".shx", ".dbf") if s in files}
            for s in handles:
                handles[s] = io.BytesIO(handles[s].read()) if not hasattr(handles[s], "seekable") or not handles[s].seekable() else handles[s]
            reader = shapefile.Reader(shp=handles.get(".shp"), shx=handles.get(".shx"), dbf=handles.get(".dbf"), encoding=enc, encodingErrors=mode)
            out["shape_type"] = reader.shapeTypeName
            out["bbox"] = [round(v, 4) for v in reader.bbox] if reader.bbox else None
            fields = [f for f in reader.fields if f[0] != "DeletionFlag"]
            cols = Columns([f[0] for f in fields])
            n = len(reader)
            limit = None if full else 300
            for i, rec in enumerate(reader.iterRecords()):
                cols.add(list(rec))
                if limit and i + 1 >= limit:
                    break
            c, coords = cols.result()
            out["columns"] = [dict(x, type=f[1], size=f[2]) for x, f in zip(c, fields)]
            out["rows"] = n
            if limit and n > limit:
                out["filled_counted_rows"] = cols.rows
            out["encoding"] = enc if mode == "strict" else "cp949 (cut multi-byte characters in field names replaced)"
            out["sample"] = {f[0]: str(v)[:60] for f, v in zip(fields[:40], next(iter([list(reader.record(0))]), []))} if n else {}
            return out
        except UnicodeDecodeError as e:
            errors = str(e)[:80]
            continue
        except Exception as e:  # reported, then the next encoding is tried
            errors = f"{type(e).__name__}: {e}"[:160]
            continue
    out["error"] = errors
    return out


def shape_sets(names):
    """Groups member names by shapefile stem: {stem: {suffix: name}}."""
    sets = {}
    for n in names:
        low = n.lower()
        if low.endswith(".dbf.dbf"):  # OA-15536 stores its table under a doubled extension
            sets.setdefault(n[: -len(".dbf.dbf")], {})[".dbf"] = n
            continue
        for suf in (".shp", ".shx", ".dbf", ".prj", ".cpg", ".sbn", ".sbx", ".shp.xml"):
            if low.endswith(suf):
                sets.setdefault(n[: -len(suf)], {})[suf] = n
                break
    return {k: v for k, v in sets.items() if ".shp" in v}


# ---------------------------------------------------------------- containers

def zip_probe(opener, name, full, depth=0):
    out = {"kind": "zip", "members": []}
    with opener() as raw:
        data = raw
        zf = zipfile.ZipFile(data)
        names = zip_names(zf)
        out["member_count"] = len(names)
        done = set()
        for stem, parts in shape_sets(list(names)).items():
            def make(n, zf=zf, names=names):
                return lambda: zf.open(names[n])
            files = {suf: make(n) for suf, n in parts.items()}
            info = shapefile_probe(files, full)
            info["member"] = stem
            info["bytes"] = names[parts[".shp"]].file_size
            out["members"].append(info)
            done.update(parts.values())
        for n, info in names.items():
            if n in done or n.endswith("/"):
                continue
            low = n.lower()
            m = {"member": n, "bytes": info.file_size}
            try:
                opener2 = (lambda n=n, zf=zf, names=names: zf.open(names[n]))
                if low.endswith(".csv") or low.endswith(".txt"):
                    m.update(csv_probe(opener2, full))
                elif low.endswith((".xlsx", ".xlsm")):
                    m.update(xlsx_probe(opener2))
                elif low.endswith((".json", ".geojson")):
                    m.update(json_probe(opener2, n))
                elif low.endswith(".zip") and depth < 2:
                    m.update(zip_probe(opener2, n, full, depth + 1))
                else:
                    m["kind"] = "other"
            except Exception as e:
                m["error"] = f"{type(e).__name__}: {e}"[:160]
            out["members"].append(m)
    out["rows"] = sum(m.get("rows", 0) or 0 for m in out["members"])
    return out


def sniff(path):
    with open(path, "rb") as f:
        head = f.read(8)
    if head[:4] == b"PK\x03\x04":
        return "zip"
    if head[:2] == b"\x1f\x8b":
        return "gzip"
    if head[:1] in (b"{", b"["):
        return "json"
    if head[:4] == b"%PDF":
        return "pdf"
    if head[:4] in (b"II*\x00", b"MM\x00*"):
        return "tif"
    return "text"


def osm_pbf_probe(path):
    import osmium
    out = {"kind": "osm-pbf"}
    counts = {"nodes": 0, "ways": 0, "relations": 0}
    tags = {k: 0 for k in ("building", "highway", "natural", "waterway", "landuse", "leisure", "amenity", "tourism", "barrier", "railway", "man_made", "shop", "historic", "bridge", "power", "name")}
    try:
        header = osmium.io.Reader(str(path)).header()
        out["header"] = {"bbox": str(header.box()), "timestamp": header.get("osmosis_replication_timestamp")}
    except Exception:
        pass
    for o in osmium.FileProcessor(str(path)):
        if o.is_node():
            counts["nodes"] += 1
            if o.tags:
                for k in tags:
                    if k in o.tags:
                        tags[k] += 1
        elif o.is_way():
            counts["ways"] += 1
            if o.tags:
                for k in tags:
                    if k in o.tags:
                        tags[k] += 1
        elif o.is_relation():
            counts["relations"] += 1
    out.update(counts=counts, rows=sum(counts.values()), tagged=tags, crs={"epsg": 4326, "how": "OSM is WGS84"})
    return out


def osm_xml_count(opener):
    pat = {b"<node ": 0, b"<way ": 0, b"<relation ": 0}
    tail = b""
    with opener() as f:
        while True:
            block = f.read(CHUNK)
            if not block:
                break
            data = tail + block
            for k in pat:
                pat[k] += data.count(k)
            tail = data[-12:]
            # a tag split by the chunk edge is counted once because the tail is shorter than a tag
            for k in pat:
                pat[k] -= tail.count(k)
    return {"kind": "osm-xml", "counts": {"nodes": pat[b"<node "], "ways": pat[b"<way "], "relations": pat[b"<relation "]}, "rows": sum(pat.values())}


def tif_probe(path):
    import rasterio
    with rasterio.open(path) as ds:
        return {"kind": "geotiff", "width": ds.width, "height": ds.height, "bands": ds.count, "dtype": ds.dtypes[0],
                "crs": {"epsg": ds.crs.to_epsg() if ds.crs else None, "how": "geotiff header"},
                "bbox": [round(v, 5) for v in ds.bounds], "rows": ds.width * ds.height, "pixel": [abs(ds.res[0]), abs(ds.res[1])]}


def ffprobe(path):
    p = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_name,width,height,duration", "-of", "json", str(path)],
                       capture_output=True, text=True)
    info = json.loads(p.stdout or "{}").get("streams", [{}])
    return info[0] if info else {}


def text_probe(path):
    data = Path(path).read_bytes()
    try:
        text, enc = data.decode("utf-8"), "utf-8"
    except UnicodeDecodeError:
        text, enc = data.decode("cp949", errors="replace"), "cp949"
    lines = text.splitlines()
    first = next((l.strip() for l in lines if l.strip()), "")
    return {"kind": "text", "encoding": enc, "rows": len(lines), "first_line": first[:100]}


def pdf_probe(path):
    p = subprocess.run(["pdftotext", "-layout", str(path), "-"], capture_output=True, text=True)
    info = subprocess.run(["pdfinfo", str(path)], capture_output=True, text=True).stdout
    pages = re.search(r"Pages:\s+(\d+)", info)
    text = p.stdout
    return {"kind": "pdf", "pages": int(pages.group(1)) if pages else None, "rows": len([l for l in text.splitlines() if l.strip()]),
            "text_head": re.sub(r"\s+", " ", text)[:200]}


def hwpx_probe(opener):
    with opener() as raw:
        zf = zipfile.ZipFile(raw)
        parts = [n for n in zf.namelist() if re.search(r"Contents/section\d+\.xml$", n)]
        text = ""
        for n in parts:
            xml = zf.read(n).decode("utf-8", errors="replace")
            text += " ".join(re.findall(r"<hp:t>([^<]*)</hp:t>", xml)) + " "
    return {"kind": "hwpx", "sections": len(parts), "rows": len(text.split()), "text_head": re.sub(r"\s+", " ", text)[:200]}


def tar_probe(opener, mode):
    with opener() as raw:
        tf = tarfile.open(fileobj=raw, mode=mode)
        names = tf.getnames()
    return {"kind": "tar", "member_count": len(names), "rows": len(names), "members_head": names[:6]}


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while True:
            block = f.read(CHUNK)
            if not block:
                break
            h.update(block)
    return h.hexdigest()


# ---------------------------------------------------------------- one file

def shape_group(path):
    """Sidecar files of a loose shapefile: {suffix: opener}."""
    p = Path(path)
    out = {}
    for suf in (".shp", ".shx", ".dbf", ".prj", ".cpg"):
        q = p.with_suffix(suf)
        if q.exists():
            out[suf] = (lambda q=q: open(q, "rb"))
    return out


def probe(args):
    root_name, rel, base, full_flag = args
    path = Path(base) / rel
    out = {"root": root_name, "path": rel, "bytes": path.stat().st_size}
    low = rel.lower()
    try:
        out["sha256"] = sha256(path)
        opener = lambda: open(path, "rb")
        full = full_flag
        if low.endswith(".shp"):
            out.update(shapefile_probe(shape_group(path), full))
        elif low.endswith((".shx", ".dbf", ".prj", ".cpg", ".sbn", ".sbx", ".fix", ".cst")):
            out["kind"] = "shapefile-part"
            if low.endswith(".dbf"):
                import shapefile
                for enc in ("utf-8", "cp949"):
                    try:
                        with open(path, "rb") as f:
                            r = shapefile.Reader(dbf=f, encoding=enc)
                            out["rows"] = len(r)
                            out["columns"] = [{"name": x[0], "type": x[1], "size": x[2]} for x in r.fields if x[0] != "DeletionFlag"]
                            out["encoding"] = enc
                        break
                    except Exception as e:
                        out["error"] = f"{type(e).__name__}: {e}"[:160]
                else:
                    pass
                if "rows" in out:
                    out.pop("error", None)
            elif low.endswith(".shx"):
                out["rows"] = (out["bytes"] - 100) // 8
            elif low.endswith(".prj"):
                text = path.read_text(errors="replace")
                name, epsg, how = wkt_epsg(text)
                out["crs"] = {"epsg": epsg, "name": name, "how": f"prj {how}"}
            elif low.endswith(".cpg"):
                out["encoding"] = path.read_text(errors="replace").strip()
        elif low.endswith(".shp.xml"):
            out.update(text_probe(path))
        elif low.endswith((".osm.pbf",)):
            out.update(osm_pbf_probe(path))
        elif low.endswith(".parquet"):
            import pyarrow.parquet as pq
            pf = pq.ParquetFile(path)
            out.update(kind="parquet", rows=pf.metadata.num_rows, row_groups=pf.num_row_groups, columns=[{"name": n} for n in pf.schema_arrow.names],
                       crs={"epsg": 4326, "how": "GeoParquet WGS84"})
        elif low.endswith((".tif", ".tiff")):
            out.update(tif_probe(path))
        elif low.startswith("vworld-tiles/") and low.endswith(".jpeg"):  # 256 x 256 map tiles: no need to start ffprobe for each
            out.update(kind="image", rows=1, width=256, height=256)
        elif low.endswith((".jpg", ".jpeg", ".png", ".webp", ".mp4")):
            out.update(kind="video" if low.endswith(".mp4") else "image", **{k: v for k, v in ffprobe(path).items()})
            out["rows"] = 1
        elif low.endswith(".pdf"):
            out.update(pdf_probe(path))
        elif low.endswith(".hwpx"):
            out.update(hwpx_probe(opener))
        elif low.endswith((".xlsx", ".xlsm")):
            out.update(xlsx_probe(opener))
        elif low.endswith(".osm"):
            out.update(osm_xml_count(opener))
        elif low.endswith(".osm.gz"):
            out.update(osm_xml_count(lambda: gzip.open(path, "rb")))
        elif low.endswith((".tgz", ".tar.gz")):
            out.update(tar_probe(opener, "r:gz"))
        elif low.endswith(".json.gz") or low.endswith(".ndjson.gz"):
            out.update(json_probe(lambda: gzip.open(path, "rb"), rel[:-3]))
        elif low.endswith((".json", ".geojson")):
            out.update(json_probe(opener, rel))
        elif low.endswith(".zip"):
            out.update(zip_probe(opener, rel, full))
        elif low.endswith(".csv"):
            out.update(csv_probe(opener, full))
        elif low.endswith(".bin"):
            how = sniff(path)
            out["sniffed"] = how
            if how == "zip":
                out.update(zip_probe(opener, rel, full))
            elif how == "json":
                out.update(json_probe(opener, rel))
            elif how == "gzip":
                out["kind"] = "gzip"
            else:
                out.update(csv_probe(opener, full))
        elif low.endswith(".tsv"):
            out.update(csv_probe(opener, full))
        elif low.endswith((".md", ".txt", ".html", ".log", ".py", ".mjs", ".cjs", ".js", ".sh", ".patch", ".xml", ".md5", ".gz")) or low.endswith("sha256sums"):
            if low.endswith(".gz"):
                out["kind"] = "gzip"
            else:
                out.update(text_probe(path))
        else:
            out["kind"] = "unknown"
    except Exception as e:
        out["error"] = f"{type(e).__name__}: {e}"[:300]
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path)
    ap.add_argument("--jobs", type=int, default=8)
    ap.add_argument("--only")
    ap.add_argument("--skip-done", action="store_true")
    args = ap.parse_args()
    reg = groups.registry()
    rts = reg_lib.root_paths(reg)
    out = args.out or reg_lib.factory_dir() / "sources" / "probe.jsonl"
    out.parent.mkdir(parents=True, exist_ok=True)
    done = set()
    if args.skip_done and out.exists():
        for line in out.read_text().splitlines():
            try:
                j = json.loads(line)
                done.add((j["root"], j["path"]))
            except Exception:
                pass
    jobs = []
    for root_name, rel, size in reg_lib.walk(reg, rts):
        if args.only and args.only not in rel:
            continue
        if (root_name, rel) in done:
            continue
        jobs.append((size, (root_name, rel, str(rts[root_name]), True)))
    jobs.sort(key=lambda j: -j[0])
    print(f"{len(jobs)} files, {sum(j[0] for j in jobs):,} bytes", file=sys.stderr)
    mode = "a" if args.skip_done else "w"
    with open(out, mode) as fh, Pool(args.jobs, maxtasksperchild=4) as pool:
        for i, result in enumerate(pool.imap_unordered(probe, [j[1] for j in jobs]), 1):
            fh.write(json.dumps(result, ensure_ascii=False) + "\n")
            fh.flush()
            if i % 25 == 0 or result.get("error"):
                print(f"{i}/{len(jobs)} {result['path']}" + (f" ERROR {result['error']}" if result.get("error") else ""), file=sys.stderr)
    print("done", file=sys.stderr)


if __name__ == "__main__":
    main()
