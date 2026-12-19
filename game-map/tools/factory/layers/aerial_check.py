"""Draws the new walls and the buildings over the aerial photograph (vworld tiles, XYZ level 19) for a square of a tile.
Usage: aerial_check.py <tiles folder> <tile> <east m> <south m> <size m> <out.png> [aerial folder]
Walls kept are drawn yellow; walls that run along a building wall (80% of their length within 1 m of it) red; buildings cyan."""
import gzip
import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw
from pyproj import Transformer
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union

from common import SEOUL, tile_center

Z = 19
to_ll = Transformer.from_crs("EPSG:5186", "EPSG:4326", always_xy=True)


def pixel(e, n):
    lon, lat = to_ll.transform(e, n)
    return (lon + 180) / 360 * 2 ** Z * 256, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** Z * 256


def layer(folder, tile, name):
    f = sorted(Path(folder, tile).glob(f"{name}-*.json*"))
    f = [p for p in f if p.suffix == ".json" or p.name.endswith(".json.gz")][0]
    return json.loads((gzip.open(f, "rt") if f.suffix == ".gz" else open(f)).read())["data"]


def main():
    folder, tile, east, south, size, out, *rest = sys.argv[1:]
    aerial = Path(rest[0]) if rest else SEOUL / "factory/sources/downloads/vworld-tiles/cheongnyangni/19"
    east, south, size = float(east), float(south), float(size)
    cx, cy = tile_center(tile)
    x0, y0, x1, y1 = east - size / 2, south - size / 2, east + size / 2, south + size / 2
    to_en = lambda x, z: (cx + x, cy - z)
    corners = [pixel(*to_en(x, z)) for x, z in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    px0, py0 = min(c[0] for c in corners), min(c[1] for c in corners)
    px1, py1 = max(c[0] for c in corners), max(c[1] for c in corners)
    tx0, ty0, tx1, ty1 = int(px0 // 256), int(py0 // 256), int(px1 // 256), int(py1 // 256)
    sheet = Image.new("RGB", ((tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256), "#222")
    for tx in range(tx0, tx1 + 1):
        for ty in range(ty0, ty1 + 1):
            p = aerial / str(tx) / f"{ty}.jpeg"
            if p.is_file():
                sheet.paste(Image.open(p).convert("RGB"), ((tx - tx0) * 256, (ty - ty0) * 256))
    scale = 4
    box = (int(px0 - tx0 * 256), int(py0 - ty0 * 256), int(px1 - tx0 * 256) + 1, int(py1 - ty0 * 256) + 1)
    image = sheet.crop(box).resize(((box[2] - box[0]) * scale, (box[3] - box[1]) * scale), Image.LANCZOS)
    draw = ImageDraw.Draw(image)
    project = lambda x, z: tuple((v - o) * scale for v, o in zip(pixel(*to_en(x, z)), (px0, py0)))
    structures, street = layer(folder, tile, "structures"), layer(folder, tile, "street")
    walls = unary_union([Polygon(b["ring"]).exterior for b in structures["buildings"]]).buffer(1)
    kept = hug = 0.0
    for b in structures["buildings"]:
        draw.line([project(*p) for p in b["ring"]], fill="#00e5ff", width=2)
    for f in street["fences"]:
        if f["role"] != "garden_wall":
            continue
        line = LineString(f["path"])
        if not (x0 - 5 < f["point"][0] < x1 + 5 and y0 - 5 < f["point"][1] < y1 + 5):
            continue
        share = line.intersection(walls).length / max(line.length, .01)
        colour = "#ff2020" if share >= .8 else "#ffe000"
        hug += line.length if share >= .8 else 0
        kept += 0 if share >= .8 else line.length
        draw.line([project(*p) for p in f["path"]], fill=colour, width=3)
    import os
    gone = 0.0
    if os.environ.get("LQ_BEFORE"):
        # walls the earlier set had and this one dropped (pulled-down buildings, construction sites): purple
        kept_lines = unary_union([LineString(f["path"]).buffer(.6) for f in street["fences"] if f["role"] == "garden_wall" and len(f["path"]) > 1])
        for f in layer(os.environ["LQ_BEFORE"], tile, "street")["fences"]:
            if f["role"] != "garden_wall" or not (x0 - 5 < f["point"][0] < x1 + 5 and y0 - 5 < f["point"][1] < y1 + 5):
                continue
            line = LineString(f["path"])
            if line.intersection(kept_lines).length < line.length * .5:
                gone += line.length
                draw.line([project(*p) for p in f["path"]], fill="#c040ff", width=4)
    image.save(out)
    print(out, "purple", round(gone), "m", "yellow", round(kept), "m  red", round(hug), "m")


main()
