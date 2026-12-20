"""The place candidates of each map region of Seoul, for scripts/build-seoul-places.py.

정본: [서울 원천](../../../../SOURCE-PIPELINE-CANON.md#서울-원천)

zone_places.py made one file for each of the first six regions, by its tiles. The regions after them share one file for the whole city
(`zone_places.py <cache> <cache>/places seoul -34 7 -18 16`): 청량리 and 잠실 take the places on their own tiles (zone-tiles.json), and a
district (zone-names.json) the rest of the places inside its border (행정동 2026-10-01). 중구 lies on the tiles of the first regions, so
it takes the places inside its own box on the map, and those leave the region that had them.
"""
import json
from collections import defaultdict
from pathlib import Path

from pyproj import Transformer
from shapely.geometry import Point, shape
from shapely.ops import unary_union
from shapely.prepared import prep

OWN_FILE = ('namsan', 'jongno', 'gangnam', 'dongdaemun', 'hongdae', 'samseong')
OWN_TILES = ('cheongnyangni', 'jamsil')
OWN_BOX = ('jung',)
GEO = Path(__file__).resolve().parents[4] / 'game-map/geodata/cities/seoul'
METRES = Transformer.from_crs(4326, 5186, always_xy=True)
# A park's name ends in one of these. The public list leaves them out of some names: 동산 for 동산근린공원, 까  치 for 까치공원.
PARK_ENDS = ('공원', '마당', '숲', '숲길', '정원', '광장', '쉼터', '놀이터', '수목원', '식물원', '유원지', '생태원', '동산', '산책로', '둘레길', '뜰', '터')


def public(feature):
    """The record a place keeps: its public source and the number there."""
    source = next(item for item in feature['properties']['sources'] if item['source'] != 'osm')
    return source['source'], source['id']


def full_name(properties):
    """The place's name with single spaces; a park whose public name stops short takes the shortest agreeing name that ends as a park's does."""
    name = ' '.join(properties['name'].split())
    if properties['kind'] != 'park' or name.endswith(PARK_ENDS) and name != '동산':
        return name
    short = name.replace(' ', '')
    longer = [' '.join(source['name'].split()) for source in properties['sources'] if source.get('name')]
    longer = [other for other in longer if other.endswith('공원') and short in other.replace(' ', '')]
    return min(longer, key=lambda other: (len(other.replace(' ', '')), other)) if longer else name


def candidates(cache, regions):
    """{region id: its features}, in the order of the map's region list."""
    read = lambda zone: json.loads((cache / f'places/{zone}-places.geojson').read_text())['features']
    found = {zone: read(zone) for zone in OWN_FILE}
    boxes = {region['id']: region['bbox'] for region in regions}
    boxed = defaultdict(list)
    for zone in OWN_FILE:
        kept = []
        for feature in found[zone]:
            lon, lat = feature['geometry']['coordinates']
            owner = next((box for box in OWN_BOX if boxes[box][0] <= lon <= boxes[box][2] and boxes[box][1] <= lat <= boxes[box][3]), None)
            (boxed[owner] if owner else kept).append(feature)
        found[zone] = kept
    for zone in OWN_BOX:
        # Two of the first regions can hold the same record.
        found[zone] = list({public(feature): feature for feature in boxed[zone]}.values())
    taken = {public(feature) for features in found.values() for feature in features}
    names = {name: zone for zone, name in json.loads((GEO / 'zone-names.json').read_text()).items()}
    tiles = json.loads((GEO / 'zone-tiles.json').read_text())
    on_tile = {tile: zone for zone in OWN_TILES for tile in tiles[zone]}
    borders = defaultdict(list)
    for row in json.loads((cache / 'admin/HangJeongDong_ver20261001.geojson').read_text())['features']:
        if row['properties']['sgg'].startswith('11'):
            borders[row['properties']['adm_nm'].split()[1]].append(shape(row['geometry']).buffer(0))
    borders = {names[name]: prep(unary_union(parts)) for name, parts in borders.items()}
    for feature in read('seoul'):
        if public(feature) in taken:
            continue
        lon, lat = feature['geometry']['coordinates']
        east, north = METRES.transform(lon, lat)
        tile = f'{int((east - 210240) // 960)}_{int((551040 - north) // 960)}'
        zone = on_tile.get(tile) or next((zone for zone, border in borders.items() if border.contains(Point(lon, lat))), None)
        if zone:
            found.setdefault(zone, []).append(feature)
    return found
