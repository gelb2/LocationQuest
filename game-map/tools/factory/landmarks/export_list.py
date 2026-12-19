# 정본: [서울 명소 규칙](../../../../records/SEOUL-LANDMARK-RULES-20261219.md)
"""roster.json(등급 1·2)을 설계 1.5의 list.json으로 내보낸다.

한 건: id, name, names{en, old[]}, kind(building gate bridge park site statue), zone, lat, lon, keys(건물키), class(명소|주요),
listedFrom, today{by, model}, needs(front left right rear roof entrance feature).
건물키는 `gis_buildings/<시군구 5자리 + A0 8자리 + 같은 A0 안의 순번 0>`와 `osm/way|relation|node/<번호>`다.
class: 등급 1(정본·근거표·지도 모형·근접 목록·등록 장소·국가 지정 유산) = 명소, 나머지 = 주요.
id: `<구역>-<영어 이름 붙임표>`(영어 이름이 있고 겹치지 않을 때), 아니면 roster의 key. 소문자·숫자·붙임표 3~80자.
사용: export_list.py   → seoul/factory/landmarks/list.json"""
import json
import re
from collections import Counter
import sys
import unicodedata

from common import HUB, OUT, SEOUL, input_hashes, write_bundle

KIND = {"건물": "building", "탑": "building", "문": "gate", "교량": "bridge", "공원": "park", "유적": "site", "조형물": "statue"}
NEEDS = ["front", "left", "right", "rear", "roof", "entrance", "feature"]


def gis_key(gid):
    sig, a0 = gid.split("-")
    return f"gis_buildings/{sig}{int(a0):08d}0"


def slug(text):
    s = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", s)).strip("-")


NAV = re.compile(r"(역|학교|대학교|대학|고등학교|중학교|초등학교|병원|의료원|구청|시청|도청|청사|우체국|경찰서|소방서|파출소|세무서|법원|검찰청|시장|교회|성당|사찰|절|박물관|미술관|도서관|극장|백화점|호텔|터미널|공항|경기장|체육관|센터)$")


def rank_of(e, it):
    """길 찾기에 쓰이는 정도로 매긴 순위. 1 = 명소·100m 이상·위키데이터·국가유산, 2 = 이름 있는 역·학교·병원·관공서·시장·큰 교회 같은 길 찾기 건물, 3 = 나머지."""
    tags = e.get("osmTags") or {}
    try:
        h = float(str(e["facts"].get("heightM") or 0))
    except ValueError:
        h = 0
    why = []
    if it["class"] == "명소":
        why.append("명소(근거표·정본·지도 모형·등록 장소)")
    if h >= 100:
        why.append(f"높이 {h:g}m")
    if tags.get("wikidata") or e["ids"].get("wikidata"):
        why.append("위키데이터 " + str(tags.get("wikidata") or e["ids"].get("wikidata")))
    if e["ids"].get("heritage"):
        why.append("국가유산")
    if why:
        return 1, why
    b = tags.get("building", "")
    big_church = b in ("church", "cathedral", "temple") and (e.get("areaM2") or 0) >= 1500
    if it["kind"] in ("building", "site") and not re.search(r"^[\dA-Za-z]+동|^[A-Za-z]동", e["name"]) and (NAV.search(e["name"]) or b in ("train_station", "hospital") or (b in ("university", "civic", "government") and (e.get("areaM2") or 0) >= 3000) or big_church
                                                                                                          or tags.get("railway") == "station" or tags.get("amenity") in ("townhall", "police", "fire_station", "post_office", "marketplace", "hospital", "university")):
        return 2, ["길 찾기에 쓰이는 이름 있는 건물(" + (e["name"][-3:] if NAV.search(e["name"]) else (b or tags.get("amenity") or "역")) + ")"]
    return 3, ["이름 있는 그 밖의 건물·시설"]


FACILITY_ONLY = {"parks", "single-source", "facility-plan", "metro-gate", "standard", "stops"}
GENERIC_FAC = re.compile(r"^([A-Za-z]|\d{1,4}|[A-Za-z]\d?)동?$|^\d+동\b|^(본관|신관|별관|구관|공공청사|도서관|동사무소|주민센터|파출소|보건소|문화원|복지관|학교|주차장|학생회관|대강당|대학원|기숙사)(\s*\(.*\))?$")


def group_of(e, it):
    """명소·주요 건물과 섞이면 안 되는 이름 없는 시설을 가른다: 공원 시설, 번호뿐인 동, 공공 자료에서만 나온 이름 없는 시설. 명단에서 빼지 않고 group을 '시설'로 적고 순위를 4로 둔다."""
    srcs = {r["source"] for r in e["reasons"]}
    strong = srcs & {"canon", "places", "legacy", "closeups", "db", "heritage", "official", "night-sights", "culture", "places-landmark"} or e["ids"].get("wikidata")
    if strong:
        return None
    if it["kind"] == "park" or srcs <= FACILITY_ONLY or GENERIC_FAC.match(e["name"]):
        return "시설"
    return None


def rows():
    """명단(roster.json)의 모든 명소를 list.json의 줄로. join_keys.py가 구역 하나를 다시 이을 때도 여기서 시작한다."""
    d = json.loads((OUT / "roster.json").read_text())
    items, used = [], set()
    for e in d["entries"]:
        tags = e.get("osmTags") or {}
        en = tags.get("name:en") or next((a for a in e["aliases"] if re.fullmatch(r"[A-Za-z0-9 .&'()\-]+", a)), None)
        old = [tags[k] for k in ("old_name", "alt_name") if tags.get(k)]
        base = f"{e['zone']}-{slug(en)}" if en and slug(en) else e["key"]
        id_ = base[:80].rstrip("-")
        if id_ in used or len(id_) < 3:
            id_ = e["key"][:80]
        used.add(id_)
        sources = sorted({r["source"] for r in e["reasons"]})
        listed = sorted({r.get("ref") for r in e["reasons"] if r.get("ref")})
        by_code = any(s in sources for s in ("canon", "legacy", "closeups"))
        keys = [gis_key(g) for g in e["ids"]["gis"][:6]] + e["ids"]["osm"][:6]
        if e["ids"].get("ngii") and not e["ids"]["gis"] and e.get("ngiiMatch"):
            keys.append("ngii/" + e["ids"]["ngii"])  # 브이월드에 없는 건물은 facts 조각의 수치지도 건물번호로 가리킨다
        items.append({"id": id_, "name": e["name"], "names": {"en": en, "old": old}, "kind": KIND.get(e["kind"], "building"), "zone": e["zone"],
                      "lat": e["lonlat"][1] if e["lonlat"] else None, "lon": e["lonlat"][0] if e["lonlat"] else None, "keys": keys,
                      "class": "명소" if e["tier"] == 1 else "주요", "listedFrom": listed or sources,
                      "floors": e["facts"].get("floors"), "today": {"by": "code" if by_code else "none", "model": None}, "needs": list(NEEDS), "rosterKey": e["key"]})
        items[-1]["rank"], items[-1]["rankWhy"] = rank_of(e, items[-1])
        g = group_of(e, items[-1]) if items[-1]["class"] != "명소" else None
        items[-1]["group"] = g or items[-1]["class"]
        if g and items[-1]["class"] != "명소" and items[-1]["rank"] > 1:
            items[-1]["rank"], items[-1]["rankWhy"] = 4, ["시설(공원 시설·번호뿐인 동·이름 없는 공공 자료 시설): 명소·순위에서 뒤로"]
    return items


def main():
    items = rows()
    ins = input_hashes([OUT / "roster.json", OUT / "canon.json", OUT / "khs-seoul-list.json", OUT / "osm-named.jsonl", OUT / "gis-candidates.jsonl"])
    write_bundle(OUT / "list.json", items, ins)
    rk = {z: dict(Counter(i["rank"] for i in items if i["zone"] == z)) for z in ("cheongnyangni",)}
    print(json.dumps({"group": dict(Counter(i["group"] for i in items)), "rank": dict(Counter(i["rank"] for i in items)), "rankCheongnyangni": rk, "items": len(items), "class": dict(Counter(i["class"] for i in items)), "kind": dict(Counter(i["kind"] for i in items)),
                      "zones": len({i["zone"] for i in items}), "noPosition": sum(1 for i in items if i["lat"] is None)}, ensure_ascii=False))


if __name__ == "__main__":
    sys.exit(main())
