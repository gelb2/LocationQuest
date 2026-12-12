# 정본: [도시](../../../design/TERRAIN-DATA-CANON.md#도시)
"""The landmarks and park fixtures of Seoul's built regions, as rows of src/mapped/shots.json, into geodata/cities/seoul/landmarks.json.

Usage: seoul_landmarks.py <seoul .osm.pbf> <places.geojson> [places.geojson ...] --bbox W S E N
Rows are [latitude, longitude, kind, name, thing]. The map builds a model for each where the kind or thing has one:
  - the named landmarks below, placed on the middle of their OpenStreetMap outline (way or relation id) or on a recorded point;
  - park fixtures that OpenStreetMap maps as points: fitness stations (운동기구), shelters (정자), playgrounds (생태놀이시설) and
    fountains (바닥분수), one within 20 m (a shelter only as a gazebo or picnic shelter), named after the nearest park of the region's place list within 250 m, else 쉼터.
The order is fixed (landmarks, then fixtures by latitude and longitude), so the same sources give the same file."""
import argparse
import json
import math
from pathlib import Path

import osmium

OUT = Path(__file__).resolve().parents[2] / "geodata/cities/seoul/landmarks.json"
# kind, name, thing, and where: an OpenStreetMap way, relation or node, or [latitude, longitude].
LANDMARKS = [
    ("성문", "숭례문", "2층", "r10647050"),
    ("성문", "광화문", "2층 3홍예", "w170199440"),
    ("누문", "보신각", None, "w141957163"),
    ("성당", "명동대성당", None, "w210335697"),
    ("구역사", "문화역서울284", None, "w759569673"),
    ("조형물", "스프링", None, "n3806620356"),
    ("비석", "안중근 유묵비 견리사의", None, "n14138585846"),
    ("비석", "안중근 유묵비 국가안위", None, "n14138585847"),
    ("동상", "백범김구선생상", "입상", "n7296411712"),
    ("타워", "N서울타워", None, "r16474080"),
    ("팔각정", "남산팔각정", None, "w1555991263"),
    ("봉수대", "남산 봉수대", None, "w378371654"),
    ("케이블카", "남산 케이블카", None, "w61855801"),
    ("동상", "세종대왕상", "좌상", [37.57292, 126.97691]),
    ("동상", "이순신장군상", "입상", [37.57097, 126.97695]),
    # Gate 1, across from Sungnyemun: market street w78503333 meets marketplace w78503350.
    ("시장문", "남대문시장 1번 출입구", "1", [37.559946, 126.976045]),
    # HGIS's measured point for the marker at the south entrance (Insadong-gil 6).
    ("거리입구", "남인사마당", "박자혜 산파 터", [37.571347, 126.987464]),
    ("거리입구", "북인사마당", "일획을 긋다", "w1118577997"),
    ("서울공공건물", "도산안창호기념관", None, "n368635852"),
    ("동상", "도산 안창호 선생상", "입상", "n5761152203"),
    # The grave's memorial stone, OpenStreetMap node 5761152204 (historic=memorial) in front of the mound.
    ("묘소", "안창호와 이혜련 묘소", None, "n5761152204"),
    ("서울공공건물", "국립중앙도서관 본관", None, "n5735953082"),
    ("서울공공건물", "서초문화예술회관", None, "w175353456"),
    ("서울공공건물", "한전아트센터", None, "n13805209954"),
    # 동대문: 흥인지문 (the gate w320783808, its 옹성 w765957003) and 동대문디자인플라자 (relation 10647068).
    ("성문", "흥인지문", "2층 옹성", "w320783808"),
    ("디디피", "동대문디자인플라자", None, "r10647068"),
    # Each market block needs a point in the tile that owns its GIS outline.
    ("서울공공건물", "평화시장", None, "w759409643"),
    ("서울공공건물", "평화시장", None, "w628936822"),
    ("서울공공건물", "동대문종합시장", None, "w358098018"),
    ("서울공공건물", "동대문종합시장", None, [37.5708753, 127.0069405]),
    ("서울공공건물", "광장시장", None, "w607083156"),
    ("서울공공건물", "서울풍물시장", None, "w416556412"),
    # The theatre shell is across the tile edge from the OSM entrance point.
    ("서울공공건물", "드라마센터", None, [37.5588796, 126.9883155]),
    ("서울공공건물", "삼일로창고극장", None, "n13805210289"),
    ("서울공공건물", "소월아트홀", None, "w468973437"),
    ("서울공공건물", "전태일기념관", None, "w355937418"),
    ("서울공공건물", "충무아트센터", None, "w400847810"),
    ("서울공공건물", "청계천박물관", None, "w487580779"),
    ("서울공공건물", "아라리오뮤지엄 인 스페이스", None, "n4243951690"),
    ("서울공공건물", "아르코예술극장", None, "w416291717"),
    ("서울공공건물", "아르코미술관", None, "w750371348"),
    ("서울공공건물", "대학로예술극장", None, "w357951927"),
    # Hongdae: named outlines for the three buildings, a mapped table on Red Road.
    ("홍대정문", "홍익대학교 정문(홍문관)", None, "w1441620363"),
    ("서울공공건물", "KT&G 상상마당 홍대", None, "w299797614"),
    ("서울공공건물", "마포평생학습관", None, "w298530917"),
    # 홍대 조각의 장소 후보 가운데 자기 외곽이 있는 건물(공연장·극장 점은 건물 안이라 건물 그대로 둔다).
    ("서울공공건물", "연세대학교 김대중도서관", None, "w932154816"),
    ("서울공공건물", "마포중앙도서관", None, "w688833853"),
    ("서울공공건물", "마포소금나루도서관", None, "w1546680609"),
    ("서울공공건물", "탈영역우정국", None, "w755098280"),
    ("홍대시설", "레드로드 광장 피크닉 탁자", None, "n6411666804"),
    # The park continues north of the focus box, in the requested tiles. Point benches use the street layer.
    ("홍대시설", "경의선숲길 돌 벤치", "w605263231", "w605263231"),
    ("홍대시설", "경의선숲길 벤치", "w605263234", "w605263234"),
    ("홍대시설", "경의선숲길 벤치", "w605263257", "w605263257"),
    ("홍대시설", "경의선숲길 벤치", "w605263258", "w605263258"),
    ("홍대시설", "경의선숲길 벤치", "w605263259", "w605263259"),
    ("홍대시설", "경의선숲길 벤치", "w605263260", "w605263260"),
    ("홍대시설", "경의선숲길 벤치", "w605545319", "w605545319"),
    ("홍대시설", "경의선숲길 자전거 거치대", "w605545321", "w605545321"),
    ("봉은사", "봉은사 진여문", "w382059900", "w382059900"),
    ("봉은사", "봉은사 미륵대불", "미륵대불", "n3453489899"),
    ("봉은사", "봉은사 대웅전", "w338284135", "w338284135"),
    ("봉은사", "봉은사 법왕루", "w338284128", "w338284128"),
    ("봉은사", "봉은사 선불당", "w338324435", "w338324435"),
    ("봉은사", "봉은사 심검당", "w338324436", "w338324436"),
    ("봉은사", "봉은사 미륵전", "w338324437", "w338324437"),
    ("봉은사", "봉은사 운하당", "w338324438", "w338324438"),
    ("봉은사", "봉은사 종루", "w338324439", "w338324439"),
    ("봉은사", "봉은사 판전", "w338324442", "w338324442"),
    ("봉은사", "봉은사 북극보전", "w458214049", "w458214049"),
    ("봉은사", "봉은사 영각", "w458214050", "w458214050"),
    ("봉은사", "봉은사 지장전", "w1343275372", "w1343275372"),
    # 삼성 조각. 건물 외곽은 GIS, 별도 모형의 위치는 아래 OpenStreetMap 지물에 연결한다.
    ("서울공공건물", "코엑스", None, "w74013220"),
    ("서울공공건물", "트레이드타워", None, "w74056379"),
    ("서울공공건물", "아셈타워", None, "w74056384"),
    ("서울공공건물", "파르나스타워·그랜드 인터컨티넨탈 서울 파르나스", None, "w74056390"),
    ("서울공공건물", "코엑스 신한카드 아티움", None, "w74056387"),
    ("삼성거리시설", "강남스타일 말춤 조형물", "말춤", "n5889967085"),
    ("삼성거리시설", "현대 GBC 공사장", "GBC", "w503541776"),
    ("삼성거리시설", "삼성역 밀레니엄 광장", "밀레니엄", "w74056399"),
    ("도로", "영동대로", None, "n7375539681"),
    ("서울공공건물", "국가무형유산전수교육관(민속극장 풍류)", None, "n13805209926"),
    ("서울공공건물", "강남구민회관", None, "w775919572"),
    ("서울공공건물", "송파어린이도서관", None, "w259584100"),
    ("서울공공건물", "백암아트홀", None, "w170336981"),
    ("서울공공건물", "강남구립 개포하늘꿈도서관", None, "w1457457511"),
    ("서울공공건물", "한국문화의집 KOUS", None, "n13805209924"),
    ("서울공공건물", "송파문화원", None, "n4747076327"),
    ("서울공공건물", "뚝섬 자벌레(한강이야기전시관)", None, "w275617366"),
]
FIXTURES = {("leisure", "fitness_station"): "운동기구", ("amenity", "shelter"): "정자", ("leisure", "playground"): "생태놀이시설", ("amenity", "fountain"): "바닥분수"}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("pbf", type=Path)
    parser.add_argument("places", type=Path, nargs="+")
    parser.add_argument("--bbox", nargs=4, type=float, required=True)
    args = parser.parse_args()
    west, south, east, north = args.bbox
    wanted = {where[1:]: where[0] for _, _, _, where in LANDMARKS if isinstance(where, str)}
    middles, fixtures = {}, []
    for item in osmium.FileProcessor(str(args.pbf), osmium.osm.NODE | osmium.osm.WAY | osmium.osm.RELATION).with_locations():
        if item.is_node() and str(item.id) in wanted and wanted[str(item.id)] == "n":
            middles["n" + str(item.id)] = [item.location.lat, item.location.lon]
        if item.is_node():
            if not item.tags or not item.location.valid() or not (west < item.location.lon < east and south < item.location.lat < north):
                continue
            # A shelter is a park's only as a gazebo or picnic shelter; bus shelters come with the stops.
            if item.tags.get("amenity") == "shelter" and item.tags.get("shelter_type") not in ("gazebo", "picnic_shelter", "pavilion") \
                    and "정" not in item.tags.get("name", ""):
                continue
            for (key, value), thing in FIXTURES.items():
                if item.tags.get(key) == value:
                    fixtures.append((round(item.location.lat, 6), round(item.location.lon, 6), thing))
        elif item.is_way() and str(item.id) in wanted and wanted[str(item.id)] == "w":
            points = [(node.lat, node.lon) for node in item.nodes if node.location.valid()]
            middles["w" + str(item.id)] = [sum(p[0] for p in points) / len(points), sum(p[1] for p in points) / len(points)]
        elif item.is_relation() and str(item.id) in wanted and wanted[str(item.id)] == "r":
            middles["r" + str(item.id)] = None
    # A relation's middle: its outer way's, read in a second pass.
    for key in [key for key, value in middles.items() if value is None]:
        ways = set()
        for item in osmium.FileProcessor(str(args.pbf), osmium.osm.RELATION):
            if "r" + str(item.id) == key:
                ways = {member.ref for member in item.members if member.type == "w"}
        for item in osmium.FileProcessor(str(args.pbf), osmium.osm.NODE | osmium.osm.WAY).with_locations():
            if item.is_way() and item.id in ways:
                points = [(node.lat, node.lon) for node in item.nodes if node.location.valid()]
                middles[key] = [sum(p[0] for p in points) / len(points), sum(p[1] for p in points) / len(points)]
    rows = []
    for kind, name, thing, where in LANDMARKS:
        at = where if isinstance(where, list) else middles.get(where)
        if at and south < at[0] < north and west < at[1] < east:
            rows.append([round(at[0], 6), round(at[1], 6), kind, name, *([thing] if thing else [])])
    parks = [(item["geometry"]["coordinates"][1], item["geometry"]["coordinates"][0], item["properties"]["name"])
             for places in args.places for item in json.loads(places.read_text())["features"] if item["properties"]["kind"] == "park"]
    metres = lambda a, b: math.hypot((a[0] - b[0]) * 110940, (a[1] - b[1]) * 88200)
    kept = []
    for lat, lon, thing in sorted(fixtures):
        if any(metres((lat, lon), other[:2]) < 20 for other in kept):
            continue
        near = min(parks, key=lambda park: metres((lat, lon), park), default=None)
        name = near[2] if near and metres((lat, lon), near) < 250 else "쉼터"
        kept.append((lat, lon, thing, name))
    rows += [[lat, lon, "공원", name, thing] for lat, lon, thing, name in kept]
    OUT.write_text("[\n" + ",\n".join(json.dumps(row, ensure_ascii=False) for row in rows) + "\n]\n")
    print(OUT, len(rows), "rows,", len(kept), "park fixtures")


if __name__ == "__main__":
    main()
