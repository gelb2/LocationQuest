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
from survey import matched_floors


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
        district, town, land, a, b, block, role, floors, height, footprint = map(fields.index, (
            '시군구코드명', '법정동코드명', '대지구분코드명', '주지번', '부지번', '동명', '주부속구분코드명', '지상층수', '높이', '건축면적'))
        for row in rows:
            if not row or row[role] != '주건축물':
                continue
            code = codes.get((row[district].split()[-1], row[town]))
            if code:
                key = code + ('2' if row[land] == '산' else '1') + row[a].zfill(4) + row[b].zfill(4)
                if key in parcels:
                    found[key].append((row[block].strip(), int(float(row[floors] or 0)), float(row[height] or 0),
                                       float(row[footprint] or 0)))
    return found


def inspect(cache, payload):
    from source_guard import resolve, verify
    buildings = payload['buildings']
    shapes = defaultdict(list)
    for rings, row in records(cache / 'vworld/AL_D010_11_20261209', (197858, 549091, 200059, 551292)):
        item = properties(row)
        pnu = item.get('pnu', '')
        shapes[pnu[:5] + row['A0'].zfill(8)].append((rings[0], item))
    parcels = Counter(o.get('pnu') for rows in shapes.values() for _, o in rows)
    listed = register(cache, parcels)
    surveyed = matched_floors(cache, shapes, listed)
    # The VWorld sub-shapes are one registered church, not three independent buildings.
    church = '1117010100102380001'
    if parcels[church] != 3 or len(listed[church]) != 1 or listed[church][0][1:] != (5, 27.16, 982.74):
        raise ValueError('후암교회 대장과 도형 재검토')
    for number in ('09942', '09949', '14214'):
        if shapes['11170000' + number][0][1]['pnu'] != church:
            raise ValueError('후암교회 도형 변경 ' + number)
    # Audit the previously mismatched shapes independently of the JS overrides.
    gaps = json.loads(Path('evidence/namsan-source-gaps-1215.json').read_text())
    audited = {key for group in gaps.values() for key in group}
    audited.update('11140000' + number + '0' for number in ('05828', '06150', '06853', '07197', '18764'))
    used = set()
    errors = defaultdict(list)
    for key in sorted((audited | set(surveyed)).difference(row[0] for row in buildings)):
        errors['기존 검사 도형 누락'].append(key)
    high_storeys = set()
    centre = {'11140000212740': '가동', '11140000212730': '나동'}
    seen_centre = set()
    for key, x, y, floors, height, quality, facade_count in buildings:
        choices = shapes[key[:13]]
        if int(key[13:]) >= len(choices):
            errors['도형 없음'].append(key)
            continue
        ring, raw = choices[int(key[13:])]
        item = raw.copy()
        xs, ys = zip(*ring)
        if not (min(xs) - .05 <= x <= max(xs) + .05 and min(ys) - .05 <= y <= max(ys) + .05):
            errors['위치'].append(key)
        pnu = item.get('pnu')
        used.add(pnu)
        rows = listed[pnu]
        if key in centre:
            # VWorld labels the large footprint 나동. Match the two distinct register areas independently.
            area = abs(sum(a*d - b*c for (a, b), (c, d) in zip(ring, ring[1:]))) / 2
            possible = [r for r in rows if abs(r[3] - area) < r[3] * .05]
            if pnu != '1114012100101150000' or len(possible) != 1 or possible[0][0] != centre[key]:
                errors['회현체육센터 동별 면적'].append(key)
                continue
            seen_centre.add(key)
            # The area match is secondary. It cannot override VWorld on shape 21274.
            count, tall = resolve(key, raw, possible)
            if (floors, height, quality) != (count, tall, 'register_height'):
                errors['회현체육센터 동별 높이'].append(key)
                continue
            item.update(floors=count, heightM=tall)
        matches = [r for r in rows if r[0] and r[0] == item.get('block')]
        if len(matches) == 1 or (len(rows) == 1 and parcels[pnu] == 1):
            _, count, tall, _ = (matches or rows)[0]
            if count:
                item.setdefault('floors', count)
            if tall:
                item.setdefault('heightM', tall)
        if item.get('floors') and quality in ('register_height', 'register_floors'):
            if facade_count != item['floors']:
                errors['외벽 층수'].append(key)
            if quality == 'register_height' and height >= 5.2 * floors:
                high_storeys.add(key)
        if key in surveyed:
            n = surveyed[key]
            if (floors, height, quality, facade_count) != (n, round(n * 3.2 + .6, 2), 'ngii_floors', n):
                errors['수치지도 층수 또는 외벽'].append(key)
        elif quality == 'ngii_floors':
            errors['수치지도 연결 누락'].append(key)
        elif key in audited:
            area = abs(sum(a*d - b*c for (a, b), (c, d) in zip(ring, ring[1:]))) / 2
            if key == '11170000087930':
                expected = (0, 60, 'osm_height')  # OSM way 238866254
            elif key == '11170000090470':
                expected = (2, 10, 'display_estimate')
                if len(rows) != 1 or rows[0][1:3] != (2, 10) or abs(area - rows[0][3]) > rows[0][3] * .01:
                    errors['주건축물 면적·층수·높이'].append(key)
            elif item.get('floors'):
                expected = (item['floors'], round(item['floors'] * 3.2 + .6, 2), 'register_floors')
            else:
                expected = (1, 3.8 if area < 120 else 5.2, 'display_estimate')
            if (floors, height, quality) != expected:
                errors['필지 높이 재사용 또는 추정값 오류'].append(key)
        if item.get('floors') and item['floors'] != floors:
            errors['층수'].append(key)
        if quality == 'register_height' and abs(item.get('heightM', 0) - height) > .011:
            errors['높이 근거'].append(key)
        if quality == 'register_floors' and not item.get('floors'):
            errors['층수 근거'].append(key)
    if seen_centre != set(centre):
        errors['회현체육센터 동 누락'].extend(sorted(set(centre) - seen_centre))
    print('평균 층고 5.2m 이상 대장 건물', len(high_storeys))
    if len(high_storeys) < 58:
        errors['높은 층고 건물 누락'].append(str(len(high_storeys)))
    print('기존 필지 오류 재검사', len(audited))
    print('GIS', len(buildings), '건축물대장 대조 필지', sum(bool(listed[k]) for k in used))
    for issue, keys in errors.items():
        print(issue, len(keys), ', '.join(keys[:5]))
    samples = payload['footprints']
    for key, _, _, floors, height, quality, facade_count in buildings:
        samples[key].update(floors=floors, height=height, quality=quality, facadeFloors=facade_count)
    import vworld, outlines
    from source_guard import outline
    outlines.verify(samples, shapes, payload['observed'], outline)
    count = vworld.check(samples, shapes, json.loads(Path(vworld.DATA).read_text()))
    print('브이월드 높이 교정 원본·외벽·지붕 대조', count)
    verify(payload['observed'], shapes, listed, samples, sys.argv[2], cache, surveyed)
    return bool(errors) or not buildings


if __name__ == '__main__':
    sys.exit(inspect(Path(sys.argv[1]) / 'seoul', json.load(sys.stdin)))
