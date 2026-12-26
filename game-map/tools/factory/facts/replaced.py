"""Parcels where V-World still has an old, pulled-down building and the register already has the new one.

A parcel is listed when a main building of the register (주건축물) has floors that no V-World shape of the parcel reaches 60% of.
For each one: the V-World shapes (the old ones), the register's new building (approval date, floors, height, footprint), and the
outline of the new building looked for in the digital map, then OSM, then the cadastral parcel (not in the cache). Nothing here changes
the facts; `apply_replaced` in thresholds.json switches the facts step to use the list."""
import json
import math
from collections import Counter, defaultdict

import numpy as np
from shapely.geometry import Polygon
from shapely import STRtree

from . import grid, ngii, osm, rules, shp
from . import parcels as lots
from .paths import OUT
from .register import Register
from .vworld import FIELDS, Index, polygons, properties

PATH = OUT / "replaced.json"
VERSION = 2  # 2: 후보를 제 필지 위에서만 고른다. 앞 판의 목록에는 이웃집 윤곽이 섞여 있어 쓰지 않는다
SHARE = 0.6
FOOT_TO_OUTLINE = 1.14


def area_of(ix, row):
    return sum(abs(shp.signed_area(r)) - sum(abs(shp.signed_area(h)) for h in holes) for r, holes in polygons(ix.sf.shape(row)[2]))


def classify(new, olds, mains, outline):
    """('certain' | 'ambiguous', [reasons]). certain: the register's new main building was approved later than every V-World shape of
    the parcel, its floors or footprint differ a lot, no older main building of the register remains on the parcel (annexes and
    extensions do not count) and an outline for it was found."""
    reasons = []
    new_date = rules.parse_date(new["approved"])
    old_dates = [rules.parse_date(o["approved"]) for o in olds if o["approved"]]
    if new_date is None:
        reasons.append("register_date_missing")
    elif old_dates and not new_date > max(d for d in old_dates if d):
        reasons.append("register_not_later")
    elif not old_dates:
        reasons.append("vworld_date_missing")
    big = max((o["area"] for o in olds), default=0)
    foot_ratio = (new["footprint"] * FOOT_TO_OUTLINE / big) if big and new["footprint"] else None
    if foot_ratio is not None and 0.5 <= foot_ratio <= 2 and max((o["floors"] for o in olds), default=0) >= SHARE * new["floors"]:
        reasons.append("similar_size")
    others = [m for m in mains if m["serial"] != new["serial"] and (rules.parse_date(m["approved"]) is None or new_date is None or rules.parse_date(m["approved"]) < new_date)
              and not (m["floors"] and rules.parse_date(m["approved"]) is None)]
    others = [m for m in others if not m.get("_new")]
    if others:
        reasons.append("older_register_row_remains")
    if outline["stage"] is None:
        reasons.append("no_new_outline")
    return ("certain" if not reasons else "ambiguous"), reasons


def build(zone_tiles=None):
    ix = Index()
    reg = Register()
    by_pnu = defaultdict(list)
    for row in np.flatnonzero(ix.keep):
        p = properties(ix.sf.record(int(row), FIELDS))
        if p["pnu"]:
            by_pnu[p["pnu"]].append((int(row), p))
    flagged = []
    mains_of = {}
    for pnu, shapes in by_pnu.items():
        rows = [r for r in reg.parcel(pnu) if r["role"] != "부속건축물"]
        if not rows:
            continue
        best = max(p["floors"] for _, p in shapes)
        news = sorted((r for r in rows if r["floors"] >= 1 and best < SHARE * r["floors"]), key=lambda r: (-r["floors"], r["serial"]))
        if not news:
            continue
        tile = (int(ix.tiles[shapes[0][0]][0]), int(ix.tiles[shapes[0][0]][1]))
        if zone_tiles is not None and tile not in zone_tiles:
            continue
        flagged.append((pnu, shapes, news, rows, tile))
    # outline candidates per tile, from the digital map and OSM shards
    by_tile = defaultdict(list)
    for item in flagged:
        by_tile[item[4]].append(item)
    parcels, counts = [], Counter()
    taken = set()  # digital map / OSM outlines already given to a new building of another parcel
    for tile, items in sorted(by_tile.items()):
        n_rows = ngii.load(tile)
        n_geoms = [Polygon(n["p"][0][0], n["p"][0][1]) if n["p"] else None for n in n_rows]
        o_rows = osm.load(osm.BUILDINGS, tile)
        o_geoms = [Polygon(o["p"][0][0], o["p"][0][1]) if o["p"] else None for o in o_rows]
        n_tree = STRtree([g if g is not None and g.is_valid else Polygon() for g in n_geoms]) if n_geoms else None
        o_tree = STRtree([g if g is not None and g.is_valid else Polygon() for g in o_geoms]) if o_geoms else None
        for pnu, shapes, news, rows, _ in items:
            olds = []
            geoms = []
            for row, p in shapes:
                parts = polygons(ix.sf.shape(row)[2])
                geom = Polygon(parts[0][0], [h for h in parts[0][1]]) if parts else None
                area = sum(abs(shp.signed_area(r)) for r, _ in parts)
                olds.append({"key": f"gis_buildings/{ix.keys[row]}", "floors": p["floors"], "height": p["heightM"], "approved": p["approved"], "area": round(area, 1),
                             "name": p["name"], "tile": grid.tile_id(*tile)})
                if geom is not None and geom.is_valid:
                    geoms.append(geom)
            if not geoms:
                continue
            used = set(taken)
            for new in news:
                # 필지를 먼저 본다. 가까운 순으로 몇 개만 고르고 필지를 나중에 보면 이웃집 윤곽이 제 필지의 윤곽을 밀어낸다.
                home, _ = lots.boundary(pnu)
                if home is None or home.is_empty:
                    home = Polygon()
                region = home
                outer = new.get("outer_lots") or 0
                target = new["footprint"] * FOOT_TO_OUTLINE if new["footprint"] else None
                want = SHARE * new["floors"]
                candidates = []
                scored = []
                for j in (n_tree.query(region, predicate="intersects") if n_tree is not None else []):
                    g, n = n_geoms[j], n_rows[j]
                    if g is None or not g.is_valid or n["a"]["NMLY"] < want:
                        continue
                    if (n['a']['UFID'] or f"row{n['row']}") in used or not lots.check(pnu, g, outer)["ok"]:
                        continue  # one an earlier new building took, or a building of another parcel; its floors already tell it from the old one
                    if target and not 0.1 <= g.area / target <= 2.2:
                        continue
                    scored.append((abs(math.log(g.area / target)) if target else 0, j))
                for _, j in sorted(scored)[:3]:
                    candidates.append({"stage": "ngii", "ref": n_rows[j]["a"]["UFID"] or f"row{n_rows[j]['row']}", "floors": n_rows[j]["a"]["NMLY"], "areaM2": round(n_geoms[j].area, 1),
                                       "ring": [[round(x, 2), round(y, 2)] for x, y in n_geoms[j].exterior.coords]})
                scored = []
                for j in (o_tree.query(region, predicate="intersects") if o_tree is not None else []):
                    g, o = o_geoms[j], o_rows[j]
                    t = o["t"]
                    levels = float(t.get("building:levels", 0) or 0) if str(t.get("building:levels", "0")).replace(".", "").isdigit() else 0
                    first = str(t.get("height", "0")).split()[0] if str(t.get("height", "0")).split() else "0"
                    height = float(first) if first.replace(".", "").isdigit() else 0
                    if g is None or not g.is_valid or (levels < want and height < want * 3) or o['id'] in used:
                        continue
                    if (target and not 0.1 <= g.area / target <= 2.2) or not lots.check(pnu, g, outer)["ok"]:
                        continue
                    scored.append((abs(math.log(g.area / target)) if target else 0, j))
                for _, j in sorted(scored)[:2]:
                    candidates.append({"stage": "osm", "ref": o_rows[j]["id"], "areaM2": round(o_geoms[j].area, 1), "ring": [[round(x, 2), round(y, 2)] for x, y in o_geoms[j].exterior.coords]})
                candidates = [c for i, c in enumerate(candidates) if c["ref"] not in {x["ref"] for x in candidates[:i]}]
                outline = candidates[0] if candidates else {"stage": None}
                if candidates:
                    used.add(candidates[0]["ref"])
                    taken.add(candidates[0]["ref"])
                confidence, reasons = classify(new, olds, [{**m, "_new": m["serial"] in {n["serial"] for n in news}} for m in rows], outline)
                name_on_old = [o["key"] for o in olds if o["name"] and new["name"] and o["name"].replace(" ", "") == new["name"].replace(" ", "")]
                overlap = []
                if outline.get("ring"):
                    new_geom = Polygon(outline["ring"])
                    overlap = [o["key"] for o, g in zip(olds, geoms) if new_geom.is_valid and g.is_valid and new_geom.intersection(g).area > .2 * g.area]
                parcels.append({"pnu": pnu, "tile": grid.tile_id(*tile), "confidence": confidence, "reasons": reasons, "old": olds,
                                "new": {"serial": new["serial"], "approved": new["approved"], "floors": new["floors"], "height": new["height"], "footprint": new["footprint"],
                                        "name": new["name"], "use": new["use"], "outerLots": outer},
                                "outline": outline, "candidates": candidates, "nameOnOldShape": name_on_old, "oldOverlapsNewOutline": overlap})
    summary = summarize(parcels)
    return {"v": VERSION, "summary": summary, "parcels": parcels}


def summarize(parcels):
    c = Counter()
    for p in parcels:
        c["parcels"] += 1
        c[p["confidence"]] += 1
        c["floors>=5" if p["new"]["floors"] >= 5 else "floors<5"] += 1
        c[f"{p['confidence']}:{'floors>=5' if p['new']['floors'] >= 5 else 'floors<5'}"] += 1
        for r in p["reasons"]:
            c["reason:" + r] += 1
        c["outline:" + (p["outline"]["stage"] or "none")] += 1
        c["newer_register(register later than vworld)"] += "register_not_later" not in p["reasons"] and "register_date_missing" not in p["reasons"] and "vworld_date_missing" not in p["reasons"]
        c["name_on_old_shape"] += bool(p["nameOnOldShape"])
        c["old_overlaps_new_outline"] += bool(p["oldOverlapsNewOutline"])
    return dict(sorted(c.items()))


def run(zone_tiles=None, path=PATH):
    result = build(zone_tiles)
    path.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")))
    return result["summary"]


_loaded = {}


def applied(tile_id, path=PATH):
    """The parcels of a tile whose old V-World shapes are replaced (EDITOR-PLAN 21.7): the certain ones that have a new outline.
    Empty unless thresholds.json says `apply_replaced`."""
    if not rules.THRESHOLDS.get("apply_replaced") or not path.exists():
        return []
    if path not in _loaded:
        data = json.loads(path.read_text())
        if data.get("v") != VERSION:
            raise SystemExit(f"{path.name}이 옛 규칙으로 만든 목록이다: python -m facts replaced 를 먼저 돌린다")
        by_tile = defaultdict(list)
        for p in data["parcels"]:
            if p["confidence"] == "certain" and p["outline"].get("ring"):
                by_tile[p["tile"]].append(p)
        _loaded[path] = by_tile
    return _loaded[path].get(tile_id, [])


def violations(entries):
    """EDITOR-PLAN 21.7 tests over the entries of tiles: a new building that overlaps another standing building, and an old building that
    carries the name of a new building of its parcel. Returns {"overlap": [...], "oldWithNewName": [...]}."""
    replacements = {key: e for key, e in entries.items() if (e.get("x") or {}).get("replaced")}
    return check_against(replacements, entries.items())


def _outline(e):
    ring = (e.get("x") or {}).get("ring")
    if not ring or not e["id"].get("center") or not e.get("point"):
        return None
    # Project both sides to EPSG:5186 before checking across tile boundaries.
    east0, north0 = e["id"]["center"][0] - e["point"][0], e["id"]["center"][1] + e["point"][1]
    absolute = lambda r: [(east0 + x, north0 - z) for x, z in r]
    poly = Polygon(absolute(ring[0]), [absolute(h) for h in (e["x"].get("holes") or [[]])[0]])
    return poly if poly.is_valid else poly.buffer(0)


def check_against(replacements, rows):
    """Index the replacements alone. Stream every standing building, including other replacements."""
    shapes, news, bad = [], {}, {"overlap": [], "oldWithNewName": []}
    for key, e in replacements.items():
        geom = _outline(e)
        if geom is not None:
            shapes.append((key, geom))
            news[e["id"]["pnu"] or e["x"]["replaced"]["parcel"]] = e["name"]["use"]
    if not shapes:
        return bad
    tree = STRtree([g for _, g in shapes])
    for key, e in rows:
        if not (e.get("x") or {}).get("replaced"):
            name = e["name"]["use"]
            if name and news.get(e["id"]["pnu"]) == name:
                bad["oldWithNewName"].append(key)
        geom = _outline(e)
        if geom is None:
            continue
        for i in tree.query(geom, predicate="intersects"):
            other, new = shapes[int(i)]
            if key != other and new.intersection(geom).area > .3 * min(new.area, geom.area):
                bad["overlap"].append([other, key])
    return bad


_names = {}


def newer_names(path=PATH):
    """V-World shape key -> the names of the newer buildings of its parcel (any confidence). A shape that is kept must not carry them."""
    if path not in _names:
        found = defaultdict(set)
        if path.exists():
            for p in json.loads(path.read_text())["parcels"]:
                if p["new"]["name"]:
                    for o in p["old"]:
                        found[o["key"]].add(p["new"]["name"].replace(" ", "").lower())
        _names[path] = found
    return _names[path]


def merge_log(store, path=PATH):
    """After `tiles`: writes into replaced.json what happened to every certain parcel row (EDITOR-PLAN 21.7): `applied` with the key of the new
    building, or `skipped` with the reason and what was in the way. Returns the counts; certain = applied + skipped must hold."""
    data = json.loads(path.read_text())
    log = {}
    for tile in store.tiles():
        for x in store.tile(tile).get("replacedLog") or []:
            log[(x["pnu"], x["serial"])] = x
    counts = Counter()
    for p in data["parcels"]:
        if p["confidence"] != "certain" or not p["outline"].get("ring"):
            continue
        x = log.get((p["pnu"], p["new"]["serial"]))
        if x is None:
            p["disposition"] = {"result": "not_processed", "reason": "tile_not_built"}
            counts["not_processed"] += 1
            continue
        p["disposition"] = x
        counts[x["result"] if x["result"] != "skipped" else "skipped:" + x["reason"]] += 1
        if x["result"] == "skipped" and x["reason"] == "every_candidate_overlaps":
            for c in x["candidates"]:
                counts["blocked_by:" + ("new_building" if "new building" in (c.get("with") or "") else "standing_building")] += 1
    certain = sum(1 for p in data["parcels"] if p["confidence"] == "certain" and p["outline"].get("ring"))
    data["summary"]["applied"] = {"certainRows": certain, **dict(sorted(counts.items()))}
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    done = counts["picked"] + sum(v for k, v in counts.items() if k.startswith("skipped:")) + counts["failed"] + counts["not_processed"]
    return {"certainRows": certain, "accounted": done, **dict(sorted(counts.items()))}
