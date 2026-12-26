"""서울 어디에 있든 건물 번호 목록을 받아, 그 자리에 지붕이 보이는지 항공 타일로 가른다. presence.py가 구역에서 익힌 모형을 그대로 쓴다.

  python presence_list.py <목록.json> <결과.ndjson.gz> --tiles <새 타일 폴더> [--model cheongnyangni] [--fetch]

목록은 [{"key": "gis_buildings/<번호>", …}]이고 결과의 줄마다 kind, pRoof, label을 더한다. label은 presence.py --keys와 같다:
roof(확률 0.8 이상), gone(0.15 미만이고 2024 수치지도와 OSM 윤곽이 없음), unknown(그 밖).
사진이 보안 처리로 가려졌거나 짙은 그늘에 들어 바닥이 보이지 않는 자리는 hidden에 까닭을 적고 unknown으로 둔다.
--fetch는 이미 받은 구역 타일에 없는 것만 한 번에 셋씩 받는다. 서버가 거절하거나 끊기면 되풀이하지 않고 멈춘다."""
import argparse
import gzip
import json
import pickle
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from pyproj import Transformer
from shapely import STRtree
from shapely.geometry import Polygon

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parents[1])]
import presence
import registry as R
import roofs
from aerial_tiles import URL, Z
from facts import grid, ngii, osm
from facts.vworld import Index, polygons

PAD = 40


class Tiles(roofs.Tiles):
    """구역 폴더 여러 곳에서 먼저 찾고 새 폴더에서 마지막으로 찾는다."""

    def __init__(self, folders):
        super().__init__(folders[-1])
        self.folders = folders

    def path(self, x, y):
        return next((p for p in (f / str(Z) / str(x) / f"{y}.jpeg" for f in self.folders) if p.is_file()), None)

    def get(self, x, y):
        if (x, y) not in self.cache:
            found = self.path(x, y)
            if found:
                self.folder = found.parents[2]
        return super().get(x, y)


def fetch(tiles, wanted):
    todo = sorted(k for k in wanted if tiles.path(*k) is None)
    print(f"필요한 타일 {len(wanted)}장, 새로 받을 것 {len(todo)}장", flush=True)
    out, stop = tiles.folders[-1], []

    def one(key):
        if stop:
            return
        target = out / str(Z) / str(key[0]) / f"{key[1]}.jpeg"
        target.parent.mkdir(parents=True, exist_ok=True)
        part = Path(f"{target}.part")
        code = subprocess.run(["curl", "-s", "-m", "30", "-f", "-o", str(part), URL.format(z=Z, x=key[0], y=key[1])], check=False).returncode
        if code:
            stop.append((key, code))
        else:
            part.rename(target)

    with ThreadPoolExecutor(3) as pool:
        for i, _ in enumerate(pool.map(one, todo), 1):
            if i % 1000 == 0:
                print(f"{i}/{len(todo)}", flush=True)
    if stop:
        raise SystemExit(f"타일을 받다가 멈췄다: {stop[:3]}")


class Outlines:
    """조각마다 한 자료의 건물 윤곽을 색인으로 둔다."""

    def __init__(self, rows_of):
        self.rows_of, self.trees = rows_of, {}

    def cover(self, outline):
        best = 0.0
        for tile in grid.tiles_touching(*outline.bounds):
            if tile not in self.trees:
                shapes = [Polygon(o, h) for row in self.rows_of(tile) for o, h in row["p"]]
                self.trees[tile] = STRtree([s if s.is_valid else s.buffer(0) for s in shapes])
            tree = self.trees[tile]
            best = max([best, *(outline.intersection(tree.geometries[i]).area / outline.area for i in tree.query(outline, predicate="intersects"))])
        return round(best, 2)


def hidden(img, inside):
    """바닥이 보이지 않는 까닭. 가림 얼룩은 이웃 화소가 거의 같으면서 밝고 어두운 덩어리가 섞인 초록이다."""
    pixels = np.asarray(img, np.float32)[..., :3]
    grey = pixels.mean(2)
    edges = np.abs(4 * grey[1:-1, 1:-1] - grey[:-2, 1:-1] - grey[2:, 1:-1] - grey[1:-1, :-2] - grey[1:-1, 2:])
    red, green, blue = pixels.reshape(-1, 3).mean(0)
    if (edges <= 4).mean() >= .65 and grey.std() >= 18 and green - max(red, blue) >= 15:
        return "가림"
    return "그늘" if inside.any() and grey[inside].mean() < 50 else None


def main():
    ask = argparse.ArgumentParser()
    ask.add_argument("listed", type=Path)
    ask.add_argument("out", type=Path)
    ask.add_argument("--tiles", type=Path, required=True)
    ask.add_argument("--model", default="cheongnyangni")
    ask.add_argument("--fetch", action="store_true")
    given = ask.parse_args()
    folder = R.factory_dir() / "sources"
    tiles = Tiles([p for p in sorted((folder / "downloads/vworld-tiles").iterdir()) if p.is_dir()] + [given.tiles])
    model = pickle.load(open(folder / "roofs" / f"{given.model}-presence-model.pkl", "rb"))["model"]
    model.n_jobs = 1
    index, project = Index(), Transformer.from_crs(5186, 4326, always_xy=True)
    at = {key: row for row, key in enumerate(index.keys)}
    rows, wanted = json.loads(given.listed.read_text()), set()
    for row in rows:
        parts = polygons(index.sf.shape(at[row["key"].split("/", 1)[1]])[2])
        row["g"] = max((p[0] for p in parts), key=lambda ring: Polygon(ring).area)
        px, py = roofs.to_pixels(row["g"], project)
        wanted |= {(x, y) for x in range(int(px.min() - PAD) // 256, int(px.max() + PAD + 1) // 256 + 1) for y in range(int(py.min() - PAD) // 256, int(py.max() + PAD + 1) // 256 + 1)}
    if given.fetch:
        fetch(tiles, wanted)
    digital, street = Outlines(ngii.load), Outlines(lambda tile: osm.load(osm.BUILDINGS, tile))
    rows.sort(key=lambda row: row["key"])
    seen, kept = [], []
    for row in rows:
        cut = presence.crop_masks(row, tiles, project)
        found = presence.feats(*cut[:2]) if cut else None
        if found:
            row["hidden"] = hidden(*cut[:2])
        (kept if found else seen).append((row, found))
    chances = model.predict_proba(np.array([f for _, f in kept], np.float32))[:, 1] if kept else []
    with gzip.open(given.out, "wt", encoding="utf-8") as stream:
        for (row, found), p in [*zip(kept, chances), *((one, None) for one in seen)]:
            outline = Polygon(row.pop("g")).buffer(0)
            if p is None:
                row.update(kind=None, pRoof=None, label="unknown")
            else:
                n, o = digital.cover(outline), street.cover(outline)
                row.update(kind=presence.kind_of(p, found), pRoof=round(float(p), 3), ngii=n, osm=o, label="roof" if p >= .8 else "gone" if p < .15 and n == 0 and o == 0 and not row["hidden"] else "unknown")
            stream.write(json.dumps(row, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
