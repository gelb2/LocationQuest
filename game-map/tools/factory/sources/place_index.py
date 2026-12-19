"""Place names with coordinates, for the rows that carry a name and no coordinate.

`place_index.py` writes F/sources/place-names.json.gz: {name: [[E, N] ...]} in EPSG:5186 from the named nodes and ways (first node) of the Seoul OSM extract.
zonecut.py turns a text row into a place by this index: a name counts for a zone when a point of it lies inside the zone box, it has at least 3 characters,
and it is not a name that stands for many places elsewhere (more than 3 points in Seoul and fewer than half of them in the zone, like `공영주차장`).
"""
import gzip
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import registry as R
import zonecut


def path():
    return R.factory_dir() / "sources" / "place-names.json.gz"


def build():
    import osmium
    reg = R.load()
    pbf = R.root_paths(reg)["cache"] / "seoul/osm/seoul-261211.osm.pbf"
    idx = {}
    fp = osmium.FileProcessor(str(pbf), osmium.osm.NODE | osmium.osm.WAY).with_locations()
    for o in fp:
        name = o.tags.get("name")
        if not name or len(name) < 3:
            continue
        loc = o.location if o.is_node() else next((n.location for n in o.nodes if n.location.valid()), None)
        if loc is None or not loc.valid():
            continue
        x, y = zonecut.to5186(4326, loc.lon, loc.lat)
        idx.setdefault(name, []).append([round(x, 1), round(y, 1)])
    with gzip.open(path(), "wt", encoding="utf-8") as fh:
        json.dump(idx, fh, ensure_ascii=False, separators=(",", ":"))
    return len(idx)


def load():
    p = path()
    if not p.exists():
        build()
    with gzip.open(p, "rt", encoding="utf-8") as fh:
        return json.load(fh)


def names_in_box(index, box):
    """Names with a point inside the zone box (EPSG:5186 [x0, y0, x1, y1]) that are not names of many places elsewhere."""
    out = set()
    for name, pts in index.items():
        inside = sum(1 for x, y in pts if box[0] <= x <= box[2] and box[1] <= y <= box[3])
        if inside and (len(pts) <= 3 or inside / len(pts) >= 0.5):
            out.add(name)
    return out


if __name__ == "__main__":
    print(build(), "names")
