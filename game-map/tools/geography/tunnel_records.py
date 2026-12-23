#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["shapely==2.1.2", "pyshp", "pyproj"]
# ///
"""시설 기록 층이 없는 서울 조각의 터널 면과 터널 선을 조각 옆의 목록으로 굽는다. 정본: design/GRAPHICS-RENDERING-CANON.md#계단사면터널-입구공사장

  uv run game-map/tools/geography/tunnel_records.py

읽는 자료: 국토지리정보원 연속수치지도 1:5,000의 터널 면(N3A_A0110020)과 터널 선(N3L_A0123373), 서울 지도 조각의 street 층.
기록과 포장은 조각 제작기(tools/factory/layers/records.py)와 같은 함수와 같은 모양으로 만든다. 조각 파일은 고치지 않는다.
쓰는 곳: game-map/src/world-real/tunnel-records.json. 그다음 tunnel_paving.py를 돌린다."""
import glob
import gzip
import json
import subprocess
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools/factory/layers"))

from shapely import make_valid
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

from common import BASE_TILES, SEOUL, read_shapes, region, tile_box, to_local
from records import ring_of, store

SOURCES = {"tunnel_area": "N3A_A0110020", "tunnel_line": "N3L_A0123373"}
ATTRS = ("NAME", "KIND", "DIVI", "STRU", "TYPE", "WIDT", "LENG", "HEIG")
HALF = 480


def features():
    """(class, ident, shape in EPSG:5186, attributes), numbered as ingest.py numbers them."""
    area = region(200)
    for cls, code in SOURCES.items():
        path = glob.glob(str(SEOUL / "ngii/continuous-5000-2024" / f"*_{code}.zip"))[0]
        for row, geometry, record in read_shapes(path, "EPSG:5179", area):
            keep = {k: v for k, v in record.items() if k in ATTRS and v not in ("", None)}
            yield cls, f"{cls}/{code}-{row}", geometry, {**keep, "src": code}


def main():
    index = json.loads((BASE_TILES / "index.json").read_text())["tiles"]
    found, out = list(features()), {}
    inside = box(-HALF, -HALF, HALF, HALF)
    for tile, entry in sorted(index.items()):
        near = tile_box(tile, 40)
        here = [f for f in found if f[2].intersects(near)]
        if not here:
            continue
        name = f"street-{entry['layers']['street'][0][:12]}.json"
        path = BASE_TILES / tile / name
        raw = path.read_bytes() if path.exists() else gzip.decompress((BASE_TILES / tile / (name + ".gz")).read_bytes())
        street = json.loads(raw)["data"]
        if street.get("records"):
            continue
        paved = [Polygon(i["ring"], i.get("holes", [])).buffer(0) for i in street["roadSurfaces"] if i["role"] != "sidewalk"]
        covered = unary_union(paved) if paved else Polygon()
        records, surfaces, adopt = [], [], defaultdict(Counter)
        take = lambda src, field: adopt[src].update([field])
        for cls, ident, geometry, props in here:
            local = to_local(geometry, tile)
            before = len(records)
            store(records, cls, ident, local, props, inside, take, Counter(), tile)
            if cls != "tunnel_area":
                continue
            for row in records[before:]:
                row["listed"] = True  # 길이 걸리는 입구를 물린다(mapped/tunnel-mouths.js)
            shape = make_valid(local).intersection(inside)
            if shape.area < 20 or shape.intersection(covered).area > shape.area * .3:
                continue
            for number, (_, row) in enumerate(ring_of(shape, inside, digits=1, tolerance=.05, minimum=5)):
                surfaces.append({"id": f"street_objects/ngii-road/tunnel-{ident}.{number}", "source": "street_objects", "name": props.get("NAME") or None, **row, "role": "road_surface"})
        if records:
            out[tile] = {"records": records, "surfaces": surfaces}
    path = ROOT / "src/world-real/tunnel-records.json"
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n")
    subprocess.run(["node", str(ROOT / "tools/geography/tunnel-ways.mjs")], check=True)
    rows = [r for v in out.values() for r in v["records"]]
    print(f"조각 {len(out)}개, 터널 면 {sum(r['role'] == 'tunnel_area' for r in rows)}개, 터널 선 {sum(r['role'] == 'tunnel_line' for r in rows)}개, 포장 {sum(len(v['surfaces']) for v in out.values())}개. {path.stat().st_size / 1000:.0f}kB")


if __name__ == "__main__":
    main()
