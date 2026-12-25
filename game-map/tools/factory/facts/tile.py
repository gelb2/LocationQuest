"""One tile of the facts step: every building whose box centre lies in the tile, from every source, resolved fact by fact."""
import gzip
import json
import math
import re

import numpy as np
import shapely
from shapely import STRtree
from shapely.geometry import LineString, MultiPolygon, Point, Polygon
from shapely.validation import make_valid

from . import entry as entry_module
from . import demolished as demolish
from . import parcels
from . import more as more_module
from . import replaced
from . import grid, ngii, osm, points, rules, shards, storey
from . import paths
from .paths import TILES, VWORLD_EDITION
from .register import Register
from .resolve import same_name
from .shops import Shops
from .vworld import Index, properties

SCHEMA = 1
from .letters import SOURCES as SOURCE_NAMES
from .person import PERSON
HOMES = ("단독주택", "공동주택")
CONTEXT = 90.0
ENTRANCE_REACH = 15.0
ENTRANCE_SNAP = 6.0
SHOP_REACH = 6.0
POI_REACH = 3.0
MIN_ORPHAN_AREA = 50.0
GROUND_LIMIT = 24


class Resources:
    def __init__(self):
        self.ix = Index()
        self.register = Register()
        self.shops = Shops()
        self.table = storey.load()
        from . import closed
        self.closed = closed.Closed() if closed.DB.exists() else None
        self.more = more_module.More() if more_module.DB.exists() else None
        self.stage_names = self.more.stage_names() if self.more else {}
        self.presence, self.presence_tiles = {}, set()
        self.eyes, self.suspect_keys = {}, set()
        for file in sorted(paths.AERIAL_EYES_DIR.glob("aerial-eyes-*.ndjson")):
            with open(file, encoding="utf-8") as stream:
                for d in map(json.loads, stream):
                    self.eyes.setdefault(d["key"], d["verdict"])  # the first look (the held candidates) is kept when a building is in two lists
                    if "suspects" in file.name:
                        self.suspect_keys.add(d["key"])
        EYE_LABEL = {"없음": "gone", "빈 땅": "gone", "공사장": "gone", "다른 건물": "gone", "있음": "roof"}
        for file in sorted(paths.AERIAL_PRESENCE_DIR.glob("demolish-*.ndjson.gz")):
            with gzip.open(file, "rt", encoding="utf-8") as stream:
                for d in map(json.loads, stream):
                    self.presence[d["key"]] = d["label"]
                    row = self.ix.find(d["key"].split("/")[-1])
                    if row is not None:
                        self.presence_tiles.add((int(self.ix.tiles[row][0]), int(self.ix.tiles[row][1])))
        self.model_presence = dict(self.presence)  # the aerial model's own labels, before the looked-at verdicts
        # the looked-at verdicts replace the model's label; 모름 leaves the model's label as it was
        for key, verdict in self.eyes.items():
            if verdict in EYE_LABEL:
                self.presence[key] = EYE_LABEL[verdict]
                row = self.ix.find(key.split("/")[-1])
                if row is not None:
                    self.presence_tiles.add((int(self.ix.tiles[row][0]), int(self.ix.tiles[row][1])))
        from .paths import OUT
        user = OUT / "user.json"
        self.user = json.loads(user.read_text()) if user.exists() else {}

    def close(self):
        for handle in (self.register, self.shops, self.closed, self.more):
            if handle is not None:
                handle.db.close()
        for buf in (self.ix.sf.shp, self.ix.sf.shx, self.ix.sf.dbf):
            buf.close()


def valid_polygon(parts):
    """A shapely geometry from [(outer, [holes])], repaired if it crosses itself. Returns (geometry or None, repaired)."""
    pieces, repaired = [], False
    for outer, holes in parts:
        if len(outer) < 4:
            continue
        poly = Polygon(outer, [h for h in holes if len(h) >= 4])
        if not poly.is_valid:
            poly, repaired = make_valid(poly), True
        pieces.extend(g for g in shapely.get_parts(poly) if g.geom_type == "Polygon" and not g.is_empty)
    if not pieces:
        return None, repaired
    geom = pieces[0] if len(pieces) == 1 else shapely.union_all(pieces)
    return geom, repaired


def to_parts(geom):
    return [g for g in shapely.get_parts(geom) if g.geom_type == "Polygon"]


def local_parts(geom, tile):
    return [{"ring": [list(grid.to_local(*tile, x, y)) for x, y in g.exterior.coords],
             "holes": [[list(grid.to_local(*tile, x, y)) for x, y in h.coords] for h in g.interiors]} for g in to_parts(geom)]


def iou(a, b):
    inter = a.intersection(b).area
    return inter / (a.area + b.area - inter) if inter > 0 else 0.0, inter


FOOTPRINT_TO_OUTLINE = 1.14  # measured: the median V-World outline is 1.14 times the register's 건축면적 on parcels with one building
WINDOW = (0.75, 1.35)  # the outline's share of that, within which a shape is taken to be the register's building


def is_main_shape(props, mains, area):
    """EDITOR-PLAN 20.2: on a parcel with several shapes, a register row belongs only to a shape whose 동 name or whose area fits the row's
    건축면적. The register's 건축면적 is compared with the outline after the 1.14 measured ratio, within 25%/35%."""
    if props["block"] and sum(r["block"] == props["block"] for r in mains) == 1:
        return True
    for r in mains:
        if r["footprint"] > 0 and area > 0:
            ratio = area / (r["footprint"] * FOOTPRINT_TO_OUTLINE)
            if WINDOW[0] <= ratio <= WINDOW[1]:
                return True
    return not any(r["footprint"] > 0 for r in mains)


def match_register(props, rows, siblings, area):
    """The register row that is this building, how it was told apart, and the rows that could have been.
    With several shapes on the parcel (siblings > 1) a row goes only to a shape that fits it (is_main_shape)."""
    mains = [r for r in rows if r["role"] != "부속건축물"]
    if not mains:
        return None, "no_register_row" if not rows else "only_annex_rows", []
    if siblings > 1 and not is_main_shape(props, mains, area):
        return None, "other_building_on_parcel", []
    block = props["block"]
    if block:
        same = [r for r in mains if r["block"] == block]
        if len(same) == 1:
            return same[0], "block", []
    foot = props["footprintM2"]
    if foot > 0:
        same = [r for r in mains if abs(r["footprint"] - foot) <= .011]
        if len(same) > 1 and props["totalM2"] > 0:
            same = [r for r in same if abs(r["total"] - props["totalM2"]) <= .011] or same
        if len(same) == 1:
            return same[0], "footprint", []
    total = props["totalM2"]
    if total > 0:
        same = [r for r in mains if abs(r["total"] - total) <= .011]
        if len(same) == 1:
            return same[0], "total", []
    if len(mains) == 1 and siblings <= 1:
        return mains[0], "sole", []
    near = [r for r in mains if r["footprint"] > 0 and abs(r["footprint"] * FOOTPRINT_TO_OUTLINE - area) <= .1 * area]
    if len(near) == 1:
        return near[0], "area", []
    return None, "ambiguous", [{"serial": r["serial"], "block": r["block"], "footprint": r["footprint"], "floors": r["floors"], "height": r["height"]} for r in mains[:6]]


def build_tile(col, row, res, tile_rows=None):
    tile = (col, row)
    ix = res.ix
    owned_rows = tile_rows if tile_rows is not None else [int(r) for r in np.flatnonzero(ix.keep & (ix.tiles[:, 0] == col) & (ix.tiles[:, 1] == row))]
    owned_set = set(owned_rows)
    near_rows = ix.rows_near(col, row, CONTEXT)
    rows = owned_rows + [r for r in near_rows if r not in owned_set]

    # --- V-World buildings (owned and neighbours within the context band)
    blds = []
    for r in rows:
        v = ix.read(r)
        geom, repaired = valid_polygon(v["parts"])
        v.update(geom=geom, repaired=repaired, props=properties(v["props"]), owned=r in owned_set)
        blds.append(v)
    shapes = [b["geom"] if b["geom"] is not None else Polygon() for b in blds]
    # EDITOR-PLAN 21.8 first: shapes of a parcel that has no register row left and that the closed register and the digital map agree are gone
    removed_idx, demolished_log = {}, []
    demolished_idx, demolished_log = detect_demolished(blds, shapes, res, tile)
    demolition_sites = []
    for i, ev in demolished_idx.items():
        removed_idx[i] = {"demolished": True, "pnu": blds[i]["props"]["pnu"], "signals": ev["signals"]}
        state = {"공사장": "construction", "없음": "vacant", "빈 땅": "vacant", "모름": "unknown"}.get(res.eyes.get(f"gis_buildings/{blds[i]['key']}"))
        if state and shapes[i].geom_type == "Polygon":
            demolition_sites.append({"parcel": blds[i]["props"]["pnu"], "state": state, "key": f"gis_buildings/{blds[i]['key']}",
                          "evidence": [["eyes", res.eyes.get(f"gis_buildings/{blds[i]['key']}"), "aerial-eyes"], *[["s", sig, None] for sig in ev["signals"]]],
                          "outline": [list(grid.to_local(*tile, x, y)) for x, y in shapes[i].exterior.coords]})
    # EDITOR-PLAN 21.7: the old shapes of replaced parcels are taken out of the tile; the new building stands in their place
    chosen_polys, picked, dispositions, skipped_q = [], [], [], []
    parcels_here = []
    # 필지가 맞지 않는 대체 후보 때문에 현재 건물이 충돌 검사에서 빠지면 안 된다.
    for parcel in replaced.applied(grid.tile_id(col, row)):
        selected, rejected = [], []
        for candidate in parcel.get("candidates") or [parcel["outline"]]:
            footprint = Polygon(candidate["ring"])
            proof = parcels.check(parcel["pnu"], footprint if footprint.is_valid else make_valid(footprint), parcel["new"].get("outerLots", 0))
            if proof["ok"]:
                selected.append({**candidate, "parcelMatch": proof})
            else:
                rejected.append({"ref": candidate["ref"], **proof})
        if selected:
            parcels_here.append({**parcel, "candidates": selected})
        else:
            dispositions.append({"pnu": parcel["pnu"], "serial": parcel["new"]["serial"], "result": "skipped",
                                 "reason": "no_candidate_on_parcel", "candidates": rejected})
    shape_tree = STRtree(shapes)
    all_old = {o["key"] for q in parcels_here for o in q["old"]}
    planned = {i for i, b in enumerate(blds) if f"gis_buildings/{b['key']}" in all_old} | set(demolished_idx)  # shapes that are going: not in the way
    for q in parcels_here:
        old_idx = {i for i, b in enumerate(blds) if b["owned"] and f"gis_buildings/{b['key']}" in {o["key"] for o in q["old"]}}
        if not old_idx:
            dispositions.append({"pnu": q["pnu"], "serial": q["new"]["serial"], "result": "skipped", "reason": "old_shape_owned_by_another_tile",
                                 "oldTiles": sorted({o["tile"] for o in q["old"]})})
            continue
        why = []
        for cand_outline in q.get("candidates") or [q["outline"]]:
            poly = Polygon(cand_outline["ring"])
            poly = poly if poly.is_valid else make_valid(poly)
            if poly.is_empty:
                why.append({"ref": cand_outline["ref"], "reason": "empty_polygon"})
                continue
            new_date = rules.parse_date(q["new"]["approved"])
            absorbed, blockers = set(), []
            for j in shape_tree.query(poly, predicate="intersects"):
                j = int(j)
                if j in planned or shapes[j].is_empty or poly.intersection(shapes[j]).area <= .3 * min(poly.area, shapes[j].area):
                    continue
                other = blds[j]["props"]
                dated = rules.parse_date(other["approved"])
                new_date = rules.parse_date(q["new"]["approved"])
                # EDITOR-PLAN 21.7 item 1: a small, lower, older V-World shape under the new building's outline is a pulled-down one too
                if blds[j]["owned"] and shapes[j].area <= .5 * poly.area and other["floors"] < SHARE_FLOORS * q["new"]["floors"] and (dated is None or (new_date and dated < new_date)):
                    absorbed.add(j)
                else:
                    blockers.append(j)
            clash, blocker, clipped = False, None, False
            around = [o for o in chosen_polys if poly.intersection(o).area > .3 * min(poly.area, o.area)]
            if blockers or around:
                # the digital map's outline runs over buildings that stand: keep the part of it that no standing building covers
                rest = poly.difference(shapely.union_all([shapes[j] for j in blockers] + around).buffer(.1))
                pieces = [g for g in shapely.get_parts(rest) if g.geom_type == "Polygon"]
                best = max(pieces, key=lambda g: g.area) if pieces else None
                target = q["new"]["footprint"] * replaced.FOOT_TO_OUTLINE if q["new"]["footprint"] else poly.area
                if best is not None and best.area >= max(15.0, .3 * min(target, poly.area)):
                    poly, clipped = best, True
                    cand_outline = {**cand_outline, "clipped": True, "areaM2": round(best.area, 1), "ring": [[round(x, 2), round(y, 2)] for x, y in best.exterior.coords]}
                else:
                    clash = True
                    first = blockers[0] if blockers else None
                    blocker = (f"gis_buildings/{blds[first]['key']} parcel {blds[first]['props']['pnu']} {blds[first]['props']['floors']}층 {shapes[first].area:.0f}㎡ 준공 "
                               f"{blds[first]['props']['approved'] or '-'}" if first is not None else "another new building of this tile")
            if clash:
                why.append({"ref": cand_outline["ref"], "reason": "overlaps_standing_building", "with": blocker})
            if not clash:
                proof = parcels.check(q["pnu"], poly, q["new"].get("outerLots", 0)) if clipped else cand_outline["parcelMatch"]
                if not proof["ok"]:
                    why.append({"ref": cand_outline["ref"], **proof})
                    continue
                chosen_polys.append(poly)
                picked.append({**q, "outline": cand_outline})
                for i in old_idx | absorbed:
                    removed_idx[i] = picked[-1]
                    planned.add(i)
                picked[-1] = {**picked[-1], "absorbed": [f"gis_buildings/{blds[i]['key']}" for i in sorted(absorbed)]}
                dispositions.append({"pnu": q["pnu"], "serial": q["new"]["serial"], "result": "picked", "parcelMatch": proof, "newKey": new_key_of(picked[-1]), "absorbed": len(absorbed)})
                break
        else:
            dispositions.append({"pnu": q["pnu"], "serial": q["new"]["serial"], "result": "skipped", "reason": "every_candidate_overlaps", "candidates": why})
            skipped_q.append((q, old_idx))
    # a new building whose footprint fits the old shape (within 25%) stands on the old outline: the old shape takes the register's new values
    reuse = {}
    for q, old_idx in skipped_q:
        free = [i for i in old_idx if i not in removed_idx and i not in reuse and not shapes[i].is_empty]
        if not free or not q["new"]["footprint"]:
            continue
        i = max(free, key=lambda k: shapes[k].area)
        if abs(q["new"]["footprint"] - shapes[i].area) <= .25 * shapes[i].area:
            reuse[i] = q
            for d in dispositions:
                if d["pnu"] == q["pnu"] and d["serial"] == q["new"]["serial"] and d["result"] == "skipped":
                    d["result"], d["reason"], d["newKey"] = "reused", "old_outline_fits_new_footprint", f"gis_buildings/{blds[i]['key']}"
    parcels_here = picked
    cover_shapes = [Polygon() if i in removed_idx else g for i, g in enumerate(shapes)]  # what the new outlines are measured against
    tree = STRtree(shapes)
    by_pnu = {}
    for i, b in enumerate(blds):
        by_pnu.setdefault(b["props"]["pnu"], []).append(i)

    # --- source shards
    n_rows = ngii.load(tile)
    o_b = osm.load(osm.BUILDINGS, tile)
    o_parts = osm.load(osm.PARTS, tile)
    o_ent = osm.load(osm.ENTRANCES, tile)
    o_places = osm.load(osm.PLACES, tile)
    pois = shards.read(points.POIS, tile)
    ents = shards.read(points.ENTRANCES, tile)
    areas = shards.read(points.AREAS, tile)


    def geometry_of(item):
        return valid_polygon([(o, h) for o, h in item["p"]])[0]

    ngii_geoms = [geometry_of(n) for n in n_rows]
    osm_geoms = [geometry_of(o) for o in o_b]

    # --- tie NGII polygons to buildings: by UFID, else by overlap
    ngii_for, ngii_taken = {}, set()
    by_ufid = {n["a"]["UFID"]: j for j, n in enumerate(n_rows)}
    for i, b in enumerate(blds):
        ufid = b["props"]["ufid"]
        j = by_ufid.get(ufid) if ufid else None
        if j is not None and shapes[i] is not None and ngii_geoms[j] is not None:
            value, _ = iou(shapes[i], ngii_geoms[j])
            ngii_for[i] = (j, value, "ufid")
            ngii_taken.add(j)
    ngii_tree = STRtree([g if g is not None else Polygon() for g in ngii_geoms])
    shared_ngii, many_ngii = {}, {}
    for i, b in enumerate(blds):
        if b["geom"] is None or shapes[i].area <= 0:
            continue
        for j in ngii_tree.query(shapes[i], predicate="intersects"):
            if ngii_geoms[j] is not None and shapes[i].intersection(ngii_geoms[j]).area >= .3 * shapes[i].area:
                shared_ngii.setdefault(int(j), set()).add(i)
                many_ngii.setdefault(i, set()).add(int(j))
    for i, b in enumerate(blds):
        if i in ngii_for or b["geom"] is None:
            continue
        best = None
        for j in ngii_tree.query(shapes[i], predicate="intersects"):
            if j in ngii_taken or ngii_geoms[j] is None:
                continue
            value, _ = iou(shapes[i], ngii_geoms[j])
            if value >= .5 and (best is None or value > best[1]):
                best = (int(j), value, "overlap")
        if best:
            ngii_for[i] = best
            ngii_taken.add(best[0])
    # A digital-map outline often draws buildings that touch as one. Its floors are those of the largest building under it; a smaller one
    # takes them only when nearly all of it lies inside and it is large.
    ngii_under = {}
    for j, members in shared_ngii.items():
        cover = {i: shapes[i].intersection(ngii_geoms[j]).area / shapes[i].area for i in members}
        inside = [i for i in members if cover[i] >= .5]
        largest = max(inside, key=lambda i: (shapes[i].area, -i), default=None)
        for i in inside:
            if (i == largest or cover[i] >= .8 and shapes[i].area >= 200) and cover[i] > ngii_under.get(i, (None, 0))[1]:
                ngii_under[i] = (j, cover[i])

    # --- tie OSM outlines: one to one (IoU), or the building lies inside a larger outline (container)
    osm_for, osm_container, osm_parts_in = {}, {}, {}
    osm_tree = STRtree([g if g is not None else Polygon() for g in osm_geoms])
    claim = {}
    for i, b in enumerate(blds):
        if b["geom"] is None:
            continue
        for j in osm_tree.query(shapes[i], predicate="intersects"):
            if osm_geoms[j] is None:
                continue
            value, inter = iou(shapes[i], osm_geoms[j])
            cover = inter / shapes[i].area if shapes[i].area else 0
            if value >= .5:
                if j not in claim or value > claim[j][1]:
                    claim[j] = (i, value)
            elif cover >= .7 and osm_geoms[j].area > 1.4 * shapes[i].area:
                osm_container.setdefault(i, []).append((j, cover))
    for j, (i, value) in claim.items():
        if i not in osm_for or value > osm_for[i][1]:
            osm_for[i] = (j, value)
    for i in list(osm_container):
        osm_container[i] = [(j, c) for j, c in osm_container[i] if j not in {k for k, _ in [osm_for.get(i, (None, 0))]}]
    part_geoms = [valid_polygon([(o, h) for o, h in p["p"]])[0] for p in o_parts]
    part_tree = STRtree([g if g is not None else Polygon() for g in part_geoms])
    for i, b in enumerate(blds):
        if b["owned"] and b["geom"] is not None:
            for k in part_tree.query(shapes[i], predicate="intersects"):
                if part_geoms[k] is not None and part_geoms[k].representative_point().within(shapes[i]):
                    osm_parts_in.setdefault(i, []).append(k)

    # --- shops: the parcels of the buildings, and the shops whose point lies in the tile's reach
    bounds = grid.bounds(col, row, CONTEXT)
    seen_shop, shops_of = set(), {}
    pool = []
    for pnu in by_pnu:
        if pnu:
            pool.extend(res.shops.parcel(pnu))
    pool.extend(res.shops.near(*bounds))
    for shop in pool:
        if shop["id"] in seen_shop:
            continue
        seen_shop.add(shop["id"])
        same = [i for i in by_pnu.get(shop["pnu"], []) if shapes[i] is not None and not shapes[i].is_empty]
        point = Point(shop["x"], shop["y"])
        if same:
            high = shop["floor"] or 1
            pick_i = min(same, key=lambda i: (blds[i]["props"]["floors"] and blds[i]["props"]["floors"] < high, shapes[i].distance(point), -shapes[i].area))
        else:
            near = tree.nearest(point)
            if near is None or shapes[int(near)].is_empty or shapes[int(near)].distance(point) > SHOP_REACH:
                continue
            pick_i = int(near)
        shops_of.setdefault(pick_i, []).append(shop)

    # --- entrances and points of interest: the building whose outline they lie on or in
    def nearest_building(x, y, reach):
        point = Point(x, y)
        found = tree.query(point.buffer(reach))
        best = None
        for j in found:
            if shapes[j].is_empty:
                continue
            d = shapes[j].distance(point)
            if d <= reach and (best is None or d < best[1] or (d == best[1] and shapes[j].area < shapes[best[0]].area)):
                best = (int(j), d)
        return best

    entrances_of, entrance_rejects = {}, {}
    facility_address = {q["id"]: q["address"] for q in pois if q["src"].startswith("시설물") and q["address"]}
    register_rows = {}

    def road_strings(j):
        pnu = blds[j]["props"]["pnu"]
        rows = register_rows.setdefault(pnu, res.register.parcel(pnu) if pnu else [])
        out = set()
        for r in rows:
            if r["role"] != "부속건축물" and r["road"]:
                out.add(f"{r['road']} {r['road_main']}" + (f"-{r['road_sub']}" if r["road_sub"] and r["road_sub"] != "0" else ""))
        return out

    def name_strings(j):
        pnu = blds[j]["props"]["pnu"]
        rows = register_rows.setdefault(pnu, res.register.parcel(pnu) if pnu else [])
        return {n for n in [blds[j]["props"]["name"], *(r["name"] for r in rows), *(r["complex"] for r in rows)] if n}

    def same_place(name, address, j):
        """The entrance's facility (name, road address) is this building: the address ends with one of its road addresses, or the names agree."""
        if address:
            compact = address.replace(" ", "")
            if any(r.replace(" ", "") and compact.endswith(r.replace(" ", "")) for r in road_strings(j)):
                return True
        return bool(name) and any(same_name(name, n) for n in name_strings(j))

    all_entrances = [("seoul", e["x"], e["y"], e) for e in ents] + [("osm", e["x"], e["y"], e) for e in o_ent]
    for kind, x, y, e in all_entrances:
        reach = 3.0 if kind == "osm" and e["t"].get("railway") == "subway_entrance" else ENTRANCE_REACH
        best = nearest_building(x, y, reach)
        if not best:
            continue
        j, d = best
        item = {"xy": (x, y), "distM": round(d, 2), "source": "entrance" if kind == "seoul" else "osm",
                "ref": f"{e['id']}" if kind == "seoul" else e["id"]}
        if kind == "seoul":
            item["attrs"] = {k: v for k, v in e["a"].items() if k in ("entrcSe", "cmgSe", "entrcHeigh", "entrcdoorB", "entrcStle", "main_entra")}
            item["car"] = e["src"].startswith("차량")
            name, address = e.get("facility"), facility_address.get(e.get("facilityId"))
        else:
            item["attrs"] = {k: v for k, v in e["t"].items() if k in ("entrance", "door", "wheelchair", "ref", "railway")}
            name, address = e["t"].get("name"), None
        item["facility"], item["facilityAddress"] = name, address
        # up to 6 m from the outline is a coordinate error; farther, the entrance counts only if its address or name is this building's
        if d > ENTRANCE_SNAP and not same_place(name, address, j):
            elsewhere = None
            for k in tree.query(Point(x, y).buffer(40)):
                k = int(k)
                if k != j and not shapes[k].is_empty and same_place(name, address, k):
                    dk = shapes[k].distance(Point(x, y))
                    if elsewhere is None or dk < elsewhere[1]:
                        elsewhere = (k, dk)
            if elsewhere is None:
                item["rejected"] = f"점이 윤곽에서 {d:.1f}m 떨어져 있고 시설 '{name or '-'}'의 주소 '{address or '-'}'가 이 건물과 맞지 않음"
                entrance_rejects.setdefault(j, []).append(item)
                continue
            j, item["distM"] = elsewhere[0], round(elsewhere[1], 2)
        entrances_of.setdefault(j, []).append(item)

    pois_of = {}
    for p in pois:
        best = nearest_building(p["x"], p["y"], POI_REACH)
        if best:
            pois_of.setdefault(best[0], []).append(p)
    places_of, site_of, site_geoms = {}, {}, []
    sites = [(p, valid_polygon([(o, h) for o, h in p["p"]])[0]) for p in o_places if p.get("area") and p.get("p")]
    for p in o_places:
        if p.get("area"):
            continue
        best = nearest_building(p["x"], p["y"], POI_REACH)
        if best:
            places_of.setdefault(best[0], []).append(p)
    if sites:
        site_tree = STRtree([g for _, g in sites if g is not None] or [Polygon()])
        site_geoms = [(p, g) for p, g in sites if g is not None]
        for i, b in enumerate(blds):
            if b["owned"] and shapes[i] is not None and not shapes[i].is_empty:
                point = shapes[i].representative_point()
                for k in site_tree.query(point, predicate="within"):
                    if site_geoms[k][1].contains(point):
                        site_of.setdefault(i, []).append(site_geoms[k][0])
    areas = [a for a in areas if a.get("p")]
    area_geoms = [(a, valid_polygon([(o, h) for o, h in a["p"]])[0]) for a in areas]
    area_tree = STRtree([g if g is not None else Polygon() for _, g in area_geoms]) if area_geoms else None

    # --- the measured heights of the other buildings of the same parcel or complex (EDITOR-PLAN 20 / coordinator 1: same floors, real height)
    parcel_rows = {}
    for pnu in by_pnu:
        parcel_rows[pnu] = res.register.parcel(pnu) if pnu else []
    complexes = {pnu: {r["complex"] for r in rows if r["complex"]} for pnu, rows in parcel_rows.items()}
    measured = {}
    for i, b in enumerate(blds):
        p = b["props"]
        if p["floors"] > 0 and p["heightM"] > 0 and rules.height_reason(p["heightM"], p["floors"], p["use"]) is None:
            measured[i] = (p["floors"], p["heightM"], "v")
        elif i in osm_for:
            t = o_b[osm_for[i][0]]["t"]
            from .candidates import number
            h, f = number(t.get("height")), number(t.get("building:levels"))
            if h and f and rules.height_reason(h, int(f), p["use"]) is None:
                measured[i] = (int(f), h, "o")
    siblings_of = {}
    for i, b in enumerate(blds):
        if not b["owned"]:
            continue
        mine = b["props"]["pnu"]
        group = {j for j in by_pnu.get(mine, []) if j != i}
        cx = complexes.get(mine, set())
        if cx:
            group |= {j for j, o in enumerate(blds) if j != i and complexes.get(o["props"]["pnu"], set()) & cx}
        siblings_of[i] = [{"key": f"gis_buildings/{blds[j]['key']}", "tile": grid.tile_id(int(ix.tiles[blds[j]["row"]][0]), int(ix.tiles[blds[j]["row"]][1])), "floors": measured[j][0], "height": measured[j][1], "l": measured[j][2]}
                          for j in sorted(group) if j in measured]

    # --- step 8: what the buildings of the same parcel, the same complex and the ones that touch have as actual values
    actual = {}
    for i, b in enumerate(blds):
        p = b["props"]
        mains = [r for r in parcel_rows.get(p["pnu"], []) if r["role"] != "부속건축물"]
        one = mains[0] if len(mains) == 1 and len(by_pnu.get(p["pnu"], [])) == 1 else None
        floors_ = p["floors"] or (one["floors"] if one else 0)
        height_ = p["heightM"] or (one["height"] if one else 0)
        if height_ and rules.height_reason(height_, floors_ or None, p["use"]):
            height_ = 0
        roof_ = rules.roof_shape_from_register(one["roof"], one["roof_note"]) if one else None
        actual[i] = {"key": f"gis_buildings/{b['key']}", "tile": grid.tile_id(int(ix.tiles[b["row"]][0]), int(ix.tiles[b["row"]][1])), "floors": floors_ or None, "height": height_ or None, "use": p["use"] or (one["use"] if one else None),
                     "structure": p["structure"] or (one["structure"] if one else None), "approved": p["approved"] or (one["approved"] if one else None),
                     "roof": roof_, "name": p["name"], "area": shapes[i].area if not shapes[i].is_empty else 0}
    neighbours_of = {}
    order = {"parcel": 0, "complex": 1, "touch": 2}
    for i, b in enumerate(blds):
        if not b["owned"] or shapes[i].is_empty:
            continue
        found = {}
        for j in by_pnu.get(b["props"]["pnu"], []):
            if j != i:
                found[j] = "parcel"
        cx = complexes.get(b["props"]["pnu"], set())
        if cx:
            for j, o in enumerate(blds):
                if j != i and j not in found and complexes.get(o["props"]["pnu"], set()) & cx:
                    found[j] = "complex"
        for j in tree.query(shapes[i].buffer(.3), predicate="intersects"):
            j = int(j)
            if j != i and j not in found and not shapes[j].is_empty and shapes[j].distance(shapes[i]) <= .3:
                found[j] = "touch"
        items = [{**actual[j], "rel": rel} for j, rel in found.items() if actual[j]["area"] > 0]
        items.sort(key=lambda x: (order[x["rel"]], abs(math.log((shapes[i].area or 1) / x["area"])) if x["area"] else 9, x["key"]))
        neighbours_of[i] = items[:8]

    cover_shapes = [Polygon() if i in removed_idx else g for i, g in enumerate(shapes)]

    extras = Extras(res, tile)

    # --- resolve each owned building
    map_rings = map_tile_rings(col, row)
    entries, moved, removed = {}, {}, {}
    for i, b in enumerate(blds):
        if not b["owned"]:
            continue
        if i in removed_idx and not b["owned"]:
            continue
        g = gather(i, b, blds, shapes, res, tile, ngii_for, n_rows, ngii_geoms, osm_for, o_b, osm_geoms, osm_container, shops_of, entrances_of,
                   pois_of, places_of, area_geoms, area_tree, by_pnu, shared_ngii, many_ngii, map_rings, o_parts, osm_parts_in)
        if i in ngii_under:
            j, cover = ngii_under[i]
            g["ngiiUnder"] = {"floors": n_rows[j]["a"]["NMLY"], "id": n_rows[j]["a"]["UFID"] or f"row{n_rows[j]['row']}", "cover": round(cover, 2)}
        g.update(extras.for_building(shapes[i], b["props"], parcel_rows.get(b["props"]["pnu"], []), len(by_pnu.get(b["props"]["pnu"], [])), b["props"]["block"] or (g["reg"] or {}).get("block")))
        g["entrance_rejects"] = entrance_rejects.get(i, [])
        g["siblings"] = siblings_of.get(i, [])
        g["neighbours"] = neighbours_of.get(i, [])
        g["sites"] = site_of.get(i, [])
        g["complexNames"] = sorted(complexes.get(b["props"]["pnu"], set()))
        if i in reuse:
            q = reuse[i]
            row = next((r for r in res.register.parcel(q["pnu"]) if r["serial"] == q["new"]["serial"]), None)
            if row is not None:
                g.update(reg=row, reg_method="replaced_same_footprint", reg_block=None, other_building=False, replaced_reuse={"parcel": q["pnu"], "serial": q["new"]["serial"]},
                         register_note="같은 필지의 대장 새 건물(건축면적이 옛 윤곽과 25% 안)로 값을 바꿈")
        if i in removed_idx and removed_idx[i].get("demolished"):
            removed[f"gis_buildings/{b['key']}"] = {"parcel": removed_idx[i]["pnu"], "newKey": None, "reason": "demolished", "signals": removed_idx[i]["signals"]}
            continue
        if i in removed_idx:
            moved.setdefault(removed_idx[i]["pnu"], []).append(g)
            removed[f"gis_buildings/{b['key']}"] = {"parcel": removed_idx[i]["pnu"], "newKey": new_key_of(removed_idx[i]), "newSerial": removed_idx[i]["new"]["serial"]}
            continue
        entries[f"gis_buildings/{b['key']}"] = finish_entry(g, res)
        if g.get("replaced_reuse"):
            entries[f"gis_buildings/{b['key']}"]["x"]["replaced"] = {**g["replaced_reuse"], "removed": [], "stage": "old_outline", "dates": {"register": g["reg"]["approved"], "vworldApproved": b["props"]["approved"]}}
    for q in parcels_here:
        g = new_building(q, moved.pop(q["pnu"], []), tile, res, n_rows, o_b)
        if g is None:
            dispositions.append({"pnu": q["pnu"], "serial": q["new"]["serial"], "result": "failed", "reason": "register_row_or_outline_missing", "newKey": new_key_of(q)})
        else:
            entries[g["key"]] = finish_entry(g, res)
            entries[g["key"]]["x"]["replaced"] = {"parcel": q["pnu"], "removed": [o["key"] for o in q["old"]] + q.get("absorbed", []), "stage": q["outline"]["stage"], "dates": q_dates(q)}
    skip_new = {new_key_of(q) for q in parcels_here}

    # --- buildings that only the digital map or OpenStreetMap has
    for g in orphans(tile, site_geoms, cover_shapes, blds, n_rows, ngii_geoms, ngii_taken, o_b, osm_geoms, osm_for, osm_container, STRtree(cover_shapes), shops_of, res):
        if g["key"] in skip_new:
            continue
        entries[g["key"]] = finish_entry(g, res)
    result = Entries({k: entries[k] for k in sorted(entries)})
    result.removed = removed
    result.dispositions = dispositions
    result.demolished_log = demolished_log
    result.sites = demolition_sites
    return result


SHARE_FLOORS = replaced.SHARE
LARGE_LOOK_AGAIN_M2 = 200.0
GONE_VERDICTS = ("없음", "빈 땅", "공사장", "다른 건물")
VENUE_TOURISM = ("theme_park", "zoo", "attraction", "water_park", "aquarium", "gallery", "museum")
VENUE_LEISURE = ("amusement_arcade", "water_park", "miniature_golf", "adult_gaming_centre")


class Entries(dict):
    """The entries of a tile; `removed` lists the old shapes taken out for a new building."""
    removed = {}
    dispositions = []
    demolished_log = []
    sites = []


def new_key_of(q):
    return ("ngii/" + q["outline"]["ref"]) if q["outline"]["stage"] == "ngii" else q["outline"]["ref"]


def q_dates(q):
    """The date each source gives for the building, and the V-World approval date it has to be later than (21.7 item 2)."""
    old = max((o["approved"] for o in q["old"] if o["approved"]), default=None)
    return {"vworldApproved": old, "register": q["new"]["approved"],
            "ngii": "2024 edition" if q["outline"]["stage"] == "ngii" else None, "osm": "2026-12-11 extract" if q["outline"]["stage"] == "osm" else None}


def new_building(q, olds, tile, res, n_rows, o_b):
    """The entry of the new building of a replaced parcel: outline from the digital map or OSM, values from the register's new
    row, shops, entrances, places moved from the old shapes."""
    stage, ref = q["outline"]["stage"], q["outline"]["ref"]
    poly = Polygon(q["outline"]["ring"])
    if not poly.is_valid:
        poly = make_valid(poly)
    row = next((r for r in res.register.parcel(q["pnu"]) if r["serial"] == q["new"]["serial"]), None)
    if row is None or poly.is_empty:
        return None
    g = {"tile": tile, "key": new_key_of(q), "kind": stage, "props": {}, "vref": None, "gisNo": None, "geom": None, "repaired": False, "area": poly.area,
         "reg": row, "reg_rows_unassigned": [], "reg_block": None, "register_note": f"기존 브이월드 도형 {len(olds)}개를 헐린 건물로 보고 뺌", "reg_method": "replaced",
         "other_building": False, "ngii": None, "osm_same": None, "osm_container": None, "shared": False, "annexes": [], "homeParcel": False,
         "shops": [], "topShopFloor": 0, "entrances": [], "pois": [], "places": [], "planning": [], "parts": [], "map_ring_iou": None, "heritage": [],
         "siblings": [], "neighbours": [], "sites": [], "complexNames": []}
    if stage == "ngii":
        n = next((n for n in n_rows if (n["a"]["UFID"] or f"row{n['row']}") == ref), None)
        g.update(ngii=n, ngii_geom=poly, ngii_id=ref, ngii_iou=1.0)
    else:
        o = next((o for o in o_b if o["id"] == ref), None)
        g.update(osm_same=o, osm_geom=poly, osm_id=ref, osm_iou=1.0)
    seen = set()
    for old in olds:
        for field in ("shops", "entrances", "pois", "places"):
            for item in old[field]:
                ident = json.dumps(item, sort_keys=True, default=str)
                if ident not in seen:
                    seen.add(ident)
                    g[field].append(item)
    g["topShopFloor"] = max((s["floor"] for s in g["shops"] if s["floor"] and s["floor"] < 80), default=0)
    return g


class Extras:
    """The permits, apartment lists, solar grading and redevelopment projects around one tile, by building."""

    def __init__(self, res, tile):
        self.res, self.tile = res, tile
        self.solar = shards.read(more_module.SOLAR, tile)
        self.solar_tree = STRtree([Point(q["x"], q["y"]) for q in self.solar]) if self.solar else None
        self.redev = [(q, valid_polygon([(o, h) for o, h in q["p"]])[0]) for q in shards.read(more_module.REDEV, tile)]
        self.redev_tree = STRtree([g if g is not None else Polygon() for _, g in self.redev]) if self.redev else None

    def redevelopment(self, shape, p):
        """Projects whose area holds the shape's point, and projects listed at its dong and lot, with the stage's name."""
        found = []
        stages = self.res.stage_names
        if self.redev_tree is not None and not shape.is_empty:
            point = shape.representative_point()
            for j in self.redev_tree.query(point, predicate="within"):
                q, g = self.redev[int(j)]
                if g is not None and g.contains(point):
                    found.append({"name": q["name"], "stage": stages.get(q["stage"], q["stage"]), "source": "OA-22712"})
        if self.res.more is not None and p.get("address") and p.get("lot") and p.get("landType") != "2":
            dong = p["address"].split()[-1]
            lot = p["lot"].split("-")[0]
            for r in self.res.more.redevelopment(dong, lot):
                found.append({"name": r["project"], "stage": r["stage"], "source": r["source"]})
        return found

    def for_building(self, shape, p, reg_rows, siblings, block):
        out = {}
        more = self.res.more
        if more is None or shape.is_empty:
            return out
        area = shape.area
        # permits: a finished one (사용승인) whose footprint fits the shape
        done = [x for x in more.permits(p["pnu"]) if x["approved"]]
        fit = [x for x in done if x["footprint"] and 0.6 <= area / (x["footprint"] * FOOTPRINT_TO_OUTLINE) <= 1.6] or (done if len(done) == 1 and siblings <= 1 else [])
        if fit:
            out["permit"] = max(fit, key=lambda x: (rules.parse_date(x["approved"]) or rules.TODAY, x["serial"]))
        apts = more.apartments(p["pnu"])
        if apts:
            apt = max(apts, key=lambda a: a["households"])
            apt = {k: v for k, v in apt.items() if k != "dongList"} | {"dongList": apt["dongList"]}
            wanted = re.sub(r"동$", "", (block or "").strip())
            for d in apt["dongList"]:
                if wanted and wanted in (re.sub(r"동$", "", d["name_ledger"] or ""), re.sub(r"동$", "", d["name_gov"] or "")):
                    apt["dongFloors"], apt["dongName"] = d["floors"], d["name_ledger"] or d["name_gov"]
                    break
            out["apartment"] = apt
        if self.solar_tree is not None:
            best = None
            for j in self.solar_tree.query(shape.buffer(2)):
                q = self.solar[int(j)]
                if q["area"] and 0.5 <= area / (q["area"] * FOOTPRINT_TO_OUTLINE) <= 2.0 + 1.0 and shape.buffer(2).contains(Point(q["x"], q["y"])):
                    d = abs(math.log(max(area, 1) / max(q["area"], 1)))
                    if best is None or d < best[0]:
                        best = (d, q)
            if best:
                out["solar"] = best[1]
        if not any(r["role"] != "부속건축물" for r in reg_rows) and self.res.closed is not None:
            serials = [r["serial"] for r in self.res.closed.parcel(p["pnu"]) if r["kind"] in ("말소", "폐쇄")]
            names = more.closed_names(serials)
            if names:
                out["closedNames"] = names
        out["redev"] = self.redevelopment(shape, p)
        return out


def protected_reasons(shape, p, areas, pois, places):
    """Why a shape that looks pulled down is kept and listed instead: inside a designated heritage zone, or a place the city lists or OSM tags as
    tourism or historic. (A wooden building is not a reason: where the aerial picture is missing it waits in the aerial queue.)"""
    reasons = []
    if any(g is not None and g.intersects(shape) for a, g in areas if a["src"].startswith("문화재")):
        reasons.append("heritage_zone")
    near = shape.buffer(3)
    for q in pois:
        if q["src"].split()[0] in ("문화공간", "야경명소", "표준데이터", "역사마스터") and near.contains(Point(q["x"], q["y"])):
            reasons.append(f"listed_place: {q['name']}")
    for q in places:
        if ("tourism" in q["t"] or "historic" in q["t"]) and near.contains(Point(q["x"], q["y"])):
            reasons.append(f"osm_place: {q['t'].get('name')}")
    return reasons


def detect_demolished(blds, shapes, res, tile):
    """21.8 over the owned shapes of a tile: ({index: evaluation} of the confirmed ones, log of the confirmed, kept and candidates).
    A confirmed shape that is protected (heritage, a listed place, a wooden building) is not taken out; it is logged as `protected`."""
    found, log = {}, []
    if not rules.THRESHOLDS.get("apply_demolished") or res.closed is None:
        return found, log
    n_rows = ngii.load(tile)
    n_geoms = [valid_polygon([(o, h) for o, h in n["p"]])[0] for n in n_rows]
    tree = STRtree([g if g is not None else Polygon() for g in n_geoms]) if n_rows else None
    areas = [(a, valid_polygon([(o, h) for o, h in a["p"]])[0]) for a in shards.read(points.AREAS, tile) if a.get("p")]
    pois = shards.read(points.POIS, tile)
    places = [q for q in osm.load(osm.PLACES, tile) if not q.get("area")]
    extras_here = Extras(res, tile)
    for i, b in enumerate(blds):
        p = b["props"]
        if not b["owned"] or shapes[i].is_empty or not p["pnu"]:
            continue
        reg_rows = res.register.parcel(p["pnu"])
        key = f"gis_buildings/{b['key']}"
        large_hold = False
        if key in res.suspect_keys and res.eyes.get(key) in GONE_VERDICTS and res.presence.get(key) == "gone":
            # a standing building that the aerial model gave a bare roof probability of 0.15 or less and that the aerial look called gone:
            # taken out unless it is protected; the register row that remains is written next to the decision
            keep = protected_reasons(shapes[i], p, areas, pois, places)
            mains = [r["serial"] for r in reg_rows if r["role"] != "부속건축물"]
            signals = ["aerial_model_gone", "aerial_eyes_gone"] + (["register_row_remains"] if mains else [])
            if not keep and shapes[i].area >= LARGE_LOOK_AGAIN_M2:
                # a large outline keeps the state of the earlier build until it is looked at again with the whole outline in the picture:
                # it is judged below without this look, on the earlier signals only
                large_hold = True
                log.append({"key": key, "pnu": p["pnu"], "decision": "held_large", "signals": signals, "eye": res.eyes[key], "name": p.get("name") or None,
                            "areaM2": round(shapes[i].area), "center": [round(shapes[i].centroid.x, 1), round(shapes[i].centroid.y, 1)]})
            elif keep:
                log.append({"key": key, "pnu": p["pnu"], "decision": "protected", "signals": signals, "protectedBy": keep, "eye": res.eyes[key], "name": p.get("name") or None,
                            "areaM2": round(shapes[i].area), "center": [round(shapes[i].centroid.x, 1), round(shapes[i].centroid.y, 1)]})
            else:
                log.append({"key": key, "pnu": p["pnu"], "decision": "confirmed", "signals": signals, "eye": res.eyes[key], "name": p.get("name") or None,
                            "areaM2": round(shapes[i].area), "center": [round(shapes[i].centroid.x, 1), round(shapes[i].centroid.y, 1)]})
                found[i] = {"signals": signals, "decision": "confirmed"}
            if not large_hold:
                continue
        if not large_hold and parcels.gone(p["pnu"]) and res.eyes.get(key) != "있음":
            # A missing lot number can mean renumbering. Check the precise outline against the aerial evidence.
            cover = [(shapes[i].intersection(n_geoms[int(j)]).area / shapes[i].area, n_geoms[int(j)].area) for j in (tree.query(shapes[i], predicate="intersects") if tree is not None else [])
                     if n_geoms[int(j)] is not None and n_geoms[int(j)].is_valid]
            shown = any(shapes[i].area * share / (shapes[i].area + area - shapes[i].area * share) >= .5 for share, area in cover)
            if not shown:
                keep = protected_reasons(shapes[i], p, areas, pois, places)
                review = demolish.settle({"signals": ["parcel_gone", "ngii_absent"], "decision": "confirmed"}, res.presence.get(key), keep)
                log.append({"key": key, "pnu": p["pnu"], **review, "name": p.get("name") or None,
                            "areaM2": round(shapes[i].area), "center": [round(shapes[i].centroid.x, 1), round(shapes[i].centroid.y, 1)]})
                if review["decision"] == "confirmed":
                    found[i] = review
                continue
        if any(r["role"] != "부속건축물" for r in reg_rows):
            verdict = None if large_hold else res.eyes.get(f"gis_buildings/{b['key']}")
            if verdict in GONE_VERDICTS:
                mains = [r["serial"] for r in reg_rows if r["role"] != "부속건축물"]
                log.append({"key": f"gis_buildings/{b['key']}", "pnu": p["pnu"], "decision": "eye_not_applied", "signals": [], "eye": verdict,
                            "why": f"대장 주건축물 행이 남아 있음({', '.join(mains[:3])}): 헐렸다는 21.7·21.8 근거가 없음", "name": p.get("name") or None,
                            "areaM2": round(shapes[i].area), "center": [round(shapes[i].centroid.x, 1), round(shapes[i].centroid.y, 1)]})
            continue
        overlaps = []
        for j in (tree.query(shapes[i], predicate="intersects") if tree is not None else []):
            g = n_geoms[int(j)]
            if g is not None and g.is_valid:
                inter = shapes[i].intersection(g).area
                if inter > 0:
                    overlaps.append((inter / shapes[i].area, g.area, n_rows[int(j)]["a"]["NMLY"]))
        ev = demolish.evaluate(shapes[i].area, p["floors"], reg_rows, res.closed.parcel(p["pnu"]), overlaps, (res.model_presence if large_hold else res.presence).get(f"gis_buildings/{b['key']}"), extras_here.redevelopment(shapes[i], p))
        # a look that says 모름 is no signal either way: the earlier signals decide; only 있음 (a roof) revives a building
        verdict = None if large_hold else res.eyes.get(f"gis_buildings/{b['key']}")
        if verdict in GONE_VERDICTS and ev["decision"] not in ("confirmed", "protected"):
            mains = [r["serial"] for r in reg_rows if r["role"] != "부속건축물"]
            why = (f"대장 주건축물 행이 남아 있음({', '.join(mains[:3])})" if mains else "수치지도가 같은 자리에 같은 크기의 건물을 보임" if "ngii_absent" not in ev["signals"] and "ngii_larger" not in ev["signals"]
                   else "다른 후보 조건에 걸리지 않음")
            ev = {**ev, "decision": "eye_not_applied", "eye": verdict, "why": why}
        if ev["decision"] == "confirmed":
            keep = protected_reasons(shapes[i], p, areas, pois, places)
            ev = demolish.settle(ev, None if large_hold else res.presence.get(key), keep)
        if ev["decision"] != "none":
            log.append({"key": f"gis_buildings/{b['key']}", "pnu": p["pnu"], "decision": ev["decision"], "signals": ev["signals"],
                        **({"protectedBy": ev["protectedBy"]} if "protectedBy" in ev else {}), **({"eye": ev["eye"], "why": ev["why"]} if "eye" in ev else {}), "name": p.get("name") or None, "areaM2": round(shapes[i].area),
                        "center": [round(shapes[i].centroid.x, 1), round(shapes[i].centroid.y, 1)]})
        if ev["decision"] == "confirmed":
            found[i] = ev
    return found, log


def map_tile_rings(col, row):
    """sourceId -> ring of the map's own tile file (the map's outline), where the map has this tile."""
    import glob
    files = glob.glob(str(TILES / grid.tile_id(col, row) / "structures-*.json.gz"))
    if not files:
        return None
    with gzip.open(files[0], "rt", encoding="utf-8") as stream:
        return {b["sourceId"]: (b["ring"], b["holes"]) for b in json.load(stream)["data"]["buildings"]}


def gather(i, b, blds, shapes, res, tile, ngii_for, n_rows, ngii_geoms, osm_for, o_b, osm_geoms, osm_container, shops_of, entrances_of,
           pois_of, places_of, area_geoms, area_tree, by_pnu, shared_ngii, many_ngii, map_rings, o_parts, osm_parts_in):
    p = b["props"]
    geom = b["geom"]
    sibling_count = len(by_pnu.get(p["pnu"], []))
    area = geom.area if geom is not None else 0.0
    reg_rows = res.register.parcel(p["pnu"]) if p["pnu"] else []
    reg, method, ambiguous = match_register(p, reg_rows, sibling_count, area)
    block = None
    note = None
    if reg:
        if method not in STRONG:
            block = "register_row_not_identified"
        elif p["floors"] and reg["floors"] and reg["floors"] != p["floors"]:
            block = "register_floor_conflict"
        if sibling_count > 1 and method == "footprint":
            note = None
    elif method == "other_building_on_parcel":
        note = "다른 건물의 대장 값은 제외하고 이 도형의 브이월드 층수와 높이를 씀"
    elif reg_rows:
        note = f"대장 행을 못 정함({method}): " + ", ".join(f"{r['serial']}" for r in ambiguous)
    annexes = [{"footprint": r["footprint"], "floors": r["floors"], "height": r["height"], "use": r["use"], "structure": r["structure"], "roof": r["roof"],
                "serial": r["serial"]} for r in reg_rows if r["role"] == "부속건축물"] if reg else []
    narrow = False
    n_floors = n_rows[ngii_for[i][0]]["a"]["NMLY"] if i in ngii_for else None
    same_block = bool(p["block"]) and any(r["block"] == p["block"] and r["role"] != "부속건축물" for r in reg_rows)
    # EDITOR-PLAN 21.3 and 21.5: a small shape beside a larger one of the same parcel that carries the same floors and height, and that is
    # not a building of its own: not a separate 동 of the register, and the digital map does not give it the same floors.
    if p["floors"] and sibling_count > 1 and area > 0 and not same_block and not (n_floors and abs(n_floors - p["floors"]) <= 1):
        for j in by_pnu.get(p["pnu"], []):
            o = blds[j]
            if o["key"] != b["key"] and o["geom"] is not None and o["props"]["floors"] == p["floors"] and o["props"]["heightM"] == p["heightM"] \
                    and p["floors"] > 0 and o["geom"].area > 2 * area:
                narrow = True
                break
    g = {"otherBuildingNarrow": narrow, "parcelBuildings": sibling_count, "tile": tile, "key": f"gis_buildings/{b['key']}", "kind": "gis_buildings", "props": p, "annexes": annexes, "vref": f"row{b['row']}", "gisNo": p["ufid"],
         "geom": geom, "repaired": b["repaired"], "area": area, "reg": reg, "reg_rows_unassigned": [r for r in reg_rows if r["role"] != "부속건축물"][:3] if reg is None else [], "reg_block": block, "register_note": note, "reg_method": method, "other_building": narrow, "otherBuildingOld": method == "other_building_on_parcel",
         "ngii": None, "osm_same": None, "osm_container": None, "shared": False}
    if i in ngii_for:
        j, value, how = ngii_for[i]
        g.update(ngii=n_rows[j], ngii_geom=ngii_geoms[j], ngii_id=n_rows[j]["a"]["UFID"] or f"row{n_rows[j]['row']}", ngii_iou=value)
        g["shared"] = len(shared_ngii.get(j, ())) >= 2 or len(many_ngii.get(i, ())) >= 2
    if i in osm_for:
        j, value = osm_for[i]
        g.update(osm_same=o_b[j], osm_geom=osm_geoms[j], osm_id=o_b[j]["id"], osm_iou=value)
    for j, cover in osm_container.get(i, []):
        inside = [k for k, bk in enumerate(blds) if bk["geom"] is not None and k != i and bk["geom"].area > area and osm_geoms[j] is not None
                  and bk["geom"].representative_point().within(osm_geoms[j])]
        if not inside and g["osm_container"] is None and g["osm_same"] is None:
            g["osm_container"] = o_b[j]
    shops = sorted(shops_of.get(i, []), key=lambda s: s["id"])
    g["shops"] = shops
    g["topShopFloor"] = max((s["floor"] for s in shops if s["floor"] and s["floor"] < 80), default=0)
    ents = []
    for e in entrances_of.get(i, []):
        ents.append(e)
    g["entrances"] = sorted(ents, key=lambda e: (e["distM"], e["ref"]))
    g["pois"] = sorted(pois_of.get(i, []), key=lambda q: (q["src"], q["id"]))
    g["places"] = sorted(places_of.get(i, []), key=lambda q: q["id"])
    planning = []
    if area_tree is not None and geom is not None:
        point = geom.representative_point()
        for k in area_tree.query(point, predicate="within"):
            a, ag = area_geoms[k]
            if ag is not None and ag.contains(point):
                planning.append({"id": a["id"], "name": a["name"], "source": a["src"]})
    g["planning"] = planning
    g["heritage"] = [x for x in planning if x["source"].startswith("문화재")]
    g["planning"] = [x for x in planning if not x["source"].startswith("문화재")]
    g["parts"] = [o_parts[k] for k in osm_parts_in.get(i, [])]
    g["homeParcel"] = all(blds[k]["props"]["use"] in HOMES for k in by_pnu.get(p["pnu"], [])) if p["pnu"] else False
    g["foreign_names"] = replaced.newer_names().get(g["key"], set())
    g["map_ring_iou"] = None
    if map_rings is not None and geom is not None and g["key"] in map_rings:
        ring, holes = map_rings[g["key"]]
        mine = Polygon([grid.from_local(*tile, x, z) for x, z in ring], [[grid.from_local(*tile, x, z) for x, z in h] for h in holes])
        mine = mine if mine.is_valid else make_valid(mine)
        g["map_ring_iou"] = iou(geom, mine)[0]
    return g


STRONG = {"block", "footprint", "total", "sole", "area"}


def finish_entry(g, res):
    entry = entry_module.build_entry(g, res.table, res.user.get(g["key"]))
    shape = g.get("geom") if g.get("geom") is not None else (g.get("osm_geom") if g.get("osm_geom") is not None else g.get("ngii_geom"))
    extra = {"kind": g["kind"]}
    if shape is not None:
        extra["ring"] = [[list(grid.to_local(*g["tile"], x, y)) for x, y in poly.exterior.coords] for poly in to_parts(shape)]
        extra["holes"] = [[[list(grid.to_local(*g["tile"], x, y)) for x, y in h.coords] for h in poly.interiors] for poly in to_parts(shape)]
    reg = g.get("reg")
    extra["register"] = {"serial": reg["serial"], "collected": reg["collected"], "match": g.get("reg_method"), "extra": reg["extra"], "outerLots": reg["outer_lots"],
                         "households": reg["households"], "annexes": g.get("annexes", [])} if reg else None
    p = g["props"]
    if p:
        extra["vworld"] = {k: v for k, v in {"violation": p["violation"], "buildingNo": p["buildingNo"], "lotM2": p["lotM2"], "coveragePct": p["coveragePct"],
                                             "farPct": p["farPct"], "totalM2": p["totalM2"], "footprintM2": p["footprintM2"], "basement": p["basement"],
                                             "landType": p["landType"], "ledger": p["ledger"], "sigungu": p["sigungu"], "stamp": p["stamp"], "updated": p["updated"]}.items() if v not in ("", 0, 0.0)}
    extra["heritage"] = g.get("heritage", [])
    venue = []
    for site in g.get("sites", []):
        t = site["t"]
        for key, values in (("tourism", VENUE_TOURISM), ("leisure", VENUE_LEISURE)):
            if t.get(key) in values:
                venue.append({"kind": f"{key}={t[key]}", "name": t.get("name:ko") or t.get("name"), "ref": site["id"]})
    extra["venue"] = venue
    pm, apt = g.get("permit"), g.get("apartment")
    extra["permit"] = {k: pm[k] for k in ("serial", "kind", "permit", "start", "approved", "footprint", "total", "use", "floors", "households", "structure", "roof")} if pm else None
    extra["apartment"] = ({k: apt[k] for k in ("complex", "name_gov", "name_ledger", "dongs", "households", "approved", "road")} | {"dongName": apt.get("dongName"), "dongFloors": apt.get("dongFloors")}) if apt else None
    extra["redevelopment"] = g.get("redev", [])
    extra["osmIds"] = [o["id"] for o in (g.get("osm_same"), g.get("osm_container")) if o]
    extra["otherBuilding"] = {"old": bool(g.get("otherBuildingOld")), "narrow": bool(g.get("other_building"))}
    extra["groundShops"] = [{"id": s["id"], "name": s["name"], "branch": s["branch"], "category": [s["cat1"], s["cat2"], s["cat3"]],
                             "unit": s["unit"], "at": list(grid.to_local(*g["tile"], s["x"], s["y"])),
                             "signAllowed": not (_home_parcel(g) or PERSON.search(s["name"]))} for s in g["shops"] if s["floor"] == 1][:24]
    extra["pois"] = [{"source": q["src"], "id": q["id"], "name": q["name"], "kind": q["kind"]} for q in g["pois"]]
    extra["planning"] = g["planning"]
    extra["osmParts"] = [{"id": q["id"], "height": q["t"].get("height"), "levels": q["t"].get("building:levels"), "roofShape": q["t"].get("roof:shape")} for q in g["parts"][:30]]
    evidence = [f"{q['src']}: {q['name']}" for q in g["pois"] if q["src"].split()[0] in ("문화공간", "야경명소", "표준데이터", "역사마스터")]
    for o in (g.get("osm_same"), g.get("osm_container")):
        if o and (any(k in o["t"] for k in ("tourism", "historic", "wikidata", "wikipedia")) or o["t"].get("building") in
                  ("cathedral", "temple", "mosque", "stadium", "train_station", "castle", "tower")):
            evidence.append(f"OSM {o['id']}")
    evidence += [f"OSM {q['id']}: {q['t'].get('name')}" for q in g["places"] if "tourism" in q["t"] or "historic" in q["t"]]
    extra["landmark"] = evidence[:8]
    entry["x"] = extra
    return entry


def _home_parcel(g):
    return g.get("homeParcel", False)


def orphans(tile, site_geoms, shapes, blds, n_rows, ngii_geoms, ngii_taken, o_b, osm_geoms, osm_for, osm_container, tree, shops_of, res):
    """NGII and OSM outlines that no V-World building covers: they become buildings of their own (4.3)."""
    claimed_osm = {j for j, _ in osm_for.values()}

    def covered(g):
        cover = 0.0
        for k in tree.query(g, predicate="intersects"):
            if not shapes[k].is_empty:
                cover += g.intersection(shapes[k]).area
        return cover / g.area if g.area else 1.0

    def owner(g):
        x0, y0, x1, y1 = g.bounds
        return grid.tile_of((x0 + x1) / 2, (y0 + y1) / 2) == tile

    n_found = [(j, g) for j, g in enumerate(ngii_geoms) if g is not None and j not in ngii_taken and g.area >= MIN_ORPHAN_AREA and owner(g) and covered(g) < .3]
    o_found = [(j, g) for j, g in enumerate(osm_geoms) if g is not None and j not in claimed_osm and g.area >= MIN_ORPHAN_AREA and owner(g) and covered(g) < .3]
    used, out = set(), []

    def base(key, kind, geom_):
        return {"tile": tile, "key": key, "kind": kind, "props": {}, "vref": None, "gisNo": None, "geom": None, "repaired": False, "area": geom_.area,
                "reg": None, "reg_block": None, "register_note": None, "ngii": None, "osm_same": None, "osm_container": None, "shared": False,
                "shops": [], "topShopFloor": 0, "entrances": [], "pois": [], "places": [], "planning": [], "parts": [], "map_ring_iou": None}

    for j, g in sorted(n_found, key=lambda t: (n_rows[t[0]]["a"]["UFID"], n_rows[t[0]]["row"])):
        item = n_rows[j]
        ident = item["a"]["UFID"] or f"row{item['row']}"
        rec = base("ngii/" + ident, "ngii", g)
        rec["sites"] = [sp for sp, sg in site_geoms if sg.contains(g.representative_point())]
        rec.update(ngii=item, ngii_geom=g, ngii_id=ident, ngii_iou=1.0)
        twin = next(((k, og) for k, og in o_found if k not in used and iou(g, og)[0] >= .5), None)
        if twin:
            used.add(twin[0])
            rec.update(osm_same=o_b[twin[0]], osm_geom=twin[1], osm_id=o_b[twin[0]]["id"], osm_iou=iou(g, twin[1])[0])
        out.append(rec)
    for j, g in sorted(o_found, key=lambda t: o_b[t[0]]["id"]):
        if j in used:
            continue
        rec = base(o_b[j]["id"], "osm", g)
        rec["sites"] = [sp for sp, sg in site_geoms if sg.contains(g.representative_point())]
        rec.update(osm_same=o_b[j], osm_geom=g, osm_id=o_b[j]["id"], osm_iou=1.0)
        out.append(rec)
    return out


def write_tile(root, col, row, entries, inputs):
    removed = getattr(entries, "removed", {})
    import io
    path = root / f"{grid.tile_id(col, row)}.json.gz"
    root.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(".tmp")
    payload = {"v": 1, "tile": grid.tile_id(col, row), "inputs": inputs, "sources": SOURCE_NAMES, "removed": removed, "replacedLog": getattr(entries, "dispositions", []), "demolishedLog": getattr(entries, "demolished_log", []), "sites": getattr(entries, "sites", []), "buildings": entries}
    return dump_tile(path, payload)


def dump_tile(path, payload):
    temp = path.with_suffix(".tmp")
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with temp.open("wb") as handle:
        with gzip.GzipFile(filename="", mode="wb", fileobj=handle, mtime=0, compresslevel=6) as stream:
            stream.write(raw)
    temp.replace(path)
    return path
