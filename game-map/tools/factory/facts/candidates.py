"""Each source's values for one building, as candidates per fact."""
import re

from . import rules
from .resolve import candidate

STRONG = {"block", "footprint", "total", "sole", "area"}  # how a register row was tied to the building: the building is identified


def add(out, field, item):
    out.setdefault(field, []).append(item)


def number(text):
    match = re.search(r"-?\d+(?:\.\d+)?", str(text or "").replace(",", ""))
    return float(match.group()) if match else None


def from_vworld(p, ref):
    out = {}
    base = f"{ref}#"
    add(out, "height_m", candidate("vworld", p["heightM"], base + "A16"))
    add(out, "floors", candidate("vworld", p["floors"], base + "A26"))
    add(out, "basement_floors", candidate("vworld", p["basement"], base + "A27"))
    add(out, "use", candidate("vworld", p["use"], base + "A9"))
    add(out, "structure", candidate("vworld", p["structure"], base + "A11"))
    add(out, "year", candidate("vworld", p["approved"], base + "A13"))
    add(out, "name", candidate("vworld", p["name"], base + "A24"))
    lot = p["address"] + (" 산" if p["landType"] == "2" else " ") + p["lot"] if p["address"] else ""
    add(out, "address_lot", candidate("vworld", lot.replace("  ", " ").strip(), base + "A4,A5"))
    return out


def from_register(row, method, vworld_floors, ref):
    """Candidates of the register row tied to the building. A height is held back when the row is not identified or its floors
    differ from V-World's (verification/BUILDINGS.md)."""
    out = {}
    base = f"{ref}#"
    block = None
    if method not in STRONG:
        block = "register_row_not_identified"
    elif vworld_floors and row["floors"] and row["floors"] != vworld_floors:
        block = "register_floor_conflict"
    add(out, "height_m", candidate("register", row["height"], base + "높이", block))
    add(out, "floors", candidate("register", row["floors"], base + "지상층수"))
    add(out, "basement_floors", candidate("register", row["basement"], base + "지하층수"))
    add(out, "use", candidate("register", row["use"], base + "주용도코드명", note=row["use_note"] or None))
    add(out, "structure", candidate("register", row["structure"], base + "구조코드명", note=row["structure_note"] or None))
    add(out, "year", candidate("register", row["approved"], base + "사용승인일자"))
    add(out, "name", candidate("register", row["name"], base + "기본개요.건물명"))
    shape = rules.roof_shape_from_register(row["roof"], row["roof_note"])
    add(out, "roof_shape", candidate("register", shape, base + "지붕", note=f"{row['roof']} / {row['roof_note']}".strip(" /") or None))
    add(out, "roof_material", candidate("register", rules.roof_material_from_register(row["roof"], row["roof_note"]), base + "지붕",
                                        note=f"{row['roof']} / {row['roof_note']}".strip(" /") or None))
    if row["road"]:
        number_text = row["road_main"] + (f"-{row['road_sub']}" if row["road_sub"] and row["road_sub"] != "0" else "")
        town = " ".join(row["lot_address"].split()[:2])
        add(out, "address_road", candidate("register", f"{town} {row['road']} {number_text}".strip(), base + "새주소"))
    return out


def from_ngii(rec, ref):
    a = rec["a"]
    out = {}
    base = f"{ref}#"
    add(out, "floors", candidate("ngii", a["NMLY"], base + "NMLY"))
    add(out, "name", candidate("ngii", a["ANNO"] or a["NAME"], base + ("ANNO" if a["ANNO"] else "NAME")))
    return out


def from_osm(item, role):
    """`role`: 'same' (one-to-one with the building) takes every tag; 'container' (the building is one of several inside the
    OSM outline) takes only the name."""
    t, ref = item["t"], item["id"]
    out = {}
    name = t.get("name:ko") or t.get("name")
    add(out, "name", candidate("osm", name, ref + "#name"))
    if role != "same":
        return out
    height = number(t.get("height"))
    add(out, "height_m", candidate("osm", height, ref + "#height"))
    levels = number(t.get("building:levels"))
    add(out, "floors", candidate("osm", levels, ref + "#building:levels"))
    add(out, "basement_floors", candidate("osm", number(t.get("building:levels:underground")), ref + "#building:levels:underground"))
    add(out, "roof_shape", candidate("osm", rules.OSM_ROOF.get(t.get("roof:shape", "")), ref + "#roof:shape"))
    add(out, "roof_material", candidate("osm", rules.OSM_MATERIAL.get(t.get("roof:material", "")), ref + "#roof:material"))
    add(out, "roof_color", candidate("osm", t.get("roof:colour"), ref + "#roof:colour"))
    add(out, "wall_color", candidate("osm", t.get("building:colour"), ref + "#building:colour"))
    add(out, "wall_material", candidate("osm", t.get("building:material"), ref + "#building:material"))
    structure = rules.OSM_MATERIAL_WORDS.get(t.get("building:material", ""))
    add(out, "structure", candidate("osm", structure, ref + "#building:material"))
    use = rules.OSM_USE.get(t.get("building", "")) or rules.OSM_AMENITY_USE.get(t.get("amenity", ""))
    add(out, "use", candidate("osm", use, ref + "#building" if t.get("building") in rules.OSM_USE else ref + "#amenity"))
    year = re.search(r"(1[3-9]\d\d|20[0-2]\d)", t.get("start_date", ""))
    add(out, "year", candidate("osm", year.group(1) if year else None, ref + "#start_date"))
    if t.get("addr:street") and t.get("addr:housenumber"):
        add(out, "address_road", candidate("osm", f"{t['addr:street']} {t['addr:housenumber']}", ref + "#addr"))
    return out


PLANNING_USE = (("학교|유치원|대학|연구", "교육연구시설"), ("도서관|문화", "문화및집회시설"), ("체육", "운동시설"), ("사회복지|복지", "노유자시설"),
                ("청소년수련", "수련시설"), ("청사|동사무소|주민센터|파출소", "업무시설"))


def from_planning(areas):
    out = {}
    for area in areas:
        for pattern, use in PLANNING_USE:
            if re.search(pattern, area["name"]):
                add(out, "use", candidate("planning", use, f"{area['id']}#DGM_NM", note=area["name"]))
                break
    return out


POI_ORDER = {"문화공간 OA-15487": 0, "야경명소 OA-22579": 1, "표준데이터 관광지 15021141": 2, "표준데이터 박물관미술관 15017323": 3,
             "표준데이터 도서관 15013109": 4, "역사마스터 OA-21232": 5, "시설물 OA-21698": 6}


def from_pois(pois):
    out = {}
    for poi in sorted(pois, key=lambda p: POI_ORDER.get(p["src"], 9)):
        add(out, "name", candidate("poi", poi["name"], f"{poi['src']}/{poi['id']}", note=poi["kind"] or None))
    return out


def merge(*parts):
    out = {}
    for part in parts:
        for field, items in part.items():
            out.setdefault(field, []).extend(items)
    return out
