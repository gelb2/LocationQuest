"""구역을 도시의 구역 목록에 넣고, 조각 이름 자료(areas.json)를 지금 지도의 조각 전부로 다시 적는다.
  names.py <구역> <구역의 조각 작업 폴더> <바뀐 조각 수>
구역이 regions.json에 없으면 register_zone.py가 정한 이름·상자를 넣는다. 구역이 새로 들어왔거나 조각 파일이 바뀌었으면 regions_from_tiles.mjs로 구역 자료를 만든다."""
import json
import os
import subprocess
import sys
from pathlib import Path

os.environ["LQ_CITY"] = "seoul"
GAME = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(GAME / "tools" / "geography"))
import tile_areas  # noqa: E402
from acquire import encoded  # noqa: E402
from city import PUBLIC, REGIONS, regions  # noqa: E402

zone, work, changed = sys.argv[1], Path(sys.argv[2]), int(sys.argv[3])
listed, made = regions(), False
if not any(item["id"] == zone for item in listed):
    entry = json.loads((work / "register" / f"{zone}.json").read_text())
    rows = [json.dumps(item, ensure_ascii=False) for item in [*listed, {key: entry[key] for key in ("id", "title", "bbox")}]]
    REGIONS.write_text("[\n  " + ",\n  ".join(rows) + "\n]\n")
    made = True
if made or changed or not (PUBLIC / "data" / zone / "manifest.json").is_file():
    subprocess.run(["node", str(GAME / "tools/geography/regions_from_tiles.mjs"), zone], check=True, env={**os.environ, "LQ_CITY": "seoul"})
    made = True
tiles = PUBLIC / "tiles"
cache = Path(os.environ.get("LQ_FACTORY_CACHE") or GAME / ".terrain-cache") / "seoul"
areas = encoded(tile_areas.tile_areas(json.loads((tiles / "index.json").read_text()), tile_areas.city_dongs(cache)))
same = (tiles / "areas.json").read_bytes() == areas
if not same:
    (tiles / "areas.json").write_bytes(areas)
print(json.dumps({"구역자료": "새로 만듦" if made else "그대로", "동이름": "그대로" if same else "새로 적음", "조각": len(json.loads(areas)["tiles"])}, ensure_ascii=False))
