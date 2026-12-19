"""Compares a finished model's measured height, floors and outline with the facts of its building.

    verify_model("11140000070710", {"height_m": 16.0, "floors": 4, "ring": [[x, z], ...]})

`ring` (or `rings` for a model of several parts) is in the building's tile coordinates: x east and z south of the tile's middle, in
metres, as the outline in the facts files and in the map's tile files. Tolerances are in TOLERANCE."""
import json
import sys

from shapely import union_all
from shapely.geometry import Polygon

from .store import Facts

TOLERANCE = {
    "height_m": 0.05,       # a value of the files is kept to centimetres
    "height_m_derived": 0.6,  # a height worked out from the floors (floors * 3.2 + 0.6) is only a guide
    "floors": 0,
    "iou": 0.97,
    "area_ratio": 0.03,
    "vertex_m": 0.5,
}


def ring_polygon(parts):
    polys = [Polygon(p["ring"], p.get("holes", [])) for p in parts]
    polys = [p if p.is_valid else p.buffer(0) for p in polys]
    return polys[0] if len(polys) == 1 else union_all(polys)


def verify_model(building_id, measured, store=None, tolerance=None):  # noqa: C901
    """Result: {"id", "ok", "checks": [{field, expected, measured, ok, source, ...}]}. ok is True when every check that had a fact passed
    and at least one check ran. A fact the files do not have ("to find") is reported as skipped."""
    store = store or Facts()
    tol = {**TOLERANCE, **(tolerance or {})}
    rec = store.get(building_id)
    if rec is None:
        return {"id": building_id, "ok": False, "error": "unknown_building", "checks": []}
    checks = []

    def add(field, expected, got, ok, source, **extra):
        checks.append({"field": field, "expected": expected, "measured": got, "ok": bool(ok), "source": source, **extra})

    def derived(item):
        return item["from"] in ("F", "R", "H", "x", "w", "g")

    for field, key, limit in (("height_m", "height", None), ("floors", "floors", None)):
        if field in measured:
            item = rec[key]
            if item["use"] is None:
                checks.append({"field": field, "skipped": "no_fact", "ok": True})
                continue
            if field == "height_m":
                limit = tol["height_m_derived"] if derived(item) else tol["height_m"]
            else:
                limit = tol["floors"]
            add(field, item["use"], measured[field], abs(item["use"] - measured[field]) <= limit, item["from"], tolerance=limit, differs=item["differs"])
    ring = (rec.get("x") or {}).get("ring")
    if "ring" in measured or "rings" in measured or "area_m2" in measured:
        if not ring:
            checks.append({"field": "outline", "skipped": "no_fact", "ok": True})
        else:
            target = union_all([Polygon(r, h) if Polygon(r, h).is_valid else Polygon(r, h).buffer(0) for r, h in zip(ring, rec["x"]["holes"])])
            source = rec["outline"]["use"]
            if "ring" in measured or "rings" in measured:
                rings = measured.get("rings") or [measured["ring"]]
                mine = union_all([Polygon(r) if Polygon(r).is_valid else Polygon(r).buffer(0) for r in rings])
                inter = target.intersection(mine).area
                union = target.area + mine.area - inter
                value = inter / union if union else 0.0
                add("outline_iou", 1.0, round(value, 4), value >= tol["iou"], source, tolerance=tol["iou"])
                ratio = abs(mine.area - target.area) / target.area if target.area else 1.0
                add("outline_area", round(target.area, 2), round(mine.area, 2), ratio <= tol["area_ratio"], source, tolerance=tol["area_ratio"])
                deviation = target.hausdorff_distance(mine)
                add("outline_vertex_distance_m", 0.0, round(deviation, 3), deviation <= tol["vertex_m"], source, tolerance=tol["vertex_m"])
            else:
                ratio = abs(measured["area_m2"] - target.area) / target.area if target.area else 1.0
                add("outline_area", round(target.area, 2), measured["area_m2"], ratio <= tol["area_ratio"], source, tolerance=tol["area_ratio"])
    for field in ("roof", "use", "structure"):
        mkey = "roof_shape" if field == "roof" else field
        if mkey in measured:
            item = rec[field]
            if item["use"] is None:
                checks.append({"field": mkey, "skipped": "no_fact", "ok": True})
            else:
                add(mkey, item["use"], measured[mkey], item["use"] == measured[mkey], item["from"])
    ran = [c for c in checks if "skipped" not in c]
    return {"id": building_id, "ok": bool(ran) and all(c["ok"] for c in ran), "checks": checks}


def main(argv):
    import argparse
    parser = argparse.ArgumentParser(prog="facts verify")
    parser.add_argument("id")
    parser.add_argument("--height", type=float)
    parser.add_argument("--floors", type=int)
    parser.add_argument("--ring-file", help="JSON file with the model's ring [[x, z], ...] in the building's tile frame")
    parser.add_argument("--area", type=float)
    args = parser.parse_args(argv)
    measured = {}
    if args.height is not None:
        measured["height_m"] = args.height
    if args.floors is not None:
        measured["floors"] = args.floors
    if args.ring_file:
        measured["ring"] = json.load(open(args.ring_file))
    if args.area is not None:
        measured["area_m2"] = args.area
    result = verify_model(args.id, measured)
    print(json.dumps(result, ensure_ascii=False, indent=1))
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
