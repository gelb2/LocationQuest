"""항공 사진에서 빈 땅이나 공사장으로 확인한 옛 건물을 demolished.json에 적는다. 정본: design/TERRAIN-DATA-CANON.md

  python run/demolished_rows.py <지붕 판정.ndjson.gz> <도시 폴더>

지붕 판정은 sources/presence_list.py의 결과다. 줄마다 key, tile, label, kind와 함께 따로 볼 까닭(aside: 새 사용승인, 전용 모형, 이름)을 읽는다.
빼는 것은 label이 gone이고 kind가 빈 땅이나 공사장이며 aside가 없는 것뿐이다. 다른 목록(overlapped.json, on-road.json, new-buildings.json)에 이미 적힌 건물은 그 목록에 맡긴다.
코스와 코드에 번호가 적힌 건물도 남긴다. 광고 자리가 가리키는 건물은 뺀다: 지도를 구운 뒤 광고 자리를 다시 뽑는다."""
import collections
import gzip
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from squashed_rows import structures  # noqa: E402

NOTE = ("헐려서 지금은 없는 건물. tiles는 뺄 도형, left는 빼지 않은 건물의 수다. 건축물대장에 주건축물이 없고 폐쇄말소대장에 말소 기록이 있으며 2024 수치지도와 OSM에도 윤곽이 없는 옛 건물 가운데, "
        "항공 사진에서 지붕이 있을 확률(roof)이 0.15보다 낮고 빈 땅이나 공사장으로 보이는 것만 뺀다.")


def written():
    """코스와 코드에 적힌 건물 번호. references.mjs가 훑는 곳에서 광고 자리(public/ads)만 뺀 것이다."""
    repo, found = HERE.parents[3], set()
    for place in ("db/places", "game-map/geodata", "game-map/src", "game-mode/src"):
        for path in (repo / place).rglob("*"):
            if path.suffix in (".js", ".mjs", ".json") and not path.name.endswith(".test.js"):
                found |= set(re.findall(r"gis_buildings/\d+", path.read_text(encoding="utf-8")))
    return found


def own(number):
    return number.rsplit(":", 1)[0].split("@")[0]


def main():
    judged, site = [json.loads(line) for line in gzip.open(sys.argv[1], "rt", encoding="utf-8")], Path(sys.argv[2])
    listed = {name: json.loads((HERE / f"{name}.json").read_text()) for name in ("overlapped", "on-road", "new-buildings")}
    taken = {own(row["id"]) for name in ("overlapped", "on-road") for rows in listed[name]["tiles"].values() for row in rows}
    taken |= {own(row.get("by") or "") for rows in listed["overlapped"]["tiles"].values() for row in rows} | {own(key) for key in listed["overlapped"]["take"]}
    taken |= {key for one in listed["new-buildings"]["buildings"] for key in [one["key"], *one.get("gone", [])]}
    index = json.loads((site / "tiles/index.json").read_text())["tiles"]
    pointed = written()
    left, wanted = collections.Counter(), collections.defaultdict(dict)
    for row in judged:
        why = row["aside"] or (None if row["label"] == "gone" and row["kind"] in ("빈 땅", "공사장") else "사진에서 헐렸다고 가리지 못함") or ("다른 목록에 있음" if row["key"] in taken else "코스나 코드에서 가리킴" if row["key"] in pointed else None)
        if why:
            left[why] += 1
            continue
        col, line = map(int, row["tile"].split("_"))
        for tile in (f"{col + i}_{line + j}" for i in (-1, 0, 1) for j in (-1, 0, 1)):
            if tile in index:
                wanted[tile][row["key"]] = row
    tiles = {}
    for tile in sorted(wanted):
        rows = [{"id": item["id"], "why": wanted[tile][item["sourceId"]]["kind"], "roof": wanted[tile][item["sourceId"]]["pRoof"]} for item in structures(site, tile, index) if item["sourceId"] in wanted[tile]]
        if rows:
            tiles[tile] = sorted(rows, key=lambda row: row["id"])
    head = {"v": 1, "note": NOTE, "seen": "2026-12-25", "left": dict(left.most_common())}
    body = ",\n".join(f"  {json.dumps(tile)}: {json.dumps(rows, ensure_ascii=False, separators=(',', ':'))}" for tile, rows in tiles.items())
    (HERE / "demolished.json").write_text(json.dumps(head, ensure_ascii=False, indent=1)[:-2] + ',\n "tiles": {\n' + body + "\n }\n}\n")
    print(json.dumps({"뺄도형": sum(map(len, tiles.values())), "뺄건물": len({own(row["id"]) for rows in tiles.values() for row in rows}), "조각": len(tiles), "남긴건물": head["left"]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
