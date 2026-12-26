"""이면도로에 든 건물 재기. python -I measure.py <작업 사본> <결과.json>  (지도 자료는 읽기만)"""
import glob, gzip, io, json, sys, zipfile
from collections import Counter, defaultdict
from pathlib import Path
import shapefile
from pyproj import Transformer
from shapely import STRtree, make_valid, union_all
from shapely.geometry import LineString, Polygon, box, shape
from shapely.ops import transform

W = Path(sys.argv[1]); C = Path.home()/'Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul'
TILES = W/'game-map/public/cities/seoul/tiles'
FIVE = {'을지로': '-11_0', '홍대': '-18_0', '신림': '-18_8', '성수': '-6_1', '북촌': '-13_-3'}
LANES = {'residential', 'living_street', 'service', 'unclassified'}
PATHS = {'cycleway', 'footway', 'steps', 'path', 'pedestrian'}

def centre(key):
    e, s = map(int, key.split('_'))
    return 210240 + 960*e + 480, 551040 - 960*s - 480
def world(g, key):
    x, y = centre(key)
    return transform(lambda a, b: (x + a, y - b), g)
def layer(key, name):
    f = glob.glob(str(TILES/key/(name + '-*.json.gz')))
    return json.loads(gzip.open(f[0]).read())['data'] if f else {}
def poly(r):
    return make_valid(Polygon(r['ring'], r.get('holes', [])))

# 1) 지금 자료에서 절반 넘게 이면도로에 든 건물
hit, lanes_by, five = [], {}, {}
for key in sorted(p.name for p in TILES.iterdir() if p.is_dir()):
    mob = layer(key, 'mobility'); roads = mob.get('roads', [])
    lanes = [r for r in roads if r['role'] in LANES and r.get('source') == 'osm' and len(r['ring']) > 3]
    if key in FIVE.values():
        five[key] = dict(lanes=lanes, roads=roads, mob=mob, street=layer(key, 'street'), b=layer(key, 'structures').get('buildings', []))
    if not lanes: continue
    shapes = [world(poly(r), key) for r in lanes]; tree = STRtree(shapes)
    street = layer(key, 'street')
    paved = [world(poly(r), key) for r in street.get('roadSurfaces', []) if r['role'] != 'sidewalk' and len(r['ring']) > 3]
    paved += [world(poly(r), key) for r in street.get('crosswalks', [])]
    paved += [world(poly(r), key) for r in roads if not r.get('recorded') and r.get('source') == 'osm' and r['role'] not in PATHS and len(r['ring']) > 3]
    ptree = STRtree(paved) if paved else None
    lines = [world(LineString(l), key) for r in lanes for l in r.get('centerlines', []) if len(l) > 1]
    ltree = STRtree(lines) if lines else None
    for b in layer(key, 'structures').get('buildings', []):
        if len(b['ring']) < 4: continue
        g = world(poly(b), key)
        near = tree.query(g, predicate='intersects')
        if not len(near) or g.area <= 0: continue
        if g.intersection(union_all([shapes[i] for i in near])).area <= .5*g.area: continue
        inner = g.buffer(-.5)
        through = ltree is not None and not inner.is_empty and len(ltree.query(inner, predicate='intersects')) > 0
        roles = Counter(lanes[i]['role'] for i in near)
        painted = 0
        if ptree is not None:
            p = ptree.query(g, predicate='intersects')
            if len(p): painted = g.intersection(union_all([paved[i] for i in p])).area/g.area
        around = g.buffer(20)
        stretch = [lines[i].intersection(around) for i in ltree.query(around, predicate='intersects')] if ltree is not None else []
        hit.append(dict(tile=key, id=b['id'], g=g, area=g.area, year=b.get('year'), through=through, painted=painted,
                        stretch=union_all(stretch) if stretch else LineString(), role=roles.most_common(1)[0][0]))
print('절반 넘게 이면도로', len(hit), '선이 지남', sum(h['through'] for h in hit), flush=True)

# 2) 견줄 자료를 그 건물 둘레와 다섯 조각 둘레만 읽는다
want = [h['g'].buffer(30) for h in hit] + [box(centre(k)[0]-500, centre(k)[1]-500, centre(k)[0]+500, centre(k)[1]+500) for k in FIVE.values()]
wtree = STRtree(want)
def reader(path, encoding='cp949'):
    z = zipfile.ZipFile(path); names = {n.lower(): n for n in z.namelist()}
    stem = next(n for n in z.namelist() if n.lower().endswith('.shp'))[:-4]
    return shapefile.Reader(encoding=encoding, encodingErrors='replace', **{p: io.BytesIO(z.read(names[f'{stem}.{p}'.lower()])) for p in ('shp', 'shx', 'dbf')})
def load(r, crs, fields, keep=lambda rec: True):
    tr = None if crs == 5186 else Transformer.from_crs(crs, 5186, always_xy=True)
    out, attrs = [], []
    area = union_all(want[len(hit):] + [box(*union_all([w.envelope for w in want[:len(hit)]]).bounds)]).bounds
    if tr:
        inv = Transformer.from_crs(5186, crs, always_xy=True); area = inv.transform_bounds(*area)
    for sr in r.iterShapeRecords(bbox=list(area), fields=fields):
        if not keep(sr.record): continue
        if not sr.shape.points: continue
        g = shape(sr.shape.__geo_interface__)
        if tr: g = transform(tr.transform, g)
        if not len(wtree.query(g, predicate='intersects')): continue
        out.append(make_valid(g) if g.geom_type.endswith('Polygon') else g); attrs.append(sr.record.as_dict())
    print('  읽음', len(out), flush=True)
    return out, STRtree(out), attrs
N = C/'ngii/continuous-5000-2024'
nz = lambda code: N/f'(B021)연속수치지도(서울특별시)_{code}.zip'
face = load(reader(nz('N3A_A0010000')), 5179, ['SCLS'])
mid = load(reader(nz('N3L_A0020000')), 5179, ['RVWD'])
nb = load(reader(nz('N3A_B0010000')), 5179, ['UFID'])
par = load(shapefile.Reader(str(C/'vworld/LSMD_CONT_LDREG_11_202612/LSMD_CONT_LDREG_11_202612'), encoding='cp949', encodingErrors='replace'), 5186, ['JIBUN'],
           keep=lambda rec: str(rec['JIBUN']).strip().endswith('도'))
addr = load(reader(C/'vworld-all/(도로명주소)도로구간/(도로명주소)도로구간_서울.zip'), 5179, ['ROAD_BT'])

def union_near(src, g):
    i = src[1].query(g, predicate='intersects')
    return union_all([src[0][k] for k in i]) if len(i) else Polygon()
def band(src, g, field):
    i = src[1].query(g.buffer(25), predicate='intersects')
    parts = [src[0][k].buffer((float(src[2][k][field] or 0))/2, cap_style='flat') for k in i]
    return union_all(parts) if parts else Polygon()
def share(g, cover):
    return g.intersection(cover).area/g.area

for n, h in enumerate(hit):
    g = h['g']
    f = union_near(face, g.buffer(25))
    h['face'] = share(g, f); h['par'] = share(g, union_near(par, g))
    h['mid'] = share(g, band(mid, g, 'RVWD')); h['addr'] = share(g, band(addr, g, 'ROAD_BT'))
    h['ngiib'] = share(g, union_near(nb, g))
    if h['through']:
        outside = h['stretch'].difference(g.buffer(1))
        h['onface'] = outside.intersection(f.buffer(.5)).length/outside.length if outside.length else 0
        inner = g.buffer(-.5)
        near = mid[1].query(g.buffer(12), predicate='intersects')
        free = [mid[0][k] for k in near if not mid[0][k].intersects(inner)]
        if h['face'] > .5 or h['mid'] > .5:
            if h['ngiib'] >= .5: kind = '수치지도가 건물과 길을 겹쳐 적음(길을 덮은 건물)'
            elif (h['year'] or 0) >= 2024: kind = '건물 자료가 새것'
            else: kind = '건물 자리가 수치지도에서 길(시설·철거 안 된 기록)'
        elif free:
            kind = '선이 어긋남(12m 안에 비켜 간 실측 길)'
        else:
            kind = '필지 안 통로(실측 길 없음)'
        h['cause'] = kind
    h['ondo'] = None

def summary(rows):
    th = [h for h in rows if h['through']]
    return dict(지금=len(rows), 선=len(th), 폭=len(rows)-len(th),
                **{f'{k}_남음': sum(h[k] > .5 for h in rows) for k in ('painted', 'face', 'mid', 'par', 'addr')},
                갈래=dict(Counter(h['cause'] for h in th).most_common()),
                역할별=dict(Counter(f"{h['role']}|{h['cause']}" for h in th).most_common()))
res = dict(전체=summary(hit), 다섯={name: summary([h for h in hit if h['tile'] == key]) for name, key in FIVE.items()})

# 3) 끊김: 다섯 조각의 이면도로 가운데 선에서 실측 면이 받치지 않는 8m 이상 구간
breaks = {}
for name, key in FIVE.items():
    d = five[key]; frame = box(centre(key)[0]-480, centre(key)[1]-480, centre(key)[0]+480, centre(key)[1]+480)
    f = union_near(face, frame).buffer(1)
    p = union_near(par, frame).buffer(1)
    total = out = outp = 0; runs = []; runsp = 0; whole = 0; ways = 0
    for r in d['lanes']:
        for l in r.get('centerlines', []):
            if len(l) < 2: continue
            line = world(LineString(l), key); total += line.length; ways += 1
            gap = line.difference(f)
            long = [x for x in getattr(gap, 'geoms', [gap]) if x.length >= 8]
            out += sum(x.length for x in long); runs += long
            if long and sum(x.length for x in long) > line.length*.5: whole += 1
            gp = line.difference(p); lp = [x for x in getattr(gp, 'geoms', [gp]) if x.length >= 8]
            outp += sum(x.length for x in lp); runsp += len(lp)
    w = union_near(mid, frame)
    breaks[name] = dict(가운데선m=round(total), 선토막=ways, 면밖m=round(out), 면밖구간=len(runs), 절반넘게면밖인토막=whole, 지적밖m=round(outp), 지적밖구간=runsp)
res['끊김'] = breaks
json.dump(res, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
import pickle
pickle.dump([{k: v for k, v in h.items() if k not in ('g', 'stretch')} | {'xy': (h['g'].centroid.x, h['g'].centroid.y)} for h in hit], open(sys.argv[2] + '.pickle', 'wb'))
