# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""표본 건물마다 사진을 볼 자리와 방향을 정한다. 규칙은 하나다: 2024년 뒤에 찍은 자리 가운데 그 건물이 먼저 보이고 거리가 높이의 1.2배(10m 이상)에 가장 가까운 곳.

  views.py <원천 폴더> <sample.json> <near.json> <views.json>"""
from collections import Counter
import json
from math import atan2, degrees
from pathlib import Path
import sys

from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

from audit import Audit
from raw import Raw, to_grid


def panoramas(value):
    """응답 어디에 있든 지금 촬영 지점(좌표와 날짜가 있는 것). 옛 촬영(past)은 뺀다."""
    if isinstance(value, dict):
        if value.get("shot_date") and value.get("wgsx"):
            yield value
        for key, item in value.items():
            if key != "past":
                yield from panoramas(item)
    elif isinstance(value, list):
        for item in value:
            yield from panoramas(item)


def main(cache, sample, near, out):
    listed, heard = json.loads(Path(sample).read_text()), json.loads(Path(near).read_text())
    truth = Raw(cache, Audit(Path("."), Path(cache)).zone(listed["zone"]))
    keys = list(truth.buildings)
    tree, views = STRtree([truth.buildings[key]["outline"] for key in keys]), []
    for item in listed["buildings"]:
        outline = Polygon(item["ring"])
        want, choices = max(10, 1.2 * ((item["height"] or [0])[0] or (item["floors"][0] or 2) * 3.2)), []
        for shot in {one["id"]: one for one in panoramas(heard.get(item["id"], {}))}.values():
            x, y = to_grid(shot["wgsx"], shot["wgsy"])
            spot, seen = Point(x, y), Counter()
            for part in (.1, .3, .5, .7, .9):
                corner = outline.exterior.interpolate(part, normalized=True)
                line = LineString([spot, corner])
                first = min(((line.intersection(tree.geometries[index]).distance(spot), keys[index]) for index in tree.query(line, predicate="intersects")), default=(0, None))
                seen[first[1]] += 1
            distance = spot.distance(outline)
            if seen[item["id"]] >= 1 and distance > 1 and shot["shot_date"] >= "2024":
                middle = outline.centroid
                choices.append((abs(distance - want), {"id": item["id"], "panoid": shot["id"], "pan": round(degrees(atan2(middle.x - x, middle.y - y)) % 360, 1), "lat": shot["wgsy"], "lon": shot["wgsx"],
                                "distance": round(distance, 1), "corners": seen[item["id"]], "shot": shot["shot_date"][:10], "street": shot.get("st_name"), "want": round(want, 1)}))
        views.append(min(choices, key=lambda one: one[0])[1] if choices else {"id": item["id"], "panoid": None, "reason": f"보이는 촬영 지점 없음(본 지점 {len(list(panoramas(heard.get(item['id'], {}))))})"})
    Path(out).write_text(json.dumps(views, ensure_ascii=False, indent=1))
    for view in views:
        print(view)


if __name__ == "__main__":
    main(*sys.argv[1:])
