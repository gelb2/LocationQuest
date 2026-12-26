"""다리를 견줄 원자료를 EPSG:5186 도형으로 모아 한 파일에 적는다. 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리

  python verification/bridge-truth/sources.py <지도 캐시(game-map/.terrain-cache/seoul)> <쓸 파일.pickle>

  city    서울시 교량 상판 OA-11674
  n5      국토지리정보원 연속수치지도 1:5,000 교량 면 A0070000 · n5walk 육교 A0063321
  n1      국토지리정보원 수치지형도 1:1,000 교량 A0070000 · n1high 입체교차부 A0090000 · n1walk 육교 A0063321 (서초·성북·은평구는 자료가 없다)
  basic   국가기본도 면형도로시설의 교량·육교·고가 면(PRF002~006, 013, 015)
  osm     OpenStreetMap bridge=yes 길(선) · roads, rails 다리가 아닌 길과 선로
  water   물 면(OpenStreetMap, 1:5,000 E0010001·E0032111·E0052114, 1:1,000 같은 층) · brooks 하천중심선 E0020000(선)"""
import io
import json
import pickle
import re
import sys
import zipfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import shapefile
from pyproj import CRS, Transformer
from shapely import make_valid, transform
from shapely.geometry import LineString, Point, Polygon, shape

C = Path(sys.argv[1])
SHEETS = C / "vworld-all" / "수치지형도v2.0(1_1000)"
WANT = re.compile(r"^(A007|A006|A009|E00[135]|E002|F002)")


def shapes(path, member=None, crs=None):
    with zipfile.ZipFile(path) as z:
        name = next(n[:-4] for n in z.namelist() if n.endswith(".shp") and (member is None or member in n))
        into = Transformer.from_crs(crs or CRS.from_wkt(z.read(name + ".prj").decode("utf-8", "replace")), 5186, always_xy=True)
        reader = shapefile.Reader(**{k: io.BytesIO(z.read(f"{name}.{k}")) for k in ("shp", "dbf", "shx")}, encoding="cp949", encodingErrors="replace")
        for row, item in enumerate(reader.iterShapeRecords()):
            if item.shape.shapeType and item.shape.points:
                geom = transform(shape(item.shape), lambda xy: np.column_stack(into.transform(xy[:, 0], xy[:, 1])))
                yield make_valid(geom), {"row": row, **item.record.as_dict()}


def sheets(path):
    """NGI 글자 파일에서 필요한 층의 도형과 속성."""
    def parts(lines):
        i = 0
        while i < len(lines):
            if lines[i] == "$LAYER_NAME":
                name = lines[i + 1].strip('"')
                start = lines.index("<DATA>", i) + 1
                i = lines.index("<END>", start)
                yield name, start, i
            i += 1
    out, z = [], zipfile.ZipFile(path)
    point = lambda line: tuple(map(float, line.split()[:2]))
    for n in (n for n in z.namelist() if n.endswith(".ngi")):
        drawn, told = ([x.strip() for x in z.read(n[:-4] + tail).decode("cp949", "replace").splitlines()] for tail in (".ngi", ".nda"))
        fields, name = {}, None
        for i, line in enumerate(told):
            if line == "$LAYER_NAME":
                name = told[i + 1].strip('"')
            elif line.startswith("ATTRIB("):
                fields.setdefault(name, []).append(line.split('"')[1])
        rows = {name: {told[k]: told[k + 1] for k in range(a, b - 1) if told[k].startswith("$RECORD")} for name, a, b in parts(told) if WANT.match(name)}
        for name, a, b in parts(drawn):
            if not WANT.match(name):
                continue
            for s in (k for k in range(a, b) if drawn[k].startswith("$RECORD")):
                values = [v.strip().strip('"') for v in re.findall(r'"[^"]*"|[^,]+', rows[name].get(drawn[s], ""))]
                kind, geom = drawn[s + 1], None
                if kind == "POINT":
                    geom = Point(point(drawn[s + 2]))
                elif kind == "LINESTRING" and int(drawn[s + 2]) > 1:
                    geom = LineString([point(x) for x in drawn[s + 3:s + 3 + int(drawn[s + 2])]])
                elif kind == "POLYGON":
                    k, rings = s + 3, []
                    for _ in range(int(drawn[s + 2].split()[1])):
                        rings.append([point(x) for x in drawn[k + 1:k + 1 + int(drawn[k])]])
                        k += 1 + int(drawn[k])
                    geom = make_valid(Polygon(rings[0], [r for r in rings[1:] if len(r) > 3])) if len(rings[0]) > 2 else None
                if geom is not None:
                    out.append((name, geom, {**dict(zip(fields.get(name, []), values)), "sheet": n[:-4]}))
    return out


def streets():
    import osmium
    into, out = Transformer.from_crs(4326, 5186, always_xy=True), {"osm": [], "roads": [], "rails": [], "water": [], "flows": []}

    class Reader(osmium.SimpleHandler):
        def way(self, w):
            t = w.tags
            road, rail, flow = t.get("highway"), t.get("railway"), t.get("waterway")
            if not (road or rail or flow) or len(w.nodes) < 2:
                return
            try:
                x, y = into.transform(*zip(*((n.lon, n.lat) for n in w.nodes)))
            except osmium.InvalidLocationError:
                return
            row = (LineString(zip(x, y)), {"id": w.id, "nodes": [w.nodes[0].ref, w.nodes[-1].ref], "kind": road or rail or flow, "rail": bool(rail and not road), **{k: t.get(k) for k in ("name", "layer", "lanes", "oneway", "width", "bridge", "tunnel", "lanes:forward", "lanes:backward", "construction", "indoor", "covered")}})
            if flow:
                out["flows"].append(row)
            elif t.get("bridge", "no") not in ("no", "false"):
                out["osm"].append(row)
            else:
                out["rails" if rail and not road else "roads"].append(row)

        def area(self, a):
            if a.tags.get("natural") == "water" or a.tags.get("waterway") == "riverbank":
                for outer in a.outer_rings():
                    try:
                        ring = [into.transform(n.lon, n.lat) for n in outer]
                        holes = [[into.transform(n.lon, n.lat) for n in inner] for inner in a.inner_rings(outer)]
                    except osmium.InvalidLocationError:
                        continue
                    if len(ring) > 3:
                        out["water"].append((make_valid(Polygon(ring, holes)), {"id": a.orig_id(), "from": "osm", "name": a.tags.get("name")}))
    Reader().apply_file(str(sorted((C / "osm").glob("seoul-*.osm.pbf"))[-1]), locations=True)
    return out


def main():
    five = lambda tail: next((C / "ngii").glob(f"continuous-5000-*/*{tail}.zip"))
    with ProcessPoolExecutor(5) as pool:
        ways, found = pool.submit(streets), pool.map(sheets, sorted(SHEETS.glob("*NGI_*.zip")))
        out = {"city": [(g, {"row": r["row"], "name": r["KOR_BRI_NM"], "gu": r["SIG_CD"]}) for g, r in shapes(C / "seoul-open/OA-11674/TL_SPOT_BRIDGE.zip", "TL_SPOT_BRIDGE", 5186)],
               "n5": list(shapes(five("A0070000"))), "n5walk": list(shapes(five("N3A_A0063321"))), "spots": [(g, float(r["NUME"])) for g, r in shapes(five("N3P_F0020000"))],
               "basic": [(g, r) for g, r in shapes(next(C.glob("vworld-all/국가기본도_면형도로시설/*.zip"))) if r["arrfckd_se"] in ("PRF002", "PRF003", "PRF004", "PRF005", "PRF006", "PRF013", "PRF015")],
               "water": [(g, {"id": r["UFID"], "from": "5000", "name": r.get("NAME")}) for tail in ("N3A_E0010001", "N3A_E0032111", "N3A_E0052114") for g, r in shapes(five(tail))],
               "brooks": [(g, r) for g, r in shapes(five("N3L_E0020000"))], "register": json.loads((C / "standard/std-15028196.json").read_text())}
        names, seen = {"A0070000": "n1", "A0090000": "n1high", "A0063321": "n1walk", "E0020000": "n1brooks"}, set()
        for rows in found:
            for name, g, r in rows:
                key = (name, g.wkb)
                if key in seen:
                    continue
                seen.add(key)
                if name in names:
                    out.setdefault(names[name], []).append((g, r))
                elif name == "F0020000":
                    if r.get("수치"):  # 높이를 적지 않은 점이 있다
                        out["spots"].append((g, float(r["수치"])))
                elif g.geom_type != "LineString" and g.geom_type != "Point":
                    out["water"].append((g, {"id": r["UFID"], "from": "1000", "name": r.get("명칭")}))
        more = ways.result()
        out["water"] += more.pop("water")
        out.update(more)
    pickle.dump(out, open(sys.argv[2], "wb"))
    print({k: len(v) for k, v in out.items()})


if __name__ == "__main__":
    main()
