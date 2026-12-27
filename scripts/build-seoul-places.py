"""Turns Seoul zones' place candidates (two sources agreeing, made by src/features/manage-sources/seoul/zone_places.py) into
places-only area files for scripts/register-area-course.mjs, one a zone (area code = zone name). No course: courses are frozen and
participants make personal courses (PAUSE-TODO-PLAN H). The zones are the map's Seoul regions in their order
(game-map/geodata/cities/seoul/regions.json), and src/features/manage-sources/seoul/zone_candidates.py says which places each has.
Zones overlap: a place goes to the first zone that has it. Run it with a Python that has pyproj and shapely.
정본: [서울 장소](../SOURCE-PIPELINE-CANON.md#서울-원천)
Usage: python3 scripts/build-seoul-places.py <seoul cache folder> db/places/seoul [<earlier places folder>]
With an earlier places folder (zone_places.py's output), only the landmarks whose OpenStreetMap object stood there are taken, and one
whose public record is still listed keeps it.
"""
import csv, io, json, math, re, sys
from pathlib import Path

BASE, OUT = Path(sys.argv[1]), Path(sys.argv[2])
REGIONS = json.loads((Path(__file__).resolve().parent.parent / 'game-map/geodata/cities/seoul/regions.json').read_text())
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'src/features/manage-sources/seoul'))
from zone_candidates import candidates, full_name  # noqa: E402
ZONES = [region['id'] for region in REGIONS]
CANDIDATES = candidates(BASE, REGIONS)
missing = [zone for zone in ZONES if not CANDIDATES.get(zone)]
if missing:
    sys.exit('장소 후보가 없는 구역: ' + ', '.join(missing) + ' (src/features/manage-sources/seoul/zone_places.py로 먼저 만든다)')
SOURCES = {
    'std-15012890': ('공공데이터포털 전국도시공원정보표준데이터', 'https://www.data.go.kr/data/15012890/standard.do', '이용허락범위 제한 없음'),
    'OA-394': ('서울특별시 주요 공원현황', 'https://data.seoul.go.kr/dataList/OA-394/S/1/datasetView.do', '이용허락범위 제한 없음'),
    'OA-15529': ('서울특별시 생활권계획 시설(공원) 공간정보', 'https://data.seoul.go.kr/dataList/OA-15529/S/1/datasetView.do', '이용허락범위 제한 없음'),
    'OA-15480': ('서울특별시 공공도서관 현황정보', 'https://data.seoul.go.kr/dataList/OA-15480/S/1/datasetView.do', '이용허락범위 제한 없음'),
    'OA-15481': ('서울특별시 작은도서관 현황정보', 'https://data.seoul.go.kr/dataList/OA-15481/S/1/datasetView.do', '이용허락범위 제한 없음'),
    'OA-16021': ('서울특별시 공연장 인허가 정보', 'https://data.seoul.go.kr/dataList/OA-16021/S/1/datasetView.do', '이용허락범위 제한 없음'),
    'OA-21050': ('서울관광재단 서울 관광명소', 'https://data.seoul.go.kr/dataList/OA-21050/S/1/datasetView.do', '이용허락범위 제한 없음'),
    'OA-21051': ('서울관광재단 서울 자연관광', 'https://data.seoul.go.kr/dataList/OA-21051/S/1/datasetView.do', '이용허락범위 제한 없음'),
    'OA-21052': ('서울관광재단 서울 문화관광', 'https://data.seoul.go.kr/dataList/OA-21052/S/1/datasetView.do', '이용허락범위 제한 없음'),
    'OA-15272': ('서울특별시 박물관미술관 정보', 'https://data.seoul.go.kr/dataList/OA-15272/F/1/datasetView.do', '이용허락범위 제한 없음'),
    'OA-22843': ('서울특별시 문화재 관리 현황', 'https://data.seoul.go.kr/dataList/OA-22843/S/1/datasetView.do', '이용허락범위 제한 없음'),
    'OA-15446': ('서울특별시 서울미래유산 정보', 'https://data.seoul.go.kr/dataList/OA-15446/S/1/datasetView.do', '이용허락범위 제한 없음'),
    'OA-22579': ('서울특별시 야경명소 정보', 'https://data.seoul.go.kr/dataList/OA-22579/S/1/datasetView.do', '공공누리 제1유형'),
    'std-15017323': ('공공데이터포털 전국박물관미술관정보표준데이터', 'https://www.data.go.kr/data/15017323/standard.do', '이용허락범위 제한 없음'),
    'std-15021141': ('공공데이터포털 전국관광지정보표준데이터', 'https://www.data.go.kr/data/15021141/standard.do', '이용허락범위 제한 없음'),
    '15067528': ('국토교통부·서울특별시', 'https://www.data.go.kr/data/15067528/fileData.do', '이용허락범위 제한 없음'),
}
# The kind a landmark gets from the OpenStreetMap tag that matched it, and where to stand. Buildings are photographed from the front.
LANDMARKS = {
    'tourism=museum': '박물관', 'tourism=gallery': '미술관', 'amenity=theatre': '공연장', 'amenity=library': '도서관',
    'amenity=arts_centre': '문화센터', 'amenity=place_of_worship': '종교시설', 'historic=city_gate': '성문', 'historic=castle': '성곽',
    'historic=building': '문화유산', 'historic=monument': '기념물',
}
BUILDINGS = {'박물관', '미술관', '공연장', '도서관', '문화센터', '종교시설'}


def metres(a, b):
    return math.hypot((a[1] - b[1]) * 111_000, (a[0] - b[0]) * 111_320 * math.cos(math.radians(a[1])))


def ars_numbers():
    """National stop ID → the number on the stop's sign (모바일단축번호)."""
    text = (BASE / 'public-data/15067528.bin').read_bytes().decode('cp949')
    return {row['정류장번호']: row['모바일단축번호'] for row in csv.DictReader(io.StringIO(text)) if row['도시코드'] == '11'}


TITLES = {region['id']: region.get('title', region['id']) for region in REGIONS} | {'samseong': '삼성·코엑스'}
EARLIER = {feature['properties']['sources'][-1]['id']: {'at': feature['geometry']['coordinates'], **feature['properties']['sources'][0]} for path in (Path(sys.argv[3]).glob('*-places.geojson') if len(sys.argv) > 3 else ())
           for feature in json.loads(path.read_text())['features'] if feature['properties']['kind'] == 'landmark'}
plain = lambda name: re.sub(r'\(.*?\)|[\s·.,-]', '', name)


def told(sources, osm):
    """The public record a landmark goes by: the earlier one, else the first that names it as the map does, else the first. With its name."""
    public = [source for source in sources if source['source'] != 'osm']
    earlier = EARLIER.get(osm['id'])
    for source in public:
        if earlier and (source['source'], source['id']) == (earlier['source'], earlier['id']):
            return source, source['name']
    same = next((source for source in public if plain(source['name']) == plain(osm['name'])), None)
    # The map's models and pictures go by the name it had: a name that is the same but for its spaces stays as it was written.
    if earlier:
        away = lambda source: metres(source['at'], earlier['at'])
        said = [source for source in public if plain(source['name']) == plain(earlier['name']) and away(source) < 200]
        if said or plain(osm['name']) == plain(earlier['name']):
            return min(said or public, key=away), ' '.join(earlier['name'].split())
    if same and '(' not in same['name']:
        return same, same['name']
    # One names a hall, a season or an owner more than the other: the shortest whole name is the place's.
    names = [re.sub(r'\s*\(.*?\)\s*', ' ', name).strip() for name in [osm['name'], *(source['name'] for source in public)]]
    whole = [name for name in names if len(plain(name)) > 2 and plain(name) not in ('숲속도서관',)]
    name = min((name for name in whole if plain(name) in plain(names[0]) or plain(names[0]) in plain(name)), key=lambda name: len(plain(name)), default=names[0])
    return same or public[0], name


signs, kept, seen = ars_numbers(), set(), []
from collections import Counter
for zone in ZONES:
    features = CANDIDATES[zone]
    places = []
    for feature in features:
        props, point = feature['properties'], feature['geometry']['coordinates']
        public = next(source for source in props['sources'] if source['source'] != 'osm')
        osm = next(source for source in props['sources'] if source['source'] == 'osm')
        if props['kind'] == 'stop':
            number = signs.get(public['id'])
            if not number:
                continue
            name, kind, entrance, record = props['name'] + ' 정류장', '버스정류장', number + '번 승차장', 'bus/' + number
            if zone == 'namsan' and public['id'] in ('GGB101000048', 'GGB102000109'):
                entrance = number.zfill(5) + '번 승차장'
        elif props['kind'] == 'park':
            name, kind, entrance, record = full_name(props), '공원', '앞에서 공원 안쪽이 보이게', public['source'] + '/' + public['id']
        else:
            kind = LANDMARKS.get(osm.get('tag'), '명소')
            entrance = '앞에서 건물이 보이게' if kind in BUILDINGS else '앞에서 성문 전체가 보이게' if kind == '성문' else '앞에서 전체가 보이게'
            if EARLIER and osm['id'] not in EARLIER:
                continue
            public, name = told(props['sources'], osm)
            point = public.get('at', point)
            # One that was left out as a park's double stays out.
            if any(other[0] == EARLIER.get(osm['id'], props)['name'] and metres(other[1], point) < 300 for other in seen):
                continue
            record = public['source'] + '/' + public['id']
        provider, url, scope = SOURCES[public['source']]
        # One record a place across every zone, and two public files naming the same park or hall within 200 m are one place.
        if (provider, record) in kept or (kind != '버스정류장' and any(other[0] == name and metres(other[1], point) < 200 for other in seen)):
            continue
        kept.add((provider, record))
        if kind != '버스정류장':
            seen.append((name, point))
        places.append({'name': name, 'kind': kind, 'entrance': entrance, 'record': record, 'latitude': round(point[1], 6),
                       'longitude': round(point[0], 6), 'address': '서울특별시', 'source': {'provider': provider, 'url': url, 'reuseScope': scope}})
    area = {'areaCode': zone, 'city': 'seoul', 'program': None, 'course': None,
            'source': {'provider': '서울특별시 공공데이터', 'reuseScope': '이용허락범위 제한 없음'},
            'publishReason': f'공공 자료와 OpenStreetMap이 이름·위치로 일치하는 {TITLES.get(zone, zone)} 구역 장소(두 원천 대조). 현장 확인 전',
            'places': sorted(places, key=lambda place: (place['kind'], place['name'], place['record']))}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f'{zone}.json').write_text(json.dumps(area, ensure_ascii=False, indent=1) + '\n')
    print(zone, len(places), dict(Counter(place['kind'] for place in places)))
