# ends.mjs가 찾은 끊긴 끝 가운데 OpenStreetMap 다리 길로 이어지는 짧은 곳을 목록으로 만든다.
#
#   python links.py <ends.mjs 결과.json> <sources.py 결과.pickle> game-map/tools/geography/deck-links.json
#
# 싣는 조건: 끊긴 자리부터 다리 길로 50m 안에 다른 상판(또는 다리가 끝나는 땅)이 있고, 두 높이를 잇는 경사가 8% 아래다.
import json, math, pickle, sys

ends, S = json.load(open(sys.argv[1])), pickle.load(open(sys.argv[2], 'rb'))
tags = {p['id']: p for _, p in S['osm']}
LONG, SLOPE = 50, .08
# 이었더니 작전 길이 나빠진 곳. 길 번호마다 까닭을 적고 잇지 않는다.
LEFT = {931397913: '양화대교 남쪽: 홍대→신림 길이 60초 막히고 9.0m 떨어진다', 392606190: '성동교: 회기→성수 길이 7,907m에서 7,521m로 바뀐다'}
DEFAULT = {'motorway': 3, 'trunk': 3, 'primary': 3, 'secondary': 2}


def number(value):
    try: return float(value)
    except (TypeError, ValueError): return None


found = []
for b in sorted(ends['breaks'], key=lambda b: (b.get('span') or {}).get('length', 0)):
    span = b.get('span')
    if b.get('onto') in LEFT: continue
    if not span or not b.get('deck') or span['length'] > LONG or len(span['path']) < 2: continue
    path, start, stop = span['path'], b['from'], span['to']
    run = sum(math.dist(p, q) for p, q in zip(path, path[1:]))
    if run < 1 or abs(stop - start) / max(run, span['length']) > SLOPE: continue
    mid = path[len(path) // 2]
    # 같은 틈을 양쪽에서 걸어 두 번 적은 것은 하나만 둔다.
    if any(math.dist(mid, f['path'][len(f['path']) // 2]) < 25 and abs((start + stop) - (f['y'][0] + f['y'][1])) < 3 for f in found): continue
    way = b['onto']
    t = tags.get(way) or tags.get(b['way']) or {}
    lanes = number(t.get('lanes')) or DEFAULT.get(t.get('kind'), 1)
    width = number(t.get('width')) or max(6.5, lanes * 3.5 + 3)
    found.append({'way': way, 'name': t.get('name'), 'from': b['deck'], 'to': span.get('deck'), 'kind': 'viaduct' if b['deck'].startswith('strip/') else 'bridge',
                  'width': round(width, 2), 'lanes': int(lanes), 'oneway': int(t.get('oneway') == 'yes'), 'y': [round(start, 2), round(stop, 2)], 'path': path})
found.sort(key=lambda f: (str(f['way']), f['path'][0]))
with open(sys.argv[3], 'w') as out:
    out.write('[\n' + ',\n'.join(json.dumps(f, ensure_ascii=False, separators=(',', ':')) for f in found) + '\n]\n')
print('이음', len(found))
for f in found: print(f['way'], f['name'] or '', f['from'], '→', f['to'], f['y'], round(sum(math.dist(p, q) for p, q in zip(f['path'], f['path'][1:]))), 'm', f['width'])
