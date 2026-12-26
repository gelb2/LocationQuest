import sys, json, pickle
from collections import Counter, defaultdict
src = open(__import__('pathlib').Path(__file__).with_name('measure.py')).read().split("# 1)")[0]
exec(src)
hit = pickle.load(open('result.json.pickle', 'rb'))
diag = json.load(open(sys.argv[2]))['buildings']
mine = {(h['tile'], h['id']): h for h in hit}
both = [d for d in diag if (d['tile'], d['id']) in mine]
print('진단 목록', len(diag), '다시 잰 목록에 있음', len(both))
print('진단 갈래 x 새 갈래', sorted(Counter((d['kind'], mine[d['tile'], d['id']].get('cause')) for d in both).items(), key=str))
r = [mine[d['tile'], d['id']] for d in both]
print('진단 목록 face_남음', sum(h['face'] > .5 for h in r), 'painted', sum(h['painted'] > .5 for h in r))
c = [mine[d['tile'], d['id']] for d in both if d['kind'] == '가운데 선이 지남']
print('진단 선 갈래', len(c), Counter(h.get('cause') for h in c))
print('표본', sorted(Counter((d['sample']['verdict'], mine[d['tile'], d['id']].get('cause', '폭'), mine[d['tile'], d['id']]['face'] > .5) for d in both if 'sample' in d).items(), key=str))
for cause in set(h.get('cause') for h in hit if h['through']):
    y = [h['year'] for h in hit if h.get('cause') == cause]
    print(cause, len(y), '연도없음', sum(not v for v in y), '2020~', sum(bool(v) and v >= 2020 for v in y), '2024~', sum(bool(v) and v >= 2024 for v in y))
# 지금 칠해지는 것이 어디에서 오는가
by = defaultdict(list)
for h in hit: by[h['tile']].append(h)
src_count = Counter(); ids = Counter(); rec = Counter(); clip = 0
for key, rows in by.items():
    mob, street, b = layer(key, 'mobility'), layer(key, 'street'), layer(key, 'structures').get('buildings', [])
    geo = {x['id']: poly(x) for x in b if len(x['ring']) > 3}
    surf = [x for x in street.get('roadSurfaces', []) if x['role'] != 'sidewalk' and len(x['ring']) > 3]
    for x in surf: ids[x['id'].split('/')[1]] += 1
    surf = [poly(x) for x in surf] + [poly(x) for x in street.get('crosswalks', [])]
    opened = [poly(x) for x in mob['roads'] if not x.get('recorded') and x.get('source') == 'osm' and x['role'] not in PATHS and len(x['ring']) > 3]
    lanes = [x for x in mob['roads'] if x['role'] in LANES and len(x['ring']) > 3]
    s, o = union_all(surf), union_all(opened)
    for h in rows:
        g = geo[h['id']]
        a, c = g.intersection(s).area/g.area, g.intersection(o).area/g.area
        if h['painted'] > .5: src_count['실측면만으로' if a > .5 else '고정 폭 띠만으로' if c > .5 else '둘을 합쳐'] += 1
        covering = [x for x in lanes if poly(x).intersects(g)]
        rec['모두 recorded' if all(x.get('recorded') for x in covering) else '하나도 아님' if not any(x.get('recorded') for x in covering) else '섞임'] += 1
print('칠해지는 원인', src_count, '면 id', ids.most_common(6)); print('덮는 길 recorded', rec)
