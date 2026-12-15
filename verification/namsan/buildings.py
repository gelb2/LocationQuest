"""Check rendered GIS footprints and storeys against VWorld and the register in the tower's 2 km square."""
from collections import Counter, defaultdict
import csv
from io import TextIOWrapper
import json
from pathlib import Path
import sys
from zipfile import ZipFile

sys.path.insert(0, 'game-map/tools/geography')
from collect_gis_buildings import records, properties


def register(cache, parcels):
    codes = {}
    with ZipFile(cache / 'public-data/15083033.bin') as archive:
        name = next(name for name in archive.namelist() if '_서울_' in name and name.endswith('.csv'))
        with TextIOWrapper(archive.open(name), encoding='utf-8-sig', newline='') as stream:
            rows = csv.reader(stream)
            header = next(rows)
            i, j, k = map(header.index, ('시군구명', '법정동명', '법정동코드'))
            for row in rows:
                if row and row[k]:
                    codes[row[i], row[j]] = row[k]
    found = defaultdict(list)
    with (cache / 'seoul-open/OA-22424/서울시 건축물대장 표제부.csv').open(encoding='cp949', errors='replace', newline='') as stream:
        rows = csv.reader(stream)
        fields = next(rows)
        district, town, land, a, b, block, role, floors, height = map(fields.index, (
            '시군구코드명', '법정동코드명', '대지구분코드명', '주지번', '부지번', '동명', '주부속구분코드명', '지상층수', '높이'))
        for row in rows:
            if not row or row[role] != '주건축물':
                continue
            code = codes.get((row[district].split()[-1], row[town]))
            if code:
                key = code + ('2' if row[land] == '산' else '1') + row[a].zfill(4) + row[b].zfill(4)
                if key in parcels:
                    found[key].append((row[block].strip(), int(float(row[floors] or 0)), float(row[height] or 0)))
    return found


def inspect(cache, buildings):
    shapes = defaultdict(list)
    for rings, row in records(cache / 'vworld/AL_D010_11_20261209', (197858, 549091, 200059, 551292)):
        item = properties(row)
        pnu = item.get('pnu', '')
        shapes[pnu[:5] + row['A0'].zfill(8)].append((rings[0], item))
    parcels = Counter(o.get('pnu') for rows in shapes.values() for _, o in rows)
    listed = register(cache, parcels)
    used = set()
    errors = defaultdict(list)
    for key, x, y, floors, height, quality in buildings:
        choices = shapes[key[:13]]
        if int(key[13:]) >= len(choices):
            errors['도형 없음'].append(key)
            continue
        ring, item = choices[int(key[13:])]
        xs, ys = zip(*ring)
        if not (min(xs) - .05 <= x <= max(xs) + .05 and min(ys) - .05 <= y <= max(ys) + .05):
            errors['위치'].append(key)
        pnu = item.get('pnu')
        used.add(pnu)
        rows = listed[pnu]
        matches = [r for r in rows if r[0] and r[0] == item.get('block')]
        if len(matches) == 1 or (len(rows) == 1 and parcels[pnu] == 1):
            _, count, tall = (matches or rows)[0]
            if count:
                item.setdefault('floors', count)
            if tall:
                item.setdefault('heightM', tall)
        if item.get('floors') and item['floors'] != floors:
            errors['층수'].append(key)
        if quality == 'register_height' and abs(item.get('heightM', 0) - height) > .011:
            errors['높이 근거'].append(key)
        if quality == 'register_floors' and not item.get('floors'):
            errors['층수 근거'].append(key)
    print('GIS', len(buildings), '건축물대장 대조 필지', sum(bool(listed[k]) for k in used))
    for issue, keys in errors.items():
        print(issue, len(keys), ', '.join(keys[:5]))
    if len(sys.argv) > 2:
        Path(sys.argv[2]).write_text(json.dumps(errors, ensure_ascii=False, indent=2) + "\n")
    return bool(errors) or not buildings


if __name__ == '__main__':
    sys.exit(inspect(Path(sys.argv[1]) / 'seoul', json.load(sys.stdin)))
