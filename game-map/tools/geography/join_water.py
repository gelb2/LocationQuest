#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["numpy", "shapely==2.2.0", "pyproj==3.8.0", "osmium==4.4.0"]
# ///
"""같은 물을 나눠 담은 면을 잇는다. 정본: design/TERRAIN-DATA-CANON.md#자료값과-표현값

  uv run game-map/tools/geography/join_water.py <서울.osm.pbf> [--only -21_0,-20_-1] [--dry]

서울 조각은 하천 면(15165046), 수치지도의 하천경계·실폭 물·못, OSM의 물을 서로 0.4~3m 띄워 담았다. 지도는 물 면의 가장자리마다 물가를 그리므로 강 한가운데에 흙 띠와 벽이 선다.
길, 건물이 없는 3.4m보다 좁은 틈을 물로 메우고, 둘레의 40%가 더 큰 물에 붙은 조각을 그 물에 넣는다. 남는 물끼리는 같은 꼭짓점을 쓰게 해 그 사이에 물가가 생기지 않는다.
하천 면 자료의 한강에는 섬이 없다. OSM의 섬(place=island, islet)을 물에서 도려내 밤섬, 노들섬, 선유도, 서래섬의 땅을 되살린다.
중심선에서 만든 5m 개울(streams/ngii-river-line)은 그대로 둔다. 여러 번 돌려도 결과가 같고, 물 면이 바뀐 뒤 다시 돌린다."""
import argparse
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
import gzip
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
from shapely import STRtree, make_valid, set_precision, union_all
from shapely.affinity import translate
from shapely.geometry import MultiLineString, MultiPolygon, Polygon, box
from shapely.geometry.polygon import orient

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from geometry import coordinates, parts  # noqa: E402

TILES = HERE.parents[1] / "public" / "cities" / "seoul" / "tiles"
HAN = "streams/water/434"
LINE = "streams/ngii-river-line/"
REACH = 1.7  # 이 두 배보다 좁은 틈을 메운다(m)
SHARE = .4  # 둘레의 이만큼이 더 큰 물에 붙어 있으면 그 물의 일부다
AROUND = 12  # 이웃 조각에서 함께 읽는 폭(m). 이음매가 조각 가장자리에서 만난다
LEAST = 1  # ㎡
ISLAND = 300  # 이보다 넓은 섬을 남긴다(㎡)
FLOATING = ("가빛섬", "채빛섬", "솔빛섬", "예빛섬")  # 이름은 섬이고 물에 띄운 건물이다(세빛섬)
GRID = .001  # m
INDEX = json.loads((TILES / "index.json").read_text())
ISLANDS = []
SIZE = INDEX["grid"]["size"]


def encoded(document):
    return (json.dumps(document, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode("utf-8")


def read(identity, name):
    plain = TILES / identity / f"{name}-{INDEX['tiles'][identity]['layers'][name][0][:12]}.json"
    packed = plain.with_name(plain.name + ".gz")
    return json.loads(gzip.decompress(packed.read_bytes()) if packed.is_file() else plain.read_bytes())


def shape(row):
    return only(make_valid(Polygon(row["ring"], [hole for hole in row.get("holes", []) if len(hole) > 3])))


def faces(geometry, least=0):
    return [part for part in parts(geometry, "Polygon") if part.area > least]


def only(geometry):
    """면만 남긴다. 자르다 생긴 선과 점은 버린다."""
    return MultiPolygon(faces(geometry))


def is_line(row):
    return row["id"].startswith(LINE)


@lru_cache(maxsize=48)
def shapes(identity, name, pick):
    return [(item, shape(item)) for item in pick(read(identity, name)["data"])]


def islands(pbf):
    """섬마다 면(서울 격자의 좌표, 남쪽이 +)."""
    import osmium
    from pyproj import Transformer
    from shapely import from_wkb, transform
    to, outline, west, north = Transformer.from_crs(4326, 5186, always_xy=True), osmium.geom.WKBFactory(), INDEX["grid"]["west"], INDEX["grid"]["north"]

    def place(corners):
        x, y = to.transform(corners[:, 0], corners[:, 1])
        return np.column_stack((x - west, north - y))
    found = []
    for area in osmium.FileProcessor(str(pbf)).with_areas(osmium.filter.KeyFilter("place")).with_filter(osmium.filter.EntityFilter(osmium.osm.AREA)):
        if area.tags.get("place") in ("island", "islet") and area.tags.get("name") not in FLOATING:
            geometry = only(transform(from_wkb(bytes.fromhex(outline.create_multipolygon(area))), place))
            if geometry.area > ISLAND:
                found.append(geometry)
    return found


def island_in(identity):
    col, row = map(int, identity.split("_"))
    east, south = (col + .5) * SIZE, (row + .5) * SIZE
    near = box(east - SIZE / 2 - AROUND, south - SIZE / 2 - AROUND, east + SIZE / 2 + AROUND, south + SIZE / 2 + AROUND)
    return only(union_all([translate(island.intersection(near), -east, -south) for island in ISLANDS if island.intersects(near)]))


def around(identity, name, pick):
    """조각과 이웃 여덟의 면. 이웃 것은 이 조각의 좌표로 옮긴다."""
    col, row = map(int, identity.split("_"))
    near = box(-SIZE / 2 - AROUND, -SIZE / 2 - AROUND, SIZE / 2 + AROUND, SIZE / 2 + AROUND)
    for down in (-1, 0, 1):
        for east in (-1, 0, 1):
            other = f"{col + east}_{row + down}"
            if other not in INDEX["tiles"]:
                continue
            for item, geometry in shapes(other, name, pick):
                if east or down:
                    geometry = translate(geometry, east * SIZE, down * SIZE)
                    geometry = only(geometry.intersection(near))
                if not geometry.is_empty:
                    yield item, geometry, not (east or down)


def waters(data):
    return data["water"]


def paved(data):
    return data["roads"] + data["bikePaths"]


def surfaced(data):
    return data["roadSurfaces"]


def built(data):
    return data["buildings"]


def start(found):
    ISLANDS[:] = found


def join(identity):
    document, half = read(identity, "surface"), SIZE / 2
    own = box(-half, -half, half, half)
    rows = [row for row in document["data"]["water"] if not is_line(row)]
    if not rows:
        return None
    everything = [geometry for row, geometry, _ in around(identity, "surface", waters) if not is_line(row)]
    island = island_in(identity)
    # 1mm 격자에 맞춰 계산한다. 거의 겹친 선이 많아 그대로 빼면 GEOS가 멈춘다.
    water = only(union_all(everything, grid_size=GRID).difference(island, grid_size=GRID))
    # 틈: 물을 1.7m 넓혔다 되돌려 새로 드는 곳. 땅에 놓인 길과 건물은 물이 되지 않는다.
    closed = water.buffer(REACH, quad_segs=4).buffer(-REACH - .01, quad_segs=4)
    fresh = only(only(closed).difference(only(water), grid_size=GRID))
    kept, narrow = [island], STRtree(faces(fresh))
    for name, pick in (("mobility", paved), ("street", surfaced), ("structures", built)) if not fresh.is_empty else ():
        kept += [geometry for _, geometry, _ in around(identity, name, pick) if len(narrow.query(geometry, predicate="intersects"))]
    gaps = faces(only(fresh.difference(only(union_all(kept, grid_size=GRID)), grid_size=GRID)).intersection(own, grid_size=GRID), .01)
    # 한강은 늘 가장 큰 물로 둔다.
    pieces = [[row, only(shape(row).intersection(own).difference(island, grid_size=GRID))] for row in rows]
    pieces, drowned = [piece for piece in pieces if not piece[1].is_empty], round(sum(shape(row).intersection(island).area for row in rows))
    pieces.sort(key=lambda piece: (piece[0].get("sourceId") != HAN, -piece[1].area))
    border = own.exterior.buffer(.05)
    into = {}
    for index in range(len(pieces) - 1, 0, -1):
        shore = pieces[index][1].boundary.difference(border)
        if shore.length < .5 or pieces[index][0].get("sourceId") == HAN:
            continue
        touching = [(shore.intersection(pieces[other][1].buffer(2 * REACH, quad_segs=2)).length, -other) for other in range(index) if pieces[other][1].distance(pieces[index][1]) < 2 * REACH]
        if touching and sum(length for length, _ in touching) >= shore.length * SHARE:
            into[index] = -max(touching)[1]
    if not gaps and not into and not drowned:
        return None
    groups = {}
    for index, (row, geometry) in enumerate(pieces):
        root = index
        while root in into:
            root = into[root]
        groups.setdefault(root, []).append(index)
    order = sorted(groups)
    merged = [only(union_all([pieces[index][1] for index in groups[root]], grid_size=GRID)) for root in order]
    tree, filling = STRtree(merged), [[] for _ in merged]
    for gap in gaps:
        near = tree.query(gap, predicate="dwithin", distance=.05)
        if len(near):
            filling[max(near, key=lambda at: (gap.buffer(.05).intersection(merged[at]).area, -at))].append(gap)
    made, taken = [], MultiPolygon()
    for geometry, extra in zip(merged, filling):
        # 틈과 물 사이에 남는 실금을 닫는다.
        whole = only(only(union_all([geometry, *(gap.buffer(.03, join_style="mitre") for gap in extra)], grid_size=GRID)).intersection(own, grid_size=GRID))
        whole = only(set_precision(whole.difference(taken, grid_size=GRID), .01))
        made.append(whole)
        taken = only(union_all([taken, whole], grid_size=GRID))
    # 맞닿은 두 면이 같은 꼭짓점을 쓰게 한다.
    lines = [MultiLineString([ring for part in faces(geometry) for ring in (part.exterior, *part.interiors)]) for geometry in made]
    corners = [set(point for line in each.geoms for point in line.coords) for each in lines]
    after = []
    for at, root in enumerate(order):
        others = [point for other in range(len(made)) if other != at and made[other].distance(made[at]) < .02 for point in corners[other]]
        row = pieces[root][0]
        flows = [flow for index in groups[root] for flow in pieces[index][0].get("flows", [])]
        weirs = [weir for index in groups[root] for weir in pieces[index][0].get("weirs", [])]
        for number, part in enumerate(sorted(faces(made[at], LEAST), key=lambda part: -part.area)):
            part = orient(part, sign=1.0)
            ring, holes = threaded(coordinates(part.exterior.coords), others), [threaded(coordinates(hole.coords), others) for hole in part.interiors if Polygon(hole).area >= LEAST]
            point = part.representative_point()
            item = {**{key: value for key, value in row.items() if key not in ("flows", "weirs")}, "ring": ring, "holes": holes, "point": [round(point.x, 2), round(point.y, 2)]}
            if number:
                item["id"] = f"{row['id']}+{number}"
            elif flows or "flows" in row or weirs:
                item |= {"flows": flows, "weirs": weirs}
            after.append(item)
    before = sum(geometry.area for _, geometry in pieces)
    document["data"]["water"] = after + [row for row in document["data"]["water"] if is_line(row)]
    return document, Counter({"조각": 1, "합친 물 면": len(into), "메운 틈": len(gaps), "드러난 섬 ㎡": drowned, "늘어난 물 ㎡": round(sum(shape(item).area for item in after) - before)})


def threaded(ring, points):
    """이웃 면의 꼭짓점이 이 면의 변 위에 있으면 그 점도 꼭짓점으로 넣는다."""
    if not points:
        return ring
    west, east = min(x for x, _ in ring) - .02, max(x for x, _ in ring) + .02
    north, south = min(z for _, z in ring) - .02, max(z for _, z in ring) + .02
    points, own = [(x, z) for x, z in points if west <= x <= east and north <= z <= south], {tuple(point) for point in ring}
    out = [ring[0]]
    for a, b in zip(ring, ring[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]
        length = dx * dx + dz * dz
        between = []
        for x, z in points:
            part = ((x - a[0]) * dx + (z - a[1]) * dz) / length if length else 0
            if 0 < part < 1 and abs((x - a[0]) * dz - (z - a[1]) * dx) <= .012 * length ** .5 and (round(x, 2), round(z, 2)) not in own:
                between.append((part, [round(x, 2), round(z, 2)]))
        out += [point for _, point in sorted(between)] + [b]
    return out


def write(identity, document, name="surface"):
    """새 층 파일을 쓰고 지울 옛 파일을 돌려준다."""
    folder, layer, content = TILES / identity, INDEX["tiles"][identity]["layers"][name], encoded(document)
    digest = sha256(content).hexdigest()
    if digest == layer[0]:
        return []
    old = [folder / f"{name}-{layer[0][:12]}.json", folder / f"{name}-{layer[0][:12]}.json.gz"] + ([folder / f"{name}-{layer[2]}.bin.gz"] if len(layer) > 2 else [])
    (folder / f"{name}-{digest[:12]}.json.gz").write_bytes(gzip.compress(content, 9, mtime=0))
    INDEX["tiles"][identity]["layers"][name] = [digest, len(content)]
    return [path for path in old if path.is_file()]


def pack(names):
    """좌표를 묶어 두던 층은 고친 뒤에도 묶는다."""
    script = f"""import {{ readFileSync, writeFileSync }} from 'node:fs'; import {{ createHash }} from 'node:crypto'; import {{ gunzipSync, gzipSync }} from 'node:zlib';
import {{ encodeCoordinates }} from {json.dumps((HERE.parent / 'pack-tile-coordinates.mjs').as_uri())};
const root = {json.dumps(str(TILES))} + '/', index = JSON.parse(readFileSync(root + 'index.json'));
for (const [id, name] of {json.dumps(names)}) {{
  const layer = index.tiles[id].layers[name], plain = readFileSync(root + id + '/' + name + '-' + layer[0].slice(0, 12) + '.json.gz');
  const packed = encodeCoordinates(gunzipSync(plain)), small = gzipSync(packed, {{ level: 9 }});
  if (packed.length >= layer[1] || small.length + 512 >= plain.length) continue;
  layer[2] = createHash('sha256').update(packed).digest('hex').slice(0, 12);
  writeFileSync(root + id + '/' + name + '-' + layer[2] + '.bin.gz', small);
}}
writeFileSync(root + 'index.json', JSON.stringify(index));"""
    subprocess.run(["node", "--input-type=module", "-e", script], check=True)


def main():
    ask = argparse.ArgumentParser()
    ask.add_argument("osm", type=Path), ask.add_argument("--only"), ask.add_argument("--dry", action="store_true"), ask.add_argument("--jobs", type=int, default=4)
    ask = ask.parse_args()
    chosen = ask.only.split(",") if ask.only else sorted(INDEX["tiles"], key=lambda key: tuple(map(int, key.split("_"))))
    total, old, packed = Counter(), [], []
    # 이웃을 고치기 전 자료로 모두 계산한 다음에 쓴다.
    with ProcessPoolExecutor(ask.jobs, initializer=start, initargs=(islands(ask.osm),)) as pool:
        results = dict(zip(chosen, pool.map(join, chosen, chunksize=16)))
    for identity, result in results.items():
        if result:
            total += result[1]
            if not ask.dry:
                bound = len(INDEX["tiles"][identity]["layers"]["surface"]) > 2
                gone = write(identity, result[0])
                old += gone
                packed += [[identity, "surface"]] if bound and gone else []
    print(dict(total))
    if not ask.dry:
        finish(old, packed)


def finish(old, packed):
    """목록을 쓰고, 묶어 두던 층을 묶고, 옛 파일을 지운다."""
    if not old:
        return
    (TILES / "index.json").write_bytes(encoded(INDEX).rstrip(b"\n"))
    pack(packed)
    index = json.loads((TILES / "index.json").read_text())
    index["revision"] = sha256(encoded(index["tiles"])).hexdigest()
    (TILES / "index.json").write_bytes(encoded(index).rstrip(b"\n"))
    for path in old:
        path.unlink()


if __name__ == "__main__":
    main()
