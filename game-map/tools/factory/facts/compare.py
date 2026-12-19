"""Buildings of the map as it is now (game-map/public/cities/seoul/tiles) against the facts: the ones whose values differ."""
import glob
import gzip
import json
from collections import Counter

from shapely.geometry import Polygon

from . import grid
from .paths import OUT, TILES
from .store import Facts

PITCHED = {"gabled", "hipped", "pyramidal", "skillion", "gambrel", "mansard", "dome"}


def map_buildings():
    """sourceId -> (tile, building) of the map; the tile that holds the building's point wins when a neighbour paints it too."""
    found = {}
    for folder in sorted(TILES.iterdir()):
        files = glob.glob(str(folder / "structures-*.json.gz"))
        if not files:
            continue
        col, row = grid.parse(folder.name)
        with gzip.open(files[0], "rt", encoding="utf-8") as stream:
            data = json.load(stream)["data"]["buildings"]
        for b in data:
            x, z = b["point"]
            own = abs(x) <= grid.SIZE / 2 and abs(z) <= grid.SIZE / 2
            old = found.get(b["sourceId"])
            if old is None or (own and not old[2]):
                found[b["sourceId"]] = (folder.name, b, own)
    return {k: (t, b) for k, (t, b, _) in found.items()}


def map_ground_names(b):
    return sorted({name for floor, name in b.get("shops", []) if floor == 1})


def differences(b, e):
    """List of {field, map, facts} where the map's value is not the facts' value."""
    out = []

    def diff(field, mine, theirs, note=None):
        item = {"field": field, "map": mine, "facts": theirs}
        if note:
            item["note"] = note
        out.append(item)

    h, f = e["height"], e["floors"]
    if abs(h["use"] - b["heightM"]) > .011:
        diff("height_m", b["heightM"], h["use"], f"map {b['heightQuality']} / facts from {h['from']} (down {h['down']})")
    if b.get("floors") != f["use"]:
        diff("floors", b.get("floors"), f["use"], f"facts from {f['from']} (down {f['down']})")
    for field, key in (("use", "use"), ("structure", "structure"), ("name", "name")):
        mine, theirs = b.get(key), e[field]["use"]
        if mine and theirs and mine != theirs:
            diff(field, mine, theirs, f"facts from {e[field]['from']}")
        elif mine and not theirs:
            diff(field, mine, None, "facts have none")
    y = e["approved"]["use"]
    if b.get("year") and y and b["year"] != int(str(y)[:4]):
        diff("year", b["year"], y, f"facts from {e['approved']['from']}")
    shape = e["roof"]["use"]
    if shape and (b["roof"] in ("pitched", "hanok")) != (shape in PITCHED):
        diff("roof", b["roof"], shape, f"facts from {e['roof']['from']}")
    names = map_ground_names(b)
    theirs = sorted({s["name"] for s in e["x"]["groundShops"] if s["signAllowed"]})
    if names != theirs and (names or theirs):
        diff("ground_shops", names, theirs)
    if e["x"].get("ring"):
        mine = Polygon(b["ring"], b["holes"])
        area = Polygon(e["x"]["ring"][0], e["x"]["holes"][0]).area
        if area and abs(mine.area - area) / area > .02:
            diff("outline_area", round(mine.area, 2), round(area, 2), f"facts outline from {e['outline']['use']}")
    return out


def run(root=OUT, zone=None):
    store = Facts(root)
    mapped = map_buildings()
    by_osm = {}
    tiles_in_map = {p.name for p in TILES.iterdir()}
    entries = {}
    for tile in store.tiles():
        if tile not in tiles_in_map:
            continue
        for key, e in store.tile(tile)["buildings"].items():
            entries[key] = e
            for field in ("outline", "floors", "height", "name"):
                for row in e[field].get("seen", []):
                    if row[0] == "o" and str(row[2]).startswith("osm/"):
                        by_osm.setdefault(row[2], key)
    summary = {"mapBuildings": len(mapped), "found": 0, "map_only": 0, "different": 0, "byField": Counter(), "mapOnlyExamples": []}
    (root / "compare").mkdir(exist_ok=True)
    with gzip.open(root / "compare" / "differences.ndjson.gz", "wt", encoding="utf-8") as stream:
        for source_id, (tile, b) in sorted(mapped.items()):
            e = entries.get(source_id) or entries.get(by_osm.get(source_id, ""))
            if e is None:
                summary["map_only"] += 1
                if len(summary["mapOnlyExamples"]) < 20:
                    summary["mapOnlyExamples"].append(source_id)
                stream.write(json.dumps({"sourceId": source_id, "tile": tile, "map_only": True}, ensure_ascii=False) + "\n")
                continue
            summary["found"] += 1
            d = differences(b, e)
            if d:
                summary["different"] += 1
                summary["byField"].update(x["field"] for x in d)
                stream.write(json.dumps({"sourceId": source_id, "tile": tile, "differences": d}, ensure_ascii=False) + "\n")
    summary["factsInMapTilesNotInMap"] = sum(1 for k, e in entries.items() if k not in mapped and e["x"]["kind"] == "gis_buildings")
    summary["byField"] = dict(summary["byField"])
    (root / "compare" / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1))
    return summary
