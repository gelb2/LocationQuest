#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["numpy", "shapely==2.2.0", "pyproj==3.8.0", "pyshp==3.1.11", "osmium==4.4.0"]
# ///
"""한강과 하천의 물 면에서 둔치와 섬을 빼고, 물 때문에 잘려 나간 길과 녹지를 되살린다. 정본: design/TERRAIN-DATA-CANON.md#한강-물가

  uv run game-map/tools/geography/han_banks.py <서울을 담은 .osm.pbf> <수치지도 폴더> [--only -17_4,-16_4] [--list 목록.json] [--dry] [--streams]

서울시 하천 윤곽(streams/water/434)은 강둑 안쪽 전체라 한강공원과 섬까지 물이다. OSM의 물 면 밖이고 위성 칸도 절반 넘게 물이 아닌 덩어리를 뺀다. 새 물가는 OSM의 선이다.
원래 있던 항목은 바꾸지 않는다. 물 면만 고치고, 드러난 땅에 드는 길·자전거길·노면·녹지를 새 항목으로 더한다. --only는 그 조각만 쓰고, --dry는 세기만 한다.
--streams는 한강 대신 안양천·탄천 같은 나머지 하천과, 드러난 땅에 닿아 남은 수치지도 하천 자투리를 고친다. OSM에 물 면이 없는 구간은 물길이 끊기지 않게 윤곽을 그대로 둔다."""
import argparse
from collections import Counter
import gzip
from hashlib import sha256
import json
import math
from pathlib import Path
import subprocess
import sys

import numpy as np
import osmium
from pyproj import Transformer
import shapefile
from shapely import STRtree, contains_xy, make_valid, prepare, transform, wkb
from shapely.geometry import LineString, MultiLineString, Polygon, box, shape as shaped
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from geometry import coordinates, parts, polygon_parts  # noqa: E402
from layers import GREEN_TYPES, PATH_ROLES, ROAD_WIDTHS, road_buffer  # noqa: E402
from zipped import zipped_reader  # noqa: E402

CITY = HERE.parents[1] / "public" / "cities" / "seoul"
TILES = CITY / "tiles"
RIVER = "streams/water/434"
THIN = 3  # 6m보다 좁은 띠는 두 자료의 물가 선이 어긋난 것으로 본다
LEAST = 500  # 이보다 작은 덩어리는 물로 둔다(㎡)
STREAMS = ("streams/water/", "streams/ngii-river-area/", "streams/ngii-water-area/")
BRANCH = 40  # 물 면에서 이보다 멀리 떨어진 물길 선은 물 면이 없는 지류로 본다(m)
SECTION = 120  # 그런 지류에서 윤곽을 그대로 두는 반폭(m)
GAP = 12  # 물 면이 그보다 짧게 비는 곳에서 물길을 잇는 반폭(m)
POND = 100  # 강에서 떨어진 물이 OSM의 못이려면 이만큼은 되어야 한다(㎡)
JOIN = .3  # 새 길이 옛 길과 겹치는 폭(m). 이음매에 틈이 나지 않는다
WET = "7"  # 위성 피복(ESA WorldCover 2021)의 물


def encoded(document):
    return (json.dumps(document, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode("utf-8")


class Tiles:
    def __init__(self):
        self.index = json.loads((TILES / "index.json").read_text())
        self.grid = self.index["grid"]

    def middle(self, identity):
        east, south = map(int, identity.split("_"))
        return self.grid["west"] + (east + .5) * self.grid["size"], self.grid["north"] - (south + .5) * self.grid["size"]

    def box(self, identity):
        (x, y), half = self.middle(identity), self.grid["size"] / 2
        return box(x - half, y - half, x + half, y + half)

    def read(self, identity, name):
        plain = TILES / identity / f"{name}-{self.index['tiles'][identity]['layers'][name][0][:12]}.json"
        packed = plain.with_name(plain.name + ".gz")
        return json.loads(gzip.decompress(packed.read_bytes()) if packed.is_file() else plain.read_bytes())

    def write(self, identity, name, document):
        """새 층 파일을 쓰고 지울 옛 파일을 돌려준다."""
        folder, layer, content = TILES / identity, self.index["tiles"][identity]["layers"][name], encoded(document)
        old = [folder / f"{name}-{layer[0][:12]}.json", folder / f"{name}-{layer[0][:12]}.json.gz"] + ([folder / f"{name}-{layer[2]}.bin.gz"] if len(layer) > 2 else [])
        digest = sha256(content).hexdigest()
        if digest == layer[0]:
            return []
        (folder / f"{name}-{digest[:12]}.json.gz").write_bytes(gzip.compress(content, 9, mtime=0))
        self.index["tiles"][identity]["layers"][name] = [digest, len(content)]
        return [path for path in old if path.is_file()]


def outline(row, middle):
    x, y = middle
    return make_valid(Polygon([(x + a, y - b) for a, b in row["ring"]], [[(x + a, y - b) for a, b in hole] for hole in row["holes"] if len(hole) > 3]))


def wet_cells(tiles, identity):
    cover = tiles.read(identity, "elevation")["data"].get("cover")
    if not cover or not cover.get("cells"):
        return None
    row, col = np.mgrid[0:cover["rows"], 0:cover["cols"]]
    x, z = cover["origin"][0] + col * cover["pitch"], cover["origin"][1] + row * cover["pitch"]
    own, half, (mx, my) = (abs(x) < tiles.grid["size"] / 2) & (abs(z) < tiles.grid["size"] / 2), None, tiles.middle(identity)
    return mx + x[own], my - z[own], np.array(list(cover["cells"])).reshape(cover["rows"], cover["cols"])[own] == WET


def osm_shapes(pbf, near):
    """강 둘레의 물 면, 녹지 면, 길의 선, 물길의 선(EPSG:5186)."""
    to, make = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True), osmium.geom.WKBFactory()
    west, south, east, north = Transformer.from_crs("EPSG:5186", "EPSG:4326", always_xy=True).transform_bounds(*near.bounds)
    project = lambda geometry: transform(geometry, lambda points: np.column_stack(to.transform(points[:, 0], points[:, 1])))
    water, green, ways, courses, broken = [], [], [], [], []
    keys = osmium.filter.KeyFilter("natural", "waterway", "landuse", "leisure", "highway")
    for item in osmium.FileProcessor(str(pbf)).with_locations().with_areas(keys).with_filter(keys):
        tags = {tag.k: tag.v for tag in item.tags}
        if item.is_way() and ("highway" in tags or tags.get("waterway") in ("river", "stream", "canal")):
            points = [(node.location.lon, node.location.lat) for node in item.nodes if node.location.valid()]
            if len(points) > 1 and any(west <= x <= east and south <= y <= north for x, y in points):
                line = project(LineString(points))
                if line.intersects(near):
                    (ways if "highway" in tags else courses).append((item.id, line, tags, item.version))
        elif item.is_area():
            wet = tags.get("natural") == "water" or tags.get("waterway") == "riverbank"
            if not wet and not any(tags.get(key) == value for key, value in GREEN_TYPES):
                continue
            try:
                geometry = make_valid(project(wkb.loads(make.create_multipolygon(item), hex=True)))
            except RuntimeError:
                broken.append((item.orig_id(), tags.get("name")))
                continue
            if geometry.intersects(near):
                (water if wet else green).append((f"osm/{'way' if item.from_way() else 'relation'}/{item.orig_id()}", geometry, tags, item.version))
    if broken:
        print("닫히지 않아 읽지 못한 면:", broken)
    return water, green, ways, [line for _, line, tags, _ in courses if tags.get("tunnel", "no") in ("no", "false")]


def polygons(geometry, least=0):
    return [part for part in parts(geometry, "Polygon") if part.area > least]


def banks(river, water, cells):
    """물에서 뺄 땅과, 위성이 절반 넘게 물로 보아 그대로 두는 덩어리."""
    out, kept = [], []
    for part in polygons(river.difference(water).buffer(-THIN, join_style="mitre").buffer(THIN, join_style="mitre").intersection(river), LEAST):
        prepare(part)
        count = wet = 0
        for area, x, y, is_wet in cells:
            if area.intersects(part):
                inside = contains_xy(part, x, y)
                count, wet = count + int(inside.sum()), wet + int(is_wet[inside].sum())
        (kept if count and wet / count >= .5 else out).append((part, wet / count if count else 0))
    return out, kept


def bare_sections(river, water, courses, shore):
    """OSM에 물길 선만 있고 물 면이 없는 개울의 윤곽. 여기서 윤곽을 빼면 물길이 끊긴다.
    물 면에서 40m 넘게 떨어진 선은 지류라 윤곽을 그대로 두고, 그보다 짧게 비는 곳은 선 둘레만 잇는다. 한강 둔치(shore)에 붙고 선도 없는 덩어리는 물길이 아니다."""
    faces, lines = polygons(water), [part for line in courses for part in parts(line, "LineString")]
    seas, ways, banks = STRtree(faces), STRtree(lines), STRtree(polygons(shore))
    kept = []
    for part in polygons(river):
        wet = unary_union([faces[at].intersection(part) for at in seas.query(part)])
        runs = [run for at in ways.query(part) for run in parts(lines[at].intersection(part), "LineString") if run.length > 10]
        if wet.area < POND:
            if runs or not len(banks.query(part, predicate="dwithin", distance=1)):
                kept.append(part)
            continue
        dry = [run for whole in runs for run in parts(whole.difference(wet.buffer(2)), "LineString") if run.length > 10]
        far = [run for line in dry for run in parts(line.difference(wet.buffer(BRANCH)), "LineString")]
        band = unary_union([line.buffer(GAP, cap_style="flat") for line in dry] + [line.buffer(SECTION, cap_style="flat") for line in far])
        kept += polygons(band.intersection(part))
    return unary_union(kept)


def split_river(river, land, water, many=False):
    """땅을 뺀 강과, 강에서 떨어져 남은 못. 못이 아닌 부스러기는 땅에 넣는다. 하천이 여럿이면(many) OSM의 물이 드는 조각은 모두 물길이다."""
    pieces = sorted(polygons(river.difference(land)), key=lambda part: -part.area)
    main, ponds, crumbs = [pieces[0]], [], []
    for part in pieces[1:]:
        if part.area > 50000 or part.distance(land) > .01 or many and part.intersection(water).area >= POND:
            main.append(part)  # 땅에 갇히지 않은 면은 강이다
        elif part.intersection(water).area < POND:
            crumbs.append(part)
        else:
            ponds.append(part.intersection(water).buffer(0))
    return unary_union(main), ponds, unary_union([land, *crumbs])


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


class Tile:
    """드러난 땅에 더할 항목을 조각의 좌표로 만든다."""

    def __init__(self, tiles, identity, land, wet, taken=None):
        self.middle, self.box = tiles.middle(identity), tiles.box(identity)
        self.land = land.buffer(JOIN).intersection(self.box).difference(wet)
        prepare(self.land)
        self.taken = Counter() if taken is None else taken

    def local(self, geometry):
        x, y = self.middle
        return transform(geometry, lambda points: np.column_stack([points[:, 0] - x, y - points[:, 1]]))

    def items(self, identity, geometry, tolerance=.35, least=1, **fields):
        shown = make_valid(geometry).intersection(self.land)
        if shown.is_empty:
            return
        half = self.box.bounds[2] - self.middle[0]
        pieces = [p for p in polygon_parts(self.local(shown), box(-half, -half, half, half), tolerance) if p.area >= least]
        first = self.taken[identity]
        self.taken[identity] += len(pieces)
        for number, part in enumerate(pieces, first):
            point = part.representative_point()
            yield {"id": f"{identity}~bank:{number}", **{key: value for key, value in fields.items() if key != "role"},
                   "ring": coordinates(part.exterior.coords), "holes": [coordinates(hole.coords) for hole in part.interiors],
                   "point": [round(point.x, 2), round(point.y, 2)], "role": fields["role"]}


def main():
    ask = argparse.ArgumentParser()
    ask.add_argument("pbf"), ask.add_argument("ngii"), ask.add_argument("--only"), ask.add_argument("--list"), ask.add_argument("--dry", action="store_true"), ask.add_argument("--streams", action="store_true")
    ask = ask.parse_args()
    chosen = (lambda row: (row.get("sourceId") or row["id"]).startswith(STREAMS) and row.get("sourceId") != RIVER) if ask.streams else (lambda row: row.get("sourceId") == RIVER)
    tiles, surfaces, rivers, cells, shore = Tiles(), {}, {}, [], []
    for identity in tiles.index["tiles"]:
        surface = tiles.read(identity, "surface")
        rows = [(row, outline(row, tiles.middle(identity))) for row in surface["data"]["water"] if chosen(row)]
        if ask.streams:
            shore += [outline(row, tiles.middle(identity)) for name in ("water", "green") for row in surface["data"][name] if row.get("sourceId") == RIVER or "~bank:" in row["id"]]
        if rows:
            surfaces[identity], rivers[identity] = surface, rows
            found = wet_cells(tiles, identity)
            if found:
                cells.append((tiles.box(identity), *found))
    river = unary_union([geometry for rows in rivers.values() for _, geometry in rows])
    # 조각마다 0.01m로 반올림한 변의 틈을 메운다.
    river = river.buffer(.02, join_style="mitre").buffer(-.02, join_style="mitre")
    near = unary_union([tiles.box(identity) for identity in rivers])
    water_rows, green, ways, courses = osm_shapes(ask.pbf, near)
    water = unary_union([geometry for _, geometry, _, _ in water_rows])
    bare = bare_sections(river, water, courses, unary_union(shore)) if ask.streams else Polygon()
    found, kept = banks(river, unary_union([water, bare]), cells)
    wet, ponds, land = split_river(river, unary_union([part for part, _ in found]), water, ask.streams)
    if ask.streams:
        print(f"OSM에 물 면이 없어 그대로 둔 윤곽 {bare.area / 1e4:.1f}ha")
    print(f"윤곽 {river.area / 1e4:.1f}ha, 드러낸 땅 {len(found)}덩어리 {land.area / 1e4:.1f}ha, 강에서 떨어진 못 {len(ponds)}곳 {sum(p.area for p in ponds) / 1e4:.1f}ha, 위성이 물로 보아 둔 덩어리 {len(kept)}곳 {sum(p.area for p, _ in kept) / 1e4:.1f}ha")
    if ask.list:
        back = Transformer.from_crs(5186, 4326, always_xy=True)
        describe = lambda part, share: {"ha": round(part.area / 1e4, 2), "위성물": round(share, 2), "lat,lon": [round(v, 5) for v in back.transform(*part.representative_point().coords[0])[::-1]],
                                        "조각": sorted(identity for identity in rivers if tiles.box(identity).intersection(part).area > 1)}
        Path(ask.list).write_text(json.dumps({"드러낸 땅": [describe(*row) for row in sorted(found, key=lambda row: -row[0].area)], "둔 덩어리": [describe(*row) for row in sorted(kept, key=lambda row: -row[0].area)],
                                              "못": [describe(part, 0) for part in ponds]}, ensure_ascii=False, indent=1))
    roads = shapefile_rows(ask.ngii, "N3A_A0010000", land), shapefile_rows(ask.ngii, "N3A_A0160024", land)
    islands = unary_union([geometry for _, geometry in roads[1]])
    widths = ROAD_WIDTHS | json.loads((HERE.parents[1] / "geodata" / "cities" / "seoul" / "sources.json").read_text())["roadWidths"]
    old, packed, total = [], [], Counter()
    prepare(land)
    for identity, rows in rivers.items():
        if ask.only and identity not in ask.only.split(",") or not land.intersects(tiles.box(identity)) or land.intersection(tiles.box(identity)).area < 1:
            continue
        surface, mobility, street = surfaces[identity], tiles.read(identity, "mobility"), tiles.read(identity, "street")
        tile = Tile(tiles, identity, land, wet, restored([surface, mobility, street]))
        # 물 면
        fresh = {}
        for row, geometry in rows:
            shown = geometry.intersection(wet)
            if geometry.area - shown.area < 1:
                continue
            made = fresh[id(row)] = []
            for part in sorted(polygons(shown, 20), key=lambda part: -part.area):
                part, extra = tile.local(part), {} if made else {key: row[key] for key in ("flows", "weirs") if key in row}
                point = part.representative_point()
                made.append({**{key: value for key, value in row.items() if key not in ("flows", "weirs")}, "ring": coordinates(part.exterior.coords), "holes": [coordinates(hole.coords) for hole in part.interiors],
                             "point": [round(point.x, 2), round(point.y, 2)], **extra})
            for number, item in enumerate(made if len(made) > 1 else ()):
                item["id"] = f"{row['id']}~{number}"
        list_ = [item for row in surface["data"]["water"] for item in fresh.get(id(row), [row])]
        for number, pond in enumerate(ponds):
            name = f"streams/osm-{'bank-' if ask.streams else ''}pond-{number}"
            for item in Tile(tiles, identity, pond, Polygon()).items(name, pond, .1, 20, source="streams", sourceId=name, name=None, role="stream"):
                list_.append(item)
                total["못"] += 1
        surface["data"]["water"] = list_
        # 녹지
        inner = tile.land
        for sid, geometry, tags, version in green:
            if "building" in tags or not geometry.intersects(inner):
                continue
            for item in tile.items(sid, geometry, source="osm", sourceId=sid, sourceVersion=version, name=tags.get("name"), role=tags.get("leisure", tags.get("natural", "green"))):
                surface["data"]["green"].append(item)
                total["녹지"] += 1
        # 실측 노면
        data = mobility["data"]
        decks = unary_union([outline({"ring": deck["ring"], "holes": deck.get("holes", [])}, tile.middle) for deck in data["bridges"]])
        paved = []
        for row, geometry in roads[0]:
            if geometry.intersects(inner):
                made = list(tile.items(f"street_objects/ngii-road/{row}", geometry.difference(islands).difference(decks.buffer(-.3)), .03, .5, source="street_objects", name=None, role="road_surface"))
                paved += made
        street["data"]["roadSurfaces"] += paved
        covered = unary_union([outline(item, tile.middle) for item in paved])
        total["실측 노면"] += len(paved)
        # 길
        known = Counter(point for road in data["roads"] for line in road.get("centerlines", []) for point in (tuple(line[0]), tuple(line[-1])))
        for way, line, tags, version in ways:
            role = tags["highway"]
            if role not in widths or tags.get("tunnel", "no") not in ("no", "false") or not line.intersects(inner):
                continue
            sid = f"osm/way/{way}"
            crossing = tags.get("bridge", "no") not in ("no", "false")
            if crossing and any(deck.get("sourceId") == sid for deck in data["bridges"]):
                continue
            for item in tile.items(sid, road_buffer(line, role, widths).difference(decks.buffer(-.3)) if crossing else road_buffer(line, role, widths), source="osm", sourceId=sid, sourceVersion=version, name=tags.get("name"), role=role, widthM=widths[role]):
                own = outline(item, tile.middle).buffer(.01)
                lines = [tile.local(part) for part in parts(line.intersection(own).intersection(land), "LineString") if part.length > .5]
                item["centerlines"] = [joined(coordinates(part.coords), known) for part in lines]
                if not item["centerlines"]:
                    continue
                if role not in PATH_ROLES and MultiLineString([part for part in parts(line.intersection(own), "LineString")]).intersection(covered).length > line.intersection(own).length * .5:
                    item["recorded"] = True
                data["roads"].append(item)
                total["길"] += 1
                total["찻길 m" if role not in PATH_ROLES else "보행·자전거길 m"] += round(sum(part.length for part in lines))
            if role == "cycleway" or tags.get("cycleway") == "track":
                for item in tile.items(f"bike_paths/osm-{way}", line.buffer(1.5, cap_style="flat", join_style="round"), .1, 1.5, source="bike_paths", role="cycleway"):
                    data["bikePaths"].append(item)
                    total["자전거길 면"] += 1
        total["조각"] += 1
        if ask.dry:
            continue
        for name, document in (("surface", surface), ("mobility", mobility), ("street", street)):
            bound, gone = len(tiles.index["tiles"][identity]["layers"][name]) > 2, tiles.write(identity, name, document)
            old += gone
            packed += [[identity, name]] * (bound and bool(gone))
    print(dict(total))
    if ask.dry:
        return
    (TILES / "index.json").write_bytes(encoded(tiles.index).rstrip(b"\n"))
    pack(packed)
    index = json.loads((TILES / "index.json").read_text())
    index["revision"] = sha256(encoded(index["tiles"])).hexdigest()
    (TILES / "index.json").write_bytes(encoded(index).rstrip(b"\n"))
    for path in old:
        path.unlink()


def restored(documents):
    """앞서 되살린 항목의 수. 새 항목의 번호가 겹치지 않게 그 다음부터 붙인다."""
    count = Counter()
    for document in documents:
        for rows in document["data"].values():
            for row in rows if isinstance(rows, list) else ():
                name, mark, number = str(row.get("id", "") if isinstance(row, dict) else "").partition("~bank:")
                if mark:
                    count[name] = max(count[name], int(number) + 1)
    return count


def joined(line, known):
    """물가에서 잘린 옛 중심선의 끝점과 5cm 안이면 같은 점으로 맞춘다. 길을 찾는 그물은 같은 점에서만 이어진다."""
    for end in (0, -1):
        close = [point for point in known if math.dist(point, line[end]) < .05]
        if close:
            line[end] = list(min(close, key=lambda point: math.dist(point, line[end])))
    return line


def shapefile_rows(folder, code, near):
    """수치지도 한 층에서 땅에 닿는 면. 줄 번호는 조각을 만든 도구(factory/layers)와 같다."""
    path = next(Path(folder).glob(f"*{code}.zip"))
    reader, found = zipped_reader(path, encoding="cp949"), []
    here = Transformer.from_crs(5179, 5186, always_xy=True)
    west, south, east, north = here.transform_bounds(*near.bounds, direction="INVERSE")
    for number, geometry in enumerate(reader.iterShapes()):
        if not geometry.points or geometry.bbox[0] > east or geometry.bbox[2] < west or geometry.bbox[1] > north or geometry.bbox[3] < south:
            continue
        geometry = make_valid(transform(shaped(geometry.__geo_interface__), lambda points: np.column_stack(here.transform(points[:, 0], points[:, 1]))))
        if geometry.intersects(near):
            found.append((number, geometry))
    return found


if __name__ == "__main__":
    main()
