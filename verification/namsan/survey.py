"""Cross-check Namsan VWorld footprints against the pinned NGII 2024 building archive."""
from collections import Counter, defaultdict
import json
from pathlib import Path
import struct
from zipfile import ZipFile


def local(east, north):
    # First-order EPSG:5179 -> 5186 at (955000, 1950000), for this 2 km study only.
    x, y = east - 955000, north - 1950000
    a, b = 1.000361059356, .005320333177
    return 199166.411097 + a*x - b*y, 549858.064515 + b*x + a*y


def spans(ring, y):
    xs = sorted(a + (c-a)*(y-b)/(d-b) for (a,b), (c,d) in zip(ring, ring[1:]) if (b <= y < d or d <= y < b))
    return list(zip(xs[::2], xs[1::2]))


def merged_spans(rings, y):
    merged = []
    for a, b in sorted(interval for ring in rings for interval in spans(ring, y)):
        if merged and a <= merged[-1][1]:
            merged[-1] = merged[-1][0], max(b, merged[-1][1])
        else:
            merged.append((a, b))
    return merged


def overlap(left, right, extra=()):
    # Integrate horizontal intervals every 2 cm. The independent reference uses
    # full PROJ coordinates and GEOS polygon intersection, not this approximation.
    ys = [y for ring in [left, right, *extra] for _, y in ring]
    low, high = min(ys), max(ys)
    shared = total = 0
    for step in range(int((high-low)*50) + 1):
        y = low + (step + .5)/50
        row = merged_spans([left, *extra], y) if extra else spans(left, y)
        other = spans(right, y)
        total += sum(b-a for a,b in row + other)
        shared += sum(max(0, min(b,d)-max(a,c)) for a,b in row for c,d in other)
    return shared / (total-shared)


def area(ring):
    return abs(sum(a*d-b*c for (a,b), (c,d) in zip(ring, ring[1:]))) / 2


def corroborate(key, footprint, item, name, ring, shapes, listed):
    # Two outlines form one building for the hotel and Bear House. Villa A
    # has its own NGII footprint, so never transfer B's height to A.
    checks = {
        '11140000155840': ('서울시티호텔', '1114012100100720001', '11140000107000'),
        '11140000043100': ('베어하우스', '1114014200100010135', '11140000150370'),
        '11170000138890': ('중앙하이츠빌라A동', '1117013000102620020', '11170000138900'),
    }
    expected, pnu, other = checks[key]
    second, info = shapes[other[:13]][0]
    rows = listed[pnu]
    if (name != expected or item['pnu'] != pnu or info['pnu'] != pnu or info.get('floors') != 3
            or len(rows) != 1 or rows[0][1] != 3 or item.get('floors')):
        raise ValueError('건물별 대장 대조 실패 ' + key)
    if key == '11140000155840':
        valid = info.get('use') == '숙박시설' and overlap(footprint, ring, [second]) >= .98
    elif key == '11140000043100':
        valid = (item.get('approved') == info.get('approved') == '2011-01-25'
                 and abs(area(footprint) + area(second) - rows[0][3]) < .02
                 and overlap(footprint, second) < .001 and overlap(footprint, ring, [second]) >= .84)
    else:
        ratio = overlap(footprint, ring)
        shared = ratio * (area(footprint) + area(ring)) / (1 + ratio)
        valid = (item.get('approved') == info.get('approved') == '1987-12-30'
                 and info.get('use') == '공동주택' and shared >= .9 * max(area(footprint), area(ring))
                 and overlap(second, ring) == 0)
    if not valid:
        raise ValueError('건물별 평면 대조 실패 ' + key)


def matched_floors(cache, shapes, listed):
    # survey.json: VWorld key -> [zero-based NGII record, UFID, NMLY, IoU, decision].
    pairs = json.loads(Path(__file__).with_name('survey.json').read_text())
    counts = Counter(r[0] for r in pairs.values())
    floors = {}
    groups = defaultdict(list)
    stem = 'N3A_B0010000'
    archive = next((cache / 'ngii/continuous-5000-2024').glob('*B0010000.zip'))
    with ZipFile(archive) as z, z.open(stem+'.dbf') as table, z.open(stem+'.shp') as geometry:
        index = z.read(stem+'.shx')
        header, size = struct.unpack_from('<HH', table.read(32), 8)
        fields = {}
        offset = 1
        for _ in range((header-33)//32):
            field = table.read(32)
            fields[field[:11].split(b'\0')[0].decode()] = slice(offset, offset+field[16])
            offset += field[16]
        previous = None
        for key, (number, ufid, n, ratio, decision) in sorted(pairs.items(), key=lambda it: it[1][0]):
            if number != previous:
                table.seek(header + number*size)
                row = table.read(size)
                start, length = struct.unpack_from('>II', index, 100 + number*8)
                geometry.seek(2*start + 8)
                raw = geometry.read(2*length)
                parts, vertices = struct.unpack_from('<II', raw, 36)
                if parts != 1:
                    raise ValueError('수치지도 복합 도형 재검토 ' + ufid)
                ring = [local(*struct.unpack_from('<dd', raw, 48 + i*16)) for i in range(vertices)]
                previous = number
            if row[fields['UFID']].strip().decode() != ufid or int(row[fields['NMLY']]) != n:
                raise ValueError('수치지도 식별자 또는 층수 ' + key)
            footprint, item = shapes[key[:13]][int(key[13:])]
            iou = overlap(footprint, ring)
            if abs(iou-ratio) > .005:
                raise ValueError(f'{key} 평면 겹침 비율 {iou:.5f} / {ratio}')
            if counts[number] > 1:
                groups[number].append((key, footprint, ring, decision))
                if decision == 'school' and (item.get('pnu') != '1114014200100080003' or
                        item.get('floors') or n != 5 or row[fields['KIND']].strip() != b'BDK004' or
                        row[fields['ANNO']].strip().decode('cp949') != '숭의초등학교' or
                        sorted((r[0], r[1]) for r in listed[item['pnu']]) != [('가동', 5), ('나동', 5)]):
                    raise ValueError('숭의초등학교 대장과 수치지도 재검토')
            if decision == 'corroborated':
                if counts[number] != 1 or n != 3 or row[fields['KIND']].strip() == b'BDK007':
                    raise ValueError('대장 교차 확인 조건 불일치 ' + key)
                name = row[fields['ANNO']].strip().decode('cp949')
                corroborate(key, footprint, item, name, ring, shapes, listed)
                floors[key] = n
            if decision == 'survey':
                if iou < .9 or counts[number] != 1 or row[fields['KIND']].strip() == b'BDK007' or item.get('floors'):
                    raise ValueError('층수 적용 조건 불일치 ' + key)
                floors[key] = n
    expected = {166847: .18837, 179073: .21623, 179733: .91521, 179983: .30842,
                180088: .31762, 180303: .73549, 187958: .68100}
    if groups.keys() != expected.keys():
        raise ValueError('남산 복수 도형 대조 누락')
    for number, group in groups.items():
        _, first, reference, _ = group[0]
        ratio = overlap(first, reference, [r[1] for r in group[1:]])
        if abs(ratio - expected[number]) > .005:
            raise ValueError(f'{number} 합친 윤곽 겹침 비율 {ratio:.5f}')
        if number == 179733:
            keys = {r[0] for r in group if r[3] == 'school'}
            if ratio < .9 or keys != {'11140000012050', '11140000093480'} or len(group) != 2:
                raise ValueError('숭의초등학교 두 도형 연결 오류')
            floors.update(dict.fromkeys(keys, 5))
        elif any(r[3] != 'shared' for r in group):
            raise ValueError('남산 복수 도형 판정 변경')
    if len(pairs) != 124 or len(floors) != 31:
        raise ValueError('남산 수치지도 검사 범위 변경')
    print('수치지도 평면 대조', len(pairs), '층수 적용', len(floors))
    return floors
