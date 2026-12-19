"""Read tracking for the facts step: one line per source file to F/facts/reads.jsonl through the sources module's Tracker, with the
rows read, the rows inside the zone built, and how many values of each column went into the result."""
import json
import os
import sys
from pathlib import Path

from . import codes, paths

HERE = Path(__file__).resolve()
for candidate in (os.environ.get("FACTORY_SOURCES_DIR"), HERE.parents[1] / "sources",
                  os.path.expanduser("~/Git/ProjectGameDev-Hub/LocationQuest/game-map/tools/factory/sources")):
    if candidate and (Path(candidate) / "track.py").exists():
        sys.path.insert(0, str(candidate))
        break

# file (relative to the cache's seoul folder) -> (layer, how its columns are counted)
VW = "vworld/AL_D010_11_20261209/AL_D010_11_20261209."
RT, RB = "seoul-open/OA-22424/서울시 건축물대장 표제부.csv", "seoul-open/OA-22422/서울시 건축물대장 기본개요.csv"
ADOPT = {  # (fact field, source letter) -> columns of that file the adopted value came from
    "v": ("vworld", {"floors": ["A26"], "height": ["A16"], "use": ["A9"], "structure": ["A11"], "approved": ["A13"], "name": ["A24"], "address": ["A4", "A5"]}),
    "r": ("register-title", {"floors": ["지상층수"], "height": ["높이"], "use": ["주용도코드명", "기타용도내용"], "structure": ["구조코드명", "기타구조정보"],
                             "approved": ["사용승인일자", "허가일자"], "roof": ["지붕코드명", "기타지붕명"], "address": ["새주소도로코드명", "새주소주지번", "새주소부지번", "대지위치"]}),
    "b": ("register-basic", {"name": ["건물명"]}),
    "n": ("ngii-building", {"floors": ["NMLY"], "name": ["ANNO", "NAME"], "outline": ["shape"]}),
    "o": ("osm", {"floors": ["building:levels"], "height": ["height"], "use": ["building", "amenity"], "structure": ["building:material"], "approved": ["start_date"],
                  "roof": ["roof:shape"], "name": ["name"], "outline": ["shape"], "entrance": ["entrance"], "address": ["addr:street", "addr:housenumber"]}),
    "s": ("shops", {"name": ["건물명"], "use": ["상권업종대분류명"], "address": ["도로명주소"]}),
    "e": ("entrances", {"entrance": ["출입구 구분", "출입구 형태", "출입구 높이차이"]}),
    "f": ("landmark-lists", {"name": ["시설명", "문화시설명", "장소명", "역사명"], "use": ["DGM_NM"]}),
}


def record(total, extra_columns):
    """`total`: stats of all entries (stats.plain), `extra_columns`: {"vworld": {column: n}, "register": {key: n}, "shops": n, ...}."""
    from track import Tracker
    t = Tracker(reader="facts", run=os.environ.get("FACTORY_RUN") or "facts-seoul", out=paths.OUT / "reads.jsonl")
    if t.out.exists():
        t.out.unlink()
    inventory = json.loads((Path(sys.modules["track"].__file__).parent / "inventory.json").read_text())["files"]
    adopted_by_group = {}
    for letter, (group, fields) in ADOPT.items():
        counts = {}
        for field, columns in fields.items():
            n = (total["adopted"].get(field) or {}).get(letter, 0)
            for column in columns:
                counts[column] = counts.get(column, 0) + n
        adopted_by_group[group] = counts
    entries = total["buildings"]
    gis = total["byKind"].get("gis_buildings", 0)

    def line(rel, layer, rows, in_zone, adopt):
        with t.read(f"seoul/{rel}", layer) as r:
            r.row(rows)
            r.in_zone(in_zone)
            for field, n in adopt.items():
                if n:
                    r.adopt(field, n)

    rows = lambda rel: inventory[f"cache:seoul/{rel}"]["rows"] or 0
    v = adopted_by_group["vworld"]
    for ext in ("dbf", "shp", "shx"):
        extra = {c: n for c, n in extra_columns.get("vworld", {}).items()} if ext == "dbf" else {}
        line(VW + ext, "건물", rows(VW + ext), gis, {**v, "A1": gis, "A2": gis, "A3": gis, **extra} if ext == "dbf" else {"shape": gis})
    from pyproj import CRS, Transformer
    wkt = (paths.VWORLD / "AL_D010_11_20261209.prj").read_text(encoding="utf-8", errors="replace")
    ok = Transformer.from_crs(CRS.from_wkt(wkt), "EPSG:5186", always_xy=True).transform(200000, 550000)
    assert abs(ok[0] - 200000) < 1 and abs(ok[1] - 550000) < 1, "V-World's projection is not the map's EPSG:5186"
    line(VW + "prj", "건물", 1, 1, {"crs": 1})
    line(RT, "건물", rows(RT), entries, {**adopted_by_group["register-title"], **extra_columns.get("register", {})})
    line(RB, "건물", rows(RB), entries, adopted_by_group["register-basic"])
    ngii = "ngii/continuous-5000-2024/(B021)연속수치지도(서울특별시)_N3A_B0010000.zip"
    line(ngii, "건물", rows(ngii), total["byKind"].get("ngii", 0) + total["ngiiMatched"], adopted_by_group["ngii-building"])
    pbf = "osm/seoul-261211.osm.pbf"
    line(pbf, "건물", rows(pbf), entries, adopted_by_group["osm"])
    good, digest = codes.korea_md5()
    assert good, "south-korea-261211.osm.pbf does not match its .md5"
    line("osm/south-korea-261211.osm.pbf", "건물", rows("osm/south-korea-261211.osm.pbf"), 0, {"md5": 1})
    line("osm/south-korea-261211.osm.pbf.md5", "건물", 1, 0, {"md5": 1})
    shops = "public-data/15083033.bin"
    line(shops, "간판", extra_columns.get("shopRows", rows(shops)), extra_columns.get("shopRows", 0), {**adopted_by_group["shops"], **extra_columns.get("shops", {})})
    paragraphs, table = codes.entrance_codes()
    line("seoul-open/OA-21699/출입구 관련 세부정의서.hwpx", "건물", paragraphs, paragraphs, {c: 1 for c in table})
    for rel in ("seoul-open/OA-21698/서울시 시설물 정보(공간파일).zip", "seoul-open/OA-21699/서울시 보행자 출입구 정보(공간파일).zip",
                "seoul-open/OA-21700/서울시 차량 출입구 정보(공간파일).zip"):
        line(rel, "건물", rows(rel), rows(rel), adopted_by_group["entrances"] if "OA-21699" in rel else {"시설명": rows(rel)})
    for rel in ("seoul-open/OA-15487/서울시 문화공간 정보.csv", "seoul-open/OA-22579/서울시 야경명소 정보.csv", "seoul-open/OA-21232/서울시 역사마스터 정보.csv",
                "standard/std-15013109.json", "standard/std-15017323.json", "standard/std-15021141.json",
                "seoul-open/OA-20961/534_UQ155_도시계획시설(공공문화체육시설)_202609.zip", "seoul-open/OA-21137/544_CUL211_문화재지정구역_202609.zip",
                "seoul-open/OA-21138/545_CUL210_문화재지정구역(선형)_202609.zip"):
        line(rel, "건물", rows(rel), rows(rel), adopted_by_group["landmark-lists"])
    more_lines(t, line, rows, total, inventory)
    return t.out


def more_lines(t, line, rows, total, inventory):
    """Reads of the later groups: permits, apartments, closed ledgers, solar grading, GlobalBuildingAtlas, redevelopment, cadastral, aerial."""
    adopted = lambda field, letter: (total["adopted"].get(field) or {}).get(letter, 0)
    signal = lambda name: (total.get("removedBySignal") or {}).get(name, 0)

    def put(rel, in_zone, adopt):
        key = f"download:{rel}"
        with t.read(key, "건물") as r:
            r.row(inventory[key]["rows"] or 0)
            r.in_zone(in_zone)
            for field, n in adopt.items():
                if n:
                    r.adopt(field, n)

    permits = ["seoul-open/OA-22404/서울시 건축인허가 기본개요.csv", "seoul-open/OA-22405/서울시 건축인허가 동별개요.csv", "seoul-open/OA-22406/서울시 건축인허가 층별개요.csv"]
    put(permits[0], total["permitListed"], {"사용승인일자": adopted("approved", "m"), "주용도코드명": adopted("use", "m"), "건물명": adopted("name", "m")})
    put(permits[1], total["permitListed"], {"구조코드명·지붕코드명": total["permitStructure"]})
    put(permits[2], total["permitFloors"], {"층번호": total["permitFloors"]})
    put("public-data/15106861.bin", total["apartmentListed"], {"단지명": adopted("name", "a"), "세대수": total["apartmentListed"]})
    put("public-data/15106866.bin", total["aptDongFloors"], {"지상층수": total["aptDongFloors"]})
    put("seoul-open/OA-22430/서울시 폐쇄말소대장 기본개요.csv", adopted("name", "c"), {"건물명": adopted("name", "c")})
    put("seoul-open/OA-22432/서울시 폐쇄말소대장 표제부.csv", sum(total.get("removedBySignal", {}).values()), {"폐쇄말소구분코드명": signal("closed_register")})
    put("seoul-open/OA-15944/건물_태양에너지_등급도(2018년).zip", adopted("floors", "l"), {"층수": adopted("floors", "l")})
    put("gba/e125_n40_e130_n35.parquet", adopted("height", "g"), {"height": adopted("height", "g")})
    for rel in ("seoul-open/OA-22712/532_UQ120_도시계획사업(서울플랜 )_202609.zip", "seoul-open/OA-22253/서울시 정비사업 데이터(2021년).csv",
                "seoul-open/OA-23112/서울시 도시계획사업(서울플랜 ) 정비사업 현황.csv", "seoul-open/OA-23113/서울시 도시계획사업(서울플랜 ) 소규모정비사업 현황.csv",
                "seoul-open/OA-20281/서울시 도시계획 정비사업 현황.csv"):
        put(rel, total["redevListed"], {"사업명칭": total["redevListed"], "추진단계": signal("redevelopment_stage")})
    # the aerial tiles: read through the labels sources made from them and the looked-at verdicts; a label that says the ground is bare is a ground for
    # pulling a building down, one that shows a roof keeps it
    tiles_key = "download:vworld-tiles/cheongnyangni/tiles.json"
    if tiles_key in inventory:
        count = sum(1 for k, v in inventory.items() if v.get("group") == "aerial-vworld" and k.endswith(".jpeg") and "/cheongnyangni/" in k)
        with t.read(tiles_key, "건물") as r:
            r.row(count)
            r.in_zone(total.get("aerialLabels", 0))
            r.adopt("지붕 유무: 헐림 근거", signal("aerial_gone") + signal("aerial_eyes_gone"))
            r.adopt("지붕 유무: 남김", total.get("keptRoof", 0))
    # the Mapo parcel map holds nothing of the zone: read through, rows counted, nothing in the zone
    put("public-data/15162460.bin", 0, {})
