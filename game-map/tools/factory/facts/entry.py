"""One building's entry of the facts file (EDITOR-PLAN 1.3) from what the tile job gathered about it, by the order and the tests of 4.3."""
import math
import re

import shapely
from shapely.geometry import LineString, Point
from shapely.ops import nearest_points

from . import grid, rules, storey
from .explain import annotate
from .letters import ORDER

HOMES = ("단독주택", "공동주택")
ENTRANCE_REACH = 15.0
SHOP_USE = (("음식", "소매", "생활서비스"), "근린생활시설"), (("의료",), "의료시설"), (("학문/교육",), "교육연구시설"), (("숙박",), "숙박시설"), \
    (("스포츠", "관광/여가/오락"), "문화및집회시설")


def cand(letter, value, ref, reason=None, note=None):
    return {"l": letter, "v": value, "ref": ref, "reason": reason, "note": note}


def seen_of(items, field=None, until=None):
    """The rows of `seen`: one per candidate, in the field's fall-back order. A source looked at before the one taken that had nothing is
    [letter, null, null] (EDITOR-PLAN 20.10, 21.6). `until`: the letter taken; computed letters (F, R, H, x) count after every real source.
    The user's source (u) appears only when used."""
    out = []
    items = [c for c in items if not blank(c["v"])]
    letters = ORDER[field] if field else "".join(dict.fromkeys(c["l"] for c in items))
    stop = len(letters) if until is None or until not in letters else letters.index(until)
    if until in ("F", "R", "H", "x"):
        stop = len(letters)
    for index, letter in enumerate(letters):
        mine = [c for c in items if c["l"] == letter]
        if not mine:
            if letter not in "uFRHxg" and index <= stop:
                out.append([letter, None, None])
            continue
        for c in mine:
            row = [c["l"], c["v"], c["ref"]]
            if c["reason"]:
                row.append(c["reason"])
            out.append(row)
    return out


def blank(value):
    return value is None or value == "" or value == []


def ordered(field, items):
    order = ORDER[field]
    return sorted((c for c in items if not blank(c["v"])), key=lambda c: order.index(c["l"]) if c["l"] in order else 99)


def down_of(field, letter):
    order = ORDER[field].replace("u", "")
    return order.index(letter) if letter in order else len(order)


def choose(field, items, reason_fn):
    """First candidate in the field's order that passes. Returns (candidate or None, seen rows, down)."""
    chosen = None
    rows = ordered(field, items)
    for c in rows:
        c["reason"] = c["reason"] or reason_fn(c)
        if c["reason"] is None and chosen is None:
            chosen = c
    return chosen, seen_of(rows, field, chosen["l"] if chosen else None), (down_of(field, chosen["l"]) if chosen else None)


def settle_squashed(g, h, f, hs, fs, use):
    """A pair of two floors or more with less than 2 m a floor cannot stand, so one of its two numbers is wrong. Returns (height, floors) with the
    wrong one replaced by the next source that fits, or None for it when no source does (build_entry then computes it from the other).
    An annex that carries the main building's floors loses the floors. A building whose floors another source confirms loses the height."""
    count, area = f["v"], g["area"] or 0
    fits = lambda height, floors: rules.height_reason(height["v"], floors["v"], use) is None
    near = lambda a, b: abs(a - b) <= (max(1, .15 * b) if b >= 5 else 0)  # on a low building one floor is the whole question
    others = [c for c in fs if c is not f and c["l"] in "rno"]
    digital = next((c for c in others if c["l"] == "n"), None)

    def floors_wrong():
        for c in fs:
            if c is not f and not near(c["v"], count) and fits(h, c):
                break
        else:
            c = None
        f["reason"] = "squashed"
        return h, c

    if f["l"] == "s":  # the shops of the whole lot give the highest floor of its largest building
        return floors_wrong()
    same = [x for x in g.get("neighbours", []) if x["floors"] == count and x["height"] and x["area"] and rules.height_reason(x["height"], count, use) is None]
    if not digital and any(x["rel"] != "touch" and x["floors"] == count and x["area"] >= 2 * area for x in g.get("neighbours", [])):
        return floors_wrong()
    backed = [c for c in fs if c is not f and c["l"] in "rnoal" and near(c["v"], count)]
    if not backed and any(x["rel"] == "parcel" and x["area"] >= 2 * area and x["floors"] and x["floors"] < count for x in g.get("neighbours", [])):
        return floors_wrong()
    name = (g["props"] or {}).get("name")
    if g["reg"] is None and name and any(x["rel"] == "touch" and x.get("name") == name for x in same):
        return floors_wrong()
    other = [c for c in others if not near(c["v"], count)]
    # one source with both numbers, which fit each other: the register alone is enough, OSM needs the digital map's floors beside it
    pair = next(((x, c) for c in others if c["v"] != count and (c["l"] == "r" or c in other) for x in hs if x["l"] == c["l"] and c["l"] != "n" and fits(x, c)), None)
    if pair and (pair[1]["l"] == "r" or sum(near(c["v"], pair[1]["v"]) for c in other) > 1):
        f["reason"] = h["reason"] = "squashed"
        return pair
    # the register repeats V-World's row, so only OSM, the apartment list and the solar grading speak for the floors against the digital map
    if digital in other and digital["v"] >= g["topShopFloor"] and fits(h, digital) and not any(c["l"] in "oal" for c in backed):
        f["reason"] = "squashed"
        return h, digital
    h["reason"] = "squashed"
    twins = {c["ref"] for c in fs if c["l"] == "N" and c["v"] == count}
    return next((c for c in hs if c is not h and c["reason"] is None and fits(c, f) and (c["l"] != "N" or c["ref"] in twins)), None), f


def joint_height_floors(g, heights, floors, use):
    """EDITOR-PLAN 21.3: a V-World value that is not 0 is taken whatever the register, the shops or the floor/height ratio say; those only set
    `differs`. The one exception is a pair no building can have (rules.squashed, settle_squashed). The other sources fill what V-World lacks, and only a height and floor count that agree with each other are paired."""
    top = g["topShopFloor"]
    for c in floors:
        c["reason"] = c["reason"] or rules.floors_reason(c["v"], 0)  # a shop on a higher floor is only recorded (differs); it rejects no source
    for c in heights:
        c["reason"] = c["reason"] or rules.height_reason(c["v"], None, use)
    hs = [c for c in ordered("height", heights) if c["reason"] is None]
    fs = [c for c in ordered("floors", floors) if c["reason"] is None]
    vh = next((c for c in hs if c["l"] == "v"), None)
    vf = next((c for c in fs if c["l"] == "v"), None)
    incoherent = False
    if vh and vf:
        h, f = vh, vf
        incoherent = rules.height_reason(vh["v"], vf["v"], use) is not None
    elif vf:
        f = vf
        h = next((c for c in hs if c["l"] != "v" and rules.height_reason(c["v"], f["v"], use) is None), None)
    elif vh:
        h = vh
        f = next((c for c in fs if c["l"] != "v" and rules.height_reason(h["v"], c["v"], use) is None), None)
    else:
        pair = None
        for hh in hs:
            same = next((ff for ff in fs if ff["l"] == hh["l"]), None)
            if same and rules.height_reason(hh["v"], same["v"], use) is None:
                pair = (hh, same)
                break
        if pair is None:
            for hh in hs:
                fit = next((ff for ff in fs if rules.height_reason(hh["v"], ff["v"], use) is None), None)
                if fit:
                    pair = (hh, fit)
                    break
        if pair is None and (hs or fs):
            hh = hs[0] if hs else None
            ff = next((x for x in fs if hh and x["l"] == hh["l"]), fs[0] if fs else None)
            pair, incoherent = (hh, ff), bool(hh and ff)
        h, f = pair or (None, None)
    if h and f and rules.squashed(h["v"], f["v"]):
        h, f = settle_squashed(g, h, f, hs, fs, use)
        incoherent = True
    for c in hs:
        if c is not h and c["l"] != "v" and c["reason"] is None and f is not None and rules.height_reason(c["v"], f["v"], use):
            c["reason"] = "floors_mismatch"
    for c in fs:
        if c is not f and c["l"] != "v" and c["reason"] is None and h is not None and rules.height_reason(h["v"], c["v"], use):
            c["reason"] = "height_mismatch"
    return h, f, incoherent


def shape_ring_cm(parts, center):
    cx, cy = center
    return [[round((x - cx) * 100), round((y - cy) * 100)] for x, y in parts[0].exterior.coords]


def build_entry(g, table, user=None):
    """g: what the tile job gathered. Returns the entry dict."""
    p = g["props"]
    reg = g["reg"]
    geom = g["geom"]
    area = g["area"]
    notes, empty = [], []
    use_text = p.get("use") or (reg["use"] if reg else "")
    approved_text = p.get("approved") or (reg["approved"] if reg else "")
    user = user or {}

    # --- outline
    out_c = []
    if geom is not None:
        reason = "self_intersect" if g["repaired"] else rules.area_reason(area)
        out_c.append(cand("v", round(area, 2), g["vref"], reason))
    for letter, key, ref in (("o", "osm_geom", "osm_id"), ("n", "ngii_geom", "ngii_id")):
        poly = g.get(key)
        if poly is not None:
            out_c.append(cand(letter, round(poly.area, 2), g[ref], rules.area_reason(poly.area)))
    use_outline, seen_outline, _ = choose("outline", out_c, lambda c: None)
    outline_state = "끝남"
    if use_outline is None and geom is not None and not geom.is_empty:
        # every source's outline failed a test (under 4 m2, crossing itself): the V-World polygon is kept as it is and the item stays open
        use_outline = out_c[0]
        outline_state = "찾는 중"
    used_geom = {"v": geom, "o": g.get("osm_geom"), "n": g.get("ngii_geom")}.get(use_outline["l"]) if use_outline else None
    iou = {k: round(v, 3) for k, v in (("n", g.get("ngii_iou")), ("o", g.get("osm_iou"))) if v is not None}
    outline = {"use": use_outline["l"] if use_outline else None, "ring": None, "iou": iou, "shared": bool(g.get("shared"))}
    if outline_state == "찾는 중":
        outline["openReason"] = use_outline["reason"]
    if use_outline is None:
        empty.append("outline")
    outline["seen"] = seen_outline
    eff = used_geom if used_geom is not None else geom
    point = eff.representative_point() if eff is not None and not eff.is_empty else None
    center = [round(point.x, 1), round(point.y, 1)] if point else None
    if g.get("map_ring_iou") is not None and g["map_ring_iou"] < .98 and used_geom is not None and center:
        outline["ring"] = shape_ring_cm(shapely.get_parts(used_geom), center)

    # --- candidates per fact
    fl, ht, us, st, ap, nm, ad = [], [], [], [], [], [], []
    shops_top = g["topShopFloor"]
    if p:
        fl.append(cand("v", p["floors"], g["vref"]))
        ht.append(cand("v", p["heightM"], g["vref"]))
        newer = "replaced_by_newer_register" if g.get("replaced_reuse") else None
        us.append(cand("v", p["use"], g["vref"], newer))
        st.append(cand("v", p["structure"], g["vref"], newer))
        ap.append(cand("v", p["approved"], g["vref"], newer, note=p["stamp"]))
        nm.append(cand("v", p["name"], g["vref"], "replaced_by_newer_register" if g.get("replaced_reuse") else None))
    if reg:
        block = g["reg_block"]
        fl.append(cand("r", reg["floors"], reg["serial"]))
        ht.append(cand("r", reg["height"], reg["serial"], block))
        us.append(cand("r", reg["use"], reg["serial"], note=reg["use_note"]))
        st.append(cand("r", reg["structure"], reg["serial"], note=reg["structure_note"]))
        ap.append(cand("r", reg["approved"], reg["serial"], note=reg["collected"]))
        ap.append(cand("r", reg["permit"], reg["serial"] + "#permit", note=reg["collected"]))
        nm.append(cand("b", reg["name"], reg["serial"]))
    for row in g.get("reg_rows_unassigned", []):
        why = g.get("reg_method") or "register_row_not_identified"
        fl.append(cand("r", row["floors"], row["serial"], why))
        ht.append(cand("r", row["height"], row["serial"], why))
        us.append(cand("r", row["use"], row["serial"], why))
        st.append(cand("r", row["structure"], row["serial"], why))
        ap.append(cand("r", row["approved"], row["serial"], why))
    n = g.get("ngii")
    if n:
        iou_n = g["ngii_iou"]
        why = None if iou_n >= rules.NGII_ADOPT else f"overlap_below_{rules.NGII_ADOPT}"
        fl.append(cand("n", n["a"]["NMLY"], n["a"]["UFID"], why))
        nm.append(cand("n", n["a"]["ANNO"] or n["a"]["NAME"], n["a"]["UFID"]))
    o = g.get("osm_same")
    if o:
        t = o["t"]
        from .candidates import number
        ht.append(cand("o", number(t.get("height")), o["id"]))
        fl.append(cand("o", number(t.get("building:levels")), o["id"]))
        us.append(cand("o", rules.OSM_USE.get(t.get("building", "")) or rules.OSM_AMENITY_USE.get(t.get("amenity", "")), o["id"]))
        st.append(cand("o", rules.OSM_MATERIAL_WORDS.get(t.get("building:material", "")), o["id"]))
        year = re.search(r"(1[3-9]\d\d|20[0-2]\d)", t.get("start_date", ""))
        ap.append(cand("o", year.group(1) if year else None, o["id"]))
        nm.append(cand("o", t.get("name:ko") or t.get("name"), o["id"]))
    oc = g.get("osm_container")
    if oc:
        nm.append(cand("o", oc["t"].get("name:ko") or oc["t"].get("name"), oc["id"], note="container"))
    for poi in g["pois"]:
        nm.append(cand("f", poi["name"], f"{poi['src']}/{poi['id']}", note=poi["kind"]))
    for place in g["places"]:
        nm.append(cand("o", place["t"].get("name"), place["id"], note="place"))
        u = rules.OSM_AMENITY_USE.get(place["t"].get("amenity", ""))
        if u:
            us.append(cand("o", u, place["id"]))
    from .candidates import PLANNING_USE
    for a in g["planning"]:
        for pattern, label in PLANNING_USE:
            if re.search(pattern, a["name"]):
                us.append(cand("f", label, a["id"], note=a["name"]))
                break
    for s in g["shops"]:
        for words, label in SHOP_USE:
            if s["cat1"] in words:
                us.append(cand("s", label, "15083033"))
                break
        break
    names = {}
    for s in g["shops"]:
        if s["building_name"]:
            names[s["building_name"]] = names.get(s["building_name"], 0) + 1
    if names:
        best, count = max(names.items(), key=lambda kv: kv[1])
        if count * 2 > len(g["shops"]):
            nm.append(cand("s", best, "15083033", note=f"{count}/{len(g['shops'])}"))
        else:
            nm.append(cand("s", best, "15083033", "not_majority", note=f"{count}/{len(g['shops'])}"))
    if user.get("floors"):
        fl.append(cand("u", user["floors"], "user"))
    if user.get("height"):
        ht.append(cand("u", user["height"], "user"))
    if user.get("name"):
        nm.append(cand("u", user["name"], "user"))

    # --- step 7: the permits, the apartment lists, the solar grading and the closed ledgers' names
    pm = g.get("permit")
    if pm:
        ref = f"OA-22404/{pm['serial']}"
        if pm["floors"]:
            fl.append(cand("m", pm["floors"], ref + "#층별개요", note=f"{pm['kind']} 사용승인 {pm['approved'] or '-'}"))
        if pm["approved"]:
            ap.append(cand("m", pm["approved"], ref + "#사용승인일자", note=pm["kind"]))
        us.append(cand("m", pm["use"], ref + "#주용도", note=pm["kind"]))
        nm.append(cand("m", pm["name"], ref + "#건물명"))
    apt = g.get("apartment")
    if apt:
        ref = f"15106861/{apt['complex']}"
        nm.append(cand("a", apt["name_ledger"] or apt["name_gov"], ref, note=f"{apt['dongs']}동 {apt['households']}세대"))
        if apt.get("dongFloors"):
            fl.append(cand("a", apt["dongFloors"], ref + "/15106866", note=f"동 {apt.get('dongName')}"))
    sol = g.get("solar")
    if sol and sol["floors"]:
        fl.append(cand("l", sol["floors"], "OA-15944", note=f"{sol.get('name') or ''} 높이 {sol['height']}m(쓰지 않음)".strip()))
    for cn in g.get("closedNames", [])[:1]:
        nm.append(cand("c", cn, "OA-22430", note="폐쇄말소된 대장의 건물명"))

    # --- step 7 and 8 for floors and height: the highest floor a shop is on, and the same parcel or complex's building of the same size
    if shops_top:
        fl.append(cand("s", shops_top, "15083033#층정보", note="상가의 가장 높은 층"))
    nb = g.get("neighbours", [])
    twin = next((x for x in nb if x["rel"] in ("parcel", "complex") and x["floors"] and x["area"] and 0.8 <= (area or 0) / x["area"] <= 1.25
                 and (not use_text or not x["use"] or x["use"] == use_text)), None)
    if twin:
        fl.append(cand("N", twin["floors"], twin["key"] + "@" + twin["tile"], note="same size, " + twin["rel"]))
        if twin["height"]:
            ht.append(cand("N", twin["height"], twin["key"] + "@" + twin["tile"], note="same size, " + twin["rel"]))

    # --- floors and height
    h, f, incoherent = joint_height_floors(g, ht, fl, use_text)
    under = g.get("ngiiUnder")
    if h is None and f is None and under and (under["floors"] or 0) > 0:
        # nothing gave a height or a floor count: the floors of the digital map's outline this building stands under
        f = cand("n", under["floors"], under["id"], note=f"수치지도 윤곽이 이 건물의 {under['cover'] * 100:.0f}%를 덮음")
        fl[:] = [c for c in fl if c["l"] != "n"] + [f]
        notes.append(f"층수·높이 자료 없음: 이 건물의 {under['cover'] * 100:.0f}%를 덮는 수치지도 윤곽의 {under['floors']}층을 씀")
    facts = {}
    floors = {"use": None, "from": None, "seen": [], "differs": False, "down": None}
    height = {"use": None, "from": None, "seen": [], "differs": False, "down": None}
    if f:
        floors.update(use=int(f["v"]), **{"from": f["l"]}, down=down_of("floors", f["l"]))
    if h:
        height.update(use=h["v"] if h["l"] == "v" else round(h["v"], 2), **{"from": h["l"]}, down=down_of("height", h["l"]))
    per, per_key = storey.floor_height(table, use_text, approved_text, floors["use"])
    if h is None and f is not None and f["l"] == "v" and reg and reg["height"] > 0 and reg["floors"] > 0 and reg["floors"] != floors["use"]:
        value = round(reg["height"] / reg["floors"] * floors["use"], 2)
        if rules.height_reason(value, floors["use"], use_text) is None:
            ht.append(cand("R", value, f"{reg['serial']}: 대장 높이 {reg['height']} ÷ 대장 {reg['floors']}층 × 브이월드 {floors['use']}층"))
            height.update(use=value, **{"from": "R"}, down=down_of("height", "R"))
            notes.append(f"브이월드 높이 없음, 대장 층수({reg['floors']})가 브이월드({floors['use']})와 달라 대장 높이를 비율로 환산: {value}")
            h = {"l": "R", "v": value, "ref": ""}
    neighbours = [x for x in g.get("siblings", []) if f is not None and x["floors"] == floors["use"]]
    if h is None and f is not None and neighbours:
        values = sorted(x["height"] for x in neighbours)
        value = values[len(values) // 2]
        if rules.height_reason(value, floors["use"], use_text) is None:
            ht.append(cand("N", value, ",".join(x["key"] + "@" + x["tile"] for x in neighbours[:3])))
            height.update(use=round(value, 2), **{"from": "N"}, down=down_of("height", "N"))
            notes.append(f"높이 없음: 같은 필지·단지의 같은 층수({floors['use']}층) 이웃 동 {len(neighbours)}채의 높이 {value}")
            h = {"l": "N", "v": value, "ref": ""}
    if h is None and f is not None:
        value = round(floors["use"] * per + .6, 2)
        height.update(use=value, **{"from": "F"}, down=down_of("height", "F"))
        ht.append(cand("F", value, f"{floors['use']}x{per}+0.6"))
        notes.append(f"높이 없음: 층수 {floors['use']} × 층높이 {per} + 0.6 ({per_key})")
    elif f is None and h is not None and height["from"] != "N":
        value = max(1, round(h["v"] / per))
        floors.update(use=value, **{"from": "H"}, down=down_of("floors", "H"))
        fl.append(cand("H", value, f"{height['use']}/{per}"))
        notes.append(f"층수 없음: 높이 {height['use']} ÷ 층높이 {per} ({per_key})")
    elif h is None and f is None:
        value = 3.8 if area < 120 else 5.2
        floors.update(use=1, **{"from": "x"}, down=down_of("floors", "x"))
        height.update(use=value, **{"from": "x"}, down=down_of("height", "x"))
        fl.append(cand("x", 1, f"area{round(area)}"))
        ht.append(cand("x", value, f"area{round(area)}"))
        empty += ["floors", "height"]
        notes.append("층수·높이 자료 없음: 바닥 면적 기준 1층")
    if incoherent:
        notes.append("높이와 층수가 맞는 짝이 없음(브이월드 값을 그대로 씀)")
    floors["seen"] = seen_of(ordered("floors", fl), "floors", floors["from"])
    height["seen"] = seen_of(ordered("height", ht), "height", height["from"])
    if f:
        floors["differs"] = any(c["reason"] is None and c is not f and abs(c["v"] - f["v"]) >= 1 for c in fl if not blank(c["v"])) or \
            any(c["l"] == "n" and c["reason"] and c["reason"].startswith(("overlap_below", "shared")) and abs(c["v"] - f["v"]) >= 1 for c in fl)
    if floors["use"] and shops_top > floors["use"]:
        floors["differs"] = True
        notes.append(f"상가 최고층 {shops_top}층이 채택한 층수 {floors['use']}보다 높음(차이만 기록)")
    if incoherent:
        floors["differs"] = height["differs"] = True
    if h:
        height["differs"] = height["differs"] or any(c["reason"] is None and c is not h and abs(c["v"] - h["v"]) >= .5 for c in ht if not blank(c["v"]))

    # --- other facts
    def pick(field, items, fn):
        chosen, seen, down = choose(field, items, fn)
        return chosen, seen, down

    for field, bucket, key in (("use", us, "use"), ("structure", st, "structure"), ("approved", ap, "approved")):
        for x in nb:
            if x[key]:
                bucket.append(cand("N", x[key], x["key"] + "@" + x["tile"], note=x["rel"]))
                break
    u_c, u_seen, _ = pick("use", us, lambda c: rules.use_reason(c["v"]))
    s_c, s_seen, _ = pick("structure", st, lambda c: rules.text_reason(c["v"]))
    def year_fn(c):
        lim = rules.parse_date(c["note"] or "") or rules.TODAY
        return rules.year_reason(c["v"], lim)
    a_c, a_seen, _ = pick("approved", ap, year_fn)
    home = (u_c["v"] if u_c else use_text) in HOMES
    from .person import PERSON
    tall = (height["use"] or 0) >= rules.TALL_BUILDING_M or is_landmark(g)

    foreign = g.get("foreign_names") or set()

    def name_fn(c):
        if c["l"] == "u":
            return None
        if c["l"] == "a":
            return rules.name_reason(c["v"], "")  # a complex's name is on its signs: the home-use and person rules do not apply
        if c["v"] and str(c["v"]).replace(" ", "").lower() in foreign:
            return "name_of_newer_building"
        base = rules.name_reason(c["v"], (p.get("address", "") + " " + p.get("lot", "")) if p else "")
        if base:
            return base
        if home and not tall:
            return "home_use"
        if PERSON.search(c["v"].strip()):
            return "person_name_possible"
        return None

    n_c, n_seen, _ = pick("name", nm, name_fn)
    if n_c is None and tall:
        # a tower or a listed building takes the name of its complex: 총괄표제부, the OSM site or complex outline, the shops' building name
        extra = [cand("b", c, g["reg"]["serial"] if g.get("reg") else "parcel", note="complex") for c in ([g["reg"]["complex"]] if g.get("reg") and g["reg"]["complex"] else []) + g.get("complexNames", [])]
        extra += [cand("o", site["t"].get("name:ko") or site["t"].get("name"), site["id"], note="site") for site in g.get("sites", [])]
        if names:
            best, count = max(names.items(), key=lambda kv: kv[1])
            extra.append(cand("s", best, "15083033", note=f"{count}/{len(g['shops'])} plurality"))
        for c in extra:
            c["reason"] = name_fn(c)
        n_seen = n_seen + seen_of(extra)
        n_c = next((c for c in extra if c["reason"] is None and not blank(c["v"])), None)

    # roof
    rf = []
    if o:
        t = o["t"]
        rf.append(cand("o", rules.OSM_ROOF.get(t.get("roof:shape", "")), o["id"], note=rules.OSM_MATERIAL.get(t.get("roof:material", ""))))
    if reg:
        shape = rules.roof_shape_from_register(reg["roof"], reg["roof_note"])
        tiled = "기와" in f"{reg['roof']} {reg['roof_note']}"
        reason = "tile_roof_on_large_building" if tiled and ((floors["use"] or 0) >= 4 or area > 600) else None
        rf.append(cand("r", shape, reg["serial"], reason, note=f"{reg['roof']} / {reg['roof_note']}".strip(" /")))
    for x in nb:
        if x["roof"]:
            rf.append(cand("N", x["roof"], x["key"] + "@" + x["tile"], note=x["rel"]))
            break
    year = int(a_c["v"][:4]) if a_c and str(a_c["v"])[:4].isdigit() else 0
    structure_text = (s_c["v"] if s_c else "") or ""
    if use_text in HOMES and (floors["use"] or 9) <= 2 and area < 170 and ("목" in structure_text or 0 < year < 1984):
        rf.append(cand("k", "gabled", "old-house-rule"))
    r_c, r_seen, r_down = pick("roof", rf, lambda c: rules.text_reason(c["v"]))
    material = None
    for c in ordered("roof", rf):
        mat = rules.OSM_MATERIAL.get(c["note"] or "", None) if c["l"] == "o" else (rules.roof_material_from_register(reg["roof"], reg["roof_note"]) if c["l"] == "r" and reg else None)
        if mat and c["reason"] is None or (mat and r_c is None):
            material = mat
            break
    if material is None and reg:
        material = rules.roof_material_from_register(reg["roof"], reg["roof_note"])
    if material is None and o:
        material = rules.OSM_MATERIAL.get(o["t"].get("roof:material", ""))

    # address
    ad_rows = []
    road = None
    if reg and reg["road"]:
        num = reg["road_main"] + (f"-{reg['road_sub']}" if reg["road_sub"] and reg["road_sub"] != "0" else "")
        road = f"{reg['road']} {num}"
        ad_rows.append(["r", road, reg["serial"]])
    elif g["shops"] and g["shops"][0]["road_address"]:
        road = g["shops"][0]["road_address"]
        ad_rows.append(["s", road, "15083033"])
    elif o and o["t"].get("addr:street") and o["t"].get("addr:housenumber"):
        road = f"{o['t']['addr:street']} {o['t']['addr:housenumber']}"
        ad_rows.append(["o", road, o["id"]])
    lot = None
    if reg and reg["lot_address"]:
        lot, ad_from = reg["lot_address"], "r"
    elif p and p.get("address"):
        lot = (p["address"] + (" 산" if p["landType"] == "2" else " ") + p["lot"]).replace("  ", " ")
        ad_from = "v"
    else:
        ad_from = ad_rows[0][0] if ad_rows else None
    address = {"use": lot or road, "road": road, "from": ad_from if lot else (ad_rows[0][0] if ad_rows else None)}

    # entrance
    entrance, ent_seen = choose_entrance(g, eff)
    for r in g.get("entrance_rejects", []):
        x, y = r["xy"]
        ent_seen.append(["o" if r["source"] == "osm" else "e", list(grid.to_local(*g["tile"], x, y)), r["ref"], "entrance_of_another_building: " + r["rejected"]])
    have = {r[0] for r in ent_seen}
    ent_seen = sorted(ent_seen + [[l, None, None] for l in "eo" if l not in have], key=lambda r: ORDER["entrance"].index(r[0]))

    # shops
    ground = [s for s in g["shops"] if s["floor"] == 1]
    shops = {"first": len(ground), "top": shops_top or None, "kinds": sorted({s["cat1"] for s in g["shops"]})} if g["shops"] else None

    colours = {"wall": None, "wallMaterial": None, "roof": None}
    if o:
        colours = {"wall": o["t"].get("building:colour"), "wallMaterial": o["t"].get("building:material"), "roof": o["t"].get("roof:colour")}

    ctx = {"area": area, "height": height["use"], "floors": floors["use"], "use": use_text, "siblings": max(0, len(g.get("siblings", [])) if False else g.get("parcelBuildings", 1) - 1),
           "foot": (reg["footprint"] if reg and reg["footprint"] else (p.get("footprintM2") or None)) if p else None, "top": shops_top, "method": g.get("reg_method"),
           "reg_floors": reg["floors"] if reg else None, "vworld_floors": p.get("floors") if p else None, "ngii_iou": g.get("ngii_iou", 0)}
    pairs = (("floors", floors["seen"], f), ("height", height["seen"], h), ("outline", seen_outline, use_outline), ("roof", r_seen, r_c), ("use", u_seen, u_c),
             ("structure", s_seen, s_c), ("approved", a_seen, a_c), ("name", n_seen, n_c))
    for fieldname, rows, chosen in pairs:
        taken_row = None
        if chosen is not None:
            taken_row = next((r for r in rows if r[0] == chosen["l"] and r[1] == chosen["v"] and len(r) == 3), None) or [chosen["l"], chosen["v"], chosen["ref"]]
        if fieldname in ("floors", "height") and taken_row is None:
            computed = floors if fieldname == "floors" else height
            taken_row = [computed["from"], computed["use"], ""] if computed["use"] is not None else None
        annotate(fieldname, rows, taken_row, ctx)
    annotate("entrance", ent_seen, next((r for r in ent_seen if len(r) == 3 and r[1] is not None), None), ctx)
    entry = {
        "id": {"pnu": p.get("pnu") if p else None, "gisNo": (g.get("gisNo") or None), "center": center, "areaM2": round(area if area else (eff.area if eff is not None else 0)), "dong": (reg["block"] or None) if reg else None},
        "outline": outline, "floors": floors, "height": height,
        "roof": {"use": r_c["v"] if r_c else None, "material": material, "from": r_c["l"] if r_c else None, "seen": r_seen, "down": r_down},
        "use": {"use": u_c["v"] if u_c else None, "from": u_c["l"] if u_c else None, "seen": u_seen},
        "structure": {"use": s_c["v"] if s_c else None, "text": (reg["structure_note"] if reg and reg["structure_note"] else None), "from": s_c["l"] if s_c else None, "seen": s_seen},
        "approved": {"use": a_c["v"] if a_c else None, "from": a_c["l"] if a_c else None, "seen": a_seen},
        "name": {"use": n_c["v"] if n_c else None, "from": n_c["l"] if n_c else None, "seen": n_seen},
        "address": address,
        "entrance": {"use": entrance, "from": entrance["from"] if entrance else None, "seen": ent_seen,
                     **({"rawDistM": entrance["rawDistM"], "rawPoint": entrance["rawPoint"]} if entrance and "rawDistM" in entrance else {})},
        "lift": (reg["elevators"] + reg["extra"].get("emergency_lifts", 0)) if reg else None, "shops": shops, "colours": colours,
    }
    if entry["entrance"]["use"]:
        entry["entrance"]["use"].pop("from", None)
    for field in ("use", "structure", "approved", "name", "roof"):
        if entry[field]["use"] is None:
            empty.append(field if field != "approved" else "approved")
    if entry["address"]["use"] is None:
        empty.append("address")
    if entry["entrance"]["use"] is None:
        empty.append("entrance")
    if reg and rules.register_dates_reversed(reg["permit"], reg["start"], reg["approved"]):
        notes.append(f"대장 날짜가 뒤집힘: 허가 {reg['permit']} 착공 {reg['start']} 사용승인 {reg['approved']}")
    if g.get("register_note"):
        notes.append(g["register_note"])
    entry["empty"], entry["notes"] = sorted(set(empty)), notes
    mark_states(entry, home or use_text in HOMES, eff, g)
    return entry


STEP = {"u": "①", "v": "②", "r": "③", "b": "④", "n": "⑤", "o": "⑥", "e": "⑦", "s": "⑦", "f": "⑦", "N": "⑧", "m": "⑦", "a": "⑦", "l": "⑦", "c": "⑦", "g": None, "w": None, "R": None}
REAL = set("uvrbnoesfmalcN")


def mark_states(entry, home, geom, g):
    """EDITOR-PLAN 21.2: a value that is a calculation (F, H, x) or a guess (w, the longest wall) is kept so the map is not empty, and the item
    stays `찾는 중` with a work item for the photo and street-view steps (9, 10): the key, the items, the place and the direction to look."""
    finding = []
    for field in ("floors", "height", "roof", "use", "structure", "approved", "name"):
        item = entry[field]
        item["step"] = STEP.get(item["from"])
        if item["from"] in REAL:
            item["state"] = "끝남"
        elif field == "name" and home:
            item["state"] = "끝남"
            item["stateNote"] = "주택의 이름은 간판에 쓰지 않는 규칙"
        else:
            item["state"] = "찾는 중"
            finding.append(field)
    for field, ok in (("outline", entry["outline"]["use"] is not None and "openReason" not in entry["outline"]), ("address", entry["address"]["use"] is not None)):
        entry[field]["state"] = "끝남" if ok else "찾는 중"
        if not ok:
            finding.append(field)
    ent = entry["entrance"]
    ent["state"] = "끝남" if ent["from"] in ("e", "o") else "찾는 중"
    ent["step"] = STEP.get(ent["from"])
    if ent["state"] != "끝남":
        finding.append("entrance")
    # the first-floor business is a fact of the shops file; a commercial building without one is looked for
    if not entry["shops"] and any(w in (entry["use"]["use"] or "") for w in ("근린생활", "판매", "숙박", "업무", "위락")) and g.get("kind") == "gis_buildings":
        entry["groundFloor"] = {"state": "찾는 중"}
        finding.append("groundFloor")
    if finding:
        entry["find"] = {"items": finding, "look": look(geom, g["tile"])}


def look(geom, tile):
    """Where to stand and which way to look: the outward direction of the longest wall (degrees clockwise from north)."""
    if geom is None or geom.is_empty:
        return None
    import math
    best = None
    count = 0
    for part in shapely.get_parts(geom):
        if part.geom_type != "Polygon":
            continue
        coords = list(part.exterior.coords)
        for (a, b) in zip(coords, coords[1:]):
            length = math.dist(a, b)
            if best is None or length > best[0]:
                best = (length, count, a, b, part)
            count += 1
    if best is None:
        return None
    length, index, a, b, part = best
    mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    dx, dy = b[0] - a[0], b[1] - a[1]
    for nx, ny in ((dy, -dx), (-dy, dx)):
        norm = math.hypot(nx, ny) or 1
        nx, ny = nx / norm, ny / norm
        if not part.contains(Point(mx + nx, my + ny)):
            break
    x, z = grid.to_local(*tile, mx + 20 * nx, my + 20 * ny)
    return {"wall": index, "bearingDeg": round((math.degrees(math.atan2(-nx, -ny)) + 360) % 360), "standAt": [x, z], "wallLengthM": round(length, 1)}


def is_landmark(g):
    if g.get("pois"):
        return True
    for o in (g.get("osm_same"), g.get("osm_container")):
        if o and (any(k in o["t"] for k in ("tourism", "historic", "wikidata", "wikipedia")) or o["t"].get("building") in
                  ("cathedral", "temple", "mosque", "stadium", "train_station", "castle", "tower")):
            return True
    return any("tourism" in q["t"] or "historic" in q["t"] for q in g.get("places", []))


def choose_entrance(g, geom):
    """OA-21699 main → sub → OSM → OA-21700 (car) → the longest wall (4.3). A point farther than 15 m from every wall is refused."""
    rows, chosen = [], None
    if geom is None or geom.is_empty:
        return None, rows
    walls = []
    for part in shapely.get_parts(geom):
        if part.geom_type == "Polygon":
            coords = list(part.exterior.coords)
            walls += [(LineString([a, b]), len(walls) + i) for i, (a, b) in enumerate(zip(coords, coords[1:]))]

    def locate(x, y):
        point = Point(x, y)
        best = min(walls, key=lambda w: w[0].distance(point))
        return best[1], best[0].distance(point)

    def rank(e):
        if e["source"] == "entrance" and not e.get("car"):
            return 0 if e["attrs"].get("entrcSe") == "MED_CA" else 1
        if e["source"] == "osm":
            return 2
        return 3
    for e in sorted(g["entrances"], key=lambda e: (rank(e), e["distM"])):
        x, y = e["xy"]
        wall, dist = locate(x, y)
        letter = "o" if e["source"] == "osm" else "e"
        row = [letter, list(grid.to_local(*g["tile"], x, y)), e["ref"]]
        if dist > ENTRANCE_REACH:
            row.append("over_15m_from_wall")
            rows.append(row)
            continue
        rows.append(row)
        if chosen is None:
            a = e["attrs"]
            # the door is on a wall: a point that lies off the outline (a gate in the yard, a point on the street) is moved to the nearest point of its wall
            on_wall = nearest_points(walls[wall][0], Point(x, y))[0] if dist > .05 else Point(x, y)
            chosen = {"point": list(grid.to_local(*g["tile"], on_wall.x, on_wall.y)), "wall": wall, "form": a.get("entrcStle"), "level": a.get("entrcHeigh"),
                      "role": a.get("entrcSe") or a.get("main_entra") or a.get("entrance"), "from": letter}
            if dist > .05:
                chosen["rawPoint"] = list(grid.to_local(*g["tile"], x, y))
                chosen["rawDistM"] = round(dist, 2)
    if chosen is None and walls:
        w, index = max(walls, key=lambda w: w[0].length)
        mid = w.interpolate(.5, normalized=True)
        rows.append(["w", list(grid.to_local(*g["tile"], mid.x, mid.y)), f"wall{index}"])
        chosen = {"point": list(grid.to_local(*g["tile"], mid.x, mid.y)), "wall": index, "form": None, "level": None, "role": None, "from": "w"}
    return chosen, rows
