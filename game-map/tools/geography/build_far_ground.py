# 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅)
"""The far ground seen from above past the built tiles: one height grid and one picture of the city and 4 km around it.

Usage: [LQ_CITY=seoul] build_far_ground.py <WorldCover window GeoTIFF> <Copernicus GLO-30 GeoTIFF>... [--buildings <buildings.ndjson.gz>] --output <folder>
The city (geodata/cities.json) gives the tiles read, the folder written (its far/) and the span (far.spanM).
Several Copernicus tiles may be given (Seoul lies across E126 and E127); each fills the part it covers.
--dry-only repaints, in the published picture, only the pixels painted as water where the tiles now have land. Everything else is kept; it needs no Copernicus tile.
--buildings adds a box for every building of the raw file outside the built tiles, so the city past them stands up from above.
Heights come from the tiles' own grids where a tile exists and from Copernicus elsewhere, every 75 m.
The picture is 2048 x 2048 (18.75 m a pixel): ESA WorldCover classes, then the tiles' water, lawns, road surfaces,
parking lots and roofs, drawn at twice the size and averaged. Woods stay as WorldCover has them, as the tiles plant trees only there; a lawn on wooded ground is left wooded.
Each building also becomes a box: the smallest rectangle round its outline and its height, for the city past the tiles.
Writes heights-<hash>.bin (little-endian uint16 decimetres), ground-<hash>.webp, boxes-<hash>.bin and ground.json.
boxes-<hash>.bin holds, for n boxes, uint16 x[n] and z[n] (the middle, span / 65535 a step east and south of the north-west corner),
then uint8 width[n] and depth[n] (half metres), turn[n] (pi / 256 a step), height[n] (half metres) and roof[n] (1 for pitched)."""
import argparse
from hashlib import sha256
import json
import math
from pathlib import Path
from itertools import chain

import numpy as np
from pyproj import Transformer
import rasterio
from rasterio.features import rasterize
from rasterio.transform import Affine
from scipy.ndimage import gaussian_filter, map_coordinates
from shapely.geometry import Polygon, box

import ndjson
from city import CITY, PUBLIC
from pack_tiles import read_layer
from tiles import NORTH, SIZE, WEST, forward

SPAN, HEIGHTS, PICTURE, DRAWN = CITY["far"]["spanM"] or 38400, 512, 2048, 4096
PITCH = SPAN / HEIGHTS
backward = Transformer.from_crs("EPSG:5186", "EPSG:4326", always_xy=True).transform
# sRGB colours of the classes of ESA WorldCover 2021 (10 tree, 20 shrub, 30 grass, 40 crop, 50 built, 60 bare, 80 water, 90 wetland).
CLASSES = {10: "#36502c", 20: "#5c6a3c", 30: "#7f9150", 40: "#97a063", 50: "#a39d8a", 60: "#b09d7a", 70: "#e8e8e8", 80: "#0a3245", 90: "#5f7c55", 95: "#3f5a3a", 100: "#8a9468"}
WATER, PARK, ROAD, LOT, ROOF, PITCHED = "#0a3245", "#6f8a48", "#8e8d88", "#9e9d96", "#c3c1ba", "#9a7f6d"
LAWNS = {"park", "pitch", "garden", "green"}


def linear(hex_color):
    value = np.array([int(hex_color[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(value <= .04045, value / 12.92, ((value + .055) / 1.055) ** 2.4)


def srgb(value):
    value = np.clip(value, 0, 1)
    return np.where(value <= .0031308, value * 12.92, 1.055 * value ** (1 / 2.4) - .055)


def frame(index):
    """West and north edges of the square: the tiles' extent in its middle."""
    ids = [tuple(map(int, key.split("_"))) for key in index["tiles"]]
    east = (min(c for c, _ in ids) + max(c for c, _ in ids) + 1) / 2
    south = (min(r for _, r in ids) + max(r for _, r in ids) + 1) / 2
    return WEST + SIZE * east - SPAN / 2, NORTH - SIZE * south + SPAN / 2


def layer(identity, entry, name):
    """A tile's layer, plain or packed (pack_tiles.py)."""
    path = PUBLIC / "tiles" / identity / f"{name}-{entry['layers'][name][0][:12]}.json"
    return json.loads(read_layer(path if path.is_file() else path.with_name(path.name + ".gz")))["data"]


def box_of(outline, item):
    """Middle, width, depth and turn of the smallest rectangle round an outline, with the building's height and roof."""
    corners = list(outline.minimum_rotated_rectangle.exterior.coords)[:4]
    (x0, y0), (x1, y1), (x2, y2) = corners[:3]
    width, depth = math.hypot(x1 - x0, y1 - y0), math.hypot(x2 - x1, y2 - y1)
    turn = math.atan2(y1 - y0, x1 - x0) % math.pi
    middle = outline.minimum_rotated_rectangle.centroid
    return middle.x, middle.y, width, depth, turn, item.get("heightM", 6), item.get("roof") == "pitched"


def pack_boxes(boxes, west, north, span=SPAN):
    values = np.array(boxes, np.float64).reshape(-1, 7)
    step = span / 65535
    planes = [np.round((values[:, 0] - west) / step).astype("<u2"), np.round((north - values[:, 1]) / step).astype("<u2")]
    planes += [np.clip(np.round(values[:, column] * 2), 1, 255).astype(np.uint8) for column in (2, 3)]
    planes += [np.round(values[:, 4] / math.pi * 256).astype(np.int64).clip(0, 255).astype(np.uint8),
               np.clip(np.round(values[:, 5] * 2), 2, 255).astype(np.uint8), values[:, 6].astype(np.uint8)]
    return b"".join(plane.tobytes() for plane in planes)


def tile_boxes(index):
    """Read each building only where the tile owns its centre."""
    for identity, entry in index["tiles"].items():
        col, row = map(int, identity.split("_"))
        mx, mn = WEST + SIZE * (col + .5), NORTH - SIZE * (row + .5)
        for item in layer(identity, entry, "structures")["buildings"]:
            x, z = item["point"]
            if not (-SIZE / 2 <= x < SIZE / 2 and -SIZE / 2 <= z < SIZE / 2):
                continue
            outline = Polygon([(mx + x, mn - z) for x, z in item["ring"]])
            if outline.area > 0:
                yield box_of(outline, item)


def boxes_outside_tiles(meta, index, data):
    """Keep the old packet's buildings outside the newer tiles."""
    info = meta["boxes"]
    count = info["count"]
    unit = info.get("span", meta["span"]) / 65535
    west, north = info.get("west", meta["west"]), info.get("north", meta["north"])
    x, z = np.frombuffer(data, "<u2", count * 2).reshape(2, count)
    for i, (east, northing) in enumerate(zip(west + x * unit, north - z * unit)):
        identity = f"{math.floor((east - WEST) / SIZE)}_{math.floor((NORTH - northing) / SIZE)}"
        if identity not in index["tiles"]:
            yield east, northing, data[4 * count + i] / 2, data[5 * count + i] / 2, \
                data[6 * count + i] * math.pi / 256, data[7 * count + i] / 2, data[8 * count + i]


def refresh_boxes(output):
    """Renew the boxes without resampling the published terrain."""
    index = json.loads((PUBLIC / "tiles/index.json").read_text())
    manifest = output / "ground.json"
    meta = json.loads(manifest.read_text())
    old = output / meta["boxes"]["file"]
    boxes = list(chain(boxes_outside_tiles(meta, index, old.read_bytes()), tile_boxes(index)))
    west = math.floor(min(meta["west"], min(box[0] for box in boxes)) / SIZE) * SIZE
    north = math.ceil(max(meta["north"], max(box[1] for box in boxes)) / SIZE) * SIZE
    span = math.ceil(max(meta["west"] + meta["span"] - west, north - meta["north"] + meta["span"],
                         max(box[0] - west for box in boxes), max(north - box[1] for box in boxes)) / SIZE) * SIZE
    data = pack_boxes(boxes, west, north, span)
    name = f"boxes-{sha256(data).hexdigest()[:12]}.bin"
    (output / name).write_bytes(data)
    meta["boxes"] = {"file": name, "count": len(boxes), "west": west, "north": north, "span": span}
    manifest.write_text(json.dumps(meta, ensure_ascii=False, indent=1) + "\n")
    if old.name != name:
        old.unlink()
    print(json.dumps(meta["boxes"], ensure_ascii=False))


def extra_boxes(path, index, west, north):
    """Boxes of the raw file's buildings that stand outside every built tile and inside the square, with heights as build_official gives them."""
    from official_buildings import height
    from shapely.geometry import Polygon as Outline
    built = {tuple(map(int, key.split("_"))) for key in index["tiles"]}
    for item in ndjson.read(path):
        ring = [forward(lon, lat) for lon, lat in item["geometry"]["coordinates"][0]]
        outline = Outline(ring)
        if not outline.is_valid or outline.area < 20:
            continue
        middle = outline.centroid
        if (math.floor((middle.x - WEST) / SIZE), math.floor((NORTH - middle.y) / SIZE)) in built:
            continue
        if not (west < middle.x < west + SPAN and north - SPAN < middle.y < north):
            continue
        _, tall, _ = height(item["properties"], outline.area)
        yield box_of(outline, {"heightM": tall})


def build(cover_path, dem_paths, output, buildings=None, dry_only=False):
    index = json.loads((PUBLIC / "tiles/index.json").read_text())
    west, north = frame(index)
    # Heights: Copernicus first, then each tile's grid where it lies.
    if dry_only:
        manifest = output / "ground.json"
        meta = json.loads(manifest.read_text())
        west, north = meta["west"], meta["north"]
    nodes = west + PITCH * (np.arange(HEIGHTS) + .5), north - PITCH * (np.arange(HEIGHTS) + .5)
    east_grid, north_grid = np.meshgrid(*nodes)
    lon, lat = backward(east_grid, north_grid)
    heights = np.zeros(lon.shape, np.float32)
    for dem_path in dem_paths:
        with rasterio.open(dem_path) as dem:
            col, row = ~dem.transform * (lon, lat)
            found = map_coordinates(dem.read(1), [row - .5, col - .5], order=1, mode="nearest").astype(np.float32)
            west_, south_, east_, north_ = dem.bounds
            covered = (lon >= west_) & (lon < east_) & (lat >= south_) & (lat < north_)
            heights[covered] = found[covered]
    from_tiles = np.zeros_like(heights, bool)
    for identity, entry in index["tiles"].items():
        c, r = map(int, identity.split("_"))
        mx, my = WEST + SIZE * c + SIZE / 2, NORTH - SIZE * r - SIZE / 2
        grid = layer(identity, entry, "elevation")
        x, z = east_grid - mx, my - north_grid
        inside = (np.abs(x) <= SIZE / 2) & (np.abs(z) <= SIZE / 2)
        u = (x[inside] - grid["origin"][0]) / grid["pitch"]
        v = (z[inside] - grid["origin"][1]) / grid["pitch"]
        own = np.array(grid["heights"], np.float32).reshape(grid["rows"], grid["cols"]) + grid.get("datumM", 0)
        heights[inside] = map_coordinates(own, [v, u], order=1, mode="nearest")
        from_tiles |= inside

    # Colours: land cover classes at the drawing size, then what the tiles hold.
    step = SPAN / DRAWN
    centres = west + step * (np.arange(DRAWN) + .5), north - step * (np.arange(DRAWN) + .5)
    with rasterio.open(cover_path) as source:
        classes = source.read(1)
        cover_transform = source.transform
    colour = np.zeros((DRAWN, DRAWN, 3), np.float32)
    trees = np.zeros((DRAWN, DRAWN), bool)
    for row0 in range(0, DRAWN, 512):
        e, n = np.meshgrid(centres[0], centres[1][row0:row0 + 512])
        lon, lat = backward(e, n)
        cols, rows = ~cover_transform * (lon, lat)
        found = classes[np.clip(rows.astype(int), 0, classes.shape[0] - 1), np.clip(cols.astype(int), 0, classes.shape[1] - 1)]
        part = np.zeros(found.shape + (3,), np.float32)
        for code, hex_color in CLASSES.items():
            part[found == code] = linear(hex_color)
        colour[row0:row0 + 512] = part
        trees[row0:row0 + 512] = found == 10
    # Crowns in clumps and every surface a little uneven, from a fixed seed so the picture builds the same each time.
    noise = np.random.default_rng(5186).standard_normal((DRAWN, DRAWN)).astype(np.float32)
    clumps = gaussian_filter(noise, 1.2) * 2.4 + gaussian_filter(noise, 6) * 5
    under_water = (np.abs(colour - linear(CLASSES[80])).max(axis=2) < 1e-6) if dry_only else None
    colour *= np.clip(1 + np.where(trees, .30, .10) * clumps, .55, 1.5)[..., None]
    drawn = Affine(step, 0, west, 0, -step, north)
    shapes = {name: [] for name in ("water", "park", "road", "lot", "roof", "pitched")}
    tall, boxes = [], []
    for identity, entry in index["tiles"].items():
        c, r = map(int, identity.split("_"))
        mx, my = WEST + SIZE * c + SIZE / 2, NORTH - SIZE * r - SIZE / 2
        place = lambda ring: [(mx + x, my - z) for x, z in ring]
        polygon = lambda item: Polygon(place(item["ring"]), [place(hole) for hole in item.get("holes", [])])
        surface, street, structures = (layer(identity, entry, name) for name in ("surface", "street", "structures"))
        shapes["water"] += [polygon(item) for item in surface.get("water", [])]
        shapes["park"] += [polygon(item) for item in surface.get("green", []) if item.get("role") in LAWNS]
        shapes["road"] += [polygon(item) for item in street.get("roadSurfaces", [])]
        shapes["lot"] += [polygon(item) for item in street.get("parkingLots", [])]
        for item in structures.get("buildings", []):
            # A building painted on its neighbour's ground is listed by both tiles; its own tile holds its point.
            px, pz = item["point"]
            if abs(px) > SIZE / 2 or abs(pz) > SIZE / 2:
                continue
            outline = polygon(item)
            if outline.area == 0:
                continue
            shapes["pitched" if item.get("roof") == "pitched" else "roof"].append(outline)
            tall.append((outline, min(60, item.get("heightM", 6))))
            boxes.append(box_of(outline, item))
    if buildings:
        boxes += list(extra_boxes(buildings, index, west, north))
    for name, hex_color in (("park", PARK), ("water", WATER), ("lot", LOT), ("road", ROAD)):
        mask = rasterize(((shape, 1) for shape in shapes[name] if shape.is_valid and not shape.is_empty), (DRAWN, DRAWN), transform=drawn, dtype=np.uint8).astype(bool)
        if name == "park":
            mask &= ~trees
            park = mask
        if name == "water":
            wet = mask
            if dry_only:
                # The tiles know the shore better than the 10 m cover: cover water outside their water is a grassy bank.
                own = rasterize(((box(WEST + SIZE * c, NORTH - SIZE * (r + 1), WEST + SIZE * (c + 1), NORTH - SIZE * r), 1) for c, r in (tuple(map(int, identity.split("_"))) for identity in index["tiles"])), (DRAWN, DRAWN), transform=drawn, dtype=np.uint8).astype(bool)
                colour[own & ~wet & ~park & under_water] = linear(CLASSES[30])
        colour[mask] = linear(hex_color)
    # Ground around tall buildings is darker, whatever side the sun is on.
    height = rasterize(((shape, value) for shape, value in tall if shape.is_valid), (DRAWN, DRAWN), transform=drawn, dtype=np.float32)
    shade = np.clip(gaussian_filter(height, 18 / step) / 22, 0, .32)
    colour *= (1 - shade)[..., None]
    for name, hex_color in (("roof", ROOF), ("pitched", PITCHED)):
        mask = rasterize(((shape, 1) for shape in shapes[name] if shape.is_valid and not shape.is_empty), (DRAWN, DRAWN), transform=drawn, dtype=np.uint8).astype(bool)
        colour[mask] = linear(hex_color) * (.92 + .16 * np.clip(height[mask] / 40, 0, 1))[..., None]
    picture = colour.reshape(PICTURE, 2, PICTURE, 2, 3).mean((1, 3))
    picture = (srgb(picture) * 255 + .5).astype(np.uint8)
    if dry_only:
        with rasterio.open(output / meta["picture"]["file"]) as published:
            before = published.read().transpose(1, 2, 0)
        reduced = lambda mask: mask.reshape(PICTURE, 2, PICTURE, 2).mean((1, 3))
        blue = np.abs(before.astype(int) - [int(WATER[k:k + 2], 16) for k in (1, 3, 5)]).sum(2) < 90
        dry = blue & (reduced(own) == 1) & (reduced(wet) < .5)
        picture = np.where(dry[..., None], picture, before)
        print("repainted", int(dry.sum()))

    output.mkdir(parents=True, exist_ok=True)
    temporary = output / "ground.webp"
    with rasterio.open(temporary, "w", driver="WEBP", width=PICTURE, height=PICTURE, count=3, dtype="uint8", QUALITY=82) as out:
        out.write(picture.transpose(2, 0, 1))
    data = temporary.read_bytes()
    temporary.unlink()
    for extra in output.glob("ground.webp.aux.xml"):
        extra.unlink()
    picture_name = f"ground-{sha256(data).hexdigest()[:12]}.webp"
    if dry_only:
        old = output / meta["picture"]["file"]
        (output / picture_name).write_bytes(data)
        meta["picture"]["file"] = picture_name
        manifest.write_text(json.dumps(meta, ensure_ascii=False, indent=1) + "\n")
        if old.name != picture_name:
            old.unlink()
        print(json.dumps(meta["picture"], ensure_ascii=False))
        return
    (output / picture_name).write_bytes(data)
    height_bytes = np.round(heights * 10).astype("<u2").tobytes()
    height_name = f"heights-{sha256(height_bytes).hexdigest()[:12]}.bin"
    (output / height_name).write_bytes(height_bytes)
    box_bytes = pack_boxes(boxes, west, north)
    box_name = f"boxes-{sha256(box_bytes).hexdigest()[:12]}.bin"
    (output / box_name).write_bytes(box_bytes)
    meta = {"schemaVersion": 1, "projection": "EPSG:5186", "west": west, "north": north, "span": SPAN,
            "heights": {"file": height_name, "size": HEIGHTS, "pitch": PITCH},
            "picture": {"file": picture_name, "size": PICTURE}, "boxes": {"file": box_name, "count": len(boxes)},
            "range": [float(heights.min()), float(heights.max())], "fromTiles": round(float(from_tiles.mean()), 4)}
    (output / "ground.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1) + "\n")
    print(json.dumps(meta, ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("cover", nargs="?")
    parser.add_argument("dem", nargs="*")
    parser.add_argument("--boxes-only", action="store_true")
    parser.add_argument("--dry-only", action="store_true", help="repaint only the land the published picture shows as water")
    parser.add_argument("--buildings", type=Path)
    parser.add_argument("--output", type=Path, default=PUBLIC / "far")
    arguments = parser.parse_args()
    if arguments.boxes_only:
        refresh_boxes(arguments.output)
    elif arguments.cover and (arguments.dem or arguments.dry_only):
        build(arguments.cover, arguments.dem, arguments.output, arguments.buildings, arguments.dry_only)
    else:
        parser.error("cover and DEM files are required unless --boxes-only is used")
