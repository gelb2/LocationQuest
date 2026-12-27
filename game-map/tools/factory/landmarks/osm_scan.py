# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""OSM 서울 추출본에서 이름 있는 건물·명소 도형을 한 번 뽑아 둔다(seoul-261211.osm.pbf).

뽑는 것: name이 있고 building 태그가 있는 면, 또는 name이 있고 tourism·historic·amenity(극장·예배당 등)·man_made=tower 같은 명소 태그가 있는 점·선·면.
영어 이름·옛 이름·건축가·위키데이터 번호는 폴백 검색에 쓰려고 함께 적는다.
사용: osm_scan.py   → seoul/factory/landmarks/osm-named.jsonl"""
import json
import sys

import osmium

from common import OUT, SEOUL, FROM5186, TO5186

SIGHT_AMENITY = {"theatre", "arts_centre", "place_of_worship", "library", "townhall", "courthouse", "cinema", "university", "college", "planetarium"}
KEEP = ("building", "tourism", "historic", "amenity", "man_made", "height", "building:levels", "wikidata", "wikipedia", "architect",
        "start_date", "heritage", "name:en", "name:ja", "name:zh", "old_name", "alt_name", "official_name", "official_name:en",
        "brand", "operator", "addr:full", "addr:housenumber", "addr:street", "roof:shape", "building:colour", "building:material",
        "building:part", "website", "shop", "railway", "leisure", "name:ko", "addr:city", "image", "wikimedia_commons", "ref:kcdc", "ref:heritage")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    n = 0
    with open(OUT / "osm-named.jsonl", "w") as w:
        for o in osmium.FileProcessor(str(SEOUL / "osm/seoul-261211.osm.pbf")).with_locations().with_areas():
            t = o.tags
            if not t or not t.get("name"):
                continue
            b, tour, hist, am, mm = t.get("building"), t.get("tourism"), t.get("historic"), t.get("amenity"), t.get("man_made")
            sight = tour in {"attraction", "museum", "gallery", "artwork", "zoo", "theme_park", "viewpoint"} or hist or am in SIGHT_AMENITY or mm == "tower" \
                or am == "marketplace" or t.get("shop") in {"mall", "department_store"} or t.get("railway") == "station" or t.get("leisure") == "stadium"
            if not (b or sight):
                continue
            if o.is_area():
                rings = [list(r) for r in o.outer_rings()]
                if not rings:
                    continue
                ring = max(rings, key=len)
                xs = [p.lon for p in ring]
                ys = [p.lat for p in ring]
                lon, lat = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
                pts = [TO5186(p.lon, p.lat) for p in ring]
                area = abs(sum(a[0] * b_[1] - b_[0] * a[1] for a, b_ in zip(pts, pts[1:] + pts[:1]))) / 2
                oid = ("way/" if o.from_way() else "relation/") + str(o.orig_id())
            elif o.is_node() and o.location.valid():
                lon, lat, area, oid = o.location.lon, o.location.lat, 0, f"node/{o.id}"
            else:
                continue
            n += 1
            w.write(json.dumps({"osm": oid, "name": t["name"], "lonlat": [round(lon, 6), round(lat, 6)], "areaM2": round(area, 1),
                                "tags": {k: t[k] for k in KEEP if k in t}}, ensure_ascii=False) + "\n")
    print(json.dumps({"written": n}))


if __name__ == "__main__":
    sys.exit(main())
