"""Zone place candidates (parks, landmarks, bus stops) kept only where two independent sources agree.

정본: [서울 원천](../../../../SOURCE-PIPELINE-CANON.md#서울-원천) · 기록: [서울 원천 수집](../../../../records/SEOUL-SOURCES-20261212.md)

Zone: EPSG:5186 960 m tiles, given as east and south index ranges (namsan: east -14..-10, south -2..2 around the N Seoul
Tower tile -12_0; gangnam: east -11..-7, south 4..8 around 강남역 -9_7 and 신논현 -9_6).
Sources (all under game-map/.terrain-cache/seoul):
  OSM        osm/seoul-261211.osm.pbf                      (ODbL 1.0)
  parks      standard/std-15012890.json, seoul-open/OA-394 (xlsx), seoul-open/OA-15529 (SHP, EPSG:5174)
  landmarks  seoul-open/OA-22579 야경명소, standard/std-15021141 관광지, std-15017323 박물관미술관, seoul-open/OA-15480 공공도서관,
             OA-15481 작은도서관, OA-16021 공연장 인허가 (open ones; EPSG:5174), OA-22843 문화재 관리 현황 (부동산), OA-15446 서울미래유산;
             without coordinates: OA-21050·21051·21052 서울관광재단, OA-15272 박물관미술관 정보 (xlsx). OA-15487 문화공간 is KOGL Type 4 (2026-12-26): not used
  stops      public-data/15067528.bin (국토교통부 전국), seoul-open/OA-15067 (서울시 BIS)
Rules:
  park      public park and OSM park (leisure=park|garden|nature_reserve, or a name ending in 공원 on wood/grass/
            recreation ground/protected area): same name and the public point is inside the OSM polygon or within
            150 m of it; a similar name only within 10 m.
  landmark  public point and named OSM tourism/historic/tower/theatre/arts centre/place of worship/library:
            same name within 150 m; a similar name only within 10 m. 서울관광재단 and OA-15272 list an address only: the names are equal and
            the OSM object lies in the address's district (admin/HangJeongDong_ver20261001.geojson); its point is OSM's.
  stop      national row and OSM highway=bus_stop: within 8 m, or within 25 m with the same name; one national
            row per OSM stop (nearest pairs first).
            National vs Seoul BIS is measured by ARS number to show whether they are one source.
Same name: after dropping spaces, brackets and punctuation the names are equal, or one contains the other and the
shorter is not a bare kind word (공원, 미술관 ...). Similar name: difflib ratio >= 0.75. UPIS labels
'어린이공원(문배)' are read as '문배어린이공원'.
Usage: zone_places.py <seoul cache folder> <out folder> <zone name> <east from> <east to> <south from> <south to>
"""
import csv, difflib, hashlib, io, json, math, re, sys
from pathlib import Path
import openpyxl
import osmium
from pyproj import Transformer
from shapely.geometry import Point, Polygon, MultiPolygon, shape
from shapely.ops import transform as shp_transform
sys.path.insert(0, str(Path(__file__).parent))
from zipshp import readers

BASE, OUT, ZONE = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
TILES_E = range(int(sys.argv[4]), int(sys.argv[5]) + 1)
TILES_S = range(int(sys.argv[6]), int(sys.argv[7]) + 1)
TO5186 = Transformer.from_crs(4326, 5186, always_xy=True)
FROM5174 = Transformer.from_crs(5174, 4326, always_xy=True)
TO_M = lambda g: shp_transform(TO5186.transform, g)


def tile_of(lon, lat):
    e, n = TO5186.transform(lon, lat)
    return math.floor((e - 210240) / 960), math.floor((551040 - n) / 960)


def in_zone(lon, lat):
    try:
        lon, lat = float(lon), float(lat)
    except (TypeError, ValueError):
        return False
    if not (126.7 < lon < 127.3 and 37.4 < lat < 37.75):
        return False
    x, y = tile_of(lon, lat)
    return x in TILES_E and y in TILES_S


def norm(s):
    s = re.sub(r'\(.*?\)|\[.*?\]', '', str(s or ''))
    return re.sub(r'[\s·.,\-_/"\'()]+', '', s)


GENERIC = {'공원', '어린이공원', '근린공원', '소공원', '마을마당', '광장', '미술관', '박물관', '갤러리', '도서관', '극장', '기념관',
           '전시관', '아트홀', '아트센터', '화랑', '쉼터', '정류장'}


def agree(a, b):
    """'name' when equal or one contains the other (not a bare generic word), 'similar' when difflib ratio >= 0.75."""
    a, b = norm(a), norm(b)
    if len(a) < 2 or len(b) < 2:
        return None
    short = min(a, b, key=len)
    if a == b or ((a in b or b in a) and short not in GENERIC):
        return 'name'
    return 'similar' if difflib.SequenceMatcher(None, a, b).ratio() >= 0.75 else None


def label_name(label):
    """'어린이공원(문배)' -> '문배어린이공원' (UPIS labels put the kind first)."""
    m = re.match(r'^([^()]+)\((.+)\)$', label or '')
    return (m[2] if m[2].endswith(m[1]) else f'{m[2]}{m[1]}') if m else label


def metres(lon1, lat1, lon2, lat2):
    x1, y1 = TO5186.transform(lon1, lat1)
    x2, y2 = TO5186.transform(lon2, lat2)
    return math.hypot(x1 - x2, y1 - y2)


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def read_csv(p):
    with io.open(p, encoding='cp949', errors='replace', newline='') as f:
        yield from csv.DictReader(f)


# ---- OSM ----
osm_parks, osm_marks, osm_stops = [], [], []
MARK_KEYS = ('tourism', 'historic', 'man_made', 'amenity', 'building')
MARK_VALUES = {'tourism': {'attraction', 'museum', 'viewpoint', 'gallery', 'theme_park', 'zoo'},
               'historic': None, 'man_made': {'tower'}, 'amenity': {'theatre', 'arts_centre', 'place_of_worship', 'library'},
               'building': {'cathedral', 'church', 'temple', 'shrine'}}


def is_park(tags):
    if tags.get('leisure') in ('park', 'garden', 'nature_reserve'):
        return True
    named_park = (tags.get('name') or '').endswith('공원')
    return named_park and (tags.get('natural') in ('wood', 'scrub') or tags.get('landuse') in ('recreation_ground', 'grass', 'forest', 'village_green')
                           or tags.get('boundary') == 'protected_area')


def is_mark(tags):
    for k in MARK_KEYS:
        v = tags.get(k)
        if v and (MARK_VALUES[k] is None or v in MARK_VALUES[k]):
            return f'{k}={v}'
    return None


for o in osmium.FileProcessor(str(BASE / 'osm/seoul-261211.osm.pbf')).with_locations().with_areas():
    tags = dict(o.tags) if o.tags else {}
    name = tags.get('name')
    if o.is_node():
        if not o.location.valid() or not in_zone(o.location.lon, o.location.lat):
            continue
        lon, lat = o.location.lon, o.location.lat
        if tags.get('highway') == 'bus_stop' or (tags.get('public_transport') == 'platform' and tags.get('bus') == 'yes'):
            osm_stops.append({'id': f'n{o.id}', 'name': name, 'lon': lon, 'lat': lat})
        elif name and is_mark(tags):
            osm_marks.append({'id': f'n{o.id}', 'name': name, 'tag': is_mark(tags), 'lon': lon, 'lat': lat, 'geom': Point(lon, lat)})
        elif name and is_park(tags):
            osm_parks.append({'id': f'n{o.id}', 'name': name, 'tag': 'leisure=' + tags['leisure'], 'geom': Point(lon, lat)})
    elif o.is_area():
        if not name:
            continue
        park = is_park(tags)
        mark = is_mark(tags)
        if not (park or mark):
            continue
        polys = []
        for ring in o.outer_rings():
            pts = [(n.lon, n.lat) for n in ring if n.location.valid()]
            if len(pts) >= 4:
                polys.append(Polygon(pts))
        if not polys:
            continue
        geom = (MultiPolygon(polys) if len(polys) > 1 else polys[0]).buffer(0)
        c = geom.representative_point()
        if not any(in_zone(x, y) for x, y in [(c.x, c.y)] + [p.exterior.coords[0] for p in polys]):
            continue
        rid = ('w' if o.from_way() else 'r') + str(o.orig_id())
        item = {'id': rid, 'name': name, 'tag': ('park:' + ','.join(f'{k}={tags[k]}' for k in ('leisure', 'natural', 'landuse', 'boundary') if k in tags)) if park else mark, 'lon': c.x, 'lat': c.y, 'geom': geom}
        (osm_parks if park else osm_marks).append(item)

# ---- public parks ----
pub_parks = []
for r in json.loads((BASE / 'standard/std-15012890.json').read_text()):
    if in_zone(r.get('경도'), r.get('위도')):
        pub_parks.append({'source': 'std-15012890', 'id': r.get('관리번호'), 'name': r.get('공원명'), 'lon': float(r['경도']), 'lat': float(r['위도']),
                          'note': r.get('공원구분')})
wb = openpyxl.load_workbook(BASE / 'seoul-open/OA-394/서울시 주요 공원현황(2026 하반기).xlsx', read_only=True)
rows = list(wb.worksheets[0].iter_rows(values_only=True))
head = list(rows[2])
for row in rows[3:]:
    d = dict(zip(head, row))
    lon, lat = d.get('X좌표(WGS84)'), d.get('Y좌표(WGS84)')
    if in_zone(lon, lat):
        pub_parks.append({'source': 'OA-394', 'id': str(d.get('연번')), 'name': d.get('공원명'), 'lon': float(lon), 'lat': float(lat), 'note': d.get('지역')})
for _, rd in readers(next((BASE / 'seoul-open/OA-15529').glob('*.zip'))):
    for sr in rd.iterShapeRecords():
        g = shp_transform(FROM5174.transform, shape(sr.shape.__geo_interface__))
        c = g.representative_point()
        if in_zone(c.x, c.y):
            pub_parks.append({'source': 'OA-15529', 'id': sr.record['ID'], 'name': label_name(sr.record['LABEL']), 'lon': c.x, 'lat': c.y, 'note': '생활권계획 공원 면'})

# ---- public landmarks ----
pub_marks = []
for r in read_csv(next((BASE / 'seoul-open/OA-22579').glob('*.csv'))):
    if in_zone(r.get('경도'), r.get('위도')):
        pub_marks.append({'source': 'OA-22579', 'id': r['번호'], 'name': r['장소명'], 'lon': float(r['경도']), 'lat': float(r['위도']), 'note': r['분류']})
for num, key, kind in [('15021141', '관광지명', '관광지구분'), ('15017323', '시설명', '박물관미술관구분')]:
    for r in json.loads((BASE / f'standard/std-{num}.json').read_text()):
        if in_zone(r.get('경도'), r.get('위도')):
            pub_marks.append({'source': f'std-{num}', 'id': r.get(key), 'name': r.get(key), 'lon': float(r['경도']), 'lat': float(r['위도']), 'note': r.get(kind)})

for num in ('OA-15480', 'OA-15481'):
    for r in read_csv(next((BASE / 'seoul-open' / num).glob('*.csv'))):
        if in_zone(r.get('경도'), r.get('위도')):
            pub_marks.append({'source': num, 'id': r['도서관 일련번호'], 'name': r['도서관명'], 'lon': float(r['경도']), 'lat': float(r['위도']), 'note': r['도서관 구분명']})
for r in read_csv(next((BASE / 'seoul-open/OA-16021').glob('*.csv'))):
    if r['영업상태명'] == '영업/정상' and r['좌표정보(X)'].strip():
        lon, lat = FROM5174.transform(float(r['좌표정보(X)']), float(r['좌표정보(Y)']))
        if in_zone(lon, lat):
            # Each district numbers its own licences: 관리번호 alone repeats across districts.
            pub_marks.append({'source': 'OA-16021', 'id': r['개방자치단체코드'] + '-' + r['관리번호'], 'name': r['사업장명'], 'lon': lon, 'lat': lat, 'note': r['문화체육업종명']})

for r in read_csv(next((BASE / 'seoul-open/OA-22843').glob('*.csv'))):
    if r['동산구분'] == '부동산' and r['지정여부'] == 'Y' and in_zone(r['gps 경도'], r['gps 위도']):
        name = re.sub(r'^서울 ', '', r['문화재명'])
        pub_marks.append({'source': 'OA-22843', 'id': r['문화재번호'], 'name': {'성북동 최순우 가옥': '최순우 옛집'}.get(name, name),
                          'lon': float(r['gps 경도']), 'lat': float(r['gps 위도']), 'note': r['종목명칭']})
for r in read_csv(next((BASE / 'seoul-open/OA-15446').glob('*.csv'))):
    if r['공개여부'] == 'Y' and in_zone(r['x 좌표'], r['y 좌표']):
        pub_marks.append({'source': 'OA-15446', 'id': r['미래유산 ID'], 'name': r['미래유산명'], 'lon': float(r['x 좌표']), 'lat': float(r['y 좌표']), 'note': r['분야']})

# Names in the lists without coordinates that say the same place in other words, read one by one (2026-12-26): OSM name -> its name in the list.
SAID = {'세종문화회관 대극장': '세종문화회관', '사직단 전사청': '사직단', '동대문역사관1398': '동대문역사관', '리움': '리움 미술관',
        '아름다운청년 전태일기념관': '전태일기념관', '서서울미술관': '서울시립 서서울미술관', '송파나루공원 서울놀이마당': '서울놀이마당',
        '경기여고내경운박물관': '경기여자고등학교 경운박물관', '갤러리현대 신관': '갤러리 현대', '학고재': '갤러리 학고재', '목인박물관 목석원': '목인박물관',
        '국악박물관': '국립국악박물관', '서울대학교 미술관': '서울대학교 미술관 MoA', '서울아트센터 도암': '서울아트센터 도암갤러리'}
districts = {}
for row in json.loads((BASE / 'admin/HangJeongDong_ver20261001.geojson').read_text())['features']:
    if row['properties']['sgg'].startswith('11'):
        districts.setdefault(row['properties']['adm_nm'].split()[1], []).append(shape(row['geometry']).buffer(0))
listed = {}
for num in ('OA-21050', 'OA-21051', 'OA-21052'):
    for r in read_csv(next((BASE / 'seoul-open' / num).glob('*.csv'))):
        post = re.search(r'/KO[PN](\w+)', r['콘텐츠URL'] or '')
        gu = re.search(r'(?:^|\s)(\S+구)(?=\s|$)', r['신주소'] or r['주소'] or '')
        if post and gu and gu[1] in districts:
            listed.setdefault((norm(r['상호명']), gu[1]), {'source': num, 'id': post[1], 'name': ' '.join(r['상호명'].split())})
museums = iter(openpyxl.load_workbook(next((BASE / 'seoul-open/OA-15272').glob('*.xlsx')), read_only=True).worksheets[0].iter_rows(values_only=True))
head = next(museums)
for row in museums:
    r = dict(zip(head, row))
    gu = re.search(r'^서울\S*\s+(\S+구)(?=\s)', r['소재지도로명주소'] or '')
    if gu and gu[1] in districts:
        name = ' '.join(r['시설명'].split())
        listed.setdefault((norm(name), gu[1]), {'source': 'OA-15272', 'id': name, 'name': name})
visits = []
for o in osm_marks:
    name = norm(SAID.get(o['name'], o['name']))
    for gu, parts in districts.items():
        if (name, gu) in listed and any(part.contains(Point(o['lon'], o['lat'])) for part in parts):
            visits.append(({**listed[name, gu], 'lon': o['lon'], 'lat': o['lat']}, o))

# ---- stops ----
nat = []
for r in read_csv(BASE / 'public-data/15067528.bin'):
    if '서울' in (r.get('도시명') or '') and in_zone(r.get('경도'), r.get('위도')):
        nat.append({'source': '15067528', 'id': r['정류장번호'], 'ars': (r.get('모바일단축번호') or '').zfill(5), 'name': r['정류장명'],
                    'lon': float(r['경도']), 'lat': float(r['위도'])})
wb = openpyxl.load_workbook(next((BASE / 'seoul-open/OA-15067').glob('서울시버스정류소위치정보*.xlsx')), read_only=True)
rows = wb.worksheets[0].iter_rows(values_only=True)
head = next(rows)
bis = {}
for row in rows:
    d = dict(zip(head, row))
    bis[str(d['ARS_ID']).zfill(5)] = d


def nearest(item, pool, limit):
    best = None
    for o in pool:
        if 'geom' in o and not isinstance(o['geom'], Point):
            dist = 0.0 if o['geom'].contains(Point(item['lon'], item['lat'])) else TO_M(o['geom']).distance(TO_M(Point(item['lon'], item['lat'])))
        else:
            dist = metres(item['lon'], item['lat'], o['lon'] if 'lon' in o else o['geom'].x, o['lat'] if 'lat' in o else o['geom'].y)
        if dist <= limit and (best is None or dist < best[0]):
            best = (dist, o)
    return best


features, single = [], []


def feature(kind, main, other, dist, rule):
    x, y = tile_of(main['lon'], main['lat'])
    features.append({'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [round(main['lon'], 7), round(main['lat'], 7)]},
                     'properties': {'kind': kind, 'name': main['name'], 'tile': f'{x}_{y}', 'rule': rule,
                                    'sources': [{'source': main['source'], 'id': main['id'], 'name': main['name'], 'at': [round(main['lon'], 7), round(main['lat'], 7)]},
                                                {'source': 'osm', 'id': other['id'], 'name': other['name'], 'tag': other.get('tag'),
                                                 'distance_m': round(dist, 1)}]}})


for kind, pubs, pool, limit in [('park', pub_parks, osm_parks, 150), ('landmark', pub_marks, osm_marks, 150)]:
    for p in pubs:
        best = None
        for o in pool:
            how = agree(p['name'], o['name'])
            if not how:
                continue
            g = o['geom']
            dist = 0.0 if (not isinstance(g, Point) and g.contains(Point(p['lon'], p['lat']))) else TO_M(g).distance(TO_M(Point(p['lon'], p['lat'])))
            if dist <= (limit if how == 'name' else 10) and (best is None or (how, dist) < (best[2], best[0])):
                best = (dist, o, how)
        if best:
            feature(kind, p, best[1], best[0], f'이름 같음·{limit}m 안' if best[2] == 'name' else '이름 비슷함·10m 안')
        else:
            single.append({'kind': kind, **{k: p[k] for k in ('source', 'id', 'name', 'lon', 'lat')}})

for p, o in visits:
    feature('landmark', p, o, 0.0, '이름 같음·주소의 구 안')

stop_rows, pairs = [], []
for i, s_ in enumerate(nat):
    for j, o in enumerate(osm_stops):
        d = metres(s_['lon'], s_['lat'], o['lon'], o['lat'])
        if d <= 8 or (d <= 25 and o['name'] and agree(s_['name'], o['name']) == 'name'):
            pairs.append((d, i, j))
    b = bis.get(s_['ars'])
    stop_rows.append(round(metres(s_['lon'], s_['lat'], float(b['X좌표']), float(b['Y좌표'])), 2) if b else None)
used_i, used_j = set(), set()
for d, i, j in sorted(pairs):
    if i in used_i or j in used_j:
        continue
    used_i.add(i); used_j.add(j)
    feature('stop', nat[i], osm_stops[j], d, '8m 안 또는 25m 안·이름 같음 (한 OSM 정류장에 한 줄)')
for i, s_ in enumerate(nat):
    if i not in used_i:
        single.append({'kind': 'stop', **{k: s_[k] for k in ('source', 'id', 'name', 'lon', 'lat')}})

# merge park/landmark rows that point at the same OSM object: keep one feature, list every public source
merged = {}
for f in features:
    key = (f['properties']['kind'], f['properties']['sources'][-1]['id'])
    if f['properties']['kind'] == 'stop' or key not in merged:
        merged[key if f['properties']['kind'] != 'stop' else id(f)] = f
    else:
        merged[key]['properties']['sources'].insert(-1, f['properties']['sources'][0])
features = list(merged.values())

paired = [d for d in stop_rows if d is not None]
paired.sort()
stats = {'national_in_zone': len(nat), 'with_bis_ars': len(paired),
         'bis_distance_m': {'zero': sum(1 for d in paired if d == 0), 'le_1': sum(1 for d in paired if d <= 1),
                            'median': paired[len(paired) // 2] if paired else None, 'max': paired[-1] if paired else None}}
OUT.mkdir(parents=True, exist_ok=True)
(OUT / f'{ZONE}-places.geojson').write_text(json.dumps({'type': 'FeatureCollection', 'features': features}, ensure_ascii=False, indent=0))
(OUT / f'{ZONE}-single-source.json').write_text(json.dumps(single, ensure_ascii=False, indent=0))
inputs = ['osm/seoul-261211.osm.pbf', 'standard/std-15012890.json', 'standard/std-15021141.json', 'standard/std-15017323.json',
          'admin/HangJeongDong_ver20261001.geojson', 'public-data/15067528.bin'] + [str(p.relative_to(BASE)) for d in ('OA-394', 'OA-15529', 'OA-22579', 'OA-15480', 'OA-15481', 'OA-16021', 'OA-21050', 'OA-21051', 'OA-21052', 'OA-15272', 'OA-22843', 'OA-15446', 'OA-15067')
                                         for p in sorted((BASE / 'seoul-open' / d).iterdir()) if p.is_file()]
count = lambda k: sum(1 for f in features if f['properties']['kind'] == k)
manifest = {'zone': {'name': ZONE, 'grid': 'EPSG:5186 960m, origin E210240 N551040', 'tiles_east': [TILES_E[0], TILES_E[-1]], 'tiles_south': [TILES_S[0], TILES_S[-1]]},
            'rules': __doc__.split('Rules:')[1].split('Usage:')[0].strip(),
            'counts': {'park': count('park'), 'landmark': count('landmark'), 'stop': count('stop'),
                       'osm': {'park': len(osm_parks), 'landmark': len(osm_marks), 'stop': len(osm_stops)},
                       'public': {'park': len(pub_parks), 'landmark': len(pub_marks), 'stop': len(nat)},
                       'single_source': len(single)},
            'stop_independence': stats,
            'inputs': {p: sha(BASE / p) for p in inputs},
            'outputs': {}}
for name in (f'{ZONE}-places.geojson', f'{ZONE}-single-source.json'):
    manifest['outputs'][name] = {'bytes': (OUT / name).stat().st_size, 'sha256': sha(OUT / name)}
(OUT / f'{ZONE}-manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
print(json.dumps(manifest['counts'], ensure_ascii=False), json.dumps(stats, ensure_ascii=False))
