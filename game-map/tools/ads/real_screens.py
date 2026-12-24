# 정본: [지상 광고판 자리](../../../SKY-ADS-CANON.md#지상-광고판-자리)
# 조사한 전광판·백화점 목록(출처 주소 포함)을 자리 도구가 읽는 파일로 옮긴다. 전광판은 위치·크기·출처 주소만 옮긴다. 매체 이름과 소개 글은 옮기지 않는다.
# python3 -I game-map/tools/ads/real_screens.py <조사 목록 .json> <상가정보 zip>   → game-map/tools/ads/seoul-real-screens.json
import collections, csv, io, json, pathlib, sys, zipfile

survey = json.loads(pathlib.Path(sys.argv[1]).read_text())
# 이름난 장소 가운데 전광판 규격과 점 좌표를 공개 자료에서 찾지 못한 곳. 도로명주소로 건물을 찾고 자리는 추론으로 적는다.
PLACES = [
    ('교보생명빌딩(광화문)', '종로구 종로 1'), ('한국프레스센터', '중구 세종대로 124'), ('조선일보사', '중구 세종대로21길 30'),
    ('서울고속버스터미널', '서초구 신반포로 194'), ('롯데월드몰', '송파구 올림픽로 300'), ('IFC몰', '영등포구 국제금융로 10'),
    ('왕십리역 비트플렉스', '성동구 왕십리광장로 17'), ('영등포 타임스퀘어', '영등포구 영중로 15'), ('신도림 테크노마트', '구로구 새말로 97'),
    ('강변 테크노마트', '광진구 광나루로56길 85'), ('용산전자상가', '용산구 청파로 74'), ('건대입구역 상가', '광진구 아차산로 243'),
]
wanted = {address for _, address in PLACES} | {'마포구 양화로 188'}
points = collections.defaultdict(list)
with zipfile.ZipFile(sys.argv[2]) as z:
    name = next(i for i in z.infolist() if '서울' in i.filename)
    for r in csv.DictReader(io.TextIOWrapper(z.open(name), 'utf-8-sig')):
        key = ' '.join(r['도로명주소'].split()[1:])
        if key in wanted: points[key].append((float(r['경도']), float(r['위도'])))
middle = lambda ps: [round(sorted(p[i] for p in ps)[len(ps) // 2], 7) for i in (0, 1)] if ps else None
urls = lambda item: list(dict.fromkeys(s['url'] for s in item['sources']))

screens, left = [], []
for item in survey['screens']:
    if item['lat'] is None or not item['size_m'] or '실내' in item['name'] or '예정' in item['status']: left.append(item['name']); continue
    kind = 'pole' if item['type'] == '기둥' or '미디어타워' in item['name'] else 'wall'  # 미디어타워는 광장에 따로 선 탑이다
    screens.append({'id': f'screen/{len(screens) + 1}', 'address': item['address'], 'point': [round(item['lon'], 7), round(item['lat'], 7)], 'type': kind, 'size': item['size_m'],
                    **({'wrap': True} if item['type'] == '미디어 외벽' or item['size_m'][0] > 24 else {}), 'basis': 'listed', 'sources': urls(item)})
for name, address in PLACES:
    if points[address]: screens.append({'id': f'place/{len(screens) + 1}', 'name': name, 'address': '서울 ' + address, 'point': middle(points[address]), 'type': 'wall', 'size': None, 'basis': 'place', 'sources': []})
    else: left.append(name)
stores = []
for item in survey['department_stores']:
    if item['status'].startswith('폐점'): continue
    point = [round(item['lon'], 7), round(item['lat'], 7)] if item['lat'] else middle(points[item['address'].removeprefix('서울 ')])
    if not point: left.append(item['name']); continue
    stores.append({'id': f'store/{len(stores) + 1}', 'name': item['name'], 'address': item['address'], 'point': point, 'screen': bool(item['has_screen']), 'sources': urls(item)})
out = pathlib.Path(__file__).with_name('seoul-real-screens.json')
# 지도 모형이 이미 그린 화면의 크기와 높이(model)는 손으로 적은 값이라 다시 쓸 때 그대로 옮긴다.
if out.exists():
    drawn = {s['sources'][0]: s['model'] for s in json.loads(out.read_text())['screens'] if 'model' in s}
    for s in screens:
        if s['sources'] and s['sources'][0] in drawn: s['model'] = drawn[s['sources'][0]]
out.write_text(json.dumps({'schemaVersion': 1, 'surveyed': '2026-12-24', 'stores': stores, 'screens': screens}, ensure_ascii=False, indent=1) + '\n')
print(len(stores), '백화점', collections.Counter(s['basis'] for s in screens), '남김', left)
