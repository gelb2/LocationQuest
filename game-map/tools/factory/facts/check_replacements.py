"""서울 대체 건물의 실제 위치를 연속지적도와 대조한다. python -m facts.check_replacements --report <파일>"""
import argparse
from collections import Counter, defaultdict
import gzip
import hashlib
import json
import os
from pathlib import Path

from shapely import make_valid, union_all
from shapely.geometry import Polygon

from . import grid, parcels, paths
from .build import map_zones
from .inputs import FILES


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def verified_parcels():
    registry = json.loads((Path(__file__).resolve().parents[1] / "sources/registry.json").read_text())
    pinned = next(r["sha256"] for r in registry["groups"] if r["id"] == "vworld-parcels")
    result = {}
    for path in FILES["vworld-parcels"]:
        name = path.relative_to(paths.CACHE).as_posix()
        with path.open("rb") as f:
            actual = hashlib.file_digest(f, "sha256").hexdigest()
        if pinned.get(name) != actual:
            raise ValueError("연속지적도 원본 해시 불일치 " + name)
        result[name] = actual
    return result


def structures(folder, index, tile):
    expected = index["tiles"][tile]["layers"]["structures"][0]
    plain = folder / tile / f"structures-{expected[:12]}.json"
    data = plain.read_bytes() if plain.is_file() else gzip.decompress(plain.with_name(plain.name + ".gz").read_bytes())
    if digest(data) != expected:
        raise ValueError("조각의 건물 파일 해시 불일치 " + tile)
    rows = defaultdict(list)
    for item in json.loads(data)["data"]["buildings"]:
        rows[item["sourceId"]].append(item)
    return rows


def footprint(tile, parts):
    east, north = grid.center(*grid.parse(tile))

    def ring(points):
        return [(east + x, north - z) for x, z in points]

    return union_all([make_valid(Polygon(ring(item["ring"]), [ring(h) for h in item.get("holes", [])])) for item in parts])


def check_tile(tile, folder, index, facts_dir):
    raw = gzip.decompress((facts_dir / f"{tile}.json.gz").read_bytes())
    records = json.loads(raw)
    if records["tile"] != tile:
        raise ValueError("대조표 조각 번호 불일치 " + tile)
    planned, joined = {}, {}
    for key, entry in records["buildings"].items():
        joined[key] = (entry.get("x", {}).get("register") or {}).get("outerLots") or 0
        ref = entry.get("x", {}).get("replaced")
        if ref and ref.get("parcel"):
            planned[key] = ref["parcel"]
    for old in records.get("removed", {}).values():
        key = old.get("newKey")
        if key and old.get("parcel"):
            if planned.get(key, old["parcel"]) != old["parcel"]:
                raise ValueError(f"{tile} {key}에 서로 다른 필지가 기록됨")
            planned[key] = old["parcel"]
    rows = structures(folder, index, tile)
    checked = []
    for key, pnu in sorted(planned.items()):
        result = parcels.check(pnu, footprint(tile, rows[key]), joined.get(key, 0)) if key in rows else {
            "ok": False, "reason": "not_in_map", "pnu": pnu}
        checked.append({"key": key, **result})
    return {"facts": digest(raw), "structures": index["tiles"][tile]["layers"]["structures"][0], "checks": checked}


def audit(folder, facts_dir, wanted):
    index = json.loads((folder / "index.json").read_text())
    if not wanted:
        raise ValueError("검사할 조각이 없다")
    report = {"sources": verified_parcels(), "tiles": {}}
    counts = Counter()
    for num, tile in enumerate(wanted, 1):
        try:
            result = check_tile(tile, folder, index, facts_dir)
        except (OSError, KeyError, ValueError, TypeError) as exc:
            result = {"error": str(exc)}
            counts["error"] += 1
        counts.update(row["reason"] for row in result.get("checks", []))
        report["tiles"][tile] = result
        if num % 50 == 0:
            print(num, dict(counts), flush=True)
    report["counts"] = dict(counts)
    report["ok"] = not any(v for k, v in counts.items() if k != "on_parcel")
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--site", type=Path, default=paths.TILES)
    parser.add_argument("--facts", type=Path, default=paths.OUT)
    parser.add_argument("--report", required=True, type=Path)
    parser.add_argument("--tiles", help="조각 번호를 쉼표로 구분. 생략하면 지도 분할표 전체")
    args = parser.parse_args()
    wanted = args.tiles.split(",") if args.tiles else [t for group in map_zones().values() for t in group]
    if len(set(wanted)) != len(wanted) or any(grid.tile_id(*grid.parse(t)) != t for t in wanted):
        parser.error("중복 또는 잘못된 조각 번호")
    result = audit(args.site, args.facts, wanted)
    args.report.parent.mkdir(parents=True, exist_ok=True)
    tmp = args.report.with_name(args.report.name + f".{os.getpid()}.tmp")
    try:
        tmp.write_text(json.dumps(result, ensure_ascii=False, sort_keys=True))
        os.replace(tmp, args.report)
    finally:
        tmp.unlink(missing_ok=True)
    print(len(wanted), result["counts"])
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
