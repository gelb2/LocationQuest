"""Download the VWorld aerial-image tiles (level 19, about 0.24 m a pixel) that cover a zone, without a login or key.

Usage: aerial_tiles.py --zone <zone> [--jobs 3] [--margin 50]
Tiles: https://xdworld.vworld.kr/2d/Satellite/service/19/<x>/<y>.jpeg (XYZ, EPSG:3857, 256 px). Level 20 does not exist on this server (404).
Files go to F/sources/downloads/vworld-tiles/<zone>/19/<x>/<y>.jpeg; the same folder holds tiles.json with the tile ranges, the
EPSG:5186 box each tile covers and the pixel size. The `aerial-vworld` registry group names these files.
"""
import argparse
import json
import math
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import registry as R
import zonecut

Z = 19
URL = "https://xdworld.vworld.kr/2d/Satellite/service/{z}/{x}/{y}.jpeg"


def tile_of(lon, lat):
    n = 2 ** Z
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)


def lonlat_of(x, y):
    n = 2 ** Z
    return x / n * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--zone", required=True)
    ap.add_argument("--jobs", type=int, default=3)
    ap.add_argument("--margin", type=float, default=50, help="metres around the zone box")
    args = ap.parse_args()
    reg = R.load()
    rts = R.root_paths(reg)
    z = zonecut.zone_manifests(rts["cache"])[args.zone]
    x0, y0, x1, y1 = zonecut.zone_box(z)
    b = zonecut.box_in((x0 - args.margin, y0 - args.margin, x1 + args.margin, y1 + args.margin), 4326)
    ta, tb = tile_of(b[0], b[3]), tile_of(b[2], b[1])
    xs, ys = range(ta[0], tb[0] + 1), range(ta[1], tb[1] + 1)
    out = R.factory_dir(reg) / "sources" / "downloads" / "vworld-tiles" / args.zone
    todo = [(x, y) for x in xs for y in ys if not (out / str(Z) / str(x) / f"{y}.jpeg").is_file()]
    print(f"{len(xs)}x{len(ys)} tiles, {len(todo)} to fetch", file=sys.stderr)

    def fetch(xy):
        x, y = xy
        p = out / str(Z) / str(x) / f"{y}.jpeg"
        p.parent.mkdir(parents=True, exist_ok=True)
        r = subprocess.run(["curl", "-s", "-m", "30", "-f", "-o", str(p) + ".part", URL.format(z=Z, x=x, y=y)], capture_output=True)
        if r.returncode:
            return xy, r.returncode
        Path(str(p) + ".part").rename(p)
        return xy, 0

    failed = []
    with ThreadPoolExecutor(args.jobs) as pool:
        for i, (xy, code) in enumerate(pool.map(fetch, todo), 1):
            if code:
                failed.append((xy, code))
            if i % 500 == 0:
                print(f"{i}/{len(todo)}", file=sys.stderr)
    t = zonecut.transformer(4326, 5186)
    lon_a, lat_a = lonlat_of(ta[0], ta[1])
    lon_b, lat_b = lonlat_of(tb[0] + 1, tb[1] + 1)
    ax, ay = t.transform(lon_a, lat_a)
    bx, by = t.transform(lon_b, lat_b)
    meta = {"v": 1, "zone": args.zone, "z": Z, "xRange": [ta[0], tb[0]], "yRange": [ta[1], tb[1]], "tilePx": 256,
            "metresPerPixel": round(156543.03392 * math.cos(math.radians((lat_a + lat_b) / 2)) / 2 ** Z, 4), "box5186Approx": [round(ax), round(by), round(bx), round(ay)],
            "crs": "EPSG:3857 XYZ (row 0 at the top)", "url": URL, "failed": [list(f[0]) for f in failed], "source": "브이월드 항공영상 · 국토교통부",
            "note": "tile (x, y) covers lon from x/2^19*360-180; use lonlat_of in aerial_tiles.py for the corners"}
    (out / "tiles.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps({k: meta[k] for k in ("xRange", "yRange", "metresPerPixel", "box5186Approx")}), f"failed {len(failed)}")


if __name__ == "__main__":
    main()
