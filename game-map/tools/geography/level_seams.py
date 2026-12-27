#!/usr/bin/env -S uv run --script
# /// script
# dependencies = ["numpy", "scipy", "shapely==2.2.0", "pyproj", "pyshp"]
# ///
"""이웃 조각과 어긋난 땅 높이를 맞춘다. 정본: design/TERRAIN-DATA-CANON.md#도시

  uv run game-map/tools/geography/level_seams.py [서울시 등고선.zip]

서울 등고선은 묶음마다 잘라 높이를 채웠고, 묶음 가장자리에 등고선이 없는 땅은 이웃과 다른 값이 들어갔다. 원자료부터 다시 만들지 않고
경계의 높이가 0.05m 넘게 다른 조각만 고친다. 칸 사이의 높이 차는 그대로 두려 하고, 등고선 가까운 땅과 위성 높이에 맞는 땅은 제자리에 붙든다.
차이는 등고선에서 멀고 위성 높이와 다른 땅이 떠안는다. 이미 맞은 이웃의 변은 움직이지 않는다.
땅이 움직이면 그 자리의 건물·나무·가로등·신호·정류장·상판도 같은 만큼 옮긴다. 한 파일에서 가장 많이 움직인 것이 MOVE보다 작으면 그 파일은 두고,
쓰는 파일에서는 2cm부터 모두 옮긴다.
새 파일은 내용의 해시 이름으로 쓰고 색인을 고친 뒤 옛 파일을 지운다. 좌표를 묶어 둔 층은 고친 뒤에도 묶는다. 다음에 lake-levels.mjs를 돌리고,
정본의 한강 물가 절에 적은 차례대로 viaducts.py --all부터 build-seoul-boxes.mjs --check까지 돌린다. 끝에 ads/ground-sites.mjs로 광고 자리를 다시 잰다."""
import gzip
import json
import subprocess
import sys
from hashlib import sha256
from pathlib import Path

import numpy as np
import scipy.sparse as sp
import shapely
from pyproj import Transformer
from scipy.ndimage import map_coordinates
from scipy.sparse.linalg import cg
from scipy.spatial import cKDTree

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "factory" / "run"))
from paths import CACHE, GAME_MAP  # noqa: E402
from zipped import zipped_reader  # noqa: E402

CITY = GAME_MAP / "public" / "cities" / "seoul"
TILES = CITY / "tiles"
APART = .05  # 이보다 많이 다른 경계를 맞춘다(m)
MOVE = .1  # 물건을 옮기는 문턱(m). 건물 벽은 바닥 밑으로 1.2m 내려가 있어 이보다 작은 차이로는 뜨지 않는다
CELLS, EDGE, SIDE = 80, 4, 89  # 조각의 칸 수, 겹친 띠의 칸 수, 격자의 한 변
INNER = slice(EDGE, EDGE + CELLS + 1)
STANDING = ("baseY", "deckY")


def encoded(document):
    return (json.dumps(document, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode("utf-8")


def place(identity):
    return tuple(map(int, identity.split("_")))


def read(index, identity, name):
    plain = TILES / identity / f"{name}-{index['tiles'][identity]['layers'][name][0][:12]}.json"
    packed = plain.with_name(plain.name + ".gz")
    return json.loads(gzip.decompress(packed.read_bytes()) if packed.is_file() else plain.read_bytes())


def replace(index, identity, name, document):
    folder, layer, content = TILES / identity, index["tiles"][identity]["layers"][name], encoded(document)
    old = [f"{name}-{layer[0][:12]}.json", f"{name}-{layer[0][:12]}.json.gz"] + ([f"{name}-{layer[2]}.bin.gz"] if len(layer) > 2 else [])
    digest = sha256(content).hexdigest()
    packed = gzip.compress(content, 9, mtime=0)
    path = folder / (f"{name}-{digest[:12]}.json" + (".gz" if len(packed) < len(content) else ""))
    if path.exists():
        raise SystemExit(f"이미 있는 파일이라 쓰지 않는다: {path}")
    path.write_bytes(packed if path.suffix == ".gz" else content)
    index["tiles"][identity]["layers"][name] = [digest, len(content)]
    return [folder / name for name in old if (folder / name).is_file()]


def contour_distance(archive, grid):
    """점에서 가장 가까운 등고선까지의 거리(m)를 내는 함수."""
    points = []
    for row in zipped_reader(archive, encoding="cp949").iterShapes():
        corners = np.array(row.points)
        for a, b in zip(row.parts, [*row.parts[1:], len(corners)]):
            if b - a > 1:
                line = shapely.LineString(corners[a:b])
                points.append(shapely.get_coordinates(shapely.line_interpolate_point(line, np.arange(0, line.length + 8, 8))))
    east, north = Transformer.from_crs(5174, 5186, always_xy=True).transform(*np.vstack(points).T)
    tree = cKDTree(np.c_[east - grid["west"], grid["north"] - north])
    return lambda x, z: tree.query(np.c_[x.ravel(), z.ravel()], workers=-1)[0].reshape(x.shape)


def satellite(grid):
    """먼 땅의 75m 높이 격자(Copernicus GLO-30)를 읽는 함수."""
    meta = json.loads((CITY / "far" / "ground.json").read_text())
    size, pitch = meta["heights"]["size"], meta["heights"]["pitch"]
    heights = np.fromfile(CITY / "far" / meta["heights"]["file"], "<u2").reshape(size, size) / 10
    return lambda x, z: map_coordinates(heights, [(meta["north"] - grid["north"] + z) / pitch - .5, (grid["west"] + x - meta["west"]) / pitch - .5], order=1, mode="nearest")


def seams(heights):
    """맞닿은 두 조각의 경계마다 가장 큰 높이 차."""
    for identity, a in heights.items():
        col, row = place(identity)
        for other, mine, theirs in ((f"{col + 1}_{row}", (INNER, EDGE + CELLS), (INNER, EDGE)), (f"{col}_{row + 1}", (EDGE + CELLS, INNER), (EDGE, INNER))):
            if other in heights:
                yield float(np.abs(a[mine] - heights[other][theirs]).max()), identity, other


def solve(heights, wrong, grid, distance, sky):
    """어긋난 조각의 안쪽 높이. 이웃 칸과의 높이 차는 지키고 믿는 땅은 제자리에 붙든다."""
    line = np.arange(CELLS + 1)
    nodes = {}
    for identity in wrong:
        col, row = place(identity)
        x, z = np.meshgrid(col * CELLS + line, row * CELLS + line)
        nodes[identity] = (x, z, (z + 10000) * 100000 + x + 10000)
    known = np.unique(np.concatenate([key.ravel() for _, _, key in nodes.values()]))
    count = len(known)
    weight, right, fixed, held = np.zeros(count), np.zeros(count), np.zeros(count, bool), np.zeros(count)
    rows, cols, first, at = [], [], np.zeros(count), {}
    for identity, (x, z, key) in nodes.items():
        own, h = np.searchsorted(known, key), heights[identity][INNER, INNER]
        at[identity], first[own] = own, h
        col, row = place(identity)
        for other, side in ((f"{col + 1}_{row}", np.s_[:, -1]), (f"{col - 1}_{row}", np.s_[:, 0]), (f"{col}_{row + 1}", np.s_[-1]), (f"{col}_{row - 1}", np.s_[0])):
            if other in heights and other not in nodes:
                fixed[own[side]], held[own[side]] = True, h[side]
        for p, q, step in ((own[:, :-1], own[:, 1:], np.diff(h, axis=1)), (own[:-1], own[1:], np.diff(h, axis=0))):
            p, q, step = p.ravel(), q.ravel(), step.ravel()
            np.add.at(weight, p, 1), np.add.at(weight, q, 1), np.add.at(right, q, step), np.add.at(right, p, -step)
            rows += [p, q]
            cols += [q, p]
        x, z = x * float(grid["pitch"]), z * float(grid["pitch"])
        far = distance(x, z)
        reach = np.clip(1.25 * far, 36, 240) * np.interp(np.abs(h - sky(x, z)), [12, 40], [1 / 3, 3])
        pull = (grid["pitch"] / np.where(far < 25, 36, np.clip(reach, 36, 600))) ** 2
        np.add.at(weight, own.ravel(), pull.ravel()), np.add.at(right, own.ravel(), (pull * h).ravel())
    rows, cols = np.concatenate(rows), np.concatenate(cols)
    matrix, free = sp.csr_matrix((np.full(len(rows), -1.), (rows, cols)), shape=(count, count)) + sp.diags(weight), ~fixed
    inner = matrix[free][:, free]
    found, failed = cg(inner, right[free] - matrix[free][:, fixed] @ held[fixed], x0=first[free], rtol=1e-9, maxiter=6000, M=sp.diags(1 / inner.diagonal()))
    if failed:
        raise SystemExit("높이를 풀지 못했다")
    held[free] = found
    return {identity: held[own] for identity, own in at.items()}


def level(heights, grid, distance, sky):
    """고친 높이 격자. 값이 달라진 조각만 담는다."""
    wrong = sorted({one for apart, *pair in seams(heights) if apart > APART for one in pair})
    if not wrong:
        return {}
    new = {identity: h.copy() for identity, h in heights.items()}
    for identity, inner in solve(heights, wrong, grid, distance, sky).items():
        old = heights[identity][INNER, INNER]
        new[identity][INNER, INNER] = np.where(np.abs(inner - old) < .02, old, inner).round(2)
    # 겹친 띠는 그 점이 든 조각의 값을 쓴다. build_tiles.py의 stitch와 같은 차례다.
    inside = {identity: h.copy() for identity, h in new.items()}
    for identity in {f"{col + dc}_{row + dr}" for col, row in map(place, wrong) for dc in (-1, 0, 1) for dr in (-1, 0, 1)} & set(heights):
        col, row = place(identity)
        for r, c in np.argwhere(np.pad(np.zeros((CELLS + 1, CELLS + 1), bool), EDGE, constant_values=True)):
            x, z = col * CELLS + c - EDGE, row * CELLS + r - EDGE
            for a, b in ((x // CELLS, z // CELLS), ((x - 1) // CELLS, z // CELLS), (x // CELLS, (z - 1) // CELLS), ((x - 1) // CELLS, (z - 1) // CELLS)):
                owner = f"{a}_{b}"
                if owner in heights and 0 <= x - a * CELLS <= CELLS and 0 <= z - b * CELLS <= CELLS:
                    spot = z - b * CELLS + EDGE, x - a * CELLS + EDGE
                    if inside[owner][spot] != heights[owner][spot] or identity in wrong:
                        new[identity][r, c] = inside[owner][spot]
                    break
    return {identity: h for identity, h in new.items() if np.abs(h - heights[identity]).max() >= .005}


def shift(change, origin, pitch):
    def at(point):
        u, v = (min(max((point[k] - origin[k]) / pitch, 0), SIDE - 1.001) for k in (0, 1))
        c, r = int(u), int(v)
        a, b = u - c, v - r
        return float((change[r, c] * (1 - a) + change[r, c + 1] * a) * (1 - b) + (change[r + 1, c] * (1 - a) + change[r + 1, c + 1] * a) * b)
    return at


def main():
    archive = Path(sys.argv[1]) if len(sys.argv) > 1 else CACHE / "seoul" / "seoul-open" / "OA-22241" / "서울시 등고선.zip"
    index = json.loads((TILES / "index.json").read_text())
    ground = {identity: read(index, identity, "elevation") for identity in index["tiles"]}
    heights = {identity: np.array(doc["data"]["heights"], float).reshape(SIDE, SIDE) for identity, doc in ground.items()}
    before = [apart for apart, *_ in seams(heights)]
    new = level(heights, index["grid"], contour_distance(archive, index["grid"]), satellite(index["grid"]))
    old, moved, files, packed = [], {}, {}, []
    for identity, h in new.items():
        doc = ground[identity]
        data, at = doc["data"], shift(h - heights[identity], doc["data"]["origin"], doc["data"]["pitch"])
        data["heights"] = h.ravel().tolist()
        if "rawRangeM" in data:
            data["rawRangeM"] = [min(data["heights"]), max(data["heights"])]
        old += replace(index, identity, "elevation", doc)
        files["elevation"] = files.get("elevation", 0) + 1
        for name in index["tiles"][identity]["layers"]:
            if name == "elevation":
                continue
            layer = read(index, identity, name)
            items = [(item, key, at(item["point"])) for rows in layer["data"].values() if isinstance(rows, list) for item in rows if isinstance(item, dict) and "point" in item for key in STANDING if key in item]
            if max((abs(by) for *_, by in items), default=0) < MOVE:
                continue
            for item, key, by in items:
                if abs(by) >= .02:
                    item[key] = round(item[key] + by, 2)
                    moved[name] = moved.get(name, 0) + 1
            packed += [f"{identity}/{name}"] * (len(index["tiles"][identity]["layers"][name]) > 2)
            old += replace(index, identity, name, layer)
            files[name] = files.get(name, 0) + 1
    (TILES / "index.json").write_bytes(encoded(index).rstrip(b"\n"))
    pack = f"import {{ packTileCoordinates }} from {json.dumps((HERE.parent / 'pack-tile-coordinates.mjs').as_uri())}; packTileCoordinates({json.dumps(str(CITY))}, undefined, {json.dumps(packed)})"
    subprocess.run(["node", "--input-type=module", "-e", pack], check=True)
    index = json.loads((TILES / "index.json").read_text())
    index["revision"] = sha256(encoded(index["tiles"])).hexdigest()
    (TILES / "index.json").write_bytes(encoded(index).rstrip(b"\n"))
    for path in old:
        path.unlink()
    after = [apart for apart, *_ in seams(heights | new)]
    print(f"{APART}m 넘게 다른 경계 {sum(v > APART for v in before)}곳(최대 {max(before):.1f}m) → {sum(v > APART for v in after)}곳(최대 {max(after):.2f}m)")
    print("고친 파일", files, "옮긴 물건", moved)


if __name__ == "__main__":
    main()
