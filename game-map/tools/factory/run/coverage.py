"""Whether a tile holds every building of the original (V-World) data, counted from the original and not from the tile's own list.
Run with the geography tools' interpreter: coverage.py --raw <raw folder> --tiles -3_6,-3_7 --roots <tile folder>:<tile folder> [--out file]
A building of the raw file belongs to the tile that holds its representative point. It is missing when no building of that tile covers half of its area.
Prints {"<tile>": {"raw": n, "missing": m, "keys": [first ids]}}."""
import argparse
import gzip
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "geography"))
import os
os.environ.setdefault("LQ_CITY", "seoul")

from pyproj import Transformer
from shapely import STRtree, make_valid
from shapely.geometry import Polygon, shape
from shapely.ops import transform

import tiles as grid

to_grid = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True).transform


def layer_path(root, tile, name):
    index = json.loads((Path(root) / "index.json").read_text())
    entry = index["tiles"].get(tile)
    if not entry:
        return None
    base = Path(root) / tile / f"{name}-{entry['layers'][name][0][:12]}.json"
    for path in (base.with_name(base.name + ".gz"), base):
        if path.is_file():
            return path
    return None


def tile_buildings(roots, tile):
    for root in roots:
        path = layer_path(root, tile, "structures") if (Path(root) / "index.json").is_file() else None
        if path:
            raw = path.read_bytes()
            data = json.loads(gzip.decompress(raw) if path.suffix == ".gz" else raw)
            return data["data"]["buildings"]
    return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", type=Path, required=True)
    parser.add_argument("--tiles", required=True)
    parser.add_argument("--roots", required=True)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--removed", type=Path, help="the raw folder's removed-buildings.json: keys the facts step took out (pulled down), which the tiles leave out")
    parser.add_argument("--ids", type=Path, help="facts' ids.tsv.gz: building key and the tile facts gave it")
    parser.add_argument("--replaced", type=Path, help="facts' replaced.json: parcels whose old building was pulled down (EDITOR-PLAN.md 21.7)")
    args = parser.parse_args()
    removed = set(json.loads(args.removed.read_text())["keys"]) if args.removed and args.removed.is_file() else set()
    replaced = {}
    if args.replaced and args.replaced.is_file():
        for parcel in json.loads(args.replaced.read_text()).get("parcels", []):
            if parcel.get("confidence") == "certain":
                replaced[parcel["pnu"]] = {"pnu": parcel["pnu"], "new": parcel["new"], "olds": [o["key"] for o in parcel["old"]], "outline": (parcel.get("outline") or {}).get("stage")}
    wanted = args.tiles.split(",")
    roots = args.roots.split(":")
    owned = {tile: [] for tile in wanted}
    counts = {}
    with gzip.open(args.raw / "buildings.ndjson.gz", "rt") as stream:
        for line in stream:
            feature = json.loads(line)
            seen_key = None
            if feature["properties"].get("source") != "ngii" and feature["properties"].get("pnu"):
                base = f"{feature['properties']['pnu'][:5]}{int(feature['id']):08d}"
                counts[base] = counts.get(base, -1) + 1
                seen_key = f"gis_buildings/{base}{counts[base]}"
            polygon = make_valid(transform(to_grid, shape(feature["geometry"])))
            if polygon.is_empty or polygon.area == 0:
                continue
            point = polygon.representative_point()
            east, south = int((point.x - grid.WEST) // grid.SIZE), int((grid.NORTH - point.y) // grid.SIZE)
            tile = grid.tile_id(east, south)
            if tile in owned:
                owned[tile].append((feature["id"], polygon, feature["properties"].get("pnu"), seen_key))
    # One tree of every building of the zone's tiles and their neighbours, in the national grid: a building counts as held when any tile holds it (the tile that owns it
    # by the original's point may differ from the one facts gave it by its centre).
    ids = {}

    def facts_tile(key):
        if not ids and args.ids and args.ids.is_file():
            with gzip.open(args.ids, "rt") as stream:
                for line in stream:
                    parts_ = line.rstrip("\n").split("\t")
                    if len(parts_) >= 2:
                        ids[parts_[0]] = parts_[1]
        return ids.get(key)

    shapes_by_tile, world = {}, []
    for tile in wanted:
        east, south = grid.parse(tile)
        for de in (-1, 0, 1):
            for ds in (-1, 0, 1):
                name = grid.tile_id(east + de, south + ds)
                if name in shapes_by_tile:
                    continue
                items = tile_buildings(roots, name)
                if items is None:
                    shapes_by_tile[name] = None
                    continue
                cx, cy = grid.center(*grid.parse(name))
                shapes_by_tile[name] = True
                for item in items:
                    ring = [(cx + x, cy - z) for x, z in item["ring"]]
                    if len(ring) >= 4:
                        world.append(make_valid(Polygon(ring)))
    tree = STRtree(world)
    report = {}
    for tile in wanted:
        if shapes_by_tile.get(tile) is None:
            report[tile] = {"raw": len(owned[tile]), "missing": None, "keys": []}
            continue
        missing, invisible, justified = [], [], []
        for identity, polygon, pnu, gis_key in owned[tile]:
            area = polygon.area
            if area < 1:
                # polygon_parts() drops parts under 1 m²: a survey sliver, nothing to see.
                invisible.append({"id": identity, "areaM2": round(area, 3), "why": "도형 넓이 1㎡ 미만(조각 도구의 최소 넓이)"})
                continue
            covered = False
            for index in tree.query(polygon):
                try:
                    overlap = polygon.intersection(world[index]).area
                except Exception:
                    overlap = make_valid(polygon).buffer(0).intersection(make_valid(world[index]).buffer(0)).area
                if overlap >= area / 2:
                    covered = True
                    break
            if not covered and gis_key in removed:
                justified.append({"id": identity, "key": gis_key, "pnu": pnu, "areaM2": round(area, 1), "removedBy": "facts removed"})
            elif not covered and pnu in replaced:
                justified.append({"id": identity, "pnu": pnu, "areaM2": round(area, 1), "replacedBy": replaced[pnu]})
            elif not covered and facts_tile(gis_key) and facts_tile(gis_key) not in wanted:
                justified.append({"id": identity, "key": gis_key, "pnu": pnu, "areaM2": round(area, 1), "factsTile": facts_tile(gis_key), "why": "대조표는 이 건물을 이웃 조각에 둔다(도형 상자 가운데가 경계 건너편)"})
            elif not covered:
                missing.append({"id": identity, "key": gis_key, "pnu": pnu, "areaM2": round(area, 1)})
        report[tile] = {"raw": len(owned[tile]), "missing": len(missing), "keys": missing[:50], "invisible": invisible, "replaced": justified}
    text = json.dumps(report, ensure_ascii=False)
    if args.out:
        args.out.write_text(text)
    print(text)


if __name__ == "__main__":
    main()
