"""Landmark evidence for a zone: OSM outline, GIS building (AL_D010) match and building-register title rows.

정본: [서울 원천](../../../../SOURCE-PIPELINE-CANON.md#서울-원천) · 기록: [서울 원천 수집](../../../../records/SEOUL-SOURCES-20261212.md)

For every requested name, the OSM way or relation with that exact name (or a listed alternative) whose
representative point lies in the zone box is taken; among several, the largest area (or longest bridge).
GIS buildings (vworld AL_D010 Seoul, EPSG:5186) are those whose outline overlaps the OSM outline (an OSM point
counts as a 40 m circle); the one whose name contains a gis_name word, else the largest overlap, is the match and up to three more are listed. When OSM has no
outline, GIS buildings in the box whose name or 동명 holds all parts of one gis_name entry give the outline.
A gis_id list fixes the outline to those GIS buildings. Bridges, gates, parks and sites take no GIS building or register row (해당 없음(건물 아님)).
Building-register title rows (서울 열린데이터광장 OA-22424) are joined by the matched buildings' lot (from the PNU),
keeping 주건축물 rows; rows whose 동명 equals the GIS 동명 come first, then by height. A landmark with neither
an OSM object nor a named GIS building in the box is written as 원천 없음. Memos come from the request (shape notes) and the OSM tags height, building:levels,
roof:shape, building:material, building:colour.
Usage: zone_landmarks.py <seoul cache> <request json> <out dir>
request json: {"<zone slug>": {"tiles": [e0, e1, s0, s1], "landmarks": [{"name": ..., "alt": [...], "kind": ..., "memo": ...}]}}
"""
import csv, io, json, sys
from pathlib import Path
import osmium
import shapefile
from pyproj import Transformer
from shapely.geometry import Polygon, LineString, Point, box as sbox
from shapely.strtree import STRtree

BASE, REQ, OUT = Path(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text()), Path(sys.argv[3])
TO = Transformer.from_crs(4326, 5186, always_xy=True).transform
W0, N0, T = 210240, 551040, 960
boxes = {z: sbox(W0 + r['tiles'][0] * T, N0 - (r['tiles'][3] + 1) * T, W0 + (r['tiles'][1] + 1) * T, N0 - r['tiles'][2] * T)
         for z, r in REQ.items()}
want = {}
for z, r in REQ.items():
    for i, lm in enumerate(r['landmarks']):
        for n in [lm['name'], *lm.get('alt', [])]:
            want.setdefault(n, []).append((z, i))
TAGS = ('height', 'building:levels', 'roof:shape', 'building:material', 'building:colour', 'bridge:structure', 'start_date')
found = {}
for o in osmium.FileProcessor(str(BASE / 'osm/seoul-261211.osm.pbf')).with_locations().with_areas():
    name = o.tags.get('name') if o.tags else None
    if name not in want:
        continue
    tags = dict(o.tags)
    if o.is_area():
        rings = [[TO(n.lon, n.lat) for n in r] for r in o.outer_rings()]
        rings = [r for r in rings if len(r) >= 4]
        if not rings:
            continue
        geom = Polygon(max(rings, key=lambda r: Polygon(r).area)).buffer(0)
        oid, size = ('way/' if o.from_way() else 'relation/') + str(o.orig_id()), geom.area
    elif o.is_way():
        pts = [TO(n.lon, n.lat) for n in o.nodes if n.location.valid()]
        if len(pts) < 2:
            continue
        geom = LineString(pts)
        oid, size = f'way/{o.id}', geom.length
    elif o.is_node() and o.location.valid():
        geom = Point(TO(o.location.lon, o.location.lat))
        oid, size = f'node/{o.id}', 0
    else:
        continue
    for z, i in want[name]:
        if not boxes[z].contains(geom.representative_point()):
            continue
        cur = found.get((z, i))
        if cur is None or size > cur['size']:
            found[(z, i)] = {'osm': oid, 'osm_name': name, 'size': size, 'geom': geom, 'tags': {k: tags[k] for k in TAGS if k in tags}}

# GIS buildings in the zone boxes
stem = BASE / 'vworld/AL_D010_11_20261209/AL_D010_11_20261209'
rd = shapefile.Reader(str(stem), encoding='cp949')
allbox = boxes[next(iter(boxes))]
for b in boxes.values():
    allbox = allbox.union(b)
FIELDS = ['A0', 'A2', 'A4', 'A9', 'A13', 'A16', 'A23', 'A24', 'A25', 'A26']
polys, recs = [], []
for sr in rd.iterShapeRecords(fields=FIELDS):
    sh = sr.shape
    if not sh.points or not allbox.intersects(sbox(*sh.bbox)):
        continue
    try:
        p = Polygon(sh.points[:sh.parts[1]] if len(sh.parts) > 1 else sh.points).buffer(0)
    except Exception:
        continue
    rec = sr.record.as_dict()
    pnu = str(rec['A2'])
    polys.append(p)
    recs.append({'id': f"{rec['A23']}-{rec['A0']}", 'pnu': pnu, 'name': rec['A24'] or None, 'block': rec['A25'] or None,
                 'heightM': rec['A16'] or None, 'floors': rec['A26'] or None, 'use': rec['A9'], 'approved': rec['A13'] or None,
                 'dong': rec['A4'], 'lot': (str(int(pnu[11:15])), str(int(pnu[15:19]))) if len(pnu) == 19 and pnu.isdigit() else None})
tree = STRtree(polys)
NOT_BUILDING = ('bridge', 'gate', 'park', 'site')


def says(rec, words):
    """A gis_name entry matches when all its space-separated parts appear in the GIS name or 동명."""
    text = f"{rec['name'] or ''} {rec['block'] or ''}"
    return any(all(part in text for part in w.split()) for w in words)


lots = set()
for z, r in REQ.items():
    for i, lm in enumerate(r['landmarks']):
        f = found.get((z, i))
        if lm.get('gis_id'):  # outline fixed to listed GIS buildings (an OSM point without an outline)
            chosen = [j for j, rec in enumerate(recs) if rec['id'] in lm['gis_id']]
            if chosen:
                geom = polys[chosen[0]]
                found[(z, i)] = {'osm': f['osm'] if f else '원천 없음', 'osm_name': f['osm_name'] if f else None, 'size': geom.area,
                                 'geom': geom, 'tags': f['tags'] if f else {}, 'outline': 'GIS건물통합정보 지정'}
            continue
        if (f and f['geom'].geom_type == 'Polygon') or not lm.get('gis_name'):
            continue
        named = [j for j in tree.query(boxes[z]) if says(recs[j], lm['gis_name']) and boxes[z].contains(polys[j].representative_point())]
        if named:
            named.sort(key=lambda j: -polys[j].area)
            geom = polys[named[0]]
            found[(z, i)] = {'osm': f['osm'] if f else '원천 없음', 'osm_name': f['osm_name'] if f else None, 'size': geom.area,
                             'geom': geom, 'tags': f['tags'] if f else {}, 'outline': 'GIS건물통합정보 이름·동명 일치'}
for key, f in found.items():
    lm = REQ[key[0]]['landmarks'][key[1]]
    if lm.get('kind') in NOT_BUILDING:
        f['gis'] = []
        f.setdefault('outline', 'OSM' if f['geom'].geom_type == 'Polygon' else ('OSM 선' if f['geom'].geom_type == 'LineString' else 'OSM 점(외곽 없음)'))
        continue
    words = lm.get('gis_name', [])
    point = f['geom'].geom_type == 'Point'
    g = f['geom'] if f['geom'].geom_type == 'Polygon' else f['geom'].buffer(40)
    hits = []
    for j in tree.query(g):
        a = polys[j].intersection(g).area
        named = says(recs[j], words)
        # an OSM point only takes the GIS building it stands in, or a named one within 40 m
        if a > 0 and (not point or named or polys[j].contains(f['geom'])):
            hits.append((named, a, {**recs[j], 'overlap_m2': round(a)}))
    hits.sort(key=lambda h: (not h[0], -h[1]))
    hits = [(h[1], h[2]) for h in hits]
    f['gis'] = [h[1] for h in hits[:4]]
    f.setdefault('outline', 'OSM' if f['geom'].geom_type == 'Polygon' else ('OSM 선' if f['geom'].geom_type == 'LineString' else 'OSM 점(외곽 없음)'))
    for h in f['gis']:
        if h['lot']:
            lots.add((h['dong'], h['lot']))

# building register title rows for those lots
reg = {}
with io.open(BASE / 'seoul-open/OA-22424/서울시 건축물대장 표제부.csv', encoding='cp949', errors='replace', newline='') as fh:
    for r in csv.DictReader(fh):
        k = (f"{r['시군구코드명']} {r['법정동코드명']}", (r['주지번'].lstrip('0') or '0', r['부지번'].lstrip('0') or '0'))
        if k in lots and r['주부속구분코드명'] == '주건축물':
            reg.setdefault(k, []).append({'address': r['대지위치'], 'dong_name': r['동명'] or None, 'floors_above': r['지상층수'] or None,
                                          'floors_below': r['지하층수'] or None, 'heightM': r['높이'] or None, 'use': r['주용도코드명'] or None,
                                          'structure': r['구조코드명'] or None, 'roof': r['지붕코드명'] or None, 'approved': r['사용승인일자'] or None})

OUT.mkdir(parents=True, exist_ok=True)
summary = {}
for z, r in REQ.items():
    rows = []
    for i, lm in enumerate(r['landmarks']):
        f = found.get((z, i))
        row = {'name': lm['name'], 'kind': lm.get('kind'), 'memo': lm.get('memo')}
        if not f:
            row.update({'osm': '원천 없음', 'outline': '원천 없음', 'gis': '원천 없음', 'register': '원천 없음'})
        else:
            c = f['geom'].representative_point()
            lon, lat = Transformer.from_crs(5186, 4326, always_xy=True).transform(c.x, c.y)
            row.update({'osm': f['osm'], 'osm_name': f['osm_name'], 'outline': f['outline'], 'lonlat': [round(lon, 6), round(lat, 6)], 'osm_tags': f['tags'],
                        'gis': f['gis'] or ('해당 없음(건물 아님)' if lm.get('kind') in NOT_BUILDING else '원천 없음')})
            regs, blocks = [], {g['block'] for g in (f['gis'] if isinstance(f['gis'], list) else []) if g['block']}
            for g in f['gis'] if isinstance(f['gis'], list) else []:
                for x in reg.get((g['dong'], tuple(g['lot'])) if g['lot'] else None, []):
                    if x not in regs:
                        regs.append(x)
            regs.sort(key=lambda x: (x['dong_name'] not in blocks, -float(x['heightM'] or 0)))
            row['register'] = regs[:4] or ('해당 없음(건물 아님)' if lm.get('kind') in NOT_BUILDING else '원천 없음')
        rows.append(row)
    (OUT / f'{z}-landmarks.json').write_text(json.dumps({'zone': z, 'tiles': r['tiles'], 'landmarks': rows}, ensure_ascii=False, indent=1))
    summary[z] = sum(1 for x in rows if x.get('lonlat')), len(rows)
print(json.dumps(summary, ensure_ascii=False))
