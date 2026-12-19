"""Puts the facts step's building list into the tiles' structures layer, whole: the tile keeps exactly the buildings of its facts file (EDITOR-PLAN.md 21.7).
Run with the geography interpreter: compose_structures.py <tiles folder> <tile,tile,…> <facts folder> [--facts-hash <text>]
For each tile the structures layer is rewritten: one feature per part of every building in F/facts/<tile>.json.gz (outline and holes of x.ring and x.holes, floors, height, use,
structure, roof, year, name; baseY from the tile's elevation layer; the shops of the same building key from the layer it had), nothing else. A building not in the facts file is dropped.
The index.json entry of the layer gets the new hash and size; the old layer files go. Run pack_tiles.py and the coordinate packing afterwards, as the build does.
Prints {"tiles": n, "buildings": n, "dropped": n, "added": n} ."""
import gzip
import hashlib
import json
import math
import os
import sys
from pathlib import Path

ROLES = (("공동주택", "apartments"), ("교육", "school"), ("의료", "hospital"), ("판매", "retail"), ("근린", "retail"), ("업무", "commercial"), ("공장", "industrial"), ("단독주택", "house"))
FLOOR = 3.2


def encoded(value):
    return (json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode()


def read_layer(folder, tile, entry, name):
    base = Path(folder) / tile / f"{name}-{entry['layers'][name][0][:12]}.json"
    for path in (base.with_name(base.name + ".gz"), base):
        if path.is_file():
            raw = path.read_bytes()
            return json.loads(gzip.decompress(raw) if path.suffix == ".gz" else raw)
    raise FileNotFoundError(base)


def height_at(grid, x, z):
    col, row = (x - grid["origin"][0]) / grid["pitch"], (z - grid["origin"][1]) / grid["pitch"]
    c0, r0 = math.floor(col), math.floor(row)
    c0, r0 = min(max(c0, 0), grid["cols"] - 2), min(max(r0, 0), grid["rows"] - 2)
    a, b = min(max(col - c0, 0), 1), min(max(row - r0, 0), 1)
    h, cols = grid["heights"], grid["cols"]
    return h[r0 * cols + c0] * (1 - a) * (1 - b) + h[r0 * cols + c0 + 1] * a * (1 - b) + h[(r0 + 1) * cols + c0] * (1 - a) * b + h[(r0 + 1) * cols + c0 + 1] * a * b


def facts_sites(facts_folder, tile):
    return json.loads(gzip.open(Path(facts_folder) / f"{tile}.json.gz").read()).get("sites", [])


totals_sites = [0]


def centroid(ring):
    area = x = z = 0.0
    for (x1, z1), (x2, z2) in zip(ring, ring[1:]):
        cross = x1 * z2 - x2 * z1
        area += cross
        x += (x1 + x2) * cross
        z += (z1 + z2) * cross
    if abs(area) < 1e-9:
        return [round(sum(p[0] for p in ring) / len(ring), 2), round(sum(p[1] for p in ring) / len(ring), 2)]
    return [round(x / (3 * area), 2), round(z / (3 * area), 2)]


def feature(key, part, shell, holes, entry, old, grid):
    use = (entry.get("use") or {}).get("use") or ""
    floors = (entry.get("floors") or {}).get("use") or 1
    tall = (entry.get("height") or {}).get("use") or floors * FLOOR + .6
    measured = (entry.get("height") or {}).get("from") in ("v", "r", "b", "n", "o", "u")
    point = centroid(shell)
    roof = (entry.get("roof") or {}).get("use")
    out = {"id": f"{key}:{part}", "source": "osm" if key.startswith("osm/") else "gis_buildings", "sourceId": key, "name": (entry.get("name") or {}).get("use"),
           "ring": shell, "holes": holes, "point": point, "role": next((role for word, role in ROLES if word in use), "yes"), "floors": floors, "heightM": round(float(tall), 2),
           "heightQuality": "register_height" if measured else "display_estimate", "baseY": round(height_at(grid, *point), 2),
           "roof": "hanok" if roof == "hanok" else "pitched" if roof in ("pitched", "gable", "hip") else "flat"}
    approved = (entry.get("approved") or {}).get("use")
    if approved and str(approved)[:4].isdigit() and int(str(approved)[:4]) > 1900:
        out["year"] = int(str(approved)[:4])
    if use:
        out["use"] = use
    structure = (entry.get("structure") or {}).get("use")
    if structure:
        out["structure"] = structure
    if old and old.get("shops"):
        out["shops"] = old["shops"]
    return {k: v for k, v in out.items() if v is not None}


def main():
    folder, tiles, facts_folder = Path(sys.argv[1]), sys.argv[2].split(","), Path(sys.argv[3])
    removed = set(json.loads(Path(sys.argv[4]).read_text())["keys"]) if len(sys.argv) > 4 and Path(sys.argv[4]).is_file() else set()
    index_path = folder / "index.json"
    index = json.loads(index_path.read_text())
    total = dropped = added = 0
    for tile in tiles:
        entry = index["tiles"][tile]
        layer = read_layer(folder, tile, entry, "structures")
        grid = read_layer(folder, tile, entry, "elevation")["data"]
        old = {}
        for item in layer["data"]["buildings"]:
            old.setdefault(item["sourceId"], item)
        facts = json.loads(gzip.open(facts_folder / f"{tile}.json.gz").read())["buildings"]
        buildings = []
        for key in sorted(facts):
            item = facts[key]
            ring, holes = item["x"].get("ring") or [], item["x"].get("holes") or []
            for part, shell in enumerate(ring):
                if len(shell) >= 4:
                    buildings.append(feature(key, part, [[round(p[0], 2), round(p[1], 2)] for p in shell], [[[round(p[0], 2), round(p[1], 2)] for p in h] for h in (holes[part] if part < len(holes) else [])],
                                             item, old.get(key), grid))
        kept = {b["sourceId"] for b in buildings}
        dropped += len(set(old) - kept)
        added += len(kept - set(old))
        total += len(buildings)
        layer["data"] = {**layer["data"], "buildings": buildings}
        content = encoded(layer)
        digest = hashlib.sha256(content).hexdigest()
        for path in (folder / tile).glob("structures-*"):
            path.unlink()
        (folder / tile / f"structures-{digest[:12]}.json").write_bytes(content)
        entry["layers"]["structures"] = [digest, len(content)]
        # Building sites and empty lots (EDITOR-PLAN.md 21.7): the facts file's `sites` become street.records of role `site`, which the map draws from the state and the size.
        street = read_layer(folder, tile, entry, "street")
        rows = [row for row in street["data"].get("records", []) if not str(row.get("id", "")).startswith("site/")]
        sites = []
        for number, site in enumerate(facts_sites(facts_folder, tile)):
            ring = [[round(p[0], 2), round(p[1], 2)] for p in site.get("outline") or []]
            if len(ring) >= 4:
                sites.append({"id": f"site/{tile}/{number}", "source": "street_objects", "role": "site", "attrs": {"state": "construction" if site["state"] == "construction" else "vacant", "factsState": site["state"],
                              "parcel": site.get("parcel"), "key": site.get("key"), "from": "facts"}, "ring": ring, "holes": [], "point": centroid(ring)})
        if sites or len(rows) != len(street["data"].get("records", [])):
            street["data"] = {**street["data"], "records": rows + sites}
            content = encoded(street)
            digest = hashlib.sha256(content).hexdigest()
            for path in (folder / tile).glob("street-*"):
                path.unlink()
            (folder / tile / f"street-{digest[:12]}.json").write_bytes(content)
            entry["layers"]["street"] = [digest, len(content)]
        totals_sites[0] += len(sites)
        # The edge layer paints the neighbours' buildings along the edge: one the facts step removed is not painted.
        edge = read_layer(folder, tile, entry, "edge")
        painted = edge["data"].get("buildings", [])
        kept = [item for item in painted if item.get("sourceId") not in removed]
        if len(kept) != len(painted):
            edge["data"] = {**edge["data"], "buildings": kept}
            content = encoded(edge)
            digest = hashlib.sha256(content).hexdigest()
            for path in (folder / tile).glob("edge-*"):
                path.unlink()
            (folder / tile / f"edge-{digest[:12]}.json").write_bytes(content)
            entry["layers"]["edge"] = [digest, len(content)]
    index["revision"] = hashlib.sha256(encoded(index["tiles"])).hexdigest()
    temp = index_path.with_name("index.json.part")
    temp.write_bytes(encoded(index))
    os.replace(temp, index_path)
    print(json.dumps({"tiles": len(tiles), "buildings": total, "dropped": dropped, "added": added, "sites": totals_sites[0]}))


if __name__ == "__main__":
    main()
