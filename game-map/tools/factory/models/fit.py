"""모형의 바닥 윤곽을 대조표 윤곽에 맞춰 놓을 자리와 방향을 정한다.
python fit.py <대조표 조각.json.gz> <건물키> <바닥.json> <처음 x> <처음 z> <처음 회전(도)>
바닥.json은 모형 좌표의 다각형 [[[x, z], ...], ...]이다. 결과의 at과 turn을 모형 JSON의 module에 적는다. 겹침 0.90, 가운데 차 1.0m가 통과선이다."""
import gzip, json, sys
import numpy as np
from scipy.optimize import minimize
from shapely import affinity
from shapely.geometry import Polygon
from shapely.ops import unary_union

path, key, foot, x, z, deg = sys.argv[1:]
B = json.load(gzip.open(path))['buildings']; B = B[key] if isinstance(B, dict) else next(b for b in B if b['key'] == key)
ring = unary_union([Polygon(r).buffer(0) for r in B['x']['ring']]); model = unary_union([Polygon(r).buffer(0) for r in json.load(open(foot))])


def put(p): c, s = np.cos(p[2] / 50), np.sin(p[2] / 50); return affinity.affine_transform(model, [c, s, -s, c, p[0], p[1]])
def iou(p): q = put(p); return q.intersection(ring).area / q.union(ring).area


fit = min((minimize(lambda p: -iou(p), [float(x), float(z), np.radians(float(deg) + k) * 50], method='Nelder-Mead', options=dict(xatol=1e-3, fatol=1e-6, maxiter=4000)) for k in (-1, 0, 1)), key=lambda r: r.fun)
q = put(fit.x); print(json.dumps({'at': [round(fit.x[0], 2), 0, round(fit.x[1], 2)], 'turn': round(fit.x[2] / 50, 4), '겹침': round(-fit.fun, 4), '가운데 차(m)': round(q.centroid.distance(ring.centroid), 2)}, ensure_ascii=False))
