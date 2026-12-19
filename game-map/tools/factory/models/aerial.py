"""항공 사진을 건물의 정면이 아래로 오게 돌려 자른다. 가장자리 눈금은 5m, 긴 눈금은 10m다.
python aerial.py <구역> <건물키> <출력.png> [--front 방위] [--half 60] [--scale 12] [--at 동 북]
빨간 선은 대조표 윤곽이다. 높은 곳은 사진이 찍힌 방향으로 밀려 보인다: 벽 아래와 꼭대기의 차이를 재서 뺀다."""
import argparse, gzip, json, math, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from pyproj import Transformer

root = Path(__file__).resolve().parents[3]
sys.path[:0] = [str(root / 'tools/factory/sources'), str(root / 'tools/factory')]
p = argparse.ArgumentParser(); p.add_argument('zone'); p.add_argument('key'); p.add_argument('out')
p.add_argument('--front', type=float, help='정면이 보는 방위(북 0, 동 90). 없으면 윤곽의 가장 긴 변'); p.add_argument('--half', type=int, default=60); p.add_argument('--scale', type=int, default=12)
p.add_argument('--at', type=float, nargs=2, help='가운데의 EPSG:5186 좌표'); p.add_argument('--cache', default=str(root / '.terrain-cache/seoul/factory')); a = p.parse_args()
from roofs import Tiles, to_pixels  # 구역 자료 담당의 항공 사진 읽기


def find():
    for f in sorted(Path(a.cache, 'facts').glob('*.json.gz')):
        d = json.load(gzip.open(f))
        b = d['buildings'].get(a.key) if isinstance(d['buildings'], dict) else next((x for x in d['buildings'] if x['key'] == a.key), None)
        if b and b['x'].get('ring'): return d['tile'], b


tile, b = find(); tx, tz = map(int, tile.split('_')); ox, oy = 210240 + tx * 960 + 480, 551040 - tz * 960 - 480
rings = [np.array(r) * [1, -1] + [ox, oy] for r in b['x']['ring']]; big = max(rings, key=len)
e, n = a.at or ((big.min(0) + big.max(0)) / 2)
if a.front is None:
    d = np.diff(big, axis=0); k = int(np.argmax(np.hypot(*d.T))); a.front = (math.degrees(math.atan2(d[k][0], d[k][1])) + 90) % 360
tiles = Tiles(Path(a.cache, 'sources/downloads/vworld-tiles', a.zone), 600); tr = Transformer.from_crs(5186, 4326, always_xy=True)
R = a.half * 1.45; px, py = to_pixels([[e - R, n + R], [e + R, n - R]], tr); x0, x1, y0, y1 = map(int, (px[0], px[1], py[0], py[1]))
im = Image.fromarray(tiles.crop(x0, y0, x1, y1)).resize((int(2 * R * a.scale),) * 2, 3); d = ImageDraw.Draw(im)
for r in rings: d.line([((q[0] - e + R) * a.scale, (n + R - q[1]) * a.scale) for q in r], fill=(255, 0, 0), width=2)
im = im.rotate(a.front - 180, resample=3); c, h = R * a.scale, a.half * a.scale; im = im.crop((int(c - h), int(c - h), int(c + h), int(c + h))); d = ImageDraw.Draw(im)
for i in range(-a.half, a.half + 1, 5):
    L = 30 if i % 10 == 0 else 14; q = (i + a.half) * a.scale; d.line((q, 0, q, L), fill='yellow', width=2); d.line((0, q, L, q), fill='yellow', width=2)
im.save(a.out); print(a.out, '조각', tile, '원점', (ox, oy), '가운데', (round(float(e), 1), round(float(n), 1)), '정면 방위', round(a.front, 1))
