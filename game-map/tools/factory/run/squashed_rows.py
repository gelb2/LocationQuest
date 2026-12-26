"""지도에 선 건물 가운데 층수와 높이가 함께 있을 수 없는 짝(facts/rules.py squashed)을 찾아 고친 값을 new-buildings.json에 더한다.
정본: design/TERRAIN-DATA-CANON.md

  python run/squashed_rows.py <도시 폴더>

값은 대조표 규칙(facts/entry.py settle_squashed)이 정한다. 이미 적힌 건물은 그대로 둔다. 윤곽이 10㎡가 안 되는 헛도형은 고치지 않고 번호만 찍는다."""
import collections
import gzip
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from facts import replaced, rules  # noqa: E402
from facts import tile as facts_tile  # noqa: E402


def area(ring):
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))) / 2


def structures(site, tile, index):
    file = site / "tiles" / tile / f"structures-{index[tile]['layers']['structures'][0][:12]}.json"
    return json.loads(file.read_text() if file.exists() else gzip.open(f"{file}.gz", "rt", encoding="utf-8").read())["data"]["buildings"]


def main():
    site, path = Path(sys.argv[1]), HERE / "new-buildings.json"
    listed = json.loads(path.read_text())
    known = {one["key"] for one in listed["buildings"]}
    for name in ("overlapped", "on-road", "demolished"):  # 뺄 건물은 고치지 않는다
        if (HERE / f"{name}.json").exists():
            known |= {row["id"].rsplit(":", 1)[0].split("@")[0] for rows in json.loads((HERE / f"{name}.json").read_text())["tiles"].values() for row in rows}
    index = json.loads((site / "tiles/index.json").read_text())["tiles"]
    wrong, slivers = collections.defaultdict(dict), []
    for tile in index:
        parts = collections.defaultdict(list)
        for item in structures(site, tile, index):
            parts[item["sourceId"]].append(item)
        for key, items in parts.items():
            if key in known or not rules.squashed(items[0]["heightM"], items[0].get("floors")):
                continue
            if sum(area(item["ring"]) for item in items) < 10:
                slivers.append(key)
            else:
                wrong[tile][key] = items[0]
    replaced.applied = lambda tile, path=None: []  # 지금 지도에 선 건물의 값만 묻는다
    resources, rows, left = facts_tile.Resources(), [], []
    for tile, items in sorted(wrong.items()):
        entries = facts_tile.build_tile(*map(int, tile.split("_")), resources)
        for key, item in sorted(items.items()):
            entry = entries.get(key)
            floors, height = (entry[field]["use"] for field in ("floors", "height")) if entry else (None, None)
            if not entry or rules.squashed(height, floors) or (floors, height) == (item["floors"], item["heightM"]):
                left.append(key)
                continue
            source = entry["height"]["from"]
            quality = item["heightQuality"] if height == item["heightM"] else "register_height" if source in ("r", "b", "o") else "display_estimate"
            rows.append({"key": key, "tile": tile, **({"name": item["name"]} if item.get("name") else {}), "floors": floors, "heightM": round(height, 2), "heightQuality": quality})
    head, tail = path.read_text().rstrip().rsplit("\n]", 1)
    if rows:
        path.write_text(head + ",\n" + ",\n".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in rows) + "\n]" + tail + "\n")
    print(json.dumps({"더한줄": len(rows), "못고침": left, "헛도형": slivers}, ensure_ascii=False))


if __name__ == "__main__":
    main()
