# 정본: [지상 광고판 자리](../../../SKY-ADS-CANON.md#지상-광고판-자리)
# 구청이 공개한 옥상간판 허가 목록과 기금조성 광고판 목록을 주소로 좌표에 맞춰 자리 도구가 읽는 한 파일로 쓴다.
# 상호는 옮기지 않는다. 좌표는 원본에 있으면 그대로, 없으면 소상공인 상가정보의 같은 주소 업소 좌표의 가운데 값을 쓴다.
# 업소가 없는 터(고속도로·강변 광고판)는 연속지적도의 필지 가운데를 쓴다.
# python3 -I game-map/tools/ads/rooftop_permits.py <받은 파일 폴더> <상가정보 zip> <연속지적도 .shp>   → game-map/tools/ads/seoul-rooftop-permits.json
import collections, csv, io, json, math, pathlib, re, struct, sys, zipfile

GU = '종로구 중구 용산구 성동구 광진구 동대문구 중랑구 성북구 강북구 도봉구 노원구 은평구 서대문구 마포구 양천구 강서구 구로구 금천구 영등포구 동작구 관악구 서초구 강남구 송파구 강동구'.split()
src, shops, parcels = pathlib.Path(sys.argv[1]), sys.argv[2], pathlib.Path(sys.argv[3])
portal = 'https://www.data.go.kr/data/{}/fileData.do'
# 파일, 출처, 구, 주소 열들, 규격 열, 허가일 열, 거르는 조건
LISTS = [
    ('f15115293.csv', portal.format(15115293), '강남구', ['광고물 표시 주소'], '규격', '허가(연장)일자', None),
    ('f15124236.csv', portal.format(15124236), '서초구', ['도로명주소', '지번주소'], '광고물규격', None, None),
    ('f15124285.csv', portal.format(15124285), '송파구', ['표시장소_도로명', '표시장소_지번'], '광고물규격', '연장신고일', None),
    ('f15123746.csv', portal.format(15123746), '동대문구', ['소재지'], '광고물규격(미터)', '허가신고일', None),
    ('f15124392.csv', portal.format(15124392), '관악구', ['소재지'], '광고물규격(미터)', '허가신고일', None),
    ('f15123636.csv', portal.format(15123636), '광진구', ['표시장소 도로명', '표시장소'], None, '허가일자', None),
    ('f15100274.csv', portal.format(15100274), '동작구', ['표시장소'], None, '허가신고일', '옥상간판'),
    ('more/mapo_15123848_rooftop.csv', portal.format(15123848), '마포구', ['설치건물소재지'], '설치크기(면적)', '허가일자', None),
]

def rows(path):
    raw = path.read_bytes()
    for code in ('utf-8-sig', 'cp949'):
        try: return list(csv.DictReader(io.StringIO(raw.decode(code))))
        except UnicodeDecodeError: pass
    raise ValueError(path)

def keys(text, gu):
    """주소에서 '강남구 언주로 703' 꼴과 '강남구 논현동 1-2' 꼴의 찾는 말을 뽑는다."""
    text = ' '.join(re.sub(r'[(),]', ' ', text).split())
    out = []
    for m in re.finditer(r'([가-힣0-9·.]+(?:로|길|대로))\s*(\d+(?:-\d+)?)(?!\s*길)', text): out.append(f'{gu} {m[1]} {m[2]}')
    for m in re.finditer(r'([가-힣0-9]+(?:동|가))\s+(산?\s?\d+(?:-\d+)?)', text): out.append(f'{gu} {m[1]} {m[2]}')
    return out

def faces(text):
    """면마다 [가로, 세로]. 규격 글에 여러 면이 이어 적혀 있다. 콜론 뒤 설명은 읽지 않는다."""
    if not text: return []
    head = re.split(r'[가-힣]*높이|지면|:', text)[0]
    return [[float(a), float(b)] for a, b in re.findall(r'(\d+(?:\.\d+)?)\s*[*xX×]\s*(\d+(?:\.\d+)?)', head)]

road, lot, dong = collections.defaultdict(list), collections.defaultdict(list), {}
with zipfile.ZipFile(shops) as z:
    name = next(i for i in z.infolist() if '서울' in i.filename)
    for r in csv.DictReader(io.TextIOWrapper(z.open(name), 'utf-8-sig')):
        dong[f"{r['시군구명']} {r['법정동명']}"] = r['법정동코드']
        try: at = (float(r['경도']), float(r['위도']))
        except ValueError: continue
        road[' '.join(r['도로명주소'].split()[1:])].append(at)
        lot[' '.join(r['지번주소'].split()[1:])].append(at)
middle = lambda points: [round(sorted(p[i] for p in points)[len(points) // 2], 7) for i in (0, 1)]
numbered = collections.defaultdict(dict)
for key, points in road.items():
    place, number = key.rsplit(' ', 1)
    if number.isdigit(): numbered[place][int(number)] = middle(points)
def locate(addresses, gu):
    for text in addresses:
        for key in keys(text, gu):
            for table, how in ((road, '도로명 주소'), (lot, '지번 주소')):
                if key in table:
                    points = table[key]
                    return middle(points), how
    # 업소가 없는 건물: 같은 길, 같은 쪽(홀짝) 앞뒤 가장 가까운 번호 둘 사이를 번호에 비례해 잇는다. 번호 차이는 한쪽 30까지.
    for text in addresses:
        for key in keys(text, gu):
            place, number = key.rsplit(' ', 1)
            if not number.split('-')[0].isdigit() or not re.search(r'(로|길)$', place): continue
            n = int(number.split('-')[0]); same = sorted((m, p) for m, p in numbered.get(place, {}).items() if (m - n) % 2 == 0 and abs(m - n) <= 30)
            low, high = [x for x in same if x[0] < n][-1:], [x for x in same if x[0] > n][:1]
            if low and high:
                (a, p), (b, q) = low[0], high[0]
                return [round(p[i] + (q[i] - p[i]) * (n - a) / (b - a), 7) for i in (0, 1)], f'같은 길 {a}번과 {b}번 사이'
    return None, None


def wgs84(east, north):
    """EPSG:5186(가로 메르카토르, GRS80, 원점 38°N 127°E, 200000·600000)을 경위도로 바꾼다."""
    a, f = 6378137.0, 1 / 298.257222101
    e2 = f * (2 - f); ep = e2 / (1 - e2); lat0 = math.radians(38)
    arc = lambda p: a * ((1 - e2 / 4 - 3 * e2**2 / 64 - 5 * e2**3 / 256) * p - (3 * e2 / 8 + 3 * e2**2 / 32 + 45 * e2**3 / 1024) * math.sin(2 * p) + (15 * e2**2 / 256 + 45 * e2**3 / 1024) * math.sin(4 * p) - 35 * e2**3 / 3072 * math.sin(6 * p))
    m, p = arc(lat0) + north - 600000, lat0
    for _ in range(8): p += (m - arc(p)) / (a * (1 - e2) / (1 - e2 * math.sin(p) ** 2) ** 1.5)
    t, c, n = math.tan(p) ** 2, ep * math.cos(p) ** 2, a / math.sqrt(1 - e2 * math.sin(p) ** 2)
    r, d = a * (1 - e2) / (1 - e2 * math.sin(p) ** 2) ** 1.5, (east - 200000) / n
    lat = p - n * math.tan(p) / r * (d * d / 2 - (5 + 3 * t + 10 * c - 4 * c * c - 9 * ep) * d**4 / 24)
    lon = (d - (1 + 2 * t + c) * d**3 / 6) / math.cos(p)
    return [round(127 + math.degrees(lon), 7), round(math.degrees(lat), 7)]

def parcel_centres(wanted):
    """PNU → 그 필지의 가장 큰 고리의 넓이 중심(경위도)."""
    found = {}
    with parcels.with_suffix('.dbf').open('rb') as dbf, parcels.with_suffix('.shx').open('rb') as shx, parcels.open('rb') as shp:
        head = dbf.read(32); count, start, width = struct.unpack('<IHH', head[4:12])
        at, fields = 1, {}
        while (d := dbf.read(32))[0] != 0x0D: fields[d[:11].split(b'\0')[0].decode()] = (at, d[16]); at += d[16]
        off, size = fields['PNU']
        for i in range(count):
            if i % 50000 == 0: dbf.seek(start + i * width); block = dbf.read(width * 50000)
            k = i % 50000 * width; pnu = block[k + off:k + off + size].decode('ascii', 'ignore').strip()
            if pnu not in wanted: continue
            shx.seek(100 + i * 8); offset, length = struct.unpack('>ii', shx.read(8))
            shp.seek(offset * 2 + 8); body = shp.read(length * 2)
            parts, points = struct.unpack('<ii', body[36:44]); starts = [*struct.unpack(f'<{parts}i', body[44:44 + 4 * parts]), points]
            xy = struct.unpack(f'<{2 * points}d', body[44 + 4 * parts:44 + 4 * parts + 16 * points])
            best = (0, None)
            for s, e in zip(starts, starts[1:]):
                x, y = xy[2 * s:2 * e:2], xy[2 * s + 1:2 * e:2]; ox, oy = x[0], y[0]
                cross = [((x[j] - ox) * (y[j + 1] - oy) - (x[j + 1] - ox) * (y[j] - oy)) for j in range(len(x) - 1)]; area = sum(cross) / 2
                if abs(area) > abs(best[0]): best = (area, (ox + sum((x[j] + x[j + 1] - 2 * ox) * c for j, c in enumerate(cross)) / (6 * area), oy + sum((y[j] + y[j + 1] - 2 * oy) * c for j, c in enumerate(cross)) / (6 * area)))
            if best[1]: found[pnu] = wgs84(*best[1])
    return found

items, missed = [], collections.Counter()
for file, url, gu, columns, size, date, only in LISTS:
    n = 0
    for r in rows(src / file):
        if only and r.get('광고물종류') != only: continue
        address = [' '.join((r.get(c) or '').split()) for c in columns]
        if not any(address): continue
        n += 1
        point, how = None, None
        if r.get('위도') and r.get('경도'): point, how = [float(r['경도']), float(r['위도'])], '원본 좌표'
        if not point: point, how = locate(address, gu)
        found = faces(r.get(size)) if size else []
        if not found and r.get('면적(m^2)'): found = []
        area = float(r['면적(m^2)']) if r.get('면적(m^2)') else None
        if not point: missed[gu] += 1
        items.append({'id': f"permit/{file.split('/')[-1].split('_')[0].split('.')[0].lstrip('f')}/{n}", 'gu': gu, 'type': '옥상간판', 'address': address[0], 'permitted': (r.get(date) if date else None) or None,
                      'faces': found, **({'areaM2': area} if area else {}), 'point': point, 'located': how, 'url': url})
n = 0
for r in rows(src / 'more/ooh_fund_billboards.csv'):
    if '서울' not in r['시도']: continue
    n += 1
    gu, address = r['시군구'], r['지번주소']
    point, how = locate([address], gu)
    if not point: missed['기금조성'] += 1
    items.append({'id': f'fund/{n}', 'gu': gu, 'type': '기금조성 광고판', 'address': address, 'road': r['구간'], 'digital': bool((r['디지털(6차 권역지도 PDF)'] or '').strip()), 'faces': [], 'point': point, 'located': how, 'url': 'https://www.ooh.or.kr/fund/fundList.do'})
for k, r in enumerate(rows(src / 'more/f15157636.csv'), 1):
    items.append({'id': f'led-notice/{k}', 'gu': '서초구', 'type': 'LED 전자게시대', 'address': r['지번주소'], 'name': r['명칭'], 'faces': [], 'point': [float(r['경도']), float(r['위도'])], 'located': '원본 좌표', 'url': portal.format(15157636)})
def pnu(item):
    for key in keys(item['address'], item['gu']):
        m = re.match(r'(.+(?:동|가)) (산?)\s?(\d+)(?:-(\d+))?$', key)
        if m and m[1] in dong: return f"{dong[m[1]]}{2 if m[2] else 1}{int(m[3]):04d}{int(m[4] or 0):04d}"
lots = {pnu(i): i for i in items if not i['point'] and pnu(i)}
centres = parcel_centres(set(lots))
for i in items:
    if not i['point'] and pnu(i) in centres: i['point'], i['located'] = centres[pnu(i)], '연속지적도 필지 가운데'
missed = collections.Counter(i['gu'] for i in items if not i['point'])
out = pathlib.Path(__file__).with_name('seoul-rooftop-permits.json')
out.write_text(json.dumps({'schemaVersion': 1, 'geocoder': '소상공인시장진흥공단 상가(상권)정보 서울 202609 https://www.data.go.kr/data/15083033/fileData.do', 'items': items}, ensure_ascii=False, indent=1) + '\n')
print(collections.Counter((i['gu'], i['type']) for i in items)); print('좌표 못 찾음', dict(missed), '/', len(items))
for i in items:
    if not i['point']: print(i['id'], i['gu'], i['address'])
