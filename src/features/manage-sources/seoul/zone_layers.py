"""Count what each Seoul source layer holds inside a zone, to find layers that are empty there before a zone is built.

정본: [서울 원천](../../../../SOURCE-PIPELINE-CANON.md#서울-원천) · 기록: [서울 원천 수집](../../../../records/SEOUL-SOURCES-20261212.md)

A zone is EPSG:5186 960 m tiles (origin E210240 N551040) given as east and south index ranges, as in zone_places.py.
Shapes are counted when their bounding box meets the zone box; points when they fall inside it.
Usage: zone_layers.py <seoul cache folder> <zone name> <east from> <east to> <south from> <south to>
"""
import csv, io, json, re, sys
from pathlib import Path
import openpyxl
import osmium
from pyproj import Transformer
sys.path.insert(0, str(Path(__file__).parent))
from zipshp import readers

BASE, ZONE = Path(sys.argv[1]), sys.argv[2]
e0, e1, s0, s1 = map(int, sys.argv[3:7])
BOX5186 = (210240 + e0 * 960, 551040 - (s1 + 1) * 960, 210240 + (e1 + 1) * 960, 551040 - s0 * 960)


def box_in(crs):
    t = Transformer.from_crs(5186, crs, always_xy=True)
    xs, ys = zip(*[t.transform(x, y) for x in BOX5186[0::2] for y in BOX5186[1::2]])
    return min(xs), min(ys), max(xs), max(ys)


BOX = {crs: box_in(crs) for crs in (4326, 5174, 3857)}
BOX[5186] = BOX5186


def meets(b, crs):
    z = BOX[crs]
    return b[2] >= z[0] and b[0] <= z[2] and b[3] >= z[1] and b[1] <= z[3]


def shp(path, crs, pick=None):
    n = 0
    for name, r in readers(BASE / path, shapes_only=True):
        if pick and pick not in name:
            continue
        for s in r.iterShapes():
            if s.shapeType == 0:
                continue
            b = s.bbox if hasattr(s, 'bbox') else (*s.points[0], *s.points[0])
            n += meets(b, crs)
    return n


def folder_shp(stem):
    import shapefile
    with open(BASE / (stem + '.shp'), 'rb') as a, open(BASE / (stem + '.shx'), 'rb') as b:
        r = shapefile.Reader(shp=a, shx=b)
        prj = (BASE / (stem + '.prj')).read_text(errors='replace')
        crs = 5186 if '600000' in prj else 5174
        return sum(meets(s.bbox, crs) for s in r.iterShapes() if s.shapeType)


def points(rows, lon_key, lat_key):
    n = 0
    for row in rows:
        try:
            x, y = float(row[lon_key]), float(row[lat_key])
        except (TypeError, ValueError, KeyError):
            continue
        n += meets((x, y, x, y), 4326)
    return n


def read_csv(path, encoding='cp949'):
    with io.open(BASE / path, encoding=encoding, errors='replace', newline='') as f:
        yield from csv.DictReader(f)


def xlsx(path, marker):
    """Rows of every sheet, keyed by the first row that holds the marker column (titles above it are skipped)."""
    for ws in openpyxl.load_workbook(BASE / path, read_only=True).worksheets:
        head = None
        for row in ws.iter_rows(values_only=True):
            if head:
                yield dict(zip(head, row))
            elif marker in row:
                head = row


def wkt_links(path):
    n = 0
    for row in read_csv(path):
        if row.get('노드링크 유형') != 'LINK':
            continue
        nums = [float(v) for v in re.findall(r'-?\d+\.\d+', row['링크 WKT'])]
        xs, ys = nums[0::2], nums[1::2]
        if xs:
            n += meets((min(xs), min(ys), max(xs), max(ys)), 4326)
    return n


def osm_counts():
    z = BOX[4326]
    c = {'buildings': 0, 'water': 0, 'cycleway': 0, 'retaining_wall': 0, 'wall_fence': 0, 'guard_rail': 0, 'sidewalk': 0}
    for o in osmium.FileProcessor(str(BASE / 'osm/seoul-261211.osm.pbf')).with_locations():
        if not o.is_way() or not o.tags:
            continue
        loc = next((nd.location for nd in o.nodes if nd.location.valid()), None)
        if not loc or not (z[0] <= loc.lon <= z[2] and z[1] <= loc.lat <= z[3]):
            continue
        t = o.tags
        c['buildings'] += 'building' in t
        c['water'] += t.get('natural') == 'water' or 'waterway' in t
        c['cycleway'] += t.get('highway') == 'cycleway' or any(k.startswith('cycleway') for k, _ in t)
        c['retaining_wall'] += t.get('barrier') == 'retaining_wall'
        c['wall_fence'] += t.get('barrier') in ('wall', 'fence')
        c['guard_rail'] += t.get('barrier') == 'guard_rail'
        c['sidewalk'] += t.get('footway') == 'sidewalk'
    return c


def first(folder, pattern):
    return str(next((BASE / folder).glob(pattern)).relative_to(BASE))


layers = {
    'crosswalk_2021_shapes': lambda: shp('seoul-open/OA-15554/횡단보도 위치 및 부착대 정보.zip', 5186, 'A004'),
    'crosswalk_points_2026': lambda: points(read_csv('seoul-open/OA-22906/서울시 자치구 횡단보도 정보.csv'), '경도', '위도'),
    'lane_lines': lambda: shp(first('seoul-open/OA-15537', 'A058_L*.zip'), 5186),
    'safety_zones': lambda: shp(first('seoul-open/OA-15533', '*.zip'), 5186),
    'humps': lambda: shp(first('seoul-open/OA-15541', 'A067_A(*.zip'), 5186),
    'road_text_marks': lambda: shp(first('seoul-open/OA-15535', '*.zip'), 5186),
    'safety_signs': lambda: shp(first('seoul-open/OA-15540', '*.zip'), 5186),
    'road_zone_plan': lambda: shp(first('seoul-open/OA-21134', '*.zip'), 5174),
    'bridges': lambda: shp('seoul-open/OA-11674/TL_SPOT_BRIDGE.zip', 5186),
    'rivers': lambda: shp('national/15165046.bin', 3857),
    'pedestrian_entrances': lambda: shp(first('seoul-open/OA-21699', '*.zip'), 4326, '영문'),
    'walk_links': lambda: wkt_links('seoul-open/OA-21208/서울시 자치구별 도보 네트워크 공간정보.csv'),
    'street_trees_2026': lambda: points(xlsx(first('seoul-open/OA-22904', '*.xlsx'), '좌표(경도)'), '좌표(경도)', '좌표(위도)'),
    'street_lamps': lambda: points(read_csv(first('seoul-open/OA-22205', '*.csv')), '경도', '위도'),
    'seocho_security_lamps': lambda: points(read_csv('national/15128039.bin'), '경도', '위도'),
    'seocho_lamp_cabinets': lambda: points(read_csv('national/15164090.bin'), '경도', '위도'),
    'safe_way_facilities': lambda: shp(first('seoul-open/OA-21696', '*.zip'), 4326),
    'vworld_buildings': lambda: folder_shp('vworld/AL_D010_11_20261209/AL_D010_11_20261209'),
}
out = {}
for name, count in layers.items():
    try:
        out[name] = count()
    except Exception as error:  # a missing or unreadable file is reported, not fatal
        out[name] = f'error: {type(error).__name__}: {error}'[:120]
out['osm'] = osm_counts()
print(json.dumps({'zone': ZONE, 'box_5186': BOX5186, 'counts': out}, ensure_ascii=False))
