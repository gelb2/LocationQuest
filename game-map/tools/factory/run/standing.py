"""대조표를 지도에 서 있는 조각에 맞춘다: 지도의 건물 하나하나에 설정이 나오고, 지도가 대장에서 읽은 층수와 높이를 대조표의 어림값이 덮지 않는다.
  standing.py <facts folder> <out folder> <tile folder>[:<tile folder>…] <tile,tile,…>
조각마다 <out>/<조각>.json.gz를 쓴다. 바꿀 것이 없는 조각(제작기가 대조표로 만든 조각)은 원본을 그대로 잇는다.
값의 순서: 대조표의 실측·대장 값(v r b o u) → 지도 조각의 대장 값(register_*) → 대조표의 어림값(n F N s l x …) → 지도 조각의 어림값.
지도 조각의 대장 값이라도 대조표가 같은 필지의 다른 건물(본동) 값이라고 밝힌 것은 쓰지 않는다: 경비실과 부속 건물이 본동 높이로 서 있던 것이 내려온다.
브이월드 높이가 층수로 설명되지 않으면(한 층 8m와 12m를 넘음) 지도 조각의 대장 값을 쓴다.
대조표에 없는 지도 건물은 지도 조각의 역할·층수·높이·연도로 한 줄을 만든다(from: "m"). 용도를 모르면 외벽은 shape의 이웃 투표가 정한다.
마지막 줄에 {"tiles": {<조각>: {"filled": n, "kept": n}}}를 찍는다."""
import gzip
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from compose_structures import centroid

WEST, NORTH, SIZE = 210240, 551040, 960
MEASURED = {"v", "r", "b", "o", "u"}
OTHER = "other_building_on_parcel"
USE = {"apartments": "공동주택", "house": "단독주택", "residential": "단독주택", "school": "교육연구시설", "kindergarten": "노유자시설", "university": "교육연구시설", "college": "교육연구시설",
       "commercial": "업무시설", "office": "업무시설", "government": "업무시설", "public": "업무시설", "retail": "판매시설", "hotel": "숙박시설", "church": "종교시설", "temple": "종교시설",
       "cathedral": "종교시설", "religious": "종교시설", "hospital": "의료시설", "industrial": "공장", "warehouse": "창고시설", "parking": "자동차관련시설", "train_station": "운수시설", "transportation": "운수시설"}


def layer(roots, tile, name):
    for root in roots:
        listing = Path(root) / "index.json"
        if not listing.is_file():
            continue
        entry = json.loads(listing.read_text())["tiles"].get(tile)
        if entry:
            base = Path(root) / tile / f"{name}-{entry['layers'][name][0][:12]}.json"
            path = base.with_name(base.name + ".gz") if base.with_name(base.name + ".gz").is_file() else base
            raw = path.read_bytes()
            return json.loads(gzip.decompress(raw) if path.suffix == ".gz" else raw)["data"]
    return None


def area(ring):
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:]))) / 2


def made_up(tile, key, parts):
    """대조표에 없는 지도 건물 한 채의 줄."""
    first = max(parts, key=lambda item: area(item["ring"]))
    ring, (east, south) = first["ring"], map(int, tile.split("_"))
    x, z = first.get("point") or centroid(ring)
    walls = sorted(((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2, i) for i, (a, b) in enumerate(zip(ring, ring[1:])))
    a, b = ring[walls[-1][1]], ring[walls[-1][1] + 1]
    floors = first.get("floors") or max(1, round((first["heightM"] - .6) / 3.2))
    value = lambda item, state="끝남": {"use": item, "from": "m" if item is not None else None, "seen": [], "state": state if item is not None else "찾는 중"}
    return {"id": {"pnu": None, "gisNo": None, "center": [WEST + SIZE * (east + .5) + x, NORTH - SIZE * (south + .5) - z], "areaM2": round(sum(area(p["ring"]) for p in parts)), "dong": None},
            "outline": {"use": "m", "ring": None, "seen": []}, "floors": value(floors), "height": value(first["heightM"]),
            "roof": value({"hanok": "hanok", "pitched": "gable"}.get(first.get("roof"), "flat")) | {"from": "k", "material": None},
            "use": value(first.get("use") or USE.get(first.get("role"))), "structure": value(first.get("structure")) | {"text": None}, "approved": value(str(first["year"]) + "-01-01" if first.get("year") else None),
            "name": value(first.get("name")), "address": value(None), "entrance": {"use": {"point": [round((a[0] + b[0]) / 2, 2), round((a[1] + b[1]) / 2, 2)], "wall": walls[-1][1], "form": None, "level": None, "role": None}, "from": "w", "seen": [], "state": "찾는 중"},
            "lift": value(None), "shops": {"first": sum(1 for shop in first.get("shops", []) if shop and shop[0] == 1), "top": 0, "kinds": []}, "colours": {"wall": None, "wallMaterial": None, "roof": None},
            "empty": [], "notes": ["지도 조각에만 있는 건물"], "find": {"items": ["entrance"]}, "x": {"kind": key.split("/")[0], "ring": [p["ring"] for p in parts], "holes": [p.get("holes") or [] for p in parts]}}


def join(job):
    tile, folder, out, roots = job
    source, target = Path(folder) / f"{tile}.json.gz", Path(out) / f"{tile}.json.gz"
    facts, data = json.loads(gzip.open(source).read()), layer(roots, tile, "structures")
    dropped = False
    for key in json.loads(os.environ.get("LQ_FACTS_DROP") or "[]"):  # 헐렸거나 다시 지은 건물은 옛 대조표 줄을 버린다(corrections.mjs)
        dropped = facts["buildings"].pop(key, None) is not None or dropped
    filled = kept = 0
    parts = {}
    for item in (data or {"buildings": []})["buildings"]:
        if len(item.get("ring") or []) >= 4:
            parts.setdefault(item["sourceId"], []).append(item)
    for key, items in parts.items():
        entry, item = facts["buildings"].get(key), items[0]
        if entry is None:
            facts["buildings"][key] = made_up(tile, key, items)
            filled += 1
            continue
        if not str(item.get("heightQuality", "")).startswith("register"):
            continue
        if OTHER in json.dumps([entry.get("floors"), entry.get("height")]):
            continue
        height, storeys = entry.get("height") or {}, (entry.get("floors") or {}).get("use") or 1
        if height.get("from") == "v" and (height.get("use") or 0) > storeys * 8 + 12 and item["heightM"] <= storeys * 8 + 12:
            entry["height"] = {**height, "use": item["heightM"], "was": height["use"], "wasFrom": "v", "from": "m"}
            kept += 1
            continue
        changed = False
        for name, now in (("floors", item.get("floors")), ("height", item["heightM"])):
            held = entry.get(name) or {}
            if now and held.get("from") not in MEASURED and held.get("use") != now:
                entry[name] = {**held, "use": now, "was": held.get("use"), "wasFrom": held.get("from"), "from": "m"}
                changed = True
        kept += changed
    part = target.with_name(f"{target.name}.{os.getpid()}.part")
    if filled or kept or dropped:
        part.write_bytes(gzip.compress(json.dumps(facts, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode(), 6, mtime=0))
    else:
        os.link(source, part)
    os.replace(part, target)
    return tile, {"filled": filled, "kept": kept}


if __name__ == "__main__":
    folder, out, roots, tiles = sys.argv[1], sys.argv[2], sys.argv[3].split(":"), sys.argv[4].split(",")
    Path(out).mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(4) as pool:
        print(json.dumps({"tiles": dict(pool.map(join, [(tile, folder, out, roots) for tile in tiles]))}))
