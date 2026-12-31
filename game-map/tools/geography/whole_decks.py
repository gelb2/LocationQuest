#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["numpy", "shapely==2.2.0", "pyproj==3.8.0", "pyshp==3.1.11", "osmium==4.4.0"]
# ///
"""조각 밖 160m 변에서 잘린 공식 다리 상판을 윤곽 끝까지 늘린다. 정본: design/TERRAIN-DATA-CANON.md#한강-물가

  uv run game-map/tools/geography/whole_decks.py <TL_SPOT_BRIDGE.zip> bridges/306 bridges/503

번호와 높이(deckY)는 그대로 두고 고리만 바꾼다. 나머지를 이웃 조각의 상판이나 고가 띠가 이미 덮는 다리에는 쓰지 않는다."""
import json
from hashlib import sha256
from pathlib import Path
import sys

from shapely import make_valid, transform
from shapely.geometry import shape

sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import coordinates  # noqa: E402
from han_banks import TILES, Tiles, encoded, pack  # noqa: E402
from zipped import zipped_reader  # noqa: E402


def main():
    outlines, tiles, old, packed = zipped_reader(sys.argv[1], encoding="cp949"), Tiles(), [], []
    whole = {name: make_valid(shape(outlines.shape(int(name.split("/")[1])).__geo_interface__)) for name in sys.argv[2:]}
    for identity in tiles.index["tiles"]:
        if not any(face.intersects(tiles.box(identity)) for face in whole.values()):
            continue
        layer, (x, y) = tiles.read(identity, "mobility"), tiles.middle(identity)
        decks = [deck for deck in layer["data"]["bridges"] if deck.get("sourceId") in whole]
        for deck in decks:
            face = transform(whole[deck["sourceId"]], lambda points: (points - [x, y]) * [1, -1]).simplify(.35)
            print(identity, deck["id"], deck["name"], f"{deck['deckY']}m")
            deck["ring"], deck["holes"] = coordinates(face.exterior.coords), [coordinates(hole.coords) for hole in face.interiors]
        if decks:
            packed += [[identity, "mobility"]] * (len(tiles.index["tiles"][identity]["layers"]["mobility"]) > 2)
            old += tiles.write(identity, "mobility", layer)
    (TILES / "index.json").write_bytes(encoded(tiles.index).rstrip(b"\n"))
    pack(packed)
    index = json.loads((TILES / "index.json").read_text())
    index["revision"] = sha256(encoded(index["tiles"])).hexdigest()
    (TILES / "index.json").write_bytes(encoded(index).rstrip(b"\n"))
    for path in old:
        path.unlink()


if __name__ == "__main__":
    main()
