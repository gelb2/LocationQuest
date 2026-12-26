"""옹벽 진입로(viaducts.py approaches가 올린 길)의 높이를 수치지도 옹벽 선의 높이와 표고점으로 가른다. 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리

  python ramps.py <지도 캐시의 seoul 폴더> <decks.mjs 결과.ndjson> <sources.py 결과.pickle> <쓸 파일.json>

1m 넘게 뜬 길이가 4m 아래면 "거의 안 뜸". 그 밖에는 진입로 위 표고점이 상판과 땅 가운데 어디에 가까운지 보고, 표고점이 없으면
뜬 길이의 절반에서 6m 안에 뜬 높이의 6할이 넘는 옹벽(F0040000의 HEIG)이 있는지 본다. 옹벽 자료는 서울시 안만 있다."""
import collections, io, json, math, pickle, sys, zipfile
from pathlib import Path

import numpy as np
import shapefile
from pyproj import CRS, Transformer
from shapely import STRtree, transform
from shapely.geometry import Point, Polygon, shape


def walls(path):
    with zipfile.ZipFile(path) as z:
        name = next(n[:-4] for n in z.namelist() if n.endswith(".shp"))
        into = Transformer.from_crs(CRS.from_wkt(z.read(name + ".prj").decode("utf-8", "replace")), 5186, always_xy=True)
        reader = shapefile.Reader(**{k: io.BytesIO(z.read(f"{name}.{k}")) for k in ("shp", "dbf", "shx")}, encoding="cp949", encodingErrors="replace")
        return [(transform(shape(i.shape), lambda a: np.column_stack(into.transform(a[:, 0], a[:, 1]))), i.record.as_dict()) for i in reader.iterShapeRecords() if i.shape.points]


W=walls(next((Path(sys.argv[1])/'ngii').glob('continuous-5000-*/*N3L_F0040000.zip'))); S=pickle.load(open(sys.argv[3],'rb'))
TW=STRtree([g for g,_ in W]); P=[g for g,_ in S['spots']]; TP=STRtree(P)
ramps=collections.defaultdict(list)
for l in open(sys.argv[2]):
    r=json.loads(l)
    if r['layer']=='strip' and str(r['key']).startswith('ramp/'): ramps[r['key']].append(r)
c=collections.Counter(); m=collections.Counter(); J={}
for k,rs in ramps.items():
    raised=good=0; near=[]
    for r in rs:
        L=r['line']; G=r['ground']
        for i in range(1,len(L)):
            a,b=L[i-1],L[i]; d=math.dist([(a[0]+a[2])/2,(a[1]+a[3])/2],[(b[0]+b[2])/2,(b[1]+b[3])/2]); n=max(1,round(d/4))
            for q in range(n):
                t=(q+.5)/n; y=a[4]+(b[4]-a[4])*t; up=y-(G[i-1]+(G[i]-G[i-1])*t)
                if up<1: continue
                raised+=d/n
                for s in (0,2):
                    p=Point(a[s]+(b[s]-a[s])*t,a[s+1]+(b[s+1]-a[s+1])*t)
                    if any(W[j][1]['HEIG']>=.6*up and W[j][0].distance(p)<6 for j in TW.query(p.buffer(6))): good+=d/n; break
            quad=Polygon([a[:2],b[:2],b[2:4],a[2:4]]).buffer(0)
            y,g=(a[4]+b[4])/2,(G[i-1]+G[i])/2
            if y-g>1:
                for j in TP.query(quad,predicate='contains'): z=S['spots'][j][1]; near.append(abs(z-y)<abs(z-g))
    if raised<4: s='거의 안 뜸'
    elif near: s='표고점이 상판 높이' if sum(near)*2>len(near) else '표고점이 땅 높이'
    elif good>=raised/2: s='옹벽 높이가 맞음'
    else: s='근거 없음'
    J[k]=s; c[s]+=1; m[s]+=round(raised)
print(c,m); json.dump(J,open(sys.argv[4],'w'),ensure_ascii=False)
