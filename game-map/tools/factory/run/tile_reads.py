"""The reads of the source files that making a zone's tiles opens, written with the sources module's Tracker (reader `run`, EDITOR-PLAN.md 1.2).
collect_city.py, osm_tiles.py and build_tiles.py open these files inside the map's own tools, so the counts are taken from what they wrote:
  rows     the file's rows from the sources module's inventory (what the file holds); where the inventory has no row count, the features taken
  inZone   the features collect_city.py took from the file for the zone's box (counted in the raw files by the id prefix the tool gives them), the tiles that read it for the DEM and forest grid
  adopted  {"지물": features taken} (the fields of a feature are not counted one by one)
Nothing here names a zone. Call emit() once per run and zone after the tiles were made."""
import gzip
import json
import re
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
    sys.path.insert(0, str(Path(geodata).parent / "tools" / "geography"))
    os.environ.setdefault("LQ_CITY", "seoul")
    import tiles as grid
    index_tiles = json.loads((Path(tiles_folder) / "index.json").read_text())["tiles"]
    boxes = {t: grid.wgs_bounds(*grid.parse(t)) for t in index_tiles}
    zone_box = [min(b[0] for b in boxes.values()), min(b[1] for b in boxes.values()), max(b[2] for b in boxes.values()), max(b[3] for b in boxes.values())]

    def first_point(geometry):
        value = geometry["coordinates"]
        while isinstance(value[0], list):
            value = value[0]
        return value

    def inside(item):
        """Whether a feature of the raw files lies in the zone's own range (the raw files were cut with a margin around it)."""
        lon, lat = first_point(item["geometry"])
        return zone_box[0] <= lon <= zone_box[2] and zone_box[1] <= lat <= zone_box[3]

    # The 행정동 that lie in the zone's range and their stems (청량리동 → 청량리), for files that name a place and carry no coordinates.
    from shapely.geometry import box as shapely_box, shape as shapely_shape
    admin_rows = json.loads((Path(cache) / city["collect"]["admin"]).read_text(encoding="utf-8"))["features"]
    zone_area = shapely_box(*zone_box)
    near_dongs = [row["properties"]["adm_nm"].split()[-1] for row in admin_rows if shapely_shape(row["geometry"]).intersects(zone_area)]
    stems = sorted({re.sub(r"(\d+)?[동가]$", "", name) for name in near_dongs if len(re.sub(r"(\d+)?[동가]$", "", name)) >= 2})
    street = [item for item in ndjson(raw / "street.ndjson.gz") if inside(item)]
    prefix = {}
    for item in street:
        head = str(item["id"]).split("/")[0]
        prefix[head] = prefix.get(head, 0) + 1
    totals = {name: sum(1 for item in ndjson(raw / f"{name}.ndjson.gz") if inside(item)) for name in ("bridges", "streams", "contours")}
    totals["trees"] = sum(1 for item in ndjson(raw / "trees.ndjson.gz") if str(item["id"]).startswith("tree/") and inside(item))
    nodes = set()
    for tile in index_tiles:
        path = raw / "osm" / f"{tile}.osm.gz"
        if path.is_file():
            for identity, lat, lon in re.findall(r'<node id="(\d+)" lat="([\d.]+)" lon="([\d.]+)"', gzip.open(path, "rt", errors="replace").read()):
                if zone_box[0] <= float(lon) <= zone_box[2] and zone_box[1] <= float(lat) <= zone_box[3]:
                    nodes.add(identity)
    osm_rows = len(nodes)
    written = 0
    seen = set()

    def write(ref, layer, in_zone, rows=None, adopted=None, what="지물"):
        nonlocal written
        if (ref, layer) in seen:
            return
        seen.add((ref, layer))
        table = sum(entry.get("rows") or 0 for name, entry in inventory.items() if name.startswith("cache:" + ref))
        with tracker.read(ref, layer) as read:
            read.row(max(rows if rows is not None else (table or in_zone), in_zone))
            read.in_zone(in_zone)
            used = in_zone if adopted is None else adopted
            if used:
                read.adopt(what, used)
        written += 1

    def layer_of(ref):
        root, rel = R.split_ref(tracker.reg, tracker.rts, ref)
        group = tracker.match.group_of(root, rel)
        return next((u["layer"] for u in group.get("uses", []) if u["reader"] == "run"), None)

    special = {city["collect"].get("admin"), city["collect"]["forest"]["biotope"]["file"]}
    for key, ref in spec_files(city["collect"]):
        if ref.endswith(".pbf") or ref in special:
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
        used = count
        if count == 0 and not key in ("bridges", "streams", "contours", "trees"):
            # Nothing was taken from the file for the zone: count the file's own rows in the zone's range, so a row the tools could not place is still seen.
            import zone_scan
            try:
                found = zone_scan.scan(Path(cache) / ref, zone_box, stems, None)
            except Exception:
                found = None
            if found:
                count = found[1]
        write(ref, layer, count, adopted=used)
    pbf = city["collect"]["osm"]
    write(pbf, layer_of(pbf), osm_rows + sum(n for head, n in prefix.items() if head.startswith("osm-")), rows=None)
    import rasterio
    from rasterio.windows import from_bounds
    for dsm in city.get("dsm", []):
        if layer_of(dsm):
            with rasterio.open(Path(cache) / dsm) as dataset:
                left, bottom, right, top = dataset.bounds
                meets = zone_box[0] < right and zone_box[2] > left and zone_box[1] < top and zone_box[3] > bottom
                cells = 0
                if meets:
                    window = from_bounds(max(zone_box[0], left), max(zone_box[1], bottom), min(zone_box[2], right), min(zone_box[3], top), dataset.transform)
                    cells = int(round(window.width * window.height))
                write(dsm, layer_of(dsm), cells, rows=dataset.width * dataset.height, what="표고 칸")
    admin = city["collect"].get("admin")
    if admin and layer_of(admin):
        areas = Path(tiles_folder) / "areas.json"
        named = set(json.loads(areas.read_text())["names"]) if areas.is_file() else set()
        write(admin, layer_of(admin), len(near_dongs), rows=len(admin_rows), adopted=sum(1 for name in near_dongs if name in named), what="행정동 이름")
    biotope = city["collect"]["forest"]["biotope"]["file"]
    if layer_of(biotope) and built:
        from shapely.geometry import box as shapely_box
        from shapely.ops import transform as shapely_transform
        from pyproj import Transformer
        import shapefile
        from zipped import zipped_reader
        member = city["collect"]["forest"]["biotope"]["member"]
        into = Transformer.from_crs("EPSG:4326", f"EPSG:{city['collect']['forest']['biotope']['crs'].split(':')[1]}", always_xy=True).transform
        area = shapely_transform(into, shapely_box(*zone_box)).bounds
        reader = zipped_reader(Path(cache) / biotope, member, encoding="cp949")
        field = city["collect"]["forest"]["biotope"]["field"]
        from forest_types import biotope_letter
        meet = used = 0
        for row in reader.iterShapeRecords(bbox=area):
            meet += 1
            used += biotope_letter(str(row.record.as_dict().get(field, ""))) is not None
        write(biotope, layer_of(biotope), meet, rows=len(reader), adopted=used, what="산림지·조경녹지 유형")
    written += scan_unopened(zone, run_id, tracker, R, inventory, seen, cache, tiles_folder, raw, built, zone_box, stems)
    return written


def scan_unopened(zone, run_id, tracker, R, inventory, seen, cache, tiles_folder, raw, built, bbox, names):
    """Sources the run reads according to the registry but that the map's tile tools never open: the run opens them itself over the zone's range."""
    import zone_scan
    from paths import CONFIG
    written = 0
    done = {(tracker.match.group_of(*R.split_ref(tracker.reg, tracker.rts, ref))["id"]) for ref, _ in seen}
    index = json.loads((Path(tiles_folder) / "index.json").read_text())["tiles"]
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
