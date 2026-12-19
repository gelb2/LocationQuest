"""Derived sources: a parent file (a whole country) that an extract of the same edition was cut from.

derived.json lists {parent, companions, derived, check}. The ledger gives the parent (and its checksum file) the verdict `파생본으로 씀` with
`derivedTo` (the extract's path and sha256), and rows, in-zone rows and adopted values taken from the extract, once the check below passed.
The same rule goes for every extract cut from a country-wide or whole-region file: add it to derived.json.

`derived.py check [--zone Z]` (check `osm-pbf`) compares the two files once and writes F/sources/derived-checks.json:
  - the parent's replication timestamp (the extract's header has none), the newest object of the extract inside the zone (it must not be newer than the parent's date)
    and the file times (the extract was written after the parent),
  - 100 nodes and 100 ways inside the zone box (taken from the extract in file order, evenly spread): each is looked up in the parent by id,
    and it passes when the version, the timestamp and the location (node) or the node ids (way) are the same.
Passed means: the dates agree and all 200 objects were found with the same version, timestamp and geometry.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import registry as R
import zonecut

HERE = Path(__file__).resolve().parent


def load():
    return json.loads((HERE / "derived.json").read_text(encoding="utf-8"))


def of(key, with_key=None):
    """The derived.json entry whose parent (or checksum file) is this file, or None."""
    for e in load():
        if e.get("check") == "children-used":
            continue
        if key == e["parent"] or key in e.get("companions", []) or (with_key and with_key == e["parent"]):
            return e
    return None


def reference_parent(key):
    """The `children-used` entry of derived.json that names this file as a parent (a source or tool file of a standard page), or None."""
    root, rel = key.split(":", 1)
    for e in load():
        if e.get("check") == "children-used" and e["root"] == root and rel in e["parents"]:
            return e
    return None


def checks_path():
    return R.factory_dir() / "sources" / "derived-checks.json"


def load_checks():
    p = checks_path()
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def header_of(path):
    import osmium
    h = osmium.io.Reader(str(path)).header()
    return {"replicationTimestamp": h.get("osmosis_replication_timestamp") or None, "writingprogram": h.get("generator") or None,
            "bbox": str(h.box()) if h.box().valid() else None}


def pick(derived_path, box, per_kind=100):
    """Nodes and ways inside the box from the extract, evenly spread over those found: {id: (version, timestamp, geometry)}."""
    import osmium
    nodes, ways = [], []
    newest = [""]
    fp = osmium.FileProcessor(str(derived_path), osmium.osm.NODE | osmium.osm.WAY).with_locations()
    for o in fp:
        if o.is_node():
            if o.location.valid() and box[0] <= o.location.lon <= box[2] and box[1] <= o.location.lat <= box[3] and o.tags:
                nodes.append((o.id, o.version, str(o.timestamp), (round(o.location.lon, 7), round(o.location.lat, 7))))
                newest[0] = max(newest[0], str(o.timestamp))
        elif o.is_way():
            loc = next((nd.location for nd in o.nodes if nd.location.valid()), None)
            if loc is not None and box[0] <= loc.lon <= box[2] and box[1] <= loc.lat <= box[3]:
                ways.append((o.id, o.version, str(o.timestamp), tuple(nd.ref for nd in o.nodes)))
                newest[0] = max(newest[0], str(o.timestamp))
    step = lambda a: a[::max(1, len(a) // per_kind)][:per_kind]
    return step(nodes), step(ways), len(nodes), len(ways), newest[0]


def find_in_parent(parent_path, nodes, ways):
    import osmium
    want_n = {n[0]: n for n in nodes}
    want_w = {w[0]: w for w in ways}
    ok_n = ok_w = 0
    bad = []
    fp = osmium.FileProcessor(str(parent_path), osmium.osm.NODE | osmium.osm.WAY)
    last_n, last_w = max(want_n, default=0), max(want_w, default=0)
    seen_n, seen_w = 0, 0
    for o in fp:
        if o.is_node():
            if o.id in want_n:
                seen_n += 1
                _, ver, ts, loc = want_n[o.id]
                good = o.version == ver and str(o.timestamp) == ts and o.location.valid() and (round(o.location.lon, 7), round(o.location.lat, 7)) == loc
                ok_n += good
                if not good:
                    bad.append({"type": "node", "id": o.id, "extractVersion": ver, "parentVersion": o.version})
        elif o.is_way():
            if o.id in want_w:
                seen_w += 1
                _, ver, ts, refs = want_w[o.id]
                good = o.version == ver and str(o.timestamp) == ts and tuple(nd.ref for nd in o.nodes) == refs
                ok_w += good
                if not good:
                    bad.append({"type": "way", "id": o.id, "extractVersion": ver, "parentVersion": o.version})
            if o.id > last_w and seen_w >= len(want_w):
                break
    return ok_n, ok_w, seen_n, seen_w, bad


def check_osm(entry, zone, reg):
    rts = R.root_paths(reg)
    pr, prel = entry["parent"].split(":", 1)
    dr, drel = entry["derived"].split(":", 1)
    parent, derived = rts[pr] / prel, rts[dr] / drel
    box = zonecut.box_in(zonecut.zone_box(zonecut.zone_manifests(rts["cache"])[zone]), 4326)
    hp, hd = header_of(parent), header_of(derived)
    nodes, ways, n_in, w_in, newest = pick(derived, box)
    ok_n, ok_w, seen_n, seen_w, bad = find_in_parent(parent, nodes, ways)
    import datetime
    mt = lambda p: datetime.datetime.fromtimestamp(p.stat().st_mtime).astimezone().isoformat(timespec="seconds")
    iso = lambda t: t.replace("Z", "+00:00")
    # the extract's writer (libosmium) leaves no date in the header: its newest object inside the zone must not be newer than the parent's date,
    # and the extract file must have been written after the parent was
    dates_ok = bool(hp["replicationTimestamp"] and newest and datetime.datetime.fromisoformat(iso(newest)) <= datetime.datetime.fromisoformat(iso(hp["replicationTimestamp"]))
                    and parent.stat().st_mtime <= derived.stat().st_mtime)
    passed = bool(dates_ok and ok_n == len(nodes) == seen_n and ok_w == len(ways) == seen_w and len(nodes) + len(ways) >= 200)
    return {"parent": entry["parent"], "derived": entry["derived"], "zone": zone, "check": "osm-pbf", "passed": passed,
            "headers": {"parent": hp, "derived": hd}, "dates": {"parentFile": mt(parent), "derivedFile": mt(derived), "newestObjectOfExtractInZone": newest, "parentReplication": hp["replicationTimestamp"]}, "objectsInZoneOfExtract": {"nodes": n_in, "ways": w_in},
            "compared": {"nodes": len(nodes), "ways": len(ways)}, "found": {"nodes": seen_n, "ways": seen_w},
            "same": {"nodes": ok_n, "ways": ok_w}, "mismatches": bad[:20]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("command", choices=["check"])
    ap.add_argument("--zone", default="cheongnyangni")
    args = ap.parse_args()
    reg = R.load()
    out = load_checks()
    for e in load():
        if e["check"] == "children-used":
            continue
        if e["check"] == "osm-pbf":
            r = check_osm(e, args.zone, reg)
        else:
            raise SystemExit(f"알 수 없는 확인 종류: {e['check']}")
        out[e["parent"]] = r
        print(json.dumps(r, ensure_ascii=False)[:900])
    checks_path().write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return 0 if all(v["passed"] for v in out.values()) else 1


if __name__ == "__main__":
    sys.exit(main())
