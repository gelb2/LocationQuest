#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["osmium==4.0.2", "pyproj==3.7.1"]
# ///
"""다리를 건너 땅으로 내려서는 길을 표준 출력으로 낸다. bridge-ramps.mjs가 부른다. 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리

  uv run game-map/tools/geography/bridge_ends.py <OSM 파일> <격자 서쪽> <격자 북쪽>

읽는 자료: OpenStreetMap에서 차가 다니는 길. bridge=yes 길의 끝 점이 땅 위 길과 같은 점이면 그 다리로 이어지는 길이다.
줄마다 {"in": 끝에서 다리 안쪽으로 80m, "out": 끝에서 땅 위 길로 150m, "wide": 폭}. 좌표는 격자 북서쪽 모서리에서 잰 동·남 미터."""
import collections
import json
import math
import sys

import osmium
from pyproj import Transformer

DRIVE = {"motorway": 3, "trunk": 3, "primary": 3, "secondary": 2, "tertiary": 2, "unclassified": 2, "residential": 2, "living_street": 1, "service": 1, "busway": 1,
         "motorway_link": 1, "trunk_link": 1, "primary_link": 1, "secondary_link": 1, "tertiary_link": 1}


def main():
    path, west, north = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
    to = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True)
    ways, at, meets = {}, {}, collections.defaultdict(list)
    for way in osmium.FileProcessor(path).with_locations().with_filter(osmium.filter.KeyFilter("highway")):
        if not way.is_way() or way.tags.get("highway") not in DRIVE:
            continue
        nodes = [n.ref for n in way.nodes if n.location.valid()]
        if len(nodes) < 2:
            continue
        for n in way.nodes:
            if n.location.valid() and n.ref not in at:
                at[n.ref] = (n.lon, n.lat)
        tags, lanes = way.tags, way.tags.get("lanes", "")
        count = int(lanes) if lanes.isdigit() else DRIVE[tags["highway"]] * (1 if tags.get("oneway") == "yes" or tags["highway"].endswith("_link") else 2 if DRIVE[tags["highway"]] > 1 else 1.6)
        ways[way.id] = (nodes, tags.get("bridge", "no") != "no", tags.get("tunnel", "no") != "no", max(4, count * 3.3))
    xs, ys = to.transform([p[0] for p in at.values()], [p[1] for p in at.values()])
    at = {ref: (x - west, north - y) for ref, x, y in zip(at, xs, ys)}
    for id, (nodes, *_) in ways.items():
        meets[nodes[0]].append(id)
        meets[nodes[-1]].append(id)
        for ref in nodes[1:-1]:
            meets[ref].append(id)

    def walk(start, id, reach, over):
        """한 점에서 길을 따라 간다. 길이 끝나면 같은 종류(다리·땅) 가운데 가장 곧은 길로 옮긴다."""
        points, long, node, seen = [at[start]], 0, start, set()
        while id is not None and long < reach:
            seen.add(id)
            nodes = ways[id][0]
            run = nodes[nodes.index(node):] if node != nodes[-1] else nodes[::-1]
            for ref in run[1:]:
                long += math.dist(points[-1], at[ref])
                if at[ref] != points[-1]:
                    points.append(at[ref])
                node = ref
                if long >= reach:
                    break
            if len(points) < 2:
                break
            (ax, ay), (bx, by) = points[-2:]
            best, id = .5, None
            for other in meets[node]:
                nodes = ways[other][0]
                if other in seen or ways[other][1] != over or ways[other][2] or node not in (nodes[0], nodes[-1]):
                    continue
                (cx, cy) = at[nodes[1] if node == nodes[0] else nodes[-2]]
                turn = ((bx - ax) * (cx - bx) + (by - ay) * (cy - by)) / ((math.hypot(bx - ax, by - ay) * math.hypot(cx - bx, cy - by)) or 1)
                if turn > best:
                    best, id = turn, other
        return [[round(x, 2), round(y, 2)] for x, y in points]

    for id, (nodes, over, _, wide) in ways.items():
        if not over:
            continue
        for node in {nodes[0], nodes[-1]}:
            for other in meets[node]:
                if ways[other][1] or ways[other][2]:
                    continue
                line, ground = ways[other][0], ways[other]
                # 땅 위 길의 가운데 점에 닿으면 양쪽으로 간다.
                for piece in ([line] if node in (line[0], line[-1]) else [line[line.index(node):], line[:line.index(node) + 1]]):
                    keep, ways[other] = ways[other], (piece, *ground[1:])
                    out = walk(node, other, 150, False)
                    ways[other] = keep
                    if len(out) > 1:
                        print(json.dumps({"in": walk(node, id, 80, True), "out": out, "wide": round(wide, 1)}))


if __name__ == "__main__":
    main()
