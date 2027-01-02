"""골목 위 빈 윤곽 후보 뽑기와 항공 사진 대조판. python ghosts.py <작업 폴더> [ghosts.json]
   ghosts.json을 주면 남긴 도형(손질·이름으로 남긴 것은 뺌)만 그늘을 밝혀 다시 그린다.
   b3dd6d205의 조각에서 뽑고(그 뒤에 골목 폭이 바뀌었다), 지금 서 있는 도형만 남겨 30채씩 대조판을 그린다.
   판정은 ghosts.json. 한 프로세스로만 돌린다."""
import glob,gzip,io,json,math,struct,subprocess,sys,tarfile,time,zipfile
from pathlib import Path
import numpy as np, shapely
from shapely import STRtree,make_valid,union_all
from shapely.geometry import LineString,Polygon,MultiPolygon
from pyproj import Transformer
T0=time.time();REPO=Path(__file__).resolve().parents[2];WORK=Path(sys.argv[1]).resolve();SITE='game-map/public/cities/seoul/tiles'
common=Path(subprocess.check_output(['git','-C',str(REPO),'rev-parse','--path-format=absolute','--git-common-dir'],text=True).strip())
CACHE=common.parent/'game-map/.terrain-cache/seoul';C=CACHE/'ngii/continuous-5000-2024'
TILES=WORK/'old'/SITE
if not TILES.exists():
    (WORK/'old').mkdir(parents=True,exist_ok=True)
    listed=subprocess.check_output(['git','-C',str(REPO),'ls-tree','-r','--name-only','b3dd6d205','--',SITE],text=True).split()
    wanted=[p for p in listed if p.rsplit('/',1)[1].startswith(('mobility-','structures-'))]
    for i in range(0,len(wanted),4000):
        part=WORK/f'part{i}.tar';subprocess.run(['git','-C',str(REPO),'archive','-o',str(part),'b3dd6d205','--',*wanted[i:i+4000]],check=True)
        with tarfile.open(part) as t:t.extractall(WORK/'old',filter='data')
        part.unlink()
LANES={'residential','living_street','service','unclassified'}
def layer(k,n):
    f=glob.glob(str(TILES/k/(n+'-*.json*')))
    if not f:return {}
    b=open(f[0],'rb').read();return json.loads(gzip.decompress(b) if f[0].endswith('.gz') else b)['data']
def poly(r):return make_valid(Polygon(r['ring'],r.get('holes') or []))
def centre(k):
    e,s=map(int,k.split('_'));return 210240+960*e+480,551040-960*s-480
def world(g,k):
    x,y=centre(k);return shapely.transform(g,lambda p:np.column_stack([p[:,0]+x,y-p[:,1]]))
hit=[]
for k in sorted(p.name for p in TILES.iterdir()):
    roads=layer(k,'mobility').get('roads',[])
    lanes=[r for r in roads if r['role'] in LANES and r.get('source')=='osm' and len(r['ring'])>3]
    if not lanes:continue
    ps=[poly(r) for r in lanes];t=STRtree(ps);ls=[LineString(l) for r in lanes for l in r.get('centerlines',[]) if len(l)>1]
    if not ls:continue
    lt=STRtree(ls);bs=[b for b in layer(k,'structures').get('buildings',[]) if len(b['ring'])>3]
    if not bs:continue
    gs=np.array([Polygon(b['ring'],b.get('holes') or []) for b in bs],dtype=object)
    near=np.unique(lt.query(gs,predicate='intersects')[0])
    for i in near:
        g=poly(bs[i])
        if g.area<=0:continue
        inner=g.buffer(-.5)
        if inner.is_empty or not len(lt.query(inner,predicate='intersects')):continue
        n=t.query(g,predicate='intersects')
        if not len(n) or g.intersection(union_all([ps[j] for j in n])).area<=.5*g.area:continue
        hit.append(dict(tile=k,id=bs[i]['id'],b=bs[i],g=world(g,k)))
print('through',len(hit),'(record 5818)',round(time.time()-T0),'s',flush=True)
inv=Transformer.from_crs(5186,5179,always_xy=True);fwd=Transformer.from_crs(5179,5186,always_xy=True)
tr=lambda g,t:shapely.transform(g,lambda p:np.column_stack(t.transform(p[:,0],p[:,1])))
want=STRtree([tr(h['g'].buffer(30).envelope,inv) for h in hit])
def load(code,field=None):
    z=zipfile.ZipFile(next(C.glob(f'*_{code}.zip')));nm={n.lower()[-4:]:n for n in z.namelist()}
    shp,shx,dbf=(z.read(nm[e]) for e in('.shp','.shx','.dbf'))
    off=np.frombuffer(shx[100:],'>i4').reshape(-1,2)[:,0].astype(np.int64)*2;raw=np.frombuffer(shp,np.uint8)
    bb=raw[off[:,None]+12+np.arange(32)].copy().view('<f8').reshape(-1,4)
    keep=np.unique(want.query(shapely.box(*bb.T),predicate='intersects')[0])
    hl,rl=struct.unpack('<HH',dbf[8:12]);p=32;pos=1;col=None
    while dbf[p]!=13:
        nme=dbf[p:p+11].split(b'\0')[0].decode();w=dbf[p+16]
        if nme==field:col=(pos,w)
        pos+=w;p+=32
    out,at=[],[]
    for i in keep:
        o=off[i]+8;ty,=struct.unpack_from('<i',shp,o);np_,nt=struct.unpack_from('<ii',shp,o+36)
        parts=list(struct.unpack_from(f'<{np_}i',shp,o+44))+[nt];pts=np.frombuffer(shp,'<f8',nt*2,o+44+4*np_).reshape(-1,2)
        rs=[pts[a:b] for a,b in zip(parts,parts[1:])]
        if ty%10==3:g=shapely.multilinestrings([shapely.linestrings(r) for r in rs if len(r)>1])
        else:
            outer=[];holes=[]
            for r in rs:
                if len(r)<4:continue
                s=np.dot(r[:-1,0]-r[0,0],r[1:,1]-r[0,1])-np.dot(r[1:,0]-r[0,0],r[:-1,1]-r[0,1]);(outer if s<=0 else holes).append(r)
            g=union_all([make_valid(Polygon(r)) for r in outer])
            if holes:g=g.difference(union_all([make_valid(Polygon(r)) for r in holes]))
        out.append(tr(g,fwd))
        at.append(float(dbf[hl+i*rl+col[0]:hl+i*rl+col[0]+col[1]].strip() or 0) if col else None)
    print(code,len(off),'kept',len(out),round(time.time()-T0),'s',flush=True);return out,STRtree(out),at
face,mid,nb=load('N3A_A0010000'),load('N3L_A0020000','RVWD'),load('N3A_B0010000')
un=lambda s,g:union_all([s[0][k] for k in s[1].query(g,predicate='intersects')])
res=[];cnt={}
to4326=Transformer.from_crs(5186,4326,always_xy=True)
for h in hit:
    g=h['g'];f=g.intersection(un(face,g)).area/g.area
    i=mid[1].query(g.buffer(25),predicate='intersects');m=g.intersection(union_all([mid[0][k].buffer(mid[2][k]/2,cap_style='flat') for k in i if mid[2][k]>0])).area/g.area if len(i) else 0
    n=g.intersection(un(nb,g)).area/g.area;y=h['b'].get('year') or 0
    c='other' if not(f>.5 or m>.5) else 'both' if n>=.5 else 'new' if y>=2024 else 'road';cnt[c]=cnt.get(c,0)+1
    if c=='road':
        p=g.centroid;b=h['b'];lo,la=to4326.transform(p.x,p.y)
        res.append(dict(tile=h['tile'],id=h['id'],face=round(f,3),mid=round(m,3),ngiib=round(n,3),area=round(g.area,1),x=p.x,y=p.y,lon=lo,lat=la,old={q:b.get(q) for q in('name','floors','heightM','year','usage','use')}))
print(cnt,'(record road 640, both 135)',round(time.time()-T0),'s')
# 빼기 전 커밋에 서 있는 도형만 남기고, 외벽 설정의 keep·model·part를 적는다.
BASE='b41a9a62d';PUB='game-map/public/cities/seoul'
def show(p):
    b=subprocess.check_output(['git','-C',str(REPO),'show',f'{BASE}:{p}']);return json.loads(gzip.decompress(b) if b[:2]==b'\x1f\x8b' else b)
index,current=show(PUB+'/tiles/index.json')['tiles'],show(PUB+'/buildings/current.json')['tiles']
names=set(subprocess.check_output(['git','-C',str(REPO),'ls-tree','-r','--name-only',BASE,'--',PUB+'/tiles'],text=True).split())
stand=[]
for k in sorted({h['tile'] for h in res}):
    p=f"{PUB}/tiles/{k}/structures-{index[k]['layers']['structures'][0][:12]}.json";now={b['id']:b for b in show(p+'.gz' if p+'.gz' in names else p)['data']['buildings']}
    book=show(f'{PUB}/buildings/tiles/{k}-{current[k]}.json.gz')['buildings']
    for h in res:
        if h['tile']!=k or h['id'] not in now:continue
        b=now[h['id']];e=book.get(h['id'].rsplit(':',1)[0],{})
        stand.append(dict(h,ring=b['ring'],floors=b.get('floors'),name=b.get('name'),year=b.get('year'),area=round(Polygon(b['ring']).area,1),fixed=[q for q in('keep','model','part') if e.get(q)]))
stand.sort(key=lambda h:h['id']);print('standing',len(stand))
json.dump(stand,open(WORK/'candidates.json','w'),ensure_ascii=False)

# 대조판: 받아 둔 브이월드 18단계 사진 위에 윤곽을 긋는다. 새로 받지 않는다.
from PIL import Image,ImageDraw
D=CACHE/'factory/sources/downloads/vworld-18';N=2**18;MPP=156543.03392*math.cos(math.radians(37.55))/N
def px(x,y):
    lo,la=to4326.transform(x,y);return (lo+180)/360*N*256,(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*N*256
CELL,COLS,PER,miss=360,4,20,0
again=len(sys.argv)>2;shown,prefix=stand,'sheet'
for n,h in enumerate(stand,1):h['n']=n
if again:
    want={r['id'] for r in json.load(open(sys.argv[2]))['left'] if not r['why'].startswith(('주택','시장','경사로','길을','전용'))};shown,prefix=[h for h in stand if h['id'] in want],'bright'
for page in range(0,len(shown),PER):
    rows=shown[page:page+PER];W=Image.new('RGB',(COLS*CELL,math.ceil(PER/COLS)*(CELL+14)),'white');dr=ImageDraw.Draw(W)
    for n,h in enumerate(rows):
        cx,cy=centre(h['tile']);pts=[px(cx+x,cy-z) for x,z in h['ring']];xs,ys=zip(*pts)
        mx,my=(min(xs)+max(xs))/2,(min(ys)+max(ys))/2;r=max(14/MPP,(max(xs)-min(xs))*.75,(max(ys)-min(ys))*.75)
        x0,y0=mx-r,my-r;side=int(2*r)+2;im=Image.new('RGB',(side,side))
        for tx in range(int(x0//256),int((x0+2*r)//256)+1):
            for ty in range(int(y0//256),int((y0+2*r)//256)+1):
                f=D/str(tx)/f'{ty}.jpeg'
                if f.exists():im.paste(Image.open(f),(int(tx*256-x0),int(ty*256-y0)))
                else:miss+=1
        s=CELL-4;im=im.resize((s,s),Image.LANCZOS);im=im.point(lambda v:round(255*(v/255)**.5)) if again else im;k=s/side;d=ImageDraw.Draw(im);d.line([((a-x0)*k,(b-y0)*k) for a,b in pts],fill=(255,40,40),width=1)
        X,Y=n%COLS*CELL,n//COLS*(CELL+14);W.paste(im,(X,Y))
        dr.text((X+2,Y+CELL-3),f"{h['n']} {h['id'].split('/')[-1][:-2]} {h['floors']}F {h['area']:.0f}m2 {' '.join(h['fixed'])}",fill='black')
    W.save(WORK/f'{prefix}-{page//PER+1:02d}.jpg',quality=92)
print(prefix,len(shown),'sheets',math.ceil(len(shown)/PER),'missing photo tiles',miss,round(time.time()-T0),'s')
