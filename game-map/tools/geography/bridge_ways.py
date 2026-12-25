#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["osmium==4.0.2", "pyproj==3.7.1"]
# ///
"""차가 다니는 길을 층 번호와 함께 표준 출력으로 낸다. deck-roads.mjs가 부른다. 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리

  uv run game-map/tools/geography/bridge_ways.py <OSM 파일> <격자 서쪽> <격자 북쪽>

줄마다 {"id", "over": 다리인지, "layer": 층, "lanes": 차로 수(기록이 없으면 0), "link": 연결로인지, "oneway", "path"}. 좌표는 격자 북서쪽 모서리에서 잰 동·남 미터다."""
import json
import sys

import osmium
from pyproj import Transformer

from bridge_ends import DRIVE


def number(text):
    try:
        return int(float(text))
    except (TypeError, ValueError):
        return 0


def main():
    path, west, north = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
    to = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True)
    for way in osmium.FileProcessor(path).with_locations().with_filter(osmium.filter.KeyFilter("highway")):
        if not way.is_way() or way.tags.get("highway") not in DRIVE or way.tags.get("tunnel", "no") != "no":
            continue
        points = [(n.lon, n.lat) for n in way.nodes if n.location.valid()]
        if len(points) < 2:
            continue
        xs, ys = to.transform([p[0] for p in points], [p[1] for p in points])
        tags, over = way.tags, way.tags.get("bridge", "no") != "no"
        print(json.dumps({"id": way.id, "over": over, "layer": number(tags.get("layer")) or int(over), "lanes": number(tags.get("lanes")), "link": tags["highway"].endswith("_link"),
                          "oneway": tags.get("oneway") in ("yes", "-1") or tags["highway"].endswith("_link") and tags.get("oneway") != "no", "back": tags.get("oneway") == "-1",
                          "path": [[round(x - west, 2), round(north - y, 2)] for x, y in zip(xs, ys)]}))


if __name__ == "__main__":
    main()
