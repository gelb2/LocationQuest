"""The reads of the source files that making a zone's tiles opens, written with the sources module's Tracker (reader `run`, EDITOR-PLAN.md 1.2).
collect_city.py, osm_tiles.py and build_tiles.py open these files inside the map's own tools, so the counts are taken from what they wrote:
  rows     the file's rows from the sources module's inventory (what the file holds); where the inventory has no row count, the features taken
  inZone   the features collect_city.py took from the file for the zone's box (counted in the raw files by the id prefix the tool gives them), the tiles that read it for the DEM and forest grid
  adopted  {"지물": features taken} (the fields of a feature are not counted one by one)
Nothing here names a zone. Call emit() once per run and zone after the tiles were made."""
import gzip
import json
import os
import sys
from pathlib import Path

ALIAS = {"lanes": "lane", "islands": "island", "signs": "safety_sign", "arrows": "arrow", "words": "word", "lamps": "walk_lamp", "hydrants": "hydrant", "trees": "tree",
         "streams": "water", "footbridges": "footbridge", "safe_routes": "safe_route"}


def ndjson(path):
    path = Path(path)
    if not path.is_file():
        return []
    stream = gzip.open(path, "rt") if path.suffix == ".gz" else open(path)
    with stream:
        return [json.loads(line) for line in stream if line.strip()]


def spec_files(node, key=None):
    """(key, file) of every entry of the city's collect spec that names a file."""
    if isinstance(node, dict):
        if "file" in node and isinstance(node["file"], str):
            yield key, node["file"]
        for name, value in node.items():
            if isinstance(value, (dict, str)) and name != "file":
                yield from spec_files(value, name)
    elif isinstance(node, str) and key and "/" in node:
        yield key, node


def emit(zone, run_id, raw, tiles_folder, built, cache, sources_dir, factory_dir, geodata):
    """Writes the `run` reader's lines. Returns the number of lines."""
    os.environ["FACTORY_DIR"] = str(factory_dir)
    os.environ["FACTORY_RUN"] = run_id
    sys.path.insert(0, str(sources_dir))
    import registry as R
    from track import Tracker
    tracker = Tracker(reader="run", run=run_id)
    inventory = json.loads((Path(sources_dir) / "inventory.json").read_text())["files"]
    city = json.loads((Path(geodata) / "cities.json").read_text())["cities"]["seoul"]
    raw = Path(raw)
    street = ndjson(raw / "street.ndjson.gz")
    prefix = {}
    for item in street:
        head = str(item["id"]).split("/")[0]
        prefix[head] = prefix.get(head, 0) + 1
    totals = {"bridges": len(ndjson(raw / "bridges.ndjson.gz")), "streams": len(ndjson(raw / "streams.ndjson.gz")), "contours": len(ndjson(raw / "contours.ndjson.gz"))}
    totals["trees"] = sum(1 for item in ndjson(raw / "trees.ndjson.gz") if str(item["id"]).startswith("tree/"))
    osm_rows = 0
    for tile in built:
        path = raw / "osm" / f"{tile}.osm.gz"
        if path.is_file():
            text = gzip.open(path, "rt", errors="replace").read()
            osm_rows += text.count("<node ") + text.count("<way ") + text.count("<relation ")
    written = 0
    seen = set()

    def write(ref, layer, in_zone, rows=None):
        nonlocal written
        if (ref, layer) in seen:
            return
        seen.add((ref, layer))
        table = sum(entry.get("rows") or 0 for name, entry in inventory.items() if name.startswith("cache:" + ref))
        with tracker.read(ref, layer) as read:
            read.row(max(rows if rows is not None else (table or in_zone), in_zone))
            read.in_zone(in_zone)
            if in_zone:
                read.adopt("지물", in_zone)
        written += 1

    def layer_of(ref):
        root, rel = R.split_ref(tracker.reg, tracker.rts, ref)
        group = tracker.match.group_of(root, rel)
        return next((u["layer"] for u in group.get("uses", []) if u["reader"] == "run"), None)

    for key, ref in spec_files(city["collect"]):
        if ref.endswith(".pbf"):
            continue
        try:
            layer = layer_of(ref)
        except KeyError:
            continue
        if not layer:
            continue
        name = ALIAS.get(key, key)
        if key in ("bridges", "streams"):
            count = totals[key]
        elif key == "contours":
            count = totals["contours"]
        elif key == "trees":
            count = totals["trees"]
        else:
            count = prefix.get(name, 0)
        write(ref, layer, count)
    pbf = city["collect"]["osm"]
    write(pbf, layer_of(pbf), osm_rows + sum(n for head, n in prefix.items() if head.startswith("osm-")), rows=None)
    for dsm in city.get("dsm", []):
        if layer_of(dsm):
            write(dsm, layer_of(dsm), len(built))
    admin = city["collect"].get("admin")
    if admin and layer_of(admin):
        areas = Path(tiles_folder) / "areas.json"
        names = len(json.loads(areas.read_text())["names"]) - 1 if areas.is_file() else 0
        write(admin, layer_of(admin), names)
    biotope = city["collect"]["forest"]["biotope"]["file"]
    if layer_of(biotope) and built:
        forest = 0
        for tile in built:
            index = json.loads((Path(tiles_folder) / "index.json").read_text())["tiles"].get(tile)
            if index:
                path = Path(tiles_folder) / tile / ("vegetation-" + index["layers"]["vegetation"][0][:12] + ".json")
                for candidate in (path.with_name(path.name + ".gz"), path):
                    if candidate.is_file():
                        data = candidate.read_bytes()
                        data = gzip.decompress(data) if candidate.suffix == ".gz" else data
                        forest += 1 if "forest" in json.loads(data)["data"] else 0
                        break
        write(biotope, layer_of(biotope), forest)
    written += scan_unopened(zone, run_id, tracker, R, inventory, seen, cache, tiles_folder, raw, built)
    return written


def scan_unopened(zone, run_id, tracker, R, inventory, seen, cache, tiles_folder, raw, built):
    """Sources the run reads according to the registry but that the map's tile tools never open: the run opens them itself over the zone's range."""
    import zone_scan
    from paths import CONFIG
    import tiles as tilemod
    written = 0
    done = {(tracker.match.group_of(*R.split_ref(tracker.reg, tracker.rts, ref))["id"]) for ref, _ in seen}
    index = json.loads((Path(tiles_folder) / "index.json").read_text())["tiles"]
    bbox = tilemod.box_of(sorted(index), 0)
    names = []
    areas = Path(tiles_folder) / "areas.json"
    if areas.is_file():
        names = [n for n in json.loads(areas.read_text())["names"] if n]
    for root, rel, _ in R.walk(tracker.reg, tracker.rts):
        try:
            group = tracker.match.group_of(root, rel)
        except KeyError:
            continue
        layer = next((u["layer"] for u in group.get("uses", []) if u["reader"] == "run"), None)
        if not layer or group["id"] in done:
            continue
        epsg = ((inventory.get(f"{root}:{rel}") or {}).get("crs") or {}).get("epsg")
        if rel.lower().endswith(".shp") and not epsg:
            prj = (tracker.rts[root] / rel).with_suffix(".prj")
            if prj.is_file():
                from pyproj import CRS
                epsg = CRS.from_wkt(prj.read_text()).to_epsg()
        try:
            result = zone_scan.scan(tracker.rts[root] / rel, bbox, names, epsg)
        except Exception as error:  # a file that cannot be opened is a blank in the ledger, not a stop
            print(f"읽지 못함 {root}:{rel}: {type(error).__name__} {error}", file=sys.stderr)
            continue
        if result is None:
            continue
        rows, inside, how = result
        with tracker.read(f"{root}:{rel}", layer) as read:
            read.row(rows)
            read.in_zone(inside)
        written += 1
    return written


if __name__ == "__main__":
    # tile_reads.py '<json of the emit arguments>' : run with the geography interpreter by the run
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    a = json.loads(sys.argv[1])
    print(emit(a["zone"], a["run_id"], a["raw"], a["tiles_folder"], a["built"], a["cache"], a["sources_dir"], a["factory_dir"], a["geodata"]))
