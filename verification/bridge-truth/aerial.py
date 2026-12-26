"""판정한 다리를 항공 사진 위에 겹쳐 한 장에 모은다(눈으로 확인하는 용도, 저장소에 넣지 않는다).

  python verification/bridge-truth/aerial.py <judge.py가 쓴 파일> <쓸 그림.jpg> <사진을 둘 폴더> <다리 key> …

사진: Esri World Imagery. 빨간 선이 지도에 선 다리의 외곽이다."""
import io
import json
import math
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from pyproj import Transformer

into = Transformer.from_crs(5186, 3857, always_xy=True)
SIDE, HALF = 360, 20037508.342789244


def tile(z, x, y, keep):
    path = keep / f"{z}-{x}-{y}.jpg"
    if not path.exists():
        url = f"https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=20) as r:
            path.write_bytes(r.read())
    return Image.open(io.BytesIO(path.read_bytes())).convert("RGB")


def view(u, keep):
    xs, ys = [p[0] for p in u["ring"]], [p[1] for p in u["ring"]]
    reach = max(45, max(max(xs) - min(xs), max(ys) - min(ys)) * .8)
    e, n = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    cx, cy = into.transform(e, n)
    scale = math.cosh(cy / 6378137)  # 웹 메르카토르의 늘어난 정도
    z = min(19, max(14, round(math.log2(HALF * 2 / 256 / (2 * reach * scale / SIDE)))))
    unit = HALF * 2 / 2 ** z / 256
    left, top = cx - reach * scale, cy + reach * scale
    px, py = (left + HALF) / unit, (HALF - top) / unit
    wide = 2 * reach * scale / unit
    canvas = Image.new("RGB", (int(wide) + 1, int(wide) + 1))
    for x in range(int(px // 256), int((px + wide) // 256) + 1):
        for y in range(int(py // 256), int((py + wide) // 256) + 1):
            canvas.paste(tile(z, x, y, keep), (int(x * 256 - px), int(y * 256 - py)))
    canvas = canvas.resize((SIDE, SIDE), Image.LANCZOS)
    draw = ImageDraw.Draw(canvas)
    ring = [into.transform(*p) for p in u["ring"]]
    points = [((x - left) / (2 * reach * scale) * SIDE, (top - y) / (2 * reach * scale) * SIDE) for x, y in ring]
    for a, b in zip(points, points[1:]):
        if math.dist(a, b) < SIDE * 3:
            draw.line([a, b], fill=(255, 40, 40), width=2)
    return canvas


def main():
    units = {u["key"]: u for u in json.load(open(sys.argv[1]))["units"]}
    keep, keys = Path(sys.argv[3]), sys.argv[4:]
    keep.mkdir(parents=True, exist_ok=True)
    font = ImageFont.truetype("/System/Library/Fonts/AppleSDGothicNeo.ttc", 14)
    with ThreadPoolExecutor(6) as pool:
        views = list(pool.map(lambda k: view(units[k], keep), keys))
    across = min(6, len(views))
    sheet = Image.new("RGB", (across * (SIDE + 6), math.ceil(len(views) / across) * (SIDE + 42)), "white")
    draw = ImageDraw.Draw(sheet)
    for i, (k, v) in enumerate(zip(keys, views)):
        u, x, y = units[k], i % across * (SIDE + 6), i // across * (SIDE + 42)
        sheet.paste(v, (x, y + 36))
        draw.text((x + 3, y + 1), f"{i + 1}. {k.split(':', 1)[1][-26:]} {u['name'] or ''}", fill="black", font=font)
        draw.text((x + 3, y + 18), f"{u['length']:.0f}×{u['width']:.0f}m 뜸 {u['above']} {','.join(u['cover'])}", fill="#444", font=font)
    sheet.save(sys.argv[2], quality=88)


main()
