"""Match rendered Namsan signs with Seoul ARS and the national/OSM mission pair."""
import csv
import json
import math
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET
from zipfile import ZipFile


def city_stops(path):
    with ZipFile(path) as book:
        strings = [''.join(s.itertext()) for s in ET.fromstring(book.read('xl/sharedStrings.xml'))]
        for row in ET.fromstring(book.read('xl/worksheets/sheet1.xml')).find('{*}sheetData'):
            cells = [strings[int(c.findtext('{*}v'))] if c.get('t') == 's' else c.findtext('{*}v') for c in row]
            if len(cells) == 6:
                yield cells


def require(condition, key):
    if not condition:
        raise ValueError(key)


def norm(name):
    return re.sub(r'[^가-힣a-zA-Z0-9]', '', name or '')


base = Path(sys.argv[1]) / 'seoul'
stops = json.load(sys.stdin)
numbers = {row[4] for row in stops}
require(len(numbers) == len(stops) >= 43, '정류장 중복 또는 누락')
city = {}
for node, number, title, x, y, _ in city_stops(base / 'seoul-open/OA-15067/서울시버스정류소위치정보(20261102).xlsx'):
    if number in numbers:
        require(number not in city, number)
        city[number] = node, title, float(x), float(y)
with (base / 'public-data/15067528.bin').open(encoding='cp949', newline='') as stream:
    national = {r['정류장번호']: r for r in csv.DictReader(stream) if r['도시코드'] == '11'}
pairs = {}
for f in json.loads((base / 'places/namsan-places.geojson').read_text())['features']:
    props = f['properties']
    if props['kind'] == 'stop':
        sources = {s['source']: s for s in props['sources']}
        pairs[sources['15067528']['id']] = sources['osm'], f['geometry']['coordinates']

offsets = {}
for key, lat, lon, name, number, plate in stops:
    node, title, x, y = city[number]
    require(number == key[4:].zfill(5) and title == plate, key + ' 서울시 표기')
    matches = [prefix + node for prefix in ('SEB', 'GGB') if prefix + node in pairs
               and national[prefix + node]['모바일단축번호'] == key[4:]]
    require(len(matches) == 1, key + ' 전국 정류장번호')
    row = national[matches[0]]
    osm, point = pairs[matches[0]]
    require(row['정류장명'] + ' 정류장' == name, key + ' 미션 이름')
    for px, py in (point, (float(row['경도']), float(row['위도']))):
        require(max(abs(lon - px), abs(lat - py)) <= .000001, key + ' 미션 좌표')
    a, b = norm(row['정류장명']), norm(osm['name'])
    distance = osm['distance_m']
    require(distance <= 8 or (distance <= 25 and min(len(a), len(b)) >= 2 and (a in b or b in a)), key + ' OSM')
    delta = math.hypot((lon - x) * 88295, (lat - y) * 111000)
    if delta > 1:
        offsets[number] = round(delta, 2)
print('남산 정류장 원자료 대조', len(stops), '서울시 좌표와 1m 이상 차이(m)', offsets)
