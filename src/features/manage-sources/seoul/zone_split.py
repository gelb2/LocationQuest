"""Split the Seoul land not covered by the first ten zones into 5x5-tile zones and rank them by demand.

정본: [서울 원천](../../../../SOURCE-PIPELINE-CANON.md#서울-원천) · 기록: [서울 수요 순위](../../../../records/SEOUL-DEMAND-20261210.md#나머지-구)

Tiles are the EPSG:5186 960 m grid (origin E210240 N551040). A tile is Seoul's when its centre lies in a Seoul
administrative dong (admdongkor ver20261001, sido 11). Zones are 5x5 tiles. They are placed greedily:
  1. subway station groups in daily ridership order (2026-11 card data); a station opens a zone on the 5x5 box,
     among the 25 that contain its tile, holding the most Seoul tiles no zone covers yet, when that is at least 10;
  2. then any uncovered tile, the one whose 5x5 box holds the most uncovered Seoul tiles first, while that box
     holds at least 5;
  3. uncovered tiles left over (fewer than 5 in any box) join the zone whose centre is nearest.
A zone is named after the two busiest station groups on its land, or, without a station, after its district and
the largest park (standard data) on it. A zone's own land is the tiles it adds; demand is measured on that land only, so the first ten zones and
earlier zones are not counted twice.
Demand uses the same sources and scales as the 2026-12-10 ranking: November 2026 living population (all,
locals, short-stay foreigners) summed over dongs by the share of each dong's area inside the zone's land; daily
subway boardings plus alightings of station groups on that land; the Seoul tourism survey's October 2026
response rate of the best-answered survey place on that land. Population and trips are also scaled to the
2,880 m square (8.2944 km2) the first ranking used, and the score divides those by the first ranking's maxima
(75.0 %, 310,956 people, 1,119,125 trips) and averages the three. Street population (2026 Q2 dong walking
population / 91) is reported, not scored.
Usage: zone_split.py <demand data folder> <seoul cache folder> <out json>
"""
import csv, io, json, math, re, sys, zipfile
from pathlib import Path
from pyproj import Transformer
from shapely.geometry import box as sbox, shape, Point
from shapely.ops import transform as shp_transform, unary_union

DATA, SEOUL, OUT = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
TO = Transformer.from_crs(4326, 5186, always_xy=True).transform
FROM = Transformer.from_crs(5186, 4326, always_xy=True).transform
W0, N0, T = 210240, 551040, 960
DONE = {  # first ten zones, east from..to, south from..to
    '남산': (-14, -10, -2, 2), '종로·광화문': None, '강남역·신논현': (-11, -7, 4, 8), '동대문': (-12, -8, -3, 1),
    '홍대': (-20, -16, -2, 2), '삼성·코엑스': (-7, -3, 3, 7), '잠실': (-4, 0, 3, 7), '성수': (-9, -5, -1, 3),
    '여의도': (-20, -16, 1, 5), '이태원': (-14, -10, 0, 4)}
# 종로·광화문 region box (geodata/cities/seoul/regions.json) widened to 5x5 tiles around its centre tile.
# Survey places outside the first ten zones, with the lon/lat of the OSM object of that name (seoul-261211.osm.pbf).
SURVEY = {'도봉산': 1.3, '북악산': 1.6, '북악스카이웨이': 0.9, '북한산': 2.5, '청와대': 3.2, '독립문': 2.7,
          '월드컵공원': 3.5, '고속터미널': 6.9, '반포한강공원': 4.5, '세빛섬': 0.6, '가로수길': 8.5, '예술의전당': 2.3,
          '63스퀘어': 1.9, '고척스카이돔': 1.3, '노량진수산시장': 1.0, '건대입구': 6.2, '서울어린이대공원': 2.3,
          '국립중앙박물관': 7.3, '노들섬': 1.0, '전쟁기념관': 2.7, '올림픽공원': 2.4, '잠실종합운동장': 2.2,
          '서울식물원': 2.7, '은평한옥마을': 4.4, '경복궁': 51.9, '광장시장': 32.2, '북촌한옥마을': 25.2}
OSM_NAMES = {'도봉산': ['도봉산'], '북악산': ['북악산'], '북악스카이웨이': ['북악스카이웨이 팔각정', '북악팔각정', '북악스카이웨이'],
             '북한산': ['백운대'], '청와대': ['청와대'], '독립문': ['독립문'], '월드컵공원': ['월드컵공원'],
             '고속터미널': ['서울고속버스터미널', '고속터미널'], '반포한강공원': ['반포한강공원'], '세빛섬': ['세빛섬', '세빛둥둥섬'],
             '가로수길': ['가로수길', '신사동 가로수길'], '예술의전당': ['예술의전당'], '63스퀘어': ['63스퀘어', '63빌딩'],
             '고척스카이돔': ['고척스카이돔'], '노량진수산시장': ['노량진수산시장', '노량진 수산시장'], '건대입구': ['건대입구'],
             '서울어린이대공원': ['서울어린이대공원', '어린이대공원'], '국립중앙박물관': ['국립중앙박물관'], '노들섬': ['노들섬'],
             '전쟁기념관': ['전쟁기념관'], '올림픽공원': ['올림픽공원'], '잠실종합운동장': ['서울종합운동장', '잠실종합운동장'],
             '서울식물원': ['서울식물원'], '은평한옥마을': ['은평한옥마을'], '경복궁': ['경복궁'], '광장시장': ['광장시장'],
             '북촌한옥마을': ['북촌한옥마을']}
MAX = (75.0, 310956.0, 1119125.0)


def tile_of(x, y):
    return math.floor((x - W0) / T), math.floor((N0 - y) / T)


def tile_box(e0, e1, s0, s1):
    return sbox(W0 + e0 * T, N0 - (s1 + 1) * T, W0 + (e1 + 1) * T, N0 - s0 * T)


def read_csv(path):
    raw = path.read_bytes()
    for enc in ('utf-8-sig', 'cp949'):
        try:
            return list(csv.DictReader(io.StringIO(raw.decode(enc))))
        except UnicodeDecodeError:
            continue


# Seoul dongs in 5186
geo = json.loads((SEOUL / 'admin/HangJeongDong_ver20261001.geojson').read_text())
dongs = {}
for f in geo['features']:
    p = f['properties']
    if p['sido'] == '11':
        dongs[p['adm_cd2'][:8]] = {'name': p['adm_nm'], 'gu': p['sggnm'], 'shape': shp_transform(TO, shape(f['geometry'])).buffer(0)}
seoul = unary_union([d['shape'] for d in dongs.values()])
x0, y0, x1, y1 = seoul.bounds
tiles = set()
for e in range(math.floor((x0 - W0) / T), math.floor((x1 - W0) / T) + 1):
    for s in range(math.floor((N0 - y1) / T), math.floor((N0 - y0) / T) + 1):
        c = Point(W0 + (e + .5) * T, N0 - (s + .5) * T)
        if seoul.contains(c):
            tiles.add((e, s))

# 종로·광화문 centre from the region box
jb = [126.9745, 37.5685, 126.9885, 37.5785]
je, js = tile_of(*TO((jb[0] + jb[2]) / 2, (jb[1] + jb[3]) / 2))
DONE['종로·광화문'] = (je - 2, je + 2, js - 2, js + 2)
covered = set()
for r in DONE.values():
    covered |= {(e, s) for e in range(r[0], r[1] + 1) for s in range(r[2], r[3] + 1)}
left = tiles - covered

# demand inputs
living = {r['code']: r for r in read_csv(DATA / 'living-202611.csv')}
walk = {}
for r in read_csv(DATA / 'market-22178.csv'):
    if r['기준_년분기_코드'] == '20262':
        walk[r['행정동_코드']] = float(r['총_유동인구_수']) / 91
clean = lambda n: re.sub(r'\(.*?\)|역$', '', n.strip())
coords = {}
for r in read_csv(DATA / 'station-20261013.csv'):
    try:
        coords.setdefault(clean(r['역한글명칭']), []).append(TO(float(r['환승역X좌표']), float(r['환승역Y좌표'])))
    except ValueError:
        continue
stations = []
for r in read_csv(DATA / 'subway-seoul-202611.csv'):
    pts = coords.get(clean(r['name']))
    if pts:
        x = sum(p[0] for p in pts) / len(pts); y = sum(p[1] for p in pts) / len(pts)
        if seoul.contains(Point(x, y)):
            stations.append({'name': r['name'], 'daily': float(r['daily']), 'xy': (x, y)})
stations.sort(key=lambda s: -s['daily'])

# survey places located through OSM names
import osmium
want = {n: k for k, ns in OSM_NAMES.items() for n in ns}
found = {}
for o in osmium.FileProcessor(str(SEOUL / 'osm/seoul-261211.osm.pbf')).with_locations().with_areas():
    name = o.tags.get('name') if o.tags else None
    if name not in want or want[name] in found:
        continue
    if o.is_node() and o.location.valid():
        found[want[name]] = TO(o.location.lon, o.location.lat)
    elif o.is_area():
        rings = [[(n.lon, n.lat) for n in r] for r in o.outer_rings()]
        if rings and len(rings[0]) > 3:
            from shapely.geometry import Polygon
            c = Polygon(rings[0]).representative_point()
            found[want[name]] = TO(c.x, c.y)

# parks for naming leftover zones
parks = []
for r in json.loads((SEOUL / 'standard/std-15012890.json').read_text()):
    try:
        parks.append((float(str(r.get('공원면적', 0)).replace(',', '') or 0), r['공원명'], TO(float(r['경도']), float(r['위도']))))
    except (KeyError, ValueError):
        continue
parks.sort(reverse=True)


def gu_of(b):
    share = {}
    for d in dongs.values():
        a = d['shape'].intersection(b).area
        if a:
            share[d['gu']] = share.get(d['gu'], 0) + a
    return sorted(share, key=lambda g: -share[g])


def demand(b):
    k = 8.2944e6 / b.area
    pop = loc = short = wk = 0.0
    for code, d in dongs.items():
        a = d['shape'].intersection(b).area
        if not a:
            continue
        f = a / d['shape'].area
        if code in living:
            pop += f * float(living[code]['pop']); loc += f * float(living[code]['locals']); short += f * float(living[code]['short'])
        wk += f * walk.get(code, 0)
    inside = [s for s in stations if b.contains(Point(s['xy']))]
    rail = sum(s['daily'] for s in inside)
    places = sorted(((SURVEY[k], k) for k, xy in found.items() if b.contains(Point(xy))), reverse=True)
    tour, label = places[0] if places else (0.0, '')
    score = (tour / MAX[0] + pop * k / MAX[1] + rail * k / MAX[2]) * 100 / 3
    return {'area_km2': round(b.area / 1e6, 2), 'tourism_label': label, 'tourism': tour, 'pop': round(pop), 'locals': round(loc),
            'short': round(short), 'rail': round(rail), 'pop_sq': round(pop * k), 'rail_sq': round(rail * k), 'walk': round(wk),
            'stations': [s['name'] for s in sorted(inside, key=lambda s: -s['daily'])[:3]], 'score': round(score, 2)}


zones, cover = [], set()
five = lambda e, s: {(a, b) for a in range(e - 2, e + 3) for b in range(s - 2, s + 3)}


def land(ts):
    return unary_union([tile_box(e, e, s, s) for e, s in ts]).intersection(seoul)


def add(name, e, s, kind):
    new = (five(e, s) & left) - cover
    cover.update(new)
    lon, lat = FROM(W0 + (e + .5) * T, N0 - (s + .5) * T)
    zones.append({'name': name, 'kind': kind, 'tiles': (e - 2, e + 2, s - 2, s + 2), 'centre': [round(lon, 6), round(lat, 6)],
                  'new': sorted(new), 'new_tiles': len(new)})


for st in stations:
    e, s = tile_of(*st['xy'])
    options = [(len((five(a, b) & left) - cover), -abs(a - e) - abs(b - s), a, b) for a in range(e - 2, e + 3) for b in range(s - 2, s + 3)]
    n, _, a, b = max(options)
    if n >= 10:
        add(st['name'], a, b, 'station')
while True:
    rest = left - cover
    if not rest:
        break
    best = max(rest, key=lambda t: (len({(a, b) for a in range(t[0] - 2, t[0] + 3) for b in range(t[1] - 2, t[1] + 3)} & rest), -t[0], -t[1]))
    n = len({(a, b) for a in range(best[0] - 2, best[0] + 3) for b in range(best[1] - 2, best[1] + 3)} & rest)
    if n < 5:
        break
    b = land((five(*best) & rest))
    park = next((re.sub(r'\s+', '', p[1]) for p in parks if b.contains(Point(p[2]))), None)
    add(f"{gu_of(b)[0]} {park}" if park else f'{gu_of(b)[0]} {best[0]}_{best[1]}', best[0], best[1], 'park')

for t in sorted(left - cover):
    z = min(zones, key=lambda z: abs(z['tiles'][0] + 2 - t[0]) + abs(z['tiles'][2] + 2 - t[1]))
    z['new'].append(t); z['new_tiles'] += 1; z.setdefault('joined', []).append(t)
for z in zones:
    b = land(z['new'])
    z['gu'] = gu_of(b)[:3]
    z.update(demand(b))
    z['opened_by'] = z['name']
    if z['stations']:  # named after the two busiest station groups on its own land
        z['name'] = '·'.join(z['stations'][:2])
    z['land'] = sorted(z.pop('new'))
zones.sort(key=lambda z: -z['score'])
OUT.write_text(json.dumps({'seoul_tiles': len(tiles), 'first_ten_tiles': len(tiles & covered), 'left_tiles': len(left),
                           'survey_places_found': {k: FROM(*v) for k, v in found.items()},
                           'zones': zones}, ensure_ascii=False, indent=1))
print(len(tiles), len(tiles & covered), len(left), len(zones))
