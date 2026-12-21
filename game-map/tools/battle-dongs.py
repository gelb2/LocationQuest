# 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
"""Build both battle maps' 50 m legal-dong grids from the project's existing terrain cache."""
import argparse
from array import array
from base64 import b64encode
from collections import Counter, defaultdict
import csv
import gzip
import json
import math
from pathlib import Path
import sys
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'db/places'))
from build_walks import shapes, to_degrees, to_plane
from records import table

PITCH = 50
REACH = 120
PUBLIC = ROOT / 'game-map/public'


def local(x, y, west, north):
    return x - west, north - y


def seoul(cache, west, north):
    archive = next((cache / 'seoul/ngii/continuous-5000-2024').glob('*_N3A_G0110000.zip'))
    for row, (_, rings) in zip(table(archive), shapes(archive), strict=True):
        def point(e, n):
            # EPSG:5179 and EPSG:5186 use the same ellipsoid and latitude of origin.
            lat, lon = to_degrees((e - 1_000_000) / .9996 + 200_000, (n - 2_000_000) / .9996 + 600_000)
            return local(*to_plane((lat, lon + .5)), west, north)
        yield row['BJCD'], row['NAME'], [[point(*p) for p in ring] for ring in rings]


def put_polygon(cells, box, number, rings):
    left, top, width, height = box
    crossings = defaultdict(list)
    for ring in rings:
        for (ax, az), (bx, bz) in zip(ring, ring[1:]):
            if az == bz:
                continue
            begin = max(top, math.ceil(min(az, bz) / PITCH - .5))
            end = min(top + height, math.ceil(max(az, bz) / PITCH - .5))
            for row in range(begin, end):
                crossings[row].append(ax + (bx - ax) * ((row + .5) * PITCH - az) / (bz - az))
    for row, cuts in crossings.items():
        cuts.sort()
        for a, b in zip(cuts[::2], cuts[1::2]):
            begin = max(left, math.ceil(a / PITCH - .5))
            end = min(left + width, math.ceil(b / PITCH - .5))
            offset = (row - top) * width - left
            if end > begin:
                cells[offset + begin:offset + end] = array('H', [number]) * (end - begin)


def simplify(points, tolerance=1.5):
    if len(points) < 3:
        return points
    (ax, az), (bx, bz) = points[0], points[-1]
    dx, dz = bx - ax, bz - az
    length = dx * dx + dz * dz
    farthest, split = tolerance ** 2, 0
    for i in range(1, len(points) - 1):
        x, z = points[i]
        part = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / length)) if length else 0
        gap = (x - ax - part * dx) ** 2 + (z - az - part * dz) ** 2
        if gap > farthest:
            farthest, split = gap, i
    if not split:
        return [points[0], points[-1]]
    return simplify(points[:split + 1], tolerance)[:-1] + simplify(points[split:], tolerance)


def encode_rings(rings):
    found = []
    for ring in rings:
        points = simplify(ring)
        if len(points) < 4:
            points = ring
        ax = az = 0
        encoded = []
        for x, z in points:
            x, z = round(x), round(z)
            encoded.extend((x - ax, z - az))
            ax, az = x, z
        found.append(encoded)
    return found


def gwangju(cache, west, north):
    with ZipFile(cache / 'public-data/15122657.bin', metadata_encoding='cp949') as archive:
        member = next(name for name in archive.namelist() if name.endswith('코드.csv'))
        codes = {code: name for code, _, _, name in list(csv.reader(archive.read(member).decode('cp949').splitlines()))[1:]}
    with gzip.open(cache / 'public-data/city/buildings.json.gz', 'rt') as source:
        for feature in json.load(source)['features']:
            code = feature['properties'].get('pnu', '')[:10]
            if code not in codes:
                continue
            geometry = feature['geometry']
            ring = geometry['coordinates'][0] if geometry['type'] == 'Polygon' else geometry['coordinates'][0][0]
            centre = [(min(axis) + max(axis)) / 2 for axis in zip(*ring)]
            yield code, codes[code], local(*to_plane(centre[::-1]), west, north)


def put_buildings(cells, box, buildings):
    left, top, width, height = box
    votes = defaultdict(Counter)
    for number, (x, z) in buildings:
        for row in range(max(top, math.ceil((z - REACH) / PITCH - .5)), min(top + height, math.floor((z + REACH) / PITCH - .5) + 1)):
            for col in range(max(left, math.ceil((x - REACH) / PITCH - .5)), min(left + width, math.floor((x + REACH) / PITCH - .5) + 1)):
                d2 = ((col + .5) * PITCH - x) ** 2 + ((row + .5) * PITCH - z) ** 2
                if d2 <= REACH ** 2:
                    votes[(row - top) * width + col - left][number] += 1
    for at, counts in votes.items():
        cells[at] = max(counts, key=lambda number: (counts[number], -number))


def anchors(cells, box):
    left, top, width, _ = box
    counts = Counter(value for value in cells if value)
    sum_x, sum_z = Counter(), Counter()
    for at, value in enumerate(cells):
        if value:
            sum_x[value] += at % width
            sum_z[value] += at // width
    centres = {i: (sum_x[i] / n, sum_z[i] / n) for i, n in counts.items()}
    nearest, positions = {}, {}
    for at, value in enumerate(cells):
        if value:
            col, row = at % width, at // width
            x, z = centres[value]
            away = (col - x) ** 2 + (row - z) ** 2
            if away < nearest.get(value, math.inf):
                nearest[value] = away
                positions[value] = (value, (left + col + .5) * PITCH, (top + row + .5) * PITCH, counts[value])
    return sorted(positions.values(), key=lambda item: (-item[3], item[0]))


def build(cache, city, folder):
    index = json.loads((folder / 'tiles/index.json').read_text())
    grid = index['grid']
    cols, rows = zip(*(map(int, tile.split('_')) for tile in index['tiles']))
    left, top = (math.floor(min(axis) * grid['size'] / PITCH) for axis in (cols, rows))
    right, bottom = (math.ceil((max(axis) + 1) * grid['size'] / PITCH) for axis in (cols, rows))
    box = left, top, right - left, bottom - top
    cells = array('H', [0]) * (box[2] * box[3])
    names = ['']
    numbers, borders = {}, {}

    def number(code, name):
        if code not in numbers:
            numbers[code] = len(names)
            names.append(name)
        return numbers[code]

    if city == 'seoul':
        for code, name, rings in seoul(cache, grid['west'], grid['north']):
            if code and name and rings:
                value = number(code, name)
                put_polygon(cells, box, value, rings)
                borders.setdefault(value, []).extend(encode_rings(rings))
    else:
        put_buildings(cells, box, ((number(code, name), point) for code, name, point in gwangju(cache, grid['west'], grid['north'])))
    labels = anchors(cells, box)
    if sys.byteorder != 'little':
        cells.byteswap()
    payload = dict(schemaVersion=1, pitch=PITCH, box=box, names=names, labels=labels, cells=b64encode(cells).decode())
    if borders:
        payload['borders'] = borders
    packed = gzip.compress(json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode(), compresslevel=9, mtime=0)
    if not labels or len(packed) > 200_000:
        raise ValueError(f'{city}: {len(labels)}개, {len(packed)}바이트')
    (folder / 'navigation/dongs.json.gz').write_bytes(packed)
    print(city, len(labels), len(packed))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache', type=Path, help='LocationQuest terrain source folder')
    args = parser.parse_args()
    build(args.cache, 'seoul', PUBLIC / 'cities/seoul')
    build(args.cache, 'gwangju', PUBLIC)
