"""새 건물(new-buildings.json)을 대조표 사본에 넣는다. 외벽 설정(shape/index.mjs)이 이 사본을 읽어 새 건물의 벽, 입구, 간판을 정한다.

  python run/new_building_facts.py <대조표 폴더> <결과 폴더> [new-buildings.json] [--standing <고친 도시의 tiles 폴더>] [--also <둘째 대조표 폴더>]

--standing을 주면 그 지도에 선 건물만 남긴다. 대조표에 없는 건물의 줄은 --also에서 채운다. 대조표는 지금 지도를 구운 것을 준다: 다시 만든 대조표에는 헐린 집이 되살아나고 새로 선 탑이 빠져 있을 수 있다.

새 건물이 있는 조각만 고쳐 쓰고 나머지 조각은 그대로 잇는다(하드 링크). 뺀 옛 도형의 1층 상가는 같은 지번에 있던 것이라 새 건물로 옮긴다."""
import argparse
import collections
import copy
import gzip
import json
import os
from pathlib import Path

EMPTY = {"id": {}, "outline": {"use": "n"}, "floors": {}, "height": {}, "roof": {}, "use": {}, "structure": {}, "approved": {}, "name": {}, "address": None, "entrance": None, "lift": None, "shops": None,
         "colours": {"wall": None, "wallMaterial": None, "roof": None}, "empty": [], "notes": [], "find": {"items": [], "look": None}, "x": {}}


def standing_keys(tiles, tile):
    digest = json.loads((tiles / "index.json").read_text())["tiles"][tile]["layers"]["structures"][0][:12]
    file = tiles / tile / f"structures-{digest}.json"
    text = file.read_text() if file.exists() else gzip.open(f"{file}.gz", "rt", encoding="utf-8").read()
    return {item["sourceId"] for item in json.loads(text)["data"]["buildings"]}


def main():
    ask = argparse.ArgumentParser()
    ask.add_argument("source", type=Path)
    ask.add_argument("out", type=Path)
    ask.add_argument("listed", nargs="?", type=Path, default=Path(__file__).parent / "new-buildings.json")
    ask.add_argument("--standing", type=Path)
    ask.add_argument("--also", type=Path)
    given = ask.parse_args()
    source, out = given.source, given.out
    listed = json.loads(given.listed.read_text())["buildings"]
    overlapped = json.loads((Path(__file__).parent / "overlapped.json").read_text())
    own = lambda number: number.rsplit(":", 1)[0]
    takes = collections.defaultdict(list)
    for number, row in overlapped["take"].items():
        takes[row["tile"]].append((own(number), row))
    by_tile = collections.defaultdict(list)
    for one in listed:
        by_tile[one["tile"]].append(one)
    out.mkdir(parents=True, exist_ok=True)
    for path in source.glob("*_*.json.gz"):
        target = out / path.name
        target.unlink(missing_ok=True)
        tile = path.name.split(".")[0]
        if not given.standing and tile not in by_tile and tile not in takes and tile not in overlapped["tiles"]:
            os.link(path, target)
            continue
        body = json.loads(gzip.open(path).read())
        known = body["buildings"]
        stands = standing_keys(given.standing, tile) if given.standing else None
        if given.also:
            more = json.loads(gzip.open(given.also / path.name).read())["buildings"]
            for key in (stands or set()) | {one["key"] for one in by_tile[tile]}:
                if key not in known and key in more:
                    known[key] = more[key]
        # 뺀 도형의 1층 상가와 준공 연도는 그 자리에 남는 건물로 옮긴다.
        for row in overlapped["tiles"].get(tile, []):
            old, stay = known.get(own(row["id"])), known.get(own(row.get("by") or ""))
            if old and stay and old is not stay:
                shops = stay["x"].setdefault("groundShops", [])
                shops += [shop for shop in old["x"].get("groundShops") or [] if shop["id"] not in {each["id"] for each in shops}]
        for key, row in takes[tile]:
            if key in known:
                for name, value in (("approved", str(row["year"])), ("name", row.get("name"))):
                    if value and not (known[key].get(name) or {}).get("use"):
                        known[key][name] = {**(known[key].get(name) or {}), "use": value, "from": "r"}
        for one in by_tile[tile]:
            olds = [known.pop(key) for key in one.get("gone", []) if key in known]
            entry = copy.deepcopy(known.get(one["key"]) or EMPTY)
            if not one.get("parts"):  # 윤곽은 그대로 두고 층수와 높이만 고치는 줄
                for name, value in (("floors", one["floors"]), ("height", one["heightM"])):
                    entry[name] = {**(entry.get(name) or {}), "use": value, "from": "r"}
                known[one["key"]] = entry
                continue
            put = lambda name, value: entry.update({name: {**(entry.get(name) or {}), "use": value, "from": (entry.get(name) or {}).get("from") or "r"}})
            for name, value in (("floors", one["floors"]), ("height", one["heightM"]), ("use", one.get("use")), ("structure", one.get("structure")), ("approved", str(one["year"]) if one.get("year") else None), ("name", one.get("name")), ("roof", "flat")):
                if value is not None:
                    put(name, value)
            xs = [p for part in one["parts"] for p in part["ring"]]
            entry["id"] = {**(entry.get("id") or {}), "areaM2": round(sum(abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p["ring"], p["ring"][1:]))) / 2 for p in one["parts"]))}
            x = entry["x"]
            x.setdefault("kind", one["key"].split("/")[0])
            x["ring"], x["holes"] = [p["ring"] for p in one["parts"]], [p["holes"] for p in one["parts"]]
            for name in ("heritage", "venue", "redevelopment", "osmIds", "groundShops", "pois", "planning", "osmParts", "landmark"):
                x.setdefault(name, [])
            for name in ("register", "permit", "apartment"):
                x.setdefault(name, None)
            x.setdefault("otherBuilding", {"old": False, "narrow": False})
            shops = {s["id"]: s for old in olds for s in (old["x"].get("groundShops") or [])}
            x["groundShops"] += [s for key, s in shops.items() if key not in {t["id"] for t in x["groundShops"]}]
            if not (entry["id"].get("center")):
                c, r = map(int, tile.split("_"))
                e, n = 210240 + (c + .5) * 960, 551040 - (r + .5) * 960
                entry["id"]["center"] = [round(e + sum(p[0] for p in xs) / len(xs), 1), round(n - sum(p[1] for p in xs) / len(xs), 1)]
            known[one["key"]] = entry
        if stands is not None:
            body["buildings"] = {key: entry for key, entry in known.items() if key in stands}
        target.write_bytes(gzip.compress(json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode(), 6))
    print(json.dumps({"tiles": len(by_tile), "buildings": len(listed)}))


if __name__ == "__main__":
    main()
