"""Why the buildings of the original data that a tile lacks are lacking: each is sorted by what is found for it in the zone's tiles.
Run with the geography interpreter: why_missing.py --raw <raw folder> --tiles a,b --roots <tile folders> [--out file]
  covered by several   buildings of the tile cover it together (each less than half) - the tile has it, split
  other tile           another tile holds a building that covers half of it
  on water             half of it lies on a water polygon of the tile
  tiny                 under 6 m² (a hut, a kiosk, a survey sliver)
  overlapped mapped    30% or more is covered by a mapped (OpenStreetMap) building that the build keeps instead
  none                 nothing of the tile lies on it
Prints {"counts": {...}, "missing": [{"tile","id","areaM2","reason","pnu","use"} …]}."""
import argparse
import gzip
import json
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parents[1] / "geography"))
os.environ.setdefault("LQ_CITY", "seoul")

from pyproj import Transformer
from shapely import STRtree, make_valid
from shapely.geometry import Polygon, shape
from shapely.ops import transform, unary_union

import coverage as C
import tiles as grid

to_grid = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True).transform


def local_shapes(roots, tile, name="structures"):
    east, south = grid.parse(tile)
    cx, cy = grid.center(east, south)
    items = C.tile_buildings(roots, tile) if name == "structures" else None
    out = []
    for item in items or []:
        ring = [(cx + x, cy - z) for x, z in item["ring"]]
        if len(ring) >= 4:
            out.append((make_valid(Polygon(ring)), item))
    return out


def water_of(roots, tile):
    east, south = grid.parse(tile)
    cx, cy = grid.center(east, south)
    path = C.layer_path(next(r for r in roots if (Path(r) / "index.json").is_file() and tile in json.loads((Path(r) / "index.json").read_text())["tiles"]), tile, "surface")
    if not path:
        return None
    raw = path.read_bytes()
    data = json.loads(gzip.decompress(raw) if path.suffix == ".gz" else raw)["data"]
    polygons = [make_valid(Polygon([(cx + x, cy - z) for x, z in item["ring"]])) for item in data.get("water", []) if len(item.get("ring", [])) >= 4]
    return unary_union(polygons) if polygons else None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", type=Path, required=True)
    parser.add_argument("--tiles", required=True)
    parser.add_argument("--roots", required=True)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--removed", type=Path, help="raw/removed-buildings.json of the run")
    args = parser.parse_args()
    wanted, roots = args.tiles.split(","), args.roots.split(":")
    owned = {tile: [] for tile in wanted}
    removed = set(json.loads(args.removed.read_text())["keys"]) if args.removed and args.removed.is_file() else set()
    counter = {}
    with gzip.open(args.raw / "buildings.ndjson.gz", "rt") as stream:
        for line in stream:
            feature = json.loads(line)
            gis_key = None
            if feature["properties"].get("source") != "ngii" and feature["properties"].get("pnu"):
                base = f"{feature['properties']['pnu'][:5]}{int(feature['id']):08d}"
                counter[base] = counter.get(base, -1) + 1
                gis_key = f"gis_buildings/{base}{counter[base]}"
            polygon = make_valid(transform(to_grid, shape(feature["geometry"])))
            if polygon.is_empty or polygon.area == 0:
                continue
            point = polygon.representative_point()
            tile = grid.tile_id(int((point.x - grid.WEST) // grid.SIZE), int((grid.NORTH - point.y) // grid.SIZE))
            if tile in owned:
                owned[tile].append((feature["id"], polygon, feature["properties"], gis_key))
    counts, missing = {}, []
    near_cache = {}
    for tile in wanted:
        mine = local_shapes(roots, tile)
        if not mine:
            continue
        tree = STRtree([s for s, _ in mine])
        water = water_of(roots, tile)
        for identity, polygon, props, gis_key in owned[tile]:
            area = polygon.area
            covered = any(polygon.intersection(mine[i][0]).area >= area / 2 for i in tree.query(polygon))
            if covered:
                continue
            overlap = sum(polygon.intersection(mine[i][0]).area for i in tree.query(polygon))
            reason = "none"
            if gis_key in removed:
                continue
            if area < 1:
                reason = "sliver under 1 m2"
            elif area < 6:
                reason = "tiny"
            elif water is not None and polygon.intersection(water).area >= area / 2:
                reason = "on water"
            elif overlap >= area / 2:
                reason = "covered by several"
            else:
                east, south = grid.parse(tile)
                for de in (-1, 0, 1):
                    for ds in (-1, 0, 1):
                        other = f"{east + de}_{south + ds}"
                        if other == tile or not any((Path(r) / "index.json").is_file() and other in json.loads((Path(r) / "index.json").read_text())["tiles"] for r in roots):
                            continue
                        if other not in near_cache:
                            shapes = local_shapes(roots, other)
                            near_cache[other] = (STRtree([s for s, _ in shapes]), shapes)
                        otree, shapes = near_cache[other]
                        if any(polygon.intersection(shapes[i][0]).area >= area / 2 for i in otree.query(polygon)):
                            reason = "other tile"
                if reason == "none" and overlap >= .3 * area:
                    reason = "overlapped mapped"
            counts[reason] = counts.get(reason, 0) + 1
            missing.append({"tile": tile, "id": identity, "areaM2": round(area, 1), "reason": reason, "key": gis_key, "pnu": props.get("pnu"), "use": props.get("use"), "floors": props.get("floors")})
    result = {"counts": counts, "total": len(missing), "missing": missing}
    text = json.dumps(result, ensure_ascii=False)
    if args.out:
        args.out.write_text(text)
    print(json.dumps({"counts": counts, "total": len(missing)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
