"""명소 건물의 지붕색을 항공 사진에서 읽는다: 윤곽 안쪽 픽셀의 가운데 값. 12층이 넘으면 사진이 밀려 보여 읽지 않는다.
python roofs.py <구역> <shoot-all의 index.json> → F/landmarks/roofs.json {건물키: "#rrggbb"}"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from pyproj import Transformer
root = Path(__file__).resolve().parents[3]; sys.path.insert(0, str(root / 'tools/factory/sources'))
import importlib.util
spec = importlib.util.spec_from_file_location('aerial_roofs', root / 'tools/factory/sources/roofs.py'); aerial = importlib.util.module_from_spec(spec); sys.path.insert(0, str(root / 'tools/factory')); spec.loader.exec_module(aerial)
zone, index, cache = sys.argv[1], sys.argv[2], Path(sys.argv[3]); tr = Transformer.from_crs(5186, 4326, always_xy=True); tiles = aerial.Tiles(cache / 'sources/downloads/vworld-tiles' / zone, 600); out = {}
for b in json.load(open(index)):
    if b['floors'] > 12: continue
    tx, tz = map(int, b['tile'].split('_')); ring = [(210240 + tx * 960 + 480 + x, 551040 - tz * 960 - 480 - z) for x, z in b['ring']]; e, n = zip(*ring)
    px, py = aerial.to_pixels([[min(e), max(n)], [max(e), min(n)]], tr); x0, y0, x1, y1 = map(int, (px[0], py[0], px[1], py[1]))
    if x1 - x0 < 6 or y1 - y0 < 6: continue
    im = np.asarray(tiles.crop(x0, y0, x1, y1))[..., :3]; qx, qy = aerial.to_pixels(ring, tr); mask = Image.new('L', (im.shape[1], im.shape[0])); ImageDraw.Draw(mask).polygon([(x - x0, y - y0) for x, y in zip(qx, qy)], fill=1)
    p = im[np.asarray(mask) > 0].astype(float)
    if len(p) < 20: continue
    light = p.mean(1); p = p[light >= np.percentile(light, 45)]; c = np.median(p, axis=0); c = np.clip((c / 255) ** .8 * 255, 40, 225); out[b['building']] = '#%02x%02x%02x' % tuple(int(v) for v in c)
(cache / 'landmarks/roofs.json').write_text(json.dumps(out)); print(len(out), '채의 지붕색')
