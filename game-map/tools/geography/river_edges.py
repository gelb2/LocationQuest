#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["numpy", "shapely==2.2.0", "pyproj==3.8.0", "pyshp==3.1.11", "osmium==4.4.0"]
# ///
"""서울 조각의 edge 층에 옆 조각의 한강 물가와 흐름선을 적는다. 정본: design/TERRAIN-DATA-CANON.md#한강-물가

  uv run game-map/tools/geography/river_edges.py [--dry]

물색은 물가까지의 거리로, 물결의 결은 가까운 흐름선으로 정한다. 조각이 자기 것만 보면 경계 양쪽이 다르게 나와 곧은 선이 생긴다.
그래서 셈이 닿는 거리만큼 옆 조각의 것을 함께 적는다. han_banks.py를 돌린 뒤에 쓴다."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from han_banks import RIVER, TILES, Tiles, encoded, pack  # noqa: E402

BANK, FLOW = 40, 250  # water-mesh.js 가 물가와 흐름선을 찾는 거리(m)
CUT = 7  # shoreline.js 가 조각의 잘린 변으로 보는 거리(m)


def runs(line, half, reach, keep=lambda a, b: True):
    """조각에서 `reach` 안에 드는 선만 이어진 토막으로 남긴다."""
    found, run = [], []
    for a, b in zip(line, line[1:]):
        if keep(a, b) and all(min(a[k], b[k]) < half + reach and max(a[k], b[k]) > -half - reach for k in (0, 1)):
            run = run or [a]
            run.append(b)
        elif run:
            found, run = found + [run], []
    return found + [run] if run else found


def main():
    ask = argparse.ArgumentParser()
    ask.add_argument("--dry", action="store_true")
    ask, tiles, old, packed = ask.parse_args(), Tiles(), [], []
    size = tiles.grid["size"]
    half, river = size / 2, {}
    for identity in tiles.index["tiles"]:
        rows = [row for row in tiles.read(identity, "surface")["data"]["water"] if row.get("sourceId") == RIVER]
        if rows:
            river[identity] = rows
    cut = lambda a, b: any(abs(a[k] - side) < CUT and abs(b[k] - side) < CUT for k in (0, 1) for side in (-half, half))
    changed = lines = 0
    for identity in tiles.index["tiles"]:
        col, row = map(int, identity.split("_"))
        banks, flows = [], []
        for east, south in [(i, j) for i in (-1, 0, 1) for j in (-1, 0, 1) if i or j] if identity in river else []:
            move = lambda line: [[round(x + east * size, 1), round(z + south * size, 1)] for x, z in line]
            for item in river.get(f"{col + east}_{row + south}", []):
                for ring in [item["ring"], *item["holes"]]:
                    # 옆 조각이 잘린 변은 물가가 아니다. 옮기기 전의 자리로 본다.
                    sides = [cut(a, b) for a, b in zip(ring, ring[1:])]
                    moved, start = move(ring), 0
                    for end, side in enumerate([*sides, True]):
                        if side:
                            banks += runs(moved[start:end + 1], half, BANK)
                            start = end + 1
                for line in item.get("flows", []):
                    flows += runs(move(line), half, FLOW)
        edge = tiles.read(identity, "edge")
        want = {"banks": banks, "flows": flows} if banks or flows else None
        if edge["data"].get("river") == want:
            continue
        edge["data"].pop("river", None)
        if want:
            edge["data"]["river"] = want
        changed, lines = changed + 1, lines + len(banks) + len(flows)
        if not ask.dry:
            bound, gone = len(tiles.index["tiles"][identity]["layers"]["edge"]) > 2, tiles.write(identity, "edge", edge)
            old, packed = old + gone, packed + [[identity, "edge"]] * (bound and bool(gone))
    print({"조각": changed, "선": lines})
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
