"""항공 사진(브이월드 19단계 타일, F/sources/downloads/vworld-tiles/<구역>)에서 건물 둘레를 잘라 윤곽을 그려 저장한다.
python aerial.py <캐시 seoul/factory 폴더> <구역> <입력.json> : 입력은 [{"out": 경로, "ring": [[lon,lat],...], "pad": 미터}] 목록. 타일이 없으면 그 항목은 건너뛴다.
"""
import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw

Z = 19
SCALE = 2 ** Z * 256


def pixel(lon, lat):
    return (lon + 180) / 360 * SCALE, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * SCALE


def main():
    factory, zone, inp = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3])
    folder = factory / 'sources/downloads/vworld-tiles' / zone / str(Z)
    done = []
    for job in json.loads(inp.read_text()):
        pts = [pixel(*p) for p in job['ring']]
        mpp = 0.2389 * math.cos(math.radians(job['ring'][0][1]))
        pad = job.get('pad', 22) / mpp
        x0, x1 = int(min(p[0] for p in pts) - pad), int(max(p[0] for p in pts) + pad)
        y0, y1 = int(min(p[1] for p in pts) - pad), int(max(p[1] for p in pts) + pad)
        if max(x1 - x0, y1 - y0) > 1400:
            done.append(None)
            continue
        canvas, ok = Image.new('RGB', (x1 - x0, y1 - y0)), True
        for tx in range(x0 // 256, (x1 - 1) // 256 + 1):
            for ty in range(y0 // 256, (y1 - 1) // 256 + 1):
                f = folder / str(tx) / f'{ty}.jpeg'
                if not f.is_file():
                    ok = False
                    break
                canvas.paste(Image.open(f).convert('RGB'), (tx * 256 - x0, ty * 256 - y0))
            if not ok:
                break
        if not ok:
            done.append(None)
            continue
        k = max(1, round(640 / max(canvas.size)))
        canvas = canvas.resize((canvas.width * k, canvas.height * k), Image.LANCZOS)
        ImageDraw.Draw(canvas).polygon([((x - x0) * k, (y - y0) * k) for x, y in pts], outline=(255, 230, 0))
        Path(job['out']).parent.mkdir(parents=True, exist_ok=True)
        canvas.save(job['out'], quality=88)
        done.append(job['out'])
    print(json.dumps(done))


main()
