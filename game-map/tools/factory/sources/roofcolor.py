"""Measure the real colour of every roof from the aerial tiles.

Usage: roofcolor.py --zone <zone> [--sheet N] [--seed S]
For each GIS building shape of the zone (vworld) the roof pixels are the pixels inside the outline taken in by 1 m (4 pixels at 0.237 m a pixel;
2 and 1 pixels for small shapes). Pixels in shadow (dark against the building's own brightest quarter, or under 0.18) and tree pixels (green with
a rough texture) are left out. Of the rest the most common colour (dominant) and the most common colour at least 55 RGB units away from it (second)
are measured, each as the mean of the pixels near its most crowded colour bin.
The tiles carry a colour cast. A tile's cast is the mean of its near-neutral pixels (road asphalt, concrete, white lane paint); the three channel gains
that make that mean grey are averaged with the eight neighbouring tiles and limited to 0.90-1.10. Colours are given corrected and uncorrected.
Output: F/sources/roofs/<zone>-colors.ndjson.gz, one line per building:
  key (gis_buildings/<id> as the map tiles name it), pnu, a0, center [E, N EPSG:5186], pixels (inside the 1 m inset), clear (not shadow or tree),
  dominant {hex, frac, rawHex}, second {hex, frac, rawHex} or null, shadowFrac, treeFrac, confidence 0-1, usable (confidence >= 0.35 and clear >= 40),
  gain [r, g, b]
`--sheet N` also writes N random buildings as contact sheets (aerial crop with the outline, corrected dominant, corrected second, uncorrected dominant).
"""
import argparse
import gzip
import json
import random
import sys
from collections import OrderedDict
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ledger
import registry as R
import roofs


def hexof(rgb):
    return "#%02x%02x%02x" % tuple(int(round(max(0, min(255, v)))) for v in rgb)


class Gains:
    """The colour cast of each tile (and its neighbours) from neutral surfaces: dark ones (road asphalt) and bright ones (white lane paint, white roofs)
    are each made grey with one gain and one offset a channel, c' = a * c + b."""

    def __init__(self, tiles):
        self.tiles, self.own, self.cache = tiles, {}, {}

    def one(self, x, y):
        k = (x, y)
        if k in self.own:
            return self.own[k]
        t = self.tiles.get(x, y)
        res = None
        if t is not None:
            f = t.reshape(-1, 3).astype(np.float32)
            mx, mn = f.max(1), f.min(1)
            s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0)
            v = mx / 255
            dark = (s < .22) & (v > .15) & (v < .40)
            bright = (s < .20) & (v > .75)
            if dark.sum() > 300 and bright.sum() > 100:
                md, mb = f[dark].mean(0), f[bright].mean(0)
                td, tb = md.mean(), mb.mean()
                a = np.clip((tb - td) / np.maximum(mb - md, 1.0), .88, 1.12)
                b = np.clip(td - a * md, -15, 15)
                res = (a, b, int(min(dark.sum(), bright.sum())))
            elif ((s < .18) & (v > .2) & (v < .85)).sum() > 400:
                sel = (s < .18) & (v > .2) & (v < .85)
                m = f[sel].mean(0)
                res = (np.clip(m.mean() / m, .9, 1.1), np.zeros(3), int(sel.sum()))
        self.own[k] = res
        return res

    def at(self, x, y):
        k = (x, y)
        if k in self.cache:
            return self.cache[k]
        a, b, w = np.zeros(3), np.zeros(3), 0.0
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                o = self.one(x + dx, y + dy)
                if o:
                    a += o[0] * o[2]
                    b += o[1] * o[2]
                    w += o[2]
        res = (a / w, b / w) if w else (np.ones(3), np.zeros(3))
        self.cache[k] = res
        return res


def common_colour(px, skip=None, skip_dist=55.0):
    """Mean of the pixels near the most crowded colour bin (16 levels a channel); `skip` is a colour whose neighbourhood is left out."""
    p = px.astype(np.float32)
    if skip is not None:
        p = p[np.linalg.norm(p - skip, axis=1) >= skip_dist]
    if len(p) < 6:
        return None, 0
    q = (p // 16).astype(np.int32)
    idx = q[:, 0] * 256 + q[:, 1] * 16 + q[:, 2]
    top = int(np.bincount(idx).argmax())
    c = np.median(p[idx == top], axis=0)
    for _ in range(2):
        near = np.linalg.norm(p - c, axis=1) < 30
        if near.sum() < 3:
            break
        c = np.median(p[near], axis=0)
    return c, int((np.linalg.norm(p - c, axis=1) < 45).sum())


def measure(img, mask, gain):
    """Colours of one roof. img: crop (H, W, 3) uint8; mask: the shape; gain: the tile cast gains."""
    for k in (4, 2, 1):
        inner = ndimage.binary_erosion(mask, iterations=k)
        if inner.sum() >= 25:
            break
    else:
        inner = mask
    n = int(inner.sum())
    if n < 12:
        return None
    f = img.astype(np.float32)
    mx, mn = f.max(2), f.min(2)
    v = mx / 255
    lum = 0.299 * f[..., 0] + 0.587 * f[..., 1] + 0.114 * f[..., 2]
    vin = v[inner]
    shadow = inner & (v < max(.18, .5 * float(np.percentile(vin, 80))))
    tex = np.sqrt(np.maximum(ndimage.uniform_filter(lum ** 2, 3) - ndimage.uniform_filter(lum, 3) ** 2, 0))
    green = (f[..., 1] > f[..., 0] + 8) & (f[..., 1] > f[..., 2] + 32)  # leaves are yellow-green; roof paint is blue-green
    tree = inner & green & (tex > 6) & ~shadow
    clear = inner & ~shadow & ~tree
    nc = int(clear.sum())
    out = {"pixels": n, "clear": nc, "shadowFrac": round(float(shadow.sum()) / n, 3), "treeFrac": round(float(tree.sum()) / n, 3)}
    if nc < 8:
        out.update(dominant=None, second=None, confidence=0.0, usable=False)
        return out
    px = img[clear]
    ga, gb = gain
    fixed = np.clip(px.astype(np.float32) * ga + gb, 0, 255)
    cd, nd = common_colour(fixed)
    ps, ns = common_colour(fixed, skip=cd)
    rd, _ = common_colour(px)
    rs, _ = common_colour(px, skip=rd)
    dom = {"hex": hexof(cd), "frac": round(nd / nc, 3), "rawHex": hexof(rd)}
    sec = None
    if ps is not None and ns / nc >= .1:
        sec = {"hex": hexof(ps), "frac": round(ns / nc, 3), "rawHex": hexof(rs if rs is not None else ps)}
    c1 = min(1.0, nc / 120)
    c2 = nc / n
    c3 = min(1.0, dom["frac"] / .6)
    conf = round(c1 * (.5 * c2 + .5 * c3), 2)
    out.update(dominant=dom, second=sec, confidence=conf, usable=bool(conf >= .35 and nc >= 40))
    return out


def colour_class(hexv):
    import colorsys
    r, g, b = (int(hexv[i:i + 2], 16) for i in (1, 3, 5))
    h, s_, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    if v > .82 and s_ < .18:
        return "흰색"
    if s_ < .15:
        return "회색"
    h *= 360
    if 80 <= h < 190 and s_ >= .2:
        return "녹색"
    if 190 <= h <= 260:
        return "파랑"
    if h < 50 or h >= 330:
        return "갈색·적색"
    return "기타"


def patch_rgb(d, zone, rows):
    """roofs.py wrote the mean colour as `rgb`; shape reads that field, so it gets the corrected dominant colour of the roof (usable measurements only)."""
    path = d / f"{zone}.ndjson.gz"
    if not path.exists():
        return
    by = {(r["pnu"], str(r["a0"])): r for r in rows.values()}
    out, n = [], 0
    with gzip.open(path, "rt", encoding="utf-8") as fh:
        for line in fh:
            o = json.loads(line)
            r = by.get((str(o.get("pnu", "")).strip(), str(o.get("a0"))))
            if "meanRgb" not in o:
                o["meanRgb"] = o.get("rgb")
            if r and r["usable"] and r["dominant"]:
                o["rgb"] = r["dominant"]["hex"]
                o["rgb2"] = r["second"]["hex"] if r["second"] else None
                o["rgbConfidence"] = r["confidence"]
                if o.get("kind") == "평지붕":
                    o["subtype"] = ("옥상 정원" if r["treeFrac"] > .4 else colour_class(r["dominant"]["hex"]))
                n += 1
            out.append(json.dumps(o, ensure_ascii=False, separators=(",", ":")))
    with gzip.open(path, "wt", encoding="utf-8") as fh:
        fh.write("\n".join(out) + "\n")
    print(f"{path.name}: rgb replaced for {n} of {len(out)} buildings")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--zone", required=True)
    ap.add_argument("--sheet", type=int, default=0)
    ap.add_argument("--seed", type=int, default=3)
    args = ap.parse_args()
    zone = args.zone
    from pyproj import Transformer
    tr = Transformer.from_crs(5186, 4326, always_xy=True)
    led = ledger.fdir_ledger(zone)
    vw = next(list(ledger.read_data(zone, e["extract"])) for e in led["entries"] if e["source"] == "vworld" and e["file"].endswith(".shp") and e["extract"])
    tiles = roofs.Tiles(R.factory_dir() / "sources" / "downloads" / "vworld-tiles" / zone, capacity=400)
    gains = Gains(tiles)
    items = []
    for i, b in enumerate(vw):
        g = b.get("g") or []
        f = b["f"]
        if len(g) < 4 or not f.get("A2"):
            continue
        px, py = roofs.to_pixels(g, tr)
        items.append((int(px.mean() // 256), int(py.mean() // 256), i, b, px, py))
    items.sort(key=lambda t: (t[0], t[1]))
    d = R.factory_dir() / "sources" / "roofs"
    d.mkdir(parents=True, exist_ok=True)
    stats = {"buildings": len(items), "measured": 0, "usable": 0, "skipped": {}}
    rows = {}
    for tx, ty, i, b, px, py in items:
        f = b["f"]
        x0, x1, y0, y1 = int(px.min()) - 1, int(px.max()) + 2, int(py.min()) - 1, int(py.max()) + 2
        key = f"gis_buildings/{f['A2'][:5]}{int(f['A0']):08d}0"
        if x1 - x0 > 700 or y1 - y0 > 700:
            stats["skipped"]["too big"] = stats["skipped"].get("too big", 0) + 1
            continue
        img = tiles.crop(x0, y0, x1, y1)
        if img is None:
            stats["skipped"]["no tile"] = stats["skipped"].get("no tile", 0) + 1
            continue
        pm = Image.new("L", (x1 - x0, y1 - y0), 0)
        ImageDraw.Draw(pm).polygon([(float(a - x0), float(c - y0)) for a, c in zip(px, py)], fill=1)
        gain = gains.at(tx, ty)
        m = measure(img, np.asarray(pm, bool), gain)
        if m is None:
            stats["skipped"]["too small"] = stats["skipped"].get("too small", 0) + 1
            continue
        stats["measured"] += 1
        stats["usable"] += bool(m["usable"])
        rows[key] = {"key": key, "pnu": f["A2"].strip(), "a0": f.get("A0"), "center": [b.get("x"), b.get("y")], **m, "gain": [round(float(v), 3) for v in gain[0]], "offset": [round(float(v), 1) for v in gain[1]],
                     "_i": i, "_crop": (x0, y0, x1, y1)}
    with gzip.open(d / f"{zone}-colors.ndjson.gz", "wt", encoding="utf-8") as fh:
        for r in rows.values():
            fh.write(json.dumps({k: v for k, v in r.items() if not k.startswith("_")}, ensure_ascii=False, separators=(",", ":")) + "\n")
    (d / f"{zone}-colors.json").write_text(json.dumps(stats, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(stats, ensure_ascii=False))
    patch_rgb(d, zone, rows)
    if args.sheet:
        rnd = random.Random(args.seed)
        usable = [r for r in rows.values() if r["usable"]]
        pick = rnd.sample(usable, args.sheet)
        stats["sheet"] = args.sheet
        out = d / "colors-sample"
        out.mkdir(exist_ok=True)
        by_i = {i_: (px_, py_) for _, _, i_, _, px_, py_ in items}
        cells = []
        for n, r in enumerate(pick):
            x0, y0, x1, y1 = r["_crop"]
            cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
            half = max(max(x1 - x0, y1 - y0) // 2 + 30, 70)
            img = tiles.crop(cx - half, cy - half, cx + half, cy + half)
            im = Image.fromarray(img).convert("RGB")
            px, py = by_i[r["_i"]]
            ImageDraw.Draw(im).polygon([(float(a - (cx - half)), float(c - (cy - half))) for a, c in zip(px, py)], outline=(255, 255, 0))
            im = im.resize((300, 300), Image.LANCZOS)
            cell = Image.new("RGB", (420, 300), (20, 20, 20))
            cell.paste(im, (0, 0))
            dr = ImageDraw.Draw(cell)
            sw = [("corr1", r["dominant"]["hex"]), ("corr2", r["second"]["hex"] if r["second"] else None), ("raw1", r["dominant"]["rawHex"])]
            for k, (label, hx) in enumerate(sw):
                y = 8 + k * 96
                if hx:
                    dr.rectangle((310, y, 410, y + 70), fill=hx)
                dr.text((310, y + 74), f"{label} {hx or '-'}", fill=(255, 255, 255))
            dr.text((6, 6), f"{n} conf {r['confidence']} shadow {r['shadowFrac']} tree {r['treeFrac']}", fill=(255, 255, 255))
            cells.append(cell)
        for s in range(0, len(cells), 8):
            sheet = Image.new("RGB", (2 * 426, 4 * 306), (40, 40, 40))
            for k, c in enumerate(cells[s:s + 8]):
                sheet.paste(c, ((k % 2) * 426, (k // 2) * 306))
            sheet.save(out / f"s{s // 8}.png")
        json.dump([{k: v for k, v in r.items() if not k.startswith("_")} for r in pick], open(out / "pick.json", "w"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
