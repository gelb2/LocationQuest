"""Pick the landmarks a zone needs outside models for, as a request for zone_landmarks.py.

정본: [서울 원천](../../../../SOURCE-PIPELINE-CANON.md#서울-원천) · 기록: [서울 원천 수집](../../../../records/SEOUL-SOURCES-20261212.md#랜드마크-근거)

Per zone, in this order:
  1. survey places (서울관광 실태조사 2026-10 표 1) whose located point lies in the zone box;
  2. the zone's place-candidate landmarks whose OSM object is a way or relation (an outline), tourism/historic first,
     at most 8;
  3. named GIS buildings at least 100 m high, tallest first, at most 5 (one per name before the first space or
     digit run), with the outline fixed to that GIS building; a zone with fewer than 3 landmarks by then takes its
     tallest named buildings of 30 m and up until it has 3;
  4. named OSM bridges (bridge=yes, name ending in 교, with wikidata) owned by the zone.
Every landmark is owned by one zone only: the first zone, in the order given, whose box holds the tile of its
point (survey point, place-candidate point, GIS building centre, or the centre of all ways of a bridge's name).
Landmarks on a zone edge are placed this way.
Usage: zone_landmark_pick.py <seoul cache> <zones json [{slug, name, tiles}] in ownership order> <survey json> <out request json> [slugs to emit] [tile owner json]
A tile owner json ({"e_s": slug}, the remaining-district zones' own land) decides before the box order.
"""
import json, math, re, sys
from pathlib import Path
import osmium
import shapefile
from pyproj import Transformer
from shapely.geometry import box as sbox

BASE, ZONES, SURVEY, OUT = Path(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text()), json.loads(Path(sys.argv[3]).read_text()), Path(sys.argv[4])
EMIT = set(sys.argv[5].split(',')) if len(sys.argv) > 5 else {z['slug'] for z in ZONES}
TO = Transformer.from_crs(4326, 5186, always_xy=True).transform
W0, N0, T = 210240, 551040, 960
box = {z['slug']: sbox(W0 + z['tiles'][0] * T, N0 - (z['tiles'][3] + 1) * T, W0 + (z['tiles'][1] + 1) * T, N0 - z['tiles'][2] * T) for z in ZONES}
PARKS = {'월드컵공원', '북한산', '도봉산', '반포한강공원', '올림픽공원', '서울식물원', '노들섬', '세빛섬'}
OSM_NAME = {'고속터미널': '서울고속버스터미널', '잠실종합운동장': '서울종합운동장', '63스퀘어': '63빌딩'}


LAND = json.loads(Path(sys.argv[6]).read_text()) if len(sys.argv) > 6 else {}


def owner(x, y):
    e, s = math.floor((x - W0) / T), math.floor((N0 - y) / T)
    if f'{e}_{s}' in LAND:  # a zone's own land from zone_split.py
        return LAND[f'{e}_{s}']
    c = ((W0 + (e + .5) * T), (N0 - (s + .5) * T))
    for z in ZONES:
        if box[z['slug']].contains(sbox(c[0] - 1, c[1] - 1, c[0] + 1, c[1] + 1)):
            return z['slug']


req = {z['slug']: {'tiles': z['tiles'], 'landmarks': []} for z in ZONES}
seen = {z['slug']: set() for z in ZONES}


def add(slug, lm):
    if lm['name'] in seen[slug]:
        return
    seen[slug].add(lm['name'])
    req[slug]['landmarks'].append(lm)


# 1 survey places
for name, (lon, lat) in SURVEY['places'].items():
    x, y = TO(lon, lat)
    for z in [z for z in ZONES if z['slug'] == owner(x, y)]:
        if True:
            add(z['slug'], {'name': OSM_NAME.get(name, name), 'kind': 'park' if name in PARKS else 'building',
                            'memo': f"서울관광 실태조사 2026-10 방문 응답률 {SURVEY['rates'][name]}%", 'rule': 'survey'})
# 2 place-candidate landmarks with an OSM outline
for z in ZONES:
    p = BASE / 'places' / f"{z['slug']}-places.geojson"
    if not p.exists():
        continue
    cands = []
    for f in json.loads(p.read_text())['features']:
        pr = f['properties']
        osm = pr['sources'][-1]
        if pr['kind'] != 'landmark' or osm['id'][0] not in 'wr':
            continue
        x, y = TO(*f['geometry']['coordinates'])
        if owner(x, y) != z['slug']:
            continue
        tag = osm.get('tag') or ''
        rank = 0 if tag.startswith(('tourism', 'historic')) else 1
        cands.append((rank, osm['name'], 'site' if tag.startswith('historic') else 'building', tag))
    for rank, name, kind, tag in sorted(cands)[:8]:
        add(z['slug'], {'name': name, 'kind': kind, 'memo': f'장소 후보 랜드마크({tag})', 'rule': 'place'})
# 3 tall GIS buildings
rd = shapefile.Reader(str(BASE / 'vworld/AL_D010_11_20261209/AL_D010_11_20261209'), encoding='cp949')
tall = {z['slug']: [] for z in ZONES}
for sr in rd.iterShapeRecords(fields=['A0', 'A16', 'A23', 'A24']):
    h, name = sr.record['A16'], sr.record['A24']
    if not h or h < 30 or not name or not sr.shape.points:
        continue
    bb = sbox(*sr.shape.bbox)
    c = bb.centroid
    slug = owner(c.x, c.y)
    if slug:
        tall[slug].append((h, name, f"{sr.record['A23']}-{sr.record['A0']}"))
for slug, rows in tall.items():
    keys = set()
    for h, name, gid in sorted(rows, reverse=True):
        key = re.split(r'[\s\d]', name)[0] or name
        if key in keys:
            continue
        # 100 m and up, at most 5; a zone with fewer than 3 landmarks so far takes its tallest named buildings to 3
        if h < 100 and len(req[slug]['landmarks']) >= 3:
            break
        keys.add(key)
        add(slug, {'name': name, 'kind': 'building', 'memo': f'GIS 높이 {h}m 건물', 'gis_id': [gid], 'rule': 'tall'})
        if len(keys) == 5:
            break
# 4 bridges by the centre of all ways carrying the name
bridges = {}
for o in osmium.FileProcessor(str(BASE / 'osm/seoul-261211.osm.pbf'), osmium.osm.NODE | osmium.osm.WAY).with_locations():
    if not o.is_way():
        continue
    t = o.tags
    if t.get('bridge') != 'yes' or 'wikidata' not in t or not t.get('name', '').endswith('교'):
        continue
    bridges.setdefault(t['name'], []).extend(TO(n.lon, n.lat) for n in o.nodes if n.location.valid())
for name, pts in bridges.items():
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    slug = owner((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2)
    if slug:
        add(slug, {'name': name, 'kind': 'bridge', 'memo': '교량', 'rule': 'bridge'})

OUT.write_text(json.dumps({k: v for k, v in req.items() if k in EMIT}, ensure_ascii=False, indent=1))
print(json.dumps({k: len(v['landmarks']) for k, v in req.items() if k in EMIT}, ensure_ascii=False))
