# 정본: [땅 조각](../../../../design/TERRAIN-DATA-CANON.md#땅-조각)
"""지도 조각에 들어간 건물의 높이·층수·윤곽을 원자료에서 다시 계산한 값과 비교한다. 제작기가 아직 없거나 조각만 바뀐 때에도 돌릴 수 있다."""
from collections import Counter, defaultdict
import gzip
import json
from pathlib import Path
import random
import secrets
import subprocess
import sys
import tempfile

from shapely import make_valid, union_all
from shapely.geometry import Polygon
from shapely.strtree import STRtree

import drawn
from raw import Raw, covered, settle

WEST, NORTH, SIZE = 210240, 551040, 960


def tile_buildings(repo, city, tile, built=None):
    """조각의 건물키 → 값과 윤곽(EPSG:5186). 조각이 없으면 빈 사전."""
    folder = repo / f"game-map/public/cities/{city}/tiles/{tile}"
    if not folder.is_dir() and built:
        folder = built / tile  # 저장소에 들어가기 전, 제작기가 막 만든 조각.
    found = sorted(folder.glob("structures-*.json*"))
    if not found:
        return {}
    data = found[-1].read_bytes()
    east, south = map(int, tile.split("_"))
    x0, y0 = WEST + east * SIZE + SIZE / 2, NORTH - south * SIZE - SIZE / 2
    place, rows = lambda ring: [(x0 + x, y0 - z) for x, z in ring], defaultdict(list)
    for item in json.loads(gzip.decompress(data) if found[-1].suffix == ".gz" else data)["data"]["buildings"]:
        rows[item["sourceId"]].append(item)
    return {key: {**parts[0], "outline": union_all([make_valid(Polygon(place(part["ring"]), [place(hole) for hole in part.get("holes") or []])) for part in parts])}
            for key, parts in rows.items()}


def tiles_in(box):
    west, south, east, north = box
    return [f"{x}_{z}" for x in range(round((west - WEST) // SIZE), round((east - 1 - WEST) // SIZE) + 1)
            for z in range(round((NORTH - north) // SIZE), round((NORTH - south - 1) // SIZE) + 1)]


def compare(truth, shown, keys, limits, rules):
    """표본 건물마다 (항목, 지도 값, 원자료 값, 맞는가, 근거)."""
    for key in keys:
        own, item, facts = truth.buildings[key], shown.get(f"gis_buildings/{key}"), settle(truth, key, rules)
        where = f"AL_D010 행 {own['row'] + 1}"
        if not item:
            yield key, "있음", None, own["name"] or own["use"] or own["pnu"], False, where
            continue
        for field, mine, gap in (("층수", item.get("floors"), 0), ("높이", item.get("heightM"), limits["heightM"])):
            name = "floors" if field == "층수" else "height"
            want, source = facts[name]
            if source:
                yield key, field, mine, want, abs((mine or 0) - want) <= gap, f"{source} {where}"
            else:
                yield key, field + " 자료 없음", mine, None, True, item.get("heightQuality")
        outline = item["outline"]
        ratio = outline.intersection(own["outline"]).area / outline.union(own["outline"]).area
        yield key, "윤곽", round(ratio, 4), 1, ratio >= limits["outlineOverlap"], where


def scene(truth, shown, keys, limits, tool, args):
    """지도를 열어 실제로 그려진 높이·윤곽·재질을 원자료와 비교한다."""
    with tempfile.TemporaryDirectory() as folder:
        targets = Path(folder) / "targets.json"
        targets.write_text(json.dumps([tool.place(key, truth.buildings[key]["outline"]) for key in keys]))
        subprocess.run(["node", str(Path(__file__).with_name("drawn.mjs")), str(targets), folder + "/drawn", "--city", tool.RULES["city"], "--public", str(args.repo / "public")], check=True, stdout=subprocess.DEVNULL)
        record, found = drawn.buildings(folder + "/drawn")
    for error in record["errors"]:
        yield "지도", "화면 오류", error, None, False, ""
    for key in keys:
        mesh, outline = found.get(key), truth.buildings[key]["outline"]
        if not mesh:
            yield key, "그려짐", None, "건물", False, ""
            continue
        want, source = settle(truth, key, tool.RULES)["height"]
        base = shown[f"gis_buildings/{key}"]["baseY"]
        near = min((mesh[name] - base for name in ("top", "bulk")), key=lambda value: abs(value - (want or 0)))
        if source:
            yield key, "그려진 높이", round(near, 2), want, abs(near - want) <= limits["meshHeightM"], source
        ratio = drawn.matches(mesh["cover"], outline)
        yield key, "그려진 윤곽", round(ratio, 3), 1, ratio >= limits["meshOverlap"], ""
        yield key, "재질 수", len(mesh["materials"]), limits["materials"], len(mesh["materials"]) >= limits["materials"], ""


def main(args):
    import audit as tool
    limits = {name: item["value"] for name, item in tool.LIMITS.items()}
    audit = tool.Audit(args.repo, args.cache, args.repo)
    seed = args.seed or secrets.token_hex(16)
    print("씨앗", seed)
    missed = 0
    for region in args.region or [item["id"] for item in audit.regions]:
        box = audit.zone(region)
        truth, shown = Raw(args.cache, box), {}
        for tile in tiles_in(box):
            shown.update(tile_buildings(args.repo, tool.RULES["city"], tile))
        inside = sorted(key for key, item in truth.buildings.items() if item["inside"])
        keys = random.Random(seed).sample(inside, min(args.count, len(inside)))
        rows = list(compare(truth, shown, keys, limits, tool.RULES))
        tree = STRtree([item["outline"] for item in shown.values()])
        good, bad = Counter(), defaultdict(list)
        for key, field, mine, want, ok, why in rows:
            if field == "있음":
                # 겹쳐 등록된 도형은 큰 쪽 하나로, OpenStreetMap에서 새로 지은 건물은 그 윤곽으로 그린다.
                if covered(truth.buildings[key]["outline"], tree):
                    good["다른 윤곽이 대신함"] += 1
                    continue
            good[field] += ok
            if not ok:
                bad[field].append((key, mine, want, why))
        if args.drawn:
            rows = list(scene(truth, shown, [key for key in keys if f"gis_buildings/{key}" in shown], limits, tool, args))
            for key, field, mine, want, ok, why in rows:
                good[field] += ok
                if not ok:
                    bad[field].append((key, mine, want, why))
        print(f"{region}: 원자료 건물 {len(inside)}, 표본 {len(keys)}, 맞음 {dict(good)}, 어긋남 {({field: len(items) for field, items in bad.items()})}")
        for field, items in bad.items():
            missed += len(items)
            for key, mine, want, why in items[:6]:
                print("  ", field, key, "지도", mine, "원자료", want, "·", why)
        sys.stdout.flush()
    return 1 if missed else 0
