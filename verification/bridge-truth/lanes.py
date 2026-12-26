# 다리 위 찻길의 차선을 잰다. 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리
#
#   python lanes.py <decks.mjs 결과.ndjson> <sources.py 결과.pickle> <쓸 파일.json>
#
# OpenStreetMap 찻길을 4m마다 짚어 그 점을 싣는 상판을 찾고, 그 상판에 그 점을 덮는 나란한 차선 줄기가 있는지 본다.
# 없음: 상판에 줄기가 없다 · 끊김: 줄기는 있는데 그 자리를 덮지 않는다 · 어긋남: 덮는 줄기가 길과 20도 넘게 틀어졌다 · 넘침: 줄기가 난간에 닿는다
import collections, json, math, pickle, sys
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon

CAR = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'busway'}
STEP, ALONG, COVER = 4, math.cos(math.radians(20)), 1.5
rows = [json.loads(line) for line in open(sys.argv[1])]
S = pickle.load(open(sys.argv[2], 'rb'))
decks = []
for row in rows:
    if row['layer'] == 'bridge' and len(row['ring']) > 3:
        area = Polygon(row['ring'], row['holes']).buffer(0)
        decks.append({'key': row['key'], 'tile': row['tile'], 'name': row.get('name'), 'area': area, 'y': row['y'], 'flat': row['y'] - row['ground'][1] < 1.5, 'lanes': [(LineString(l['line']), l['width'], l['oneway']) for l in row['lanes'] if len(l['line']) > 1]})
    elif row['layer'] == 'strip' and not row['foot']:
        rowsL = row['line']
        ring = [(r[0], r[1]) for r in rowsL] + [(r[2], r[3]) for r in reversed(rowsL)]
        area = Polygon(ring).buffer(0)
        mid = LineString([((r[0] + r[2]) / 2, (r[1] + r[3]) / 2) for r in rowsL])
        wide = sorted(math.hypot(r[0] - r[2], r[1] - r[3]) for r in rowsL)[len(rowsL) // 2]
        decks.append({'key': 'strip/' + str(row['key']), 'tile': row['tile'], 'name': row.get('name'), 'area': area, 'strip': True, 'flat': False, 'lanes': [(mid, wide, bool(row['oneway']))], 'count': row['lanes'], 'wide': wide})
tree = STRtree([d['area'] for d in decks])


def heading(line, at):
    a, b = line.interpolate(max(0, at - 1)), line.interpolate(min(line.length, at + 1))
    n = math.hypot(b.x - a.x, b.y - a.y) or 1
    return (b.x - a.x) / n, (b.y - a.y) / n


ways = [(g, p, True) for g, p in S['osm']] + [(g, p, False) for g, p in S['roads']]
total, by, out = collections.Counter(), collections.defaultdict(collections.Counter), []
for line, p, over in ways:
    if p['rail'] or p['kind'] not in CAR or p.get('tunnel') not in (None, 'no', 'building_passage') or line.length < 1: continue
    n = max(1, round(line.length / STEP)); each = line.length / n; found = collections.defaultdict(collections.Counter)
    for k in range(n):
        at = (k + .5) * each; pt = line.interpolate(at); dx, dy = heading(line, at)
        hit = [decks[i] for i in tree.query(pt, predicate='within')]
        # 땅 위의 길은 땅에 붙은 상판이 덮을 때만 센다.
        if not over: hit = [d for d in hit if d['flat']]
        if not hit: continue
        best = None
        for d in hit:
            for lane, width, oneway in d['lanes']:
                gap = lane.distance(pt)
                if gap > width / 2 + COVER: continue
                s = lane.project(pt); ex, ey = heading(lane, s); straight = abs(dx * ex + dy * ey) >= ALONG
                if best is None or straight > best[0] or straight == best[0] and gap < best[1]: best = (straight, gap, d)
        # 여러 상판이 겹치면 길과 가장 잘 맞는 줄기로 본다.
        if best: state, deck = ('있음' if best[0] else '어긋남'), best[2]
        else: deck = min(hit, key=lambda d: d['area'].area); state = '끊김' if deck['lanes'] else '없음'
        found[deck['key']][state] += each
    for key, c in found.items():
        for state, m in c.items(): total['다리 길' if over else '땅 위 길', state] += m; by[key][state] += m
name = {d['key']: d for d in decks}
spill = {}
for d in decks:
    if d.get('strip'): continue
    m = 0
    for lane, width, _ in d['lanes']:
        body = lane.buffer(width / 2 - .3, cap_style='flat')
        if body.area: m += body.difference(d['area']).area / width
    if m > 3: spill[d['key']] = round(m)
bad = sorted(((round(sum(v for s, v in c.items() if s != '있음')), k) for k, c in by.items()), reverse=True)
narrow = [(round(d['wide'] / d['count'], 1), d['key'], d['tile'], d['name']) for d in decks if d.get('strip') and d['count'] and not 2.6 <= d['wide'] / d['count'] <= 5.5]
json.dump({'total': {'/'.join(k): round(v) for k, v in total.items()}, 'decks': {k: {'tile': name[k]['tile'], 'name': name[k]['name'], 'at': [round(name[k]['area'].centroid.x, 1), round(name[k]['area'].centroid.y, 1)], **{s: round(m) for s, m in by[k].items()}} for _, k in bad}, 'spill': spill, 'strips': narrow}, open(sys.argv[3], 'w'), ensure_ascii=False)
for k, v in sorted(total.items()): print(*k, round(v))
print('차선이 난간을 넘는 상판', len(spill), sum(spill.values()), 'm')
print('차로 폭이 2.6~5.5m 밖인 고가 상판', len(narrow))
for m, k in bad[:40]: print(m, k, name[k]['tile'], name[k]['name'], {s: round(v) for s, v in by[k].items()})
