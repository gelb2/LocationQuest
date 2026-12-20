"""Puts a zone whose tiles were made into the city's region list, the tiles' region origins and the area names, generically (no zone is named here).
Run with the geography interpreter against the copy of the tools in F/run/shadow:
  register_zone.py <shadow game-map> <zone> <landmarks.json> <tiles folder> <out folder> <raw folder>
Writes <out>/regions.json (the city's list with this zone added), <out>/<zone>.json (the zone's frame: id, box, origin), and, in the tiles folder, index.json with the
`regions` origins of every listed region and areas.json with the region title over the cells inside its box and the 행정동 name elsewhere.
The zone's box is as large as the median of the listed regions' boxes, centred on the zone's landmarks (on the tile with the most buildings when it has none).
The title is the one in geodata/cities/seoul/zone-names.json, else the 행정동 that holds the centre. The repository's own files are not touched."""
import json
import os
import statistics
import sys
from pathlib import Path

top = Path(sys.argv[1])
os.environ["LQ_CITY"] = "seoul"
sys.path.insert(0, str(top / "tools" / "geography"))
from shapely.geometry import Point, shape

import tile_areas
import tiles as grid
from acquire import encoded
from city import CITY, REGIONS, regions as listed

zone, landmarks_file, folder, out = sys.argv[2], Path(sys.argv[3]), Path(sys.argv[4]), Path(sys.argv[5])
raw = Path(sys.argv[6])
index = json.loads((folder / "index.json").read_text())
regions = listed()
landmarks = json.loads(landmarks_file.read_text())
if landmarks:
    center = [sum(p[0] for p in landmarks) / len(landmarks), sum(p[1] for p in landmarks) / len(landmarks)]
else:
    # The middle of a district can be a mountain top: the zone opens over the tile with the most buildings.
    center = list(grid.backward(*grid.center(*grid.parse(max(index["tiles"], key=lambda tile: index["tiles"][tile]["layers"]["structures"][1])))))
widths = [region["bbox"][2] - region["bbox"][0] for region in regions] or [0.0128]
heights = [region["bbox"][3] - region["bbox"][1] for region in regions] or [0.009]
half_w, half_h = statistics.median(widths) / 2, statistics.median(heights) / 2
dong = next((name for name, outline in tile_areas.city_dongs(raw) if outline.contains(Point(*grid.forward(*center)))), zone)
named = REGIONS.parent / "zone-names.json"
title = (json.loads(named.read_text()) if named.is_file() else {}).get(zone, dong)
entry = {"id": zone, "title": title, "bbox": [round(center[0] - half_w, 6), round(center[1] - half_h, 6), round(center[0] + half_w, 6), round(center[1] + half_h, 6)]}
if not any(region["id"] == zone for region in regions):
    regions = regions + [entry]
else:
    entry = next(region for region in regions if region["id"] == zone)
out.mkdir(parents=True, exist_ok=True)
(out / "regions.json").write_bytes((json.dumps(regions, ensure_ascii=False, indent=1) + "\n").encode())
frame = {"id": zone, "title": entry["title"], "bbox": entry["bbox"], "origin": [round(center[0], 6), round(center[1], 6)], "projection": "EPSG:5186"}
(out / f"{zone}.json").write_bytes((json.dumps(frame, ensure_ascii=False, indent=1) + "\n").encode())
# The shadow copy of the repository's list now holds the zone, so the map's own area naming sees it.
REGIONS.write_text((out / "regions.json").read_text())
(REGIONS.parent / f"{zone}.json").write_text((out / f"{zone}.json").read_text())
index["regions"] = {region["id"]: [round(v, 3) for v in grid.forward(*json.loads((REGIONS.parent / f"{region['id']}.json").read_text())["origin"])]
                    for region in listed() if (REGIONS.parent / f"{region['id']}.json").is_file()}
(folder / "index.json").write_bytes(encoded(index))
areas = tile_areas.tile_areas(index, tile_areas.city_dongs(raw))
(folder / "areas.json").write_bytes(encoded(areas))
print(json.dumps({"zone": zone, "title": entry["title"], "bbox": entry["bbox"], "origin": frame["origin"], "regions": len(regions), "areaNames": len(areas["names"]) - 1}, ensure_ascii=False))
