"""정본 design/TERRAIN-DATA-CANON.md 서울 조각 검사. 태그, 제작 장부, 게임 화면, 국토지리정보원 원본을 대조한다."""
import argparse
from collections import Counter
import csv
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'game-map/tools/factory/layers'))
from road_gaps import CACHE, FACTORY, STRtree, digest, read_shapes, source_tiles, tile_box, union_all, verified_source


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def committed(tag, path):
    name = 'game-map/public/cities/seoul/' + path
    return subprocess.check_output(['git', 'show', tag + ':' + name], cwd=ROOT)


def tag_tiles(tag):
    return json.loads(committed(tag, 'tiles/index.json'))['tiles']


def save(path, rows):
    with path.open('w', encoding='utf-8', newline='') as dest:
        writer = csv.DictWriter(dest, fieldnames=list(rows[0]), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)


def roads(tiles):
    # Keep row ids as well as intersection counts. A single road can span several tiles.
    registry = json.loads((FACTORY / 'sources/registry.json').read_bytes())
    empty = {r['key']: r for r in tiles if not r['plan']['carriageway']}
    if not empty:
        return {}
    keys = list(empty)
    areas, sources = source_tiles(keys, CACHE, registry)
    source, checksum = verified_source(CACHE, 'N3L_A0020000', registry)
    sources[source] = checksum
    limits = [tile_box(key) for key in keys]
    tree = STRtree(limits)
    details = {k: dict(roles=empty[k]['roles'], areas=[n for n, _ in areas[k]['road']], lines=[]) for k in keys}
    for n, geom, record in read_shapes(CACHE / source, 'EPSG:5179', union_all(limits).envelope):
        for i in tree.query(geom, predicate='intersects'):
            length = limits[i].intersection(geom).length
            if length <= 0:
                continue
            details[keys[i]]['lines'].append([n, record['SCLS'], record['RVWD'], round(length, 2)])
    return dict(sources=sources, columns=['row', 'SCLS', 'RVWD', 'lengthMetres'], tiles=details)


def report(inventory, output):
    data = json.loads(inventory.read_bytes())
    require(not data['faults'], '조각 검사 실패')
    release, before = tag_tiles('v1.0.32'), tag_tiles('v1.0.9')
    for field, path in [('index', 'tiles/index.json'), ('settings', 'buildings/current.json'),
                        ('districts', 'navigation/dongs.json.gz')]:
        require(digest(committed(data['proof'], path)) == data[field], '게임 화면과 지도가 다른 판입니다. ' + field)
    audited = tag_tiles(data['proof'])
    rows = data['tiles']
    require(len(rows) == len(audited) and {r['key'] for r in rows} == set(audited), '검사 목록 차이')
    output.mkdir(parents=True, exist_ok=True)
    tiles, dongs, branches = [], {}, Counter()
    fields = list(data['totals'])
    for row in rows:
        key = row['key']
        require(len(row['madeBy']) <= 1, '중복 제작 기록 ' + key)
        origin = next(iter(row['madeBy']), {})
        tools = origin.get('tools', '')
        require(not origin or tools, '제작기 판 누락 ' + key)
        old = before.get(key)
        state = 'new' if not old else ('same' if old['layers'] == release[key]['layers'] else 'changed')
        branches[tools or 'no-record', state] += 1
        tiles.append(dict(tile=key, zone=row['zone'], buildZone=origin.get('zone'), tools=tools,
                          layers_9_to_32=state, ledger=row['ledger'], **{k: row[k] for k in fields},
                          roads=row['roadLines'], surfaces=row['surfaces'], trees=row['trees'],
                          carriageway=row['plan']['carriageway'], settings=row['settings'], image=row['shot']))
        for item in row['dongs']:
            number = item['id']
            group = dongs.setdefault(number, dict(id=number, name=item['name'], gridTiles=[], buildingTiles=[], count=Counter()))
            require(group['name'] == item['name'], '동 이름 불일치')
            if item['cells']:
                group['gridTiles'].append(key)
            if item['battle']:
                group['buildingTiles'].append(key)
            group['count'].update({k: item[k] for k in fields})
    totals = Counter()
    districts = []
    for _, row in sorted(dongs.items()):
        counts = row.pop('count')
        totals.update(counts)
        districts.append(dict(id=row['id'], name=row['name'], **counts,
                              gridTiles=' '.join(row['gridTiles']), buildingTiles=' '.join(row['buildingTiles'])))
    require(dict(totals) == data['totals'], '조각별 합계와 동별 합계가 다릅니다.')
    result = {k: data[k] for k in ('proof', 'index', 'settings', 'districts', 'totals', 'sourceKeys', 'modelFiles')}
    result['zones'] = {zone: {k: info[k] for k in ('stage', 'line', 'sent')} for zone, info in data['logs'].items()}
    result['history'] = {k + '/' + state: n for (k, state), n in sorted(branches.items())}
    result['noCarriageway'] = roads(rows)
    save(output / 'tiles.csv', tiles)
    save(output / 'dongs.csv', districts)
    (output / 'inventory.json').write_text(json.dumps(result, ensure_ascii=False, indent=1) + '\n')
    print('조각', len(tiles), '동 번호 수(경계 밖 포함)', len(districts), result['history'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('inventory', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    report(args.inventory, args.output)
