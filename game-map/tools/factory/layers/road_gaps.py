"""국토지리정보원 도로면과 실제 길 그림의 차이를 잰다. 추가할 차도만 시험 폴더에 쓴다."""
import argparse
from collections import defaultdict
import gzip
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess

from shapely import MultiPoint, Polygon, STRtree, box, get_parts, set_precision, union_all
from shapely.affinity import affine_transform

from common import BASE_TILES, CACHE, GRID, SIZE, read_shapes, tile_box, tile_center
from build_layers import PATHS, encoded, polygon_items

FACTORY = Path(__file__).resolve().parents[1]
SOURCE = {"road": "N3A_A0010000", "island": "N3A_A0160024"}
BOUND = box(-SIZE / 2, -SIZE / 2, SIZE / 2, SIZE / 2)
LAYERS = ("street", "mobility", "surface", "structures", "edge")
GARDEN_TILES = ("-12_1", "-11_1")
PLANTING = ("elevation", "vegetation")


def digest(data):
    return sha256(data).hexdigest()


def verified_layer(root, key, layer, entry):
    sha, length, *_ = entry["layers"][layer]
    prefix = root / key / (layer + "-" + sha[:12] + ".json")
    packed = prefix.with_suffix(".json.gz")
    raw = gzip.decompress(packed.read_bytes()) if packed.is_file() else prefix.read_bytes()
    if digest(raw) != sha or length != len(raw):
        raise ValueError("지도 원본 불일치 " + key + "/" + layer)
    content = json.loads(raw)
    if content.get("tile") != key or content.get("layer") != layer:
        raise ValueError("조각 주소 불일치 " + key + "/" + layer)
    return content


def verified_source(cache, code, registry):
    (expected, expected_sha), = [(p, sha) for g in registry["groups"] for p, sha in g.get("sha256", {}).items()
                 if p.startswith("seoul/ngii/") and p.endswith("_" + code + ".zip")]
    if digest((cache / expected).read_bytes()) != expected_sha:
        raise ValueError("국토지리정보원 원본 해시 불일치 " + expected)
    return expected, expected_sha


def source_tiles(keys, cache, registry):
    """Clip the actual source rows, never a stale raw layer. Work in EPSG:5186 metres."""
    boundaries = [tile_box(key) for key in keys]
    tree = STRtree(boundaries)
    area = union_all(boundaries).envelope
    blocks = {k: defaultdict(list) for k in keys}
    files = {}
    for name, code in SOURCE.items():
        path, checksum = verified_source(cache, code, registry)
        files[path] = checksum
        for row, shape, _ in read_shapes(cache / path, "EPSG:5179", area):
            for index in tree.query(shape, predicate="intersects"):
                tile, key = boundaries[index], keys[index]
                part = shape if tile.covers(shape) else shape.intersection(tile)
                if part.area > 0:
                    blocks[key][name].append((row, part))
    return blocks, files


def local_union(key, rows):
    x, y = tile_center(key)
    return affine_transform(union_all([part for _, part in rows]), [1, 0, 0, -1, -x, y]).buffer(0)


def outline(feature):
    p = Polygon(feature["ring"], feature.get("holes", []))
    return p if p.is_valid else p.buffer(0)


def land_use(layers, islands):
    # The same three sets as game-map/src/world-real/street-plan.js.
    street = layers["street"]["data"]
    mobility = layers["mobility"]["data"]
    edges = layers["edge"]["data"]
    ways = [r for r in mobility["roads"] if not r.get("recorded") and r.get("source") == "osm"]
    surfaces = street["roadSurfaces"]
    cars = [r for r in surfaces if r["role"] != "sidewalk"] + street["crosswalks"] + [r for r in ways if r["role"] not in PATHS]
    paths = [r for r in surfaces if r["role"] == "sidewalk"] + [r for r in ways if r["role"] in PATHS]
    protected = paths + mobility["bikePaths"] + mobility["bridges"] + edges.get("bridges", []) + layers["surface"]["data"]["water"]
    protected += street.get("parkingLots", [])
    return union_all([outline(r) for r in cars]), union_all([islands, *[outline(r) for r in protected]])


def garden_mask(key, tile, layers):
    script = Path(__file__).with_name("road-gardens.mjs")
    scene = encoded(dict(grid=GRID, key=key, tile=tile, layers=layers))
    planting = json.loads(subprocess.check_output(["node", str(script)], input=scene))
    plots = [outline(p) for p in layers["surface"]["data"]["green"] if p.get("sourceId") in planting["plots"]]
    if not plots or not planting["trees"]:
        raise ValueError("식물원 구획 또는 나무 누락 " + key)
    # woodland checks pavement 5 m from each tree, including beyond the plot edge.
    return union_all([*plots, MultiPoint(planting["trees"]).buffer(5)])


def gaps(key, layers, source, garden=None):
    """Only the part missing from drawStreetPlan, in tile-local metres. Preserve all input features."""
    road = local_union(key, source["road"])
    cars, protected = land_use(layers, local_union(key, source["island"]))
    houses = [outline(r) for r in layers["structures"]["data"]["buildings"] + layers["edge"]["data"].get("buildings", [])]
    open_space = road.difference(protected).buffer(0)
    remainder = open_space.difference(cars).buffer(0)
    touching = STRtree(houses).query(remainder, predicate="intersects")
    buildings = union_all([houses[j] for j in touching])
    raw = remainder.difference(buildings).buffer(0)
    # Avoid isolated specks and needle-thin seams in older rounded geometry. Never expand the surveyed boundary.
    clean = raw.buffer(-.2, quad_segs=2).buffer(.18, quad_segs=2).intersection(raw.buffer(-.012))
    clean = set_precision(clean, .01)
    pieces = sorted((p for p in get_parts(clean) if p.area >= 1), key=lambda p: (*p.bounds, p.area))
    # Clip after assigning the original piece numbers, so unrelated roads stay byte-identical.
    if garden is not None:
        raw = raw.difference(garden)
        guard = garden.buffer(.00001, quad_segs=2)
    items = []
    for i, p in enumerate(pieces):
        cut = garden is not None and guard.intersects(p)
        if cut:
            p = set_precision(p, 0).difference(guard)
        # A narrow interior point stays on the surface after centimetre rounding.
        for item in polygon_items(p, f"street_objects/ngii-fill/{key}/{i}", "street_objects",
                                  extent=BOUND, role="road_surface", tolerance=0, minimum=1, digits=8 if cut else 2, name=None):
            items.append(item)
    added = union_all([outline(i) for i in items])
    if garden is not None and added.intersects(garden):
        raise ValueError("새 차도가 식물원과 겹침 " + key)
    if (added.difference(road).area > .001 or any(added.intersection(x).area > .001 for x in (cars, protected, buildings))):
        raise ValueError("차도 범위 초과 또는 보호 대상과 겹침 " + key)
    if any(not Polygon(i["ring"], i["holes"]).is_valid for i in items):
        raise ValueError("차도 다각형 손상 " + key)
    marker = None
    if garden is not None and items:
        marker = max(items, key=lambda item: outline(item).area)["point"]
    elif pieces and garden is None:
        p = max(pieces, key=lambda p: p.area)
        mid = p.representative_point()
        marker = [round(mid.x, 2), round(mid.y, 2)]
    stats = {"roadM2": round(road.area, 2), "protectedM2": round(road.area - open_space.area + remainder.area - raw.area, 2),
             "gapM2": round(raw.area, 2), "filledM2": round(added.area, 2), "remainingM2": round(raw.difference(added).area, 2),
             "added": len(items), "focus": marker}
    return items, stats


def stage(root, keys, output, *, version=2):
    original = (root / "index.json").read_bytes()
    index = json.loads(original)
    if not all(index["grid"].get(k) == v for k, v in GRID.items()) or index["grid"]["projection"] != "EPSG:5186":
        raise ValueError("서울 격자 불일치")
    if not keys or len(keys) != len(set(keys)) or any(not re.fullmatch(r"-?\d+_-?\d+", k) or k not in index["tiles"] for k in keys):
        raise ValueError("조각 명단 중복 또는 누락")
    if output.exists() or output.resolve().is_relative_to(root.resolve()):
        raise ValueError("현재 지도 밖의 새 폴더가 필요합니다")
    output.mkdir(parents=True)
    registry = json.loads((FACTORY / "sources/registry.json").read_text())
    blocks, files = source_tiles(keys, CACHE, registry)
    report = {"v": version, "before": digest(original), "sources": files, "tiles": {}}
    for key in keys:
        tile = index["tiles"][key]
        garden = version >= 2 and key in GARDEN_TILES
        layers = {layer: verified_layer(root, key, layer, tile) for layer in (LAYERS + PLANTING if garden else LAYERS)}
        street = layers["street"]["data"]
        prior = [item for item in street["roadSurfaces"] if item["id"].startswith("street_objects/ngii-fill/")]
        if prior:
            street["roadSurfaces"] = [item for item in street["roadSurfaces"] if not item["id"].startswith("street_objects/ngii-fill/")]
        items, stats = gaps(key, layers, blocks[key], garden_mask(key, tile, layers) if garden else None)
        if prior:
            if items != prior:
                raise ValueError("기존 보완 면과 원본이 다릅니다 " + key)
            items = []
            stats.update(added=0, filledM2=0, gapM2=stats["remainingM2"], verifiedExisting=len(prior))
        stats["rows"] = {kind: [n for n, _ in blocks[key][kind]] for kind in SOURCE}
        stats["inputs"] = {layer: tile["layers"][layer][0] for layer in layers}
        report["tiles"][key] = stats
        if items:
            data = layers["street"]["data"]
            known = {s["id"] for s in data["roadSurfaces"]}
            if any(s["id"] in known for s in items):
                raise ValueError("이미 반영한 차도 " + key)
            data["roadSurfaces"].extend(items)
            raw = encoded(layers["street"])
            if len(raw) > 3_000_000:
                raise ValueError("거리층 크기 초과 " + key + " " + str(len(raw)))
            stats["street"] = digest(raw)
            tile["layers"]["street"] = [digest(raw), len(raw)]
            folder = output / "tiles" / key
            folder.mkdir(parents=True)
            (folder / ("street-" + digest(raw)[:12] + ".json.gz")).write_bytes(gzip.compress(raw, mtime=0))
        print(key, stats["added"], stats["filledM2"], stats["remainingM2"], flush=True)
    (output / "tiles").mkdir(exist_ok=True)
    (output / "tiles/index.json").write_bytes(encoded(index))
    script = Path(__file__).with_name("verify-roads.mjs")
    subprocess.run(["node", str(script), str(root), str(output), "--pack"], check=True)
    report["after"] = digest((output / "tiles/index.json").read_bytes())
    (output / "roads.json").write_bytes(encoded(report))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", type=Path, default=BASE_TILES)
    parser.add_argument("--keys", required=True, type=Path, help="조각 키의 JSON 배열")
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    stage(args.base, json.loads(args.keys.read_text()), args.output)
