"""조각마다 건물 지붕의 실제 색을 브이월드 항공 사진(18단계, 한 화소 약 0.47m)에서 잰다. 구역 명령(run/line.py)이 부른다.

  rooftone.py <대조표 폴더> <조각,조각,…>
사진은 F/sources/downloads/vworld-18/<x>/<y>.jpeg에 한 번만 받는다(https://xdworld.vworld.kr, 로그인 없음, 등록부의 aerial-vworld와 같은 자료).
색을 재는 법(그늘·나무 빼기, 사진의 색 치우침 고치기, 가장 많은 색)은 roofcolor.py와 같다.
결과: F/sources/roofs/tiles/<조각>.json.gz {"v": 1, "inputs": …, "roofs": {건물키: "#rrggbb"}}. 그늘에 들었거나 너무 작아 못 잰 건물은 넣지 않는다."""
import gzip
import json
import math
import os
import sys
import urllib.request
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from pyproj import Transformer

sys.path.insert(0, str(Path(__file__).resolve().parent))
from roofcolor import Gains, measure

Z, WEST, NORTH, SIZE = 18, 210240, 551040, 960
F = Path(os.environ["LQ_FACTORY_CACHE"]) / "seoul" / "factory"
PHOTOS, OUT = F / "sources" / "downloads" / f"vworld-{Z}", F / "sources" / "roofs" / "tiles"
WORLD = 256 * 2 ** Z
to_degrees = Transformer.from_crs(5186, 4326, always_xy=True)


def pixel(east, north):
    lon, lat = to_degrees.transform(np.asarray(east, float), np.asarray(north, float))
    return (lon + 180) / 360 * WORLD, (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * WORLD


def fetch(xy):
    path = PHOTOS / str(xy[0]) / f"{xy[1]}.jpeg"
    if path.is_file():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    for _ in range(3):
        try:
            with urllib.request.urlopen(f"https://xdworld.vworld.kr/2d/Satellite/service/{Z}/{xy[0]}/{xy[1]}.jpeg", timeout=20) as answer:
                body = answer.read()
            part = path.with_name(f"{path.name}.{os.getpid()}.part")
            part.write_bytes(body)
            os.replace(part, path)
            return
        except OSError:
            continue


class Photos:
    def __init__(self):
        self.held = {}

    def get(self, x, y):
        if (x, y) not in self.held:
            path = PHOTOS / str(x) / f"{y}.jpeg"
            try:
                self.held[x, y] = np.asarray(Image.open(path).convert("RGB"))
            except OSError:
                self.held[x, y] = None
        return self.held[x, y]


def tile(job):
    folder, name = job
    east, south = map(int, name.split("_"))
    cx, cy = WEST + SIZE * (east + .5), NORTH - SIZE * (south + .5)
    facts = Path(folder) / f"{name}.json.gz"
    target = OUT / f"{name}.json.gz"
    stamp = {"facts": facts.stat().st_size, "z": Z}
    if target.is_file() and json.loads(gzip.open(target).read()).get("inputs") == stamp:
        return name, None
    px, py = pixel([cx - 540, cx + 540, cx - 540, cx + 540], [cy - 540, cy - 540, cy + 540, cy + 540])
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(fetch, [(x, y) for x in range(int(px.min()) // 256, int(px.max()) // 256 + 1) for y in range(int(py.min()) // 256, int(py.max()) // 256 + 1)]))
    photos, roofs = Photos(), {}
    gains = Gains(photos)
    for key, item in json.loads(gzip.open(facts).read())["buildings"].items():
        ring = max(item["x"].get("ring") or [], key=len, default=None)
        if not ring or len(ring) < 4:
            continue
        points = np.array(ring, float)
        x, y = pixel(cx + points[:, 0], cy - points[:, 1])
        x0, y0, wide, high = int(x.min()) - 2, int(y.min()) - 2, int(x.max() - x.min()) + 6, int(y.max() - y.min()) + 6
        if wide > 1200 or high > 1200:
            continue
        crop, whole = np.zeros((high, wide, 3), np.uint8), True
        for tx in range(x0 // 256, (x0 + wide - 1) // 256 + 1):
            for ty in range(y0 // 256, (y0 + high - 1) // 256 + 1):
                photo = photos.get(tx, ty)
                if photo is None:
                    whole = False
                    continue
                left, top, right, bottom = max(x0, tx * 256), max(y0, ty * 256), min(x0 + wide, tx * 256 + 256), min(y0 + high, ty * 256 + 256)
                crop[top - y0:bottom - y0, left - x0:right - x0] = photo[top - ty * 256:bottom - ty * 256, left - tx * 256:right - tx * 256]
        if not whole:
            continue
        mask = Image.new("1", (wide, high))
        ImageDraw.Draw(mask).polygon([(a - x0, b - y0) for a, b in zip(x, y)], fill=1)
        found = measure(crop, np.asarray(mask), gains.at(int(x.mean()) // 256, int(y.mean()) // 256))
        if found and found["dominant"] and found["clear"] >= 12 and found["clear"] / found["pixels"] >= .3:
            roofs[key] = found["dominant"]["hex"]
    part = target.with_name(f"{target.name}.{os.getpid()}.part")
    part.write_bytes(gzip.compress(json.dumps({"v": 1, "tile": name, "inputs": stamp, "roofs": roofs}, sort_keys=True).encode(), 6, mtime=0))
    os.replace(part, target)
    return name, len(roofs)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(4) as pool:
        done = dict(pool.map(tile, [(sys.argv[1], name) for name in sys.argv[2].split(",")]))
    print(json.dumps({"지붕색을 잰 조각": sum(v is not None for v in done.values()), "그대로 쓴 조각": sum(v is None for v in done.values()), "건물": sum(v or 0 for v in done.values())}, ensure_ascii=False))
