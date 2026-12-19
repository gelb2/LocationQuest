"""Every tile of the national grid that touches Seoul's administrative boundary (the 행정동 file), one id per line group. Run with the geography interpreter.
Usage: seoul_tiles.py <행정동 geojson> -> prints a JSON list of tile ids."""
import json
import os
import sys
from pathlib import Path

os.environ.setdefault("LQ_CITY", "seoul")
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "geography"))
from shapely import union_all
from shapely.geometry import shape
from shapely.ops import transform

import tiles as grid

features = json.loads(Path(sys.argv[1]).read_text())["features"]
city = union_all([shape(item["geometry"]).buffer(0) for item in features if item["properties"].get("sido") == "11"])
projected = transform(grid.forward, city)
print(json.dumps(sorted((grid.tile_id(*tile) for tile in grid.covering(projected)), key=lambda key: tuple(map(int, key.split("_"))))))
