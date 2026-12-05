"""List the parks, bridges, public buildings and bus stops in a box with the second record that confirms each, so that an
operator can pick the places of a new course. The rules are in QUEST-COURSE-CANON.md under 코스 정책.

Usage: python3 db/places/find_places.py <west> <south> <east> <north> [folder]   (the folder of records.py)
Each line: 통과|제외|확인 못함, kind, name, latitude, longitude, record, what confirms it.
"""
import json
import re
import sys

from build_walks import UNFIT, confirmed, metres
from records import buildings, folder, gap, inside, layer, osm, register

WANTED = re.compile("행정복지|주민센터|면사무소|도서관|체육관|체육센터|공원|마을회관|복지회관|노인회관|박물관|기념관|문화센터|보건|우체국|역$|자료관|평생학습|회관$|센터$")
LEFT_OUT = re.compile(UNFIT.pattern + "|교회|성당|사찰|선원|요양|병원|의원|주간보호|아동센터|서비스센터|정비|물류|상담소|농협|하나로|하수|오수|맑은물|소방|119|군부대|사단|연대")
NEAR = 15  # metres within which two records must agree
plain = lambda name: re.sub(r"[\s·.,()\-]|경기도|광주시|광주", "", name or "")


def city(features):
    """The closed rings of 광주시 from the OpenStreetMap relation of its boundary."""
    parts, rings = [list(part) for part in features["relation/2409170"][1]], []
    while parts:
        ring = parts.pop(0)
        while ring[0] != ring[-1]:
            following = next((part for part in parts if ring[-1] in (part[0], part[-1])), None)
            if not following:
                break
            parts.remove(following)
            ring += (following if following[0] == ring[-1] else following[::-1])[1:]
        rings.append(ring)
    return lambda point: sum(inside(point, ring) for ring in rings) % 2 == 1


def main(west, south, east, north, base):
    within = lambda point: south <= point[0] <= north and west <= point[1] <= east
    features = osm(base)
    in_city = city(features)
    named = [(tags, rings) for tags, rings in features.values() if tags.get("name") and "highway" not in tags and tags.get("type") != "route"
             and rings and rings[0] and any(within(p) for p in rings[0])]
    lots, near = buildings(base)
    lot_of = register(base)
    parks = json.loads((base / "std-15012890.json").read_text())
    grounds = [(tags, rings) for tags, rings in features.values() if tags.get("leisure") in ("park", "garden", "pitch", "playground")
               and rings and len(rings[0]) > 3 and rings[0][0] == rings[0][-1] and any(within(p) for p in rings[0])]

    def say(state, kind, name, point, record, evidence):
        state = "제외" if kind != "정류장" and LEFT_OUT.search(name) else state if in_city(point) else "제외(광주시 밖)"
        print(state, kind, name, f"{point[0]:.6f}", f"{point[1]:.6f}", record, "|", "; ".join(evidence) or "-")

    for row, rings in layer(base / "15120882.bin"):
        point = rings[0][0]
        if not within(point):
            continue
        shape = [f"OSM {tags.get('name', tags['leisure'])} 도형 {gap(point, r):.0f}m" for tags, r in grounds if gap(point, r) <= NEAR][:1]
        listed = [f"표준데이터 {item['공원명']} {metres(point, (float(item['위도']), float(item['경도']))):.0f}m" for item in parks
                  if item.get("위도") and plain(item.get("공원명")) == plain(row["PARK_NAM"]) and metres(point, (float(item["위도"]), float(item["경도"]))) <= NEAR]
        say("통과" if shape or listed else "확인 못함", "공원", row["PARK_NAM"], point, "park/" + row["PNU"],
            shape + listed + [f"시설 {row['PARK_FAC']}", f"면적 {row['PARK_MYU']}㎡"])
    crossings = [(tags, r) for tags, r in features.values() if tags.get("bridge") and tags.get("highway")]
    for row, rings in layer(base / "15120675.bin"):
        point = rings[0][len(rings[0]) // 2]
        if not row["BRG_NAM"] or row["BRG_NAM"] == "무명교" or not any(within(p) for p in rings[0]):
            continue
        over = [f"OSM {tags.get('name', '-')} {tags['highway']}" for tags, r in crossings if any(inside(p, rings[0]) for p in r[0])][:1]
        walk = float(row["UBD_WID"] or 0)
        say("통과" if over else "확인 못함", "다리", row["BRG_NAM"], point, "bridge/" + row["FTR_IDN"],
            over + [f"길이 {float(row['TOT_LEN']):g}m", f"보도 폭 {walk:g}m" if walk else "보도 기록 없음: 다리 앞이나 옆에서 찍는다"])
    for row, rings in layer(base / "15120682.bin"):
        point, name = rings[0][0], row["BLD_NAM"]
        if not within(point) or not WANTED.search(name):
            continue
        outline = next((properties for properties, ring in near(point) if inside(point, ring) and properties.get("pnu", "").startswith("41610")), None)
        evidence = []
        if outline:
            evidence.append(f"건물 도형 {outline['pnu']} {outline.get('name', '')} {outline.get('use', '')} {outline.get('approved', '')}".rstrip())
            evidence += [f"광주시 건축물대장 {n} {u} {a}" for n, u, a in lot_of(outline["pnu"])][:2]
        evidence += [f"OSM {tags['name']} {gap(point, r):.0f}m" for tags, r in named
                     if (plain(tags["name"]) in plain(name) or plain(name) in plain(tags["name"])) and gap(point, r) <= NEAR][:1]
        home = outline and "주택" in outline.get("use", "") + " ".join(u for _, u, _ in lot_of(outline["pnu"]))
        say("제외(주택)" if home else "통과" if outline else "확인 못함", "건물", name, point, "building/" + outline["pnu"] if outline else "-", evidence)
    for stop in confirmed(base):
        if within(stop["at"]):
            say("통과", "정류장", stop["name"], stop["at"], stop["record"], [stop["entrance"], "전국 목록과 광주시 측량 좌표가 8m 안"])


if __name__ == "__main__":
    main(*map(float, sys.argv[1:5]), folder(sys.argv, 5))
