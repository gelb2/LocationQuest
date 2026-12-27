# 50m가 넘거나 links.py의 규칙에 들지 않는 이음을 하나씩 확인해 목록에 더한다. links.py 다음에 돌린다.
# 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리
#
#   uv run verification/bridge-truth/long-links.py <OSM 파일> game-map/tools/geography/deck-links.json
#
# 선은 OpenStreetMap에 다리로 적힌 길, 양 끝의 높이는 게임의 상판이나 땅, 폭은 이어지는 상판의 폭이다. 좌표는 도시 격자(동, 남 m)로 적는다.
# 하나마다 양 끝의 높이, 경사, 밑을 지나는 길을 보고 정했다. `level`은 시작부터의 거리와 높이이고, 그 사이는 고르게 잇는다. `carries`는 높이를 지키는 앞부분 밑의 간선도로를 전차가 지나갈 만큼 낮추라는 표시, `open`은 연결로가 갈라지거나 붙어 난간을 비우는 쪽과 거리다.
# /// script
# dependencies = ["osmium==4.0.2", "pyproj==3.7.1"]
# ///
import json, math, sys

import osmium
from pyproj import Transformer

WEST, NORTH = 210240, 551040
LONG = [
    # 양화대교 남쪽: 서울시 상판 180이 끝난 자리에서 두 방향의 다리 길이 315m를 더 간다. 노들로 두 줄을 지나 100m까지 높이를 지키고 4.2%로 내려온다.
    {'ways': [270338459, 538875750], 'beside': [270344239], 'name': '양화대교', 'start': (-19063, 2203), 'end': (-19234.9, 2476.4), 'from': 'bridges/180', 'to': None, 'width': 34, 'lanes': 8, 'oneway': 0, 'carries': 1, 'open': [['left', 0, 38]], 'level': [(0, 23.15), (104, 23.15), (322, 13.95)]},
    # 올림픽대교 남쪽: 상판 59와 강동대로 고가 사이. 위로 지나는 연결 고가(26.2m)를 지난 뒤에 오른다.
    {'ways': [85983767], 'name': '올림픽대교', 'start': (-614.3, 3281.0), 'end': (-725, 3146.5), 'from': 'strip/65114382', 'to': 'bridges/59', 'width': 14.2, 'lanes': 3, 'oneway': 1, 'open': [['right', 150, 174]], 'level': [(0, 22.92), (48, 20.08), (174, 20.08)]},
    {'ways': [85983771, 85983772], 'name': '올림픽대교', 'start': (-736, 3156.3), 'end': (-624.3, 3291.4), 'from': 'bridges/59', 'to': 'strip/85983772', 'width': 14.2, 'lanes': 3, 'oneway': 1, 'level': [(0, 20.08), (124, 20.08), (173, 22.92)]},
    # 복정 나들목: 국토지리정보원 면 1545는 한 높이(29.7m)로 적혔고, 두 길은 42m의 고가에서 땅까지 내려온다.
    {'ways': [1313783494], 'name': None, 'start': (1435.9, 9827.4), 'end': (1390.1, 9540.1), 'from': None, 'to': 'strip/908687233', 'width': 10.8, 'lanes': 2, 'oneway': 1, 'level': [(0, 25.05), (1, 42.13)]},
    {'ways': [908687237], 'name': None, 'start': (1387.7, 9560.3), 'end': (1423, 9821), 'from': 'strip/908687232', 'to': None, 'width': 10.8, 'lanes': 2, 'oneway': 1, 'level': [(0, 40.66), (1, 25.1)]},
    # 상판과 가까운 고가 끝(lift-decks.mjs의 PINS가 상판 높이에 맞춘다) 사이의 짧은 틈.
    {'ways': [37381446], 'name': '월드컵대교', 'start': (-20164.5, -247.5), 'end': (-20173.2, -239.7), 'from': 'bridges/ngii-bridge_area/A0070000-14', 'to': 'strip/153043550', 'width': 6.5, 'lanes': 1, 'oneway': 1, 'y': (19.9, 19.9)},
    {'ways': [1056163918, 1276769699], 'name': '고덕토평대교', 'start': (3271, -1080), 'end': (3287, -1056.2), 'from': 'strip/1056163918', 'to': 'bridges/ngii-bridge_area/A0070000-1289', 'width': 13.5, 'lanes': 3, 'oneway': 1, 'y': (18.99, 18.99)},
    # 동작대교 남쪽의 반대 방향. links.py는 25m 안의 나란한 이음을 같은 틈으로 보고 하나만 둔다.
    {'ways': [1571979561], 'name': '동작대교', 'start': (-11735.8, 4777), 'end': (-11741.5, 4811), 'from': 'bridges/ngii-bridge_area/A0070000-542', 'to': 'bridges/257', 'width': 17, 'lanes': 4, 'oneway': 1, 'y': (15.17, 13.02)},
    # 여의도 노들로 연결로: 땅이 상판 높이까지 올라온 자리에서 상판 172까지.
    {'ways': [299177442], 'name': None, 'start': (-18441.5, 2730), 'end': (-18434.3, 2773), 'from': None, 'to': 'bridges/172', 'width': 6.5, 'lanes': 1, 'oneway': 1, 'y': (13.93, 13.7)},
]


def lines(path, wanted):
    to, found = Transformer.from_crs('EPSG:4326', 'EPSG:5186', always_xy=True), {}
    for way in osmium.FileProcessor(path).with_locations().with_filter(osmium.filter.KeyFilter('bridge')):
        if way.is_way() and way.id in wanted:
            assert way.tags.get('bridge') != 'no', way.id
            found[way.id] = [(x - WEST, NORTH - y) for x, y in (to.transform(n.lon, n.lat) for n in way.nodes)]
    return found


def joined(parts):
    line = list(parts[0])
    for part in parts[1:]:
        assert math.dist(line[-1], part[0]) < .1
        line += part[1:]
    return line


def foot(line, p):
    """꺾은선에서 점에 가장 가까운 자리: (거리, 시작부터의 거리, 점)."""
    best, run = (math.inf, 0, None), 0
    for a, b in zip(line, line[1:]):
        dx, dz, long = b[0] - a[0], b[1] - a[1], math.dist(a, b)
        t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (long * long or 1)))
        q = (a[0] + dx * t, a[1] + dz * t)
        best = min(best, (math.dist(p, q), run + long * t, q))
        run += long
    return best


def cut(line, start, end, gap):
    """`start`에서 `end`까지 `gap`m마다 짚은 점. 길이 적힌 방향과 반대여도 된다."""
    a, b = foot(line, start)[1], foot(line, end)[1]
    count = max(1, round(abs(b - a) / gap))
    marks, run = [a + (b - a) * i / count for i in range(count + 1)], [0]
    for p, q in zip(line, line[1:]): run.append(run[-1] + math.dist(p, q))
    out = []
    for s in marks:
        i = next((i for i in range(1, len(run)) if run[i] >= s - 1e-9), len(run) - 1)
        t = (s - run[i - 1]) / (run[i] - run[i - 1] or 1)
        out.append((line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t))
    return out


def level(marks, share, run):
    """거리별 높이를 잇는다. 마지막 거리가 1이면 이음 전체에 고르게 나눈다."""
    marks = [(0, marks[0][1]), (run, marks[1][1])] if marks[-1][0] == 1 else [*marks[:-1], (run, marks[-1][1])]
    s = share * run
    for (a, y), (b, z) in zip(marks, marks[1:]):
        if s <= b + 1e-9: return y + (z - y) * (s - a) / ((b - a) or 1)
    return marks[-1][1]


if __name__ == '__main__':
    osm, listed = sys.argv[1:3]
    ways = lines(osm, {way for row in LONG for way in row['ways'] + row.get('beside', [])})
    kept = [row for row in json.load(open(listed)) if not row.get('checked')]
    for row in LONG:
        long = 'level' in row
        path = cut(joined([ways[w] for w in row['ways']]), row['start'], row['end'], 6 if long else 2)
        if 'beside' in row:
            other = joined([ways[w] for w in row['beside']])
            path = [((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) for p in path for q in [foot(other, p)[2]]]
        run = [0]
        for p, q in zip(path, path[1:]): run.append(run[-1] + math.dist(p, q))
        levels = [round(level(row['level'], s / run[-1], run[-1]), 2) for s in run] if long else None
        ends = [levels[0], levels[-1]] if long else list(row['y'])
        steepest = max(abs(b - a) / (t - s) for a, b, s, t in zip(levels, levels[1:], run, run[1:])) if long else abs(ends[1] - ends[0]) / run[-1]
        assert steepest < .08, (row['ways'], steepest)
        kept.append({'way': row['ways'][0], 'name': row['name'], 'from': row['from'], 'to': row['to'], 'kind': 'viaduct' if long else 'bridge', 'width': row['width'], 'lanes': row['lanes'], 'oneway': row['oneway'], 'checked': 1, **{key: row[key] for key in ('carries', 'open') if key in row},
                     'y': ends, **({'levels': levels} if long else {}), 'path': [[round(WEST + x, 2), round(NORTH - z, 2)] for x, z in path]})
        print(row['ways'][0], row['name'] or '', row['from'], '→', row['to'], ends, f'{run[-1]:.0f}m 경사 {steepest * 100:.1f}%')
    kept.sort(key=lambda f: (str(f['way']), f['path'][0]))
    with open(listed, 'w') as out: out.write('[\n' + ',\n'.join(json.dumps(f, ensure_ascii=False, separators=(',', ':')) for f in kept) + '\n]\n')
    print('이음', len(kept))
