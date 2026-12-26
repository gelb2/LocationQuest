#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["numpy", "shapely==2.2.0", "pyproj==3.8.0", "pyshp==3.1.11", "osmium==4.4.0"]
# ///
"""강 위에 선 다리 밑에 빠진 한강 물을 채운다. 정본: design/TERRAIN-DATA-CANON.md#다리-밑의-물

  uv run game-map/tools/geography/water_under_decks.py <서울을 담은 .osm.pbf> [--dry]

DECKS에 적은 상판 밑에서 OpenStreetMap 물 면(한강 관계 152336)에 들고 조각의 물 면에 없는 자리를 조각의 한강 면에 더한다. 상판과 땅 높이, 수면 높이는 바꾸지 않는다. 여러 번 돌려도 결과가 같다."""
import argparse
import sys
from pathlib import Path

from shapely import make_valid
from shapely.ops import unary_union

sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import coordinates  # noqa: E402
import han_banks as H  # noqa: E402

DECKS = {"bridges/528:0"}  # 노량대교. 한강 남쪽 물 위를 따라가는 고가도로다
RELATION = "osm/relation/152336"
EDGE = .5  # 옛 물가와 새 물 사이의 실금을 닫는다(m)
LEAST = 200  # ㎡


def main():
    ask = argparse.ArgumentParser()
    ask.add_argument("pbf"), ask.add_argument("--dry", action="store_true")
    ask = ask.parse_args()
    tiles, found = H.Tiles(), {}
    for identity in tiles.index["tiles"]:
        decks = [row for row in tiles.read(identity, "mobility")["data"]["bridges"] if row["id"] in DECKS]
        if decks:
            surface = tiles.read(identity, "surface")
            if any(row.get("sourceId") == H.RIVER for row in surface["data"]["water"]):
                found[identity] = surface, decks
    near = unary_union([tiles.box(identity) for identity in found])
    water, _, _ = H.osm_shapes(ask.pbf, near)
    river = unary_union([geometry for identity, geometry, _, _ in water if identity == RELATION])
    old, packed, total = [], [], 0
    for identity, (surface, decks) in found.items():
        middle, rows = tiles.middle(identity), surface["data"]["water"]
        under = unary_union([H.outline({"ring": deck["ring"], "holes": deck.get("holes", [])}, middle) for deck in decks])
        wet = unary_union([H.outline(row, middle) for row in rows])
        # 상판에 닿은 마른 물을 덩어리째 채운다. 상판 가장자리에 물가가 생기지 않는다.
        dry = [part for part in H.polygons(river.intersection(tiles.box(identity)).difference(wet), LEAST) if part.intersection(under).area > part.area / 2]
        if not dry:
            continue
        total += sum(part.area for part in dry)
        print(identity, round(sum(part.area for part in dry)), "㎡")
        at = max((number for number, row in enumerate(rows) if row.get("sourceId") == H.RIVER), key=lambda number: H.outline(rows[number], middle).area)
        row = rows[at]
        whole = make_valid(unary_union([H.outline(row, middle), *[part.buffer(EDGE, join_style="mitre") for part in dry]])).intersection(tiles.box(identity))
        x, y = middle
        made = []
        for number, part in enumerate(sorted(H.polygons(whole, 20), key=lambda part: -part.area)):
            part = H.transform(part, lambda points: __import__("numpy").column_stack([points[:, 0] - x, y - points[:, 1]]))
            point = part.representative_point()
            item = {**{key: value for key, value in row.items() if key not in ("flows", "weirs")}, "ring": coordinates(part.exterior.coords),
                    "holes": [coordinates(hole.coords) for hole in part.interiors], "point": [round(point.x, 2), round(point.y, 2)]}
            if number:
                item["id"] = f"{row['id']}~deck{number}"
            else:
                item |= {key: row[key] for key in ("flows", "weirs") if key in row}
            made.append(item)
        rows[at:at + 1] = made
        if not ask.dry:
            bound, gone = len(tiles.index["tiles"][identity]["layers"]["surface"]) > 2, tiles.write(identity, "surface", surface)
            old += gone
            packed += [[identity, "surface"]] * (bound and bool(gone))
    print(f"더한 물 {total / 1e4:.2f}ha")
    if ask.dry or not old:
        return
    H.TILES.joinpath("index.json").write_bytes(H.encoded(tiles.index).rstrip(b"\n"))
    H.pack(packed)
    index = H.json.loads((H.TILES / "index.json").read_text())
    index["revision"] = H.sha256(H.encoded(index["tiles"])).hexdigest()
    (H.TILES / "index.json").write_bytes(H.encoded(index).rstrip(b"\n"))
    for path in old:
        path.unlink()


if __name__ == "__main__":
    main()
