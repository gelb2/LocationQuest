"""Cross-check Namsan VWorld footprints against the pinned NGII 2024 building archive."""
from collections import Counter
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


def overlap(left, right):
    # Integrate horizontal intervals every 2 cm. The independent reference uses
    # full PROJ coordinates and GEOS polygon intersection, not this approximation.
    ys = [y for _, y in left + right]
    low, high = min(ys), max(ys)
    shared = total = 0
    for step in range(int((high-low)*50) + 1):
        y = low + (step + .5)/50
        row, other = spans(left, y), spans(right, y)
        total += sum(b-a for a,b in row + other)
        shared += sum(max(0, min(b,d)-max(a,c)) for a,b in row for c,d in other)
    return shared / (total-shared)


def matched_floors(cache, shapes):
    # survey.json: VWorld key -> [zero-based NGII record, UFID, NMLY, IoU, decision].
    pairs = json.loads(Path(__file__).with_name('survey.json').read_text())
    counts = Counter(r[0] for r in pairs.values())
    floors = {}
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
            if decision == 'survey':
                if iou < .9 or counts[number] != 1 or row[fields['KIND']].strip() == b'BDK007' or item.get('floors'):
                    raise ValueError('층수 적용 조건 불일치 ' + key)
                floors[key] = n
    if len(pairs) != 124 or len(floors) != 26:
        raise ValueError('남산 수치지도 검사 범위 변경')
    print('수치지도 평면 대조', len(pairs), '층수 적용', len(floors))
    return floors
