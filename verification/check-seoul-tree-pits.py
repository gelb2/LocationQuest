"""정본 design/RENDERING-STRATEGY-CANON.md 나무 수와 비용. 새 차도 안의 가로수 좌표와 수종을 원본 두 개에서 다시 읽는다."""
from collections import Counter, defaultdict
from hashlib import file_digest, sha256
import json
from math import hypot, sqrt
import os
from pathlib import Path
import sys

from shapely import points, STRtree

ROOT = Path(__file__).resolve().parents[1]
MAP = ROOT / "game-map"
FACTORY = MAP / "tools/factory"
TILES = MAP / "public/cities/seoul/tiles"
os.environ["LQ_CITY"] = "seoul"
sys.path[:0] = [str(MAP / "tools/geography"), str(FACTORY / "layers")]
import collect_city as source
from road_gaps import outline, tile_center, verified_layer


def read(path):
    return json.loads(path.read_bytes())


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


def intersections(key, entry):
    def data(name):
        return verified_layer(TILES, key, name, entry)["data"]

    roads = [item for item in data("street")["roadSurfaces"]
             if item["id"].startswith("street_objects/ngii-fill/")]
    check(roads, f"{key} 보완 도로 누락")
    trees = [r for r in data("vegetation")["trees"] if r["source"] == "street_trees"]
    if not trees:
        return
    index = STRtree([outline(r) for r in roads])
    inside, _ = index.query(points([r["point"] for r in trees]), predicate="within")
    x, y = tile_center(key)
    for j in sorted(set(inside)):
        tree = trees[j]
        number = tree["sourceId"]
        check(tree["id"] == "street_trees/" + number, key + " 가로수 번호 불일치")
        u, v = tree["point"]
        yield number, (key, x + u, y - v, tree.get("speciesCode", ""))


def sources(cache, spec):
    hashes = {p: value for group in read(FACTORY / "sources/registry.json")["groups"]
              for p, value in group.get("sha256", {}).items()}
    refs = {}
    for path in (spec["trees"]["file"], spec["osm"]):
        with (cache / path).open("rb") as f:
            refs[path] = file_digest(f, "sha256").hexdigest()
        check(hashes.get(path) == refs[path], "원천자료 해시 불일치 " + path)
    return refs


def original_rows(cache, spec):
    bounds = (125, 36, 128, 39)
    yield from source.trees(cache, spec["trees"], bounds)
    for kind, item in source.osm_points(cache, spec["osm"], bounds):
        if kind == "tree":
            yield item


def verify():
    cache = Path(os.environ.get("LQ_TERRAIN_CACHE", MAP / ".terrain-cache"))
    spec = source.CITY["collect"]
    refs = sources(cache, spec)
    tiles = read(TILES / "index.json")["tiles"]
    keys = [key for day in ("20261221", "20261222")
            for key in read(ROOT / "records" / ("roads-" + day) / "roads.json")["tiles"]]
    check(len(keys) == len(set(keys)) == 147, "보완 조각 누락·중복")
    by_number, counts = defaultdict(list), {}
    for key in keys:
        counts[key] = 0
        for number, point in intersections(key, tiles[key]):
            by_number[number].append(point)
            counts[key] += 1
    matches = {}
    for row in original_rows(cache, spec):
        kind, number = row["id"].split("/")
        if number not in by_number:
            continue
        x, y = source.to_grid(*row["geometry"]["coordinates"])
        for key, u, v, species in by_number[number]:
            tag = key + "#" + number
            error = hypot(x - u, y - v)
            # 좌표는 두 축 모두 0.01m 단위로 반올림해 저장한다.
            check(error <= sqrt(2) * .005 + 1e-8, f"{tag} 원본에서 {error}m 벗어남")
            check(species == row["properties"]["species"], tag + " 수종 불일치")
            check(tag not in matches, tag + " 중복")
            matches[tag] = [kind, round(error, 5), species]
    check(len(matches) == sum(counts.values()) > 0, "원천자료 대조 누락")
    blob = json.dumps(matches, ensure_ascii=False, sort_keys=True).encode()
    return dict(sources=refs, total=len(matches), bySource=Counter(row[0] for row in matches.values()),
                maxErrorM=max(row[1] for row in matches.values()), treesPerTile=counts,
                matchesSha256=sha256(blob).hexdigest())


def screens(folder, counts, photos):
    def rows(*folders):
        result = {}
        for path in folders:
            run = read(path / "stream.json")
            check(not run["errors"] and len(run["results"]) == run["expected"], str(path))
            for tile in run["results"]:
                key = tile["key"]
                check(key not in result and not tile["losses"] and not tile["failures"] and
                      not tile["uncovered"] and not tile.get("failed"), key + " 촬영 누락·중복·오류")
                result[key] = tile
        return result

    batches = [ROOT / "records" / ("roads-" + day) for day in ("20261221", "20261222")]
    before, roads = [rows(*(path / step for path in batches)) for step in ("before", "after")]
    after = rows(folder)
    check(before.keys() == roads.keys() == after.keys() == counts.keys(), "화면 조각 불일치")
    for key, row in after.items():
        old = roads[key]
        for name in ("camera", "buildings", "facade", "kept", "roads", "surfaces", "trees"):
            check(row[name] == old[name], key + " 전후 차이 " + name)
        for name in ("pavement", "cycleway", "anchor", "added", "width"):
            check(row["plan"][name] == old["plan"][name], key + " 길 그림 차이 " + name)
        now = row["plan"]["carriageway"]
        check(before[key]["plan"]["carriageway"] < now <= old["plan"]["carriageway"], key + " 차도 변화")
        check((now < old["plan"]["carriageway"]) == bool(counts[key]), key + " 나무 자리 불일치")
        if photos or key in ("-13_-2", "-12_-1", "-10_0"):
            image = ((photos or folder) / (key + ".jpg")).read_bytes()
            check(sha256(image).hexdigest() == row["sha256"], key + " 사진 불일치")


if __name__ == "__main__":
    result = verify()
    if len(sys.argv) >= 2:
        folder = Path(sys.argv[1])
        check(result == read(folder / "sources.json"), "대조 결과가 저장된 기록과 다름")
        screens(folder, result["treesPerTile"], Path(sys.argv[2]) if len(sys.argv) >= 3 else None)
    print(json.dumps(result, ensure_ascii=False, sort_keys=True, separators=(",", ":")))
