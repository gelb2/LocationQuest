#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["numpy", "shapely==2.2.0", "pyproj==3.8.0", "pyshp==3.1.11", "osmium==4.4.0"]
# ///
"""받은 범위에서 선이 빠져 버려진 OSM 녹지 관계를 서울 조각에 채운다. 정본: design/TERRAIN-DATA-CANON.md#한강-물가

  uv run game-map/tools/geography/lost_relations.py <서울을 담은 .osm.pbf> [--dry]

관계의 면이 500㎡ 넘게 드는데 그 관계의 항목이 없는 조각에만, 조각을 만들 때와 같은 규칙(물을 빼고 0.35m로 단순하게)으로 더한다.
버려진 물 관계는 수치지도와 서울시 하천 윤곽이 이미 덮고 있어 채우지 않는다. han_banks.py를 모두 돌린 뒤에 쓴다."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import sys

from shapely import unary_union
from shapely.geometry import box

sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import coordinates, polygon_parts  # noqa: E402
from han_banks import TILES, Tile, Tiles, encoded, osm_shapes, outline, pack  # noqa: E402

LEAST = 500  # 이보다 적게 걸친 조각은 조각을 만들 때도 부스러기다(㎡)


def main():
    ask = argparse.ArgumentParser()
    ask.add_argument("pbf"), ask.add_argument("--dry", action="store_true")
    ask, tiles, old, packed, total = ask.parse_args(), Tiles(), [], [], Counter()
    everywhere = unary_union([tiles.box(identity) for identity in tiles.index["tiles"]])
    green = osm_shapes(ask.pbf, everywhere)[1]
    green = [row for row in green if "/relation/" in row[0] and "building" not in row[2]]
    half = tiles.grid["size"] / 2
    square = box(-half, -half, half, half)
    for identity in tiles.index["tiles"]:
        area, middle = tiles.box(identity), tiles.middle(identity)
        near = [row for row in green if row[1].intersects(area) and row[1].intersection(area).area > LEAST]
        if not near:
            continue
        surface = tiles.read(identity, "surface")
        data, place, count = surface["data"], Tile(tiles, identity, area, box(0, 0, 0, 0)), 0
        wet, known = unary_union([outline(row, middle) for row in data["water"]]), {row.get("sourceId") for row in data["green"] if "~bank:" not in row["id"]}
        for sid, geometry, tags, version in near:
            if sid in known:
                continue
            # 물가를 고칠 때 드러난 땅에 먼저 넣은 몫은 뺀다.
            banks = [outline(row, middle) for row in data["green"] if row.get("sourceId") == sid]
            shown = geometry.intersection(area).difference(unary_union([wet, *banks]))
            for number, part in enumerate(part for part in polygon_parts(place.local(shown), square, .35) if part.area >= 1):
                point = part.representative_point()
                data["green"].append({"id": f"{sid}:{number}", "source": "osm", "sourceId": sid, "sourceVersion": version, **({"name": tags["name"]} if "name" in tags else {}), "ring": coordinates(part.exterior.coords),
                                      "holes": [coordinates(hole.coords) for hole in part.interiors], "point": [round(point.x, 2), round(point.y, 2)], "role": tags.get("leisure", tags.get("natural", "green"))})
                count += 1
                total["녹지 ㎡"] += round(part.area)
        if not count:
            continue
        total.update({"조각": 1, "녹지": count})
        if not ask.dry:
            bound, gone = len(tiles.index["tiles"][identity]["layers"]["surface"]) > 2, tiles.write(identity, "surface", surface)
            old, packed = old + gone, packed + [[identity, "surface"]] * (bound and bool(gone))
    print(dict(total))
    if ask.dry:
        return
    (TILES / "index.json").write_bytes(encoded(tiles.index).rstrip(b"\n"))
    pack(packed)
    index = json.loads((TILES / "index.json").read_text())
    index["revision"] = sha256(encoded(index["tiles"])).hexdigest()
    (TILES / "index.json").write_bytes(encoded(index).rstrip(b"\n"))
    for path in old:
        path.unlink()


if __name__ == "__main__":
    main()
