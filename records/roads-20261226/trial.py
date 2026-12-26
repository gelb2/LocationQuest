"""다섯 조각의 작은 시험: 벗어난 가운데 선을 수치지도 중심선으로 옮기고 칠을 다시 만든다."""
import sys, json, math
sys.argv = [sys.argv[0], sys.argv[1]]
src = open(__import__('pathlib').Path(__file__).with_name('measure.py')).read()
exec(src.split("# 1)")[0])
from shapely.geometry import Point, MultiLineString
C_ = C
exec("def reader" + src.split("def reader")[1].split("N = C/")[0].replace("wtree.query", "wtree.query"))
want = [box(centre(k)[0]-520, centre(k)[1]-520, centre(k)[0]+520, centre(k)[1]+520) for k in FIVE.values()]; wtree = STRtree(want); hit = [0]
N = C/'ngii/continuous-5000-2024'
nz = lambda code: N/f'(B021)연속수치지도(서울특별시)_{code}.zip'
face = load(reader(nz('N3A_A0010000')), 5179, ['SCLS'])
mid = load(reader(nz('N3L_A0020000')), 5179, ['RVWD'])
def near(src, g):
    return [src[0][i] for i in src[1].query(g, predicate='intersects')]
def tangent(line, d):
    a, b = line.interpolate(max(0, d-1.5)), line.interpolate(min(line.length, d+1.5))
    n = math.hypot(b.x-a.x, b.y-a.y) or 1
    return (b.x-a.x)/n, (b.y-a.y)/n
out = {}; total = Counter()
for name, key in FIVE.items():
    frame = box(centre(key)[0]-480, centre(key)[1]-480, centre(key)[0]+480, centre(key)[1]+480)
    mob, street, bl = layer(key, 'mobility'), layer(key, 'street'), layer(key, 'structures').get('buildings', [])
    houses = [world(poly(b), key) for b in bl if len(b['ring']) > 3]; htree = STRtree(houses)
    f = union_all(near(face, frame.buffer(30))); 
    lanes = [r for r in mob['roads'] if r['role'] in LANES and len(r['ring']) > 3]
    c = Counter(); before, after = [], []; bands = []; dropped = 0; moved_of = {}
    for r in lanes:
        width = r['widthM']
        for l in r.get('centerlines', []):
            if len(l) < 2: continue
            line = world(LineString(l), key)
            n = max(1, math.ceil(line.length/2)); pts, kinds = [], []
            for i in range(n+1):
                d = line.length*i/n; p = line.interpolate(d); t = tangent(line, d)
                q, kind = p, '면 위'
                if not f.covers(p):
                    best = None
                    for k in mid[1].query(p.buffer(12), predicate='intersects'):
                        m = mid[0][k]; dm = m.project(p); s = m.interpolate(dm); u = tangent(m, dm)
                        dist = s.distance(p)
                        if dist <= 12 and abs(t[0]*u[0]+t[1]*u[1]) > .82 and (best is None or dist < best[0]) and not any(houses[j].contains(s) for j in htree.query(s)):
                            best = (dist, s)
                    if best: q, kind = best[1], '옮김'
                    else: kind = '실측 길 없음'
                pts.append((q.x, q.y)); kinds.append(kind)
                c[kind] += line.length/(n+1)
                endkey = (round(p.x, 1), round(p.y, 1))
                if i in (0, n): moved_of.setdefault(endkey, []).append((q.x, q.y))
            new = LineString(pts)
            before.append(line); after.append(new)
            c['8m 넘게 벌어진 자리'] += sum(math.dist(a, b) > 8 for a, b in zip(pts, pts[1:]))
            # 칠: 실측 면이 없는 토막만 띠로 남기고 건물을 뺀다
            run = []
            for pt, kind in zip(pts+[None], kinds+[None]):
                if kind == '실측 길 없음': run.append(pt); continue
                if len(run) > 1: bands.append(LineString(run).buffer(width/2, cap_style='flat'))
                run = []
    c['갈림점 어긋남'] = sum(1 for v in moved_of.values() if len(v) > 1 and max(math.dist(v[0], x) for x in v) > 1)
    c['갈림점'] = sum(1 for v in moved_of.values() if len(v) > 1)
    crossed = lambda lines: {j for x in lines for j in htree.query(x, predicate='intersects') if not houses[j].buffer(-.5).is_empty and houses[j].buffer(-.5).intersects(x)}
    a, b = crossed(before), crossed(after)
    paved = [world(poly(r), key) for r in street.get('roadSurfaces', []) if r['role'] != 'sidewalk' and len(r['ring']) > 3] + [world(poly(r), key) for r in street.get('crosswalks', [])]
    other = [world(poly(r), key) for r in mob['roads'] if not r.get('recorded') and r.get('source') == 'osm' and r['role'] not in PATHS | LANES and len(r['ring']) > 3]
    now = paved + other + [world(poly(r), key) for r in lanes if not r.get('recorded')]
    band = union_all(bands).difference(union_all(houses))
    new = union_all(paved + other + [band])
    cur = union_all(now)
    lane_u = union_all([world(poly(r), key) for r in lanes])
    def half(cover): return sum(h.area > 0 and h.intersection(lane_u).area > .5*h.area and h.intersection(cover).area > .5*h.area for h in houses)
    c['선이 지나는 건물 지금'], c['선이 지나는 건물 뒤'], c['새로 지나는 건물'] = len(a), len(b), len(b-a)
    c['칠 위 건물 지금'], c['칠 위 건물 뒤'] = half(cur), half(new)
    c['가운데선m'] = sum(x.length for x in before)
    out[name] = {k: round(v) for k, v in c.items()}; total.update(out[name])
out['합'] = dict(total)
json.dump(out, open('trial.json', 'w'), ensure_ascii=False, indent=1); print(json.dumps(out, ensure_ascii=False, indent=1))
