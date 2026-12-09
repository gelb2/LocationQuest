import re,html,sys
e=html.escape
def tables(block):
    ts=[];cur=[]
    for l in block.splitlines():
        if l.startswith('|'):
            if l.startswith('| ---'): continue
            cur.append([x.strip().strip('`') for x in l.strip('|').split('|')])
        elif cur: ts.append(cur);cur=[]
    if cur: ts.append(cur)
    return ts
def render(nodes,edges,label,caption):
    N={}
    for r in nodes[1:]:
        N[r[0]]=dict(id=r[0],name=r[1],kind=r[2],c=float(r[3]),r=float(r[4]),val=r[5] if len(r)>5 else '')
    BW,BH,CX,RY,TOP,LEFT=140,46,265,80,20,16
    maxc=max(n['c'] for n in N.values()); maxr=max(n['r'] for n in N.values())
    W=int(LEFT*2+CX*maxc+BW); H=int(TOP+RY*maxr+BH+70)
    for n in N.values(): n['x']=LEFT+n['c']*CX; n['y']=TOP+n['r']*RY
    def sty(n):
        k=n['kind']
        if k=='원천': return 'none','currentColor'
        if k=='문제': return 'none','#c1121f'
        if k=='결과': return 'currentColor','currentColor'
        return 'none','#0b4f8a'
    P=[f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="{e(label)}" style="width:100%;min-width:{max(900,int(W*0.85))}px;height:auto;color:currentColor">',
       '<defs><marker id="ca" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker><marker id="cr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#c1121f"/></marker></defs>']
    L=[];sib={};placed=[]
    for r in edges[1:]:
        f,t,lab=r[0],r[1],r[2]; val=r[3] if len(r)>3 else ''
        if f not in N or t not in N: print('missing',f,t,file=sys.stderr); continue
        a,b=N[f],N[t]; k=sib.get(f,0); sib[f]=k+1
        red=a['kind']=='문제' or b['kind']=='문제'
        col='#c1121f' if red else 'currentColor'
        if b['c']>a['c']:
            x1,y1=a['x']+BW,a['y']+BH/2; x2,y2=b['x']-2,b['y']+BH/2; dx=(x2-x1)*.5
            d=f'M{x1},{y1} C{x1+dx},{y1} {x2-dx},{y2} {x2},{y2}'
            pts=[]
            for tt in [0.5,0.4,0.6,0.3,0.7,0.22,0.78,0.15,0.85]:
                u=1-tt; pts.append((u**3*x1+3*u*u*tt*(x1+dx)+3*u*tt*tt*(x2-dx)+tt**3*x2, u**3*y1+3*u*u*tt*y1+3*u*tt*tt*y2+tt**3*y2))
            anc='middle'
        elif b['c']==a['c']:
            x1,y1=a['x']+BW/2,a['y']+BH; x2,y2=b['x']+BW/2,b['y']-2
            d=f'M{x1},{y1} L{x2},{y2}'; pts=[(x1+8,(y1+y2)/2)]; anc='start'
        else:
            x1,y1=a['x']+BW/2,a['y']+BH; x2,y2=b['x']+BW/2,b['y']+BH+2; low=max(y1,y2)+50
            d=f'M{x1},{y1} C{x1},{low} {x2},{low} {x2},{y2}'; pts=[((x1+x2)/2,low+6)]; anc='middle'
        txt=lab+('' if val in('—','') else f' {val}'); txt=txt[:26]
        wpx=sum(10.5 if ord(ch)>0x1100 else 6.2 for ch in txt); hpx=14
        def box(px,py):
            x0=px-wpx/2 if anc=='middle' else px
            return (x0,py-10,x0+wpx,py+hpx-10)
        def ov(r1,r2): return max(0,min(r1[2],r2[2])-max(r1[0],r2[0]))*max(0,min(r1[3],r2[3])-max(r1[1],r2[1]))
        best=None
        for (px,py) in pts:
            bb=box(px,py+4)
            sc=sum(ov(bb,(n['x']-4,n['y']-4,n['x']+BW+4,n['y']+BH+4)) for n in N.values())*3+sum(ov(bb,o) for o in placed)
            if best is None or sc<best[0]: best=(sc,px,py,bb)
            if sc==0: break
        _,mx,my,bb=best; placed.append(bb)
        P.append(f'<path d="{d}" fill="none" stroke="{col}" stroke-width="1.3" opacity="{0.9 if red else 0.55}" marker-end="url(#{"cr" if red else "ca"})"/>')
        L.append(f'<text x="{mx:.0f}" y="{my+4:.0f}" text-anchor="{anc}" font-size="11" fill="{col}" style="paint-order:stroke;stroke:var(--bg,#fff);stroke-width:4px;stroke-linejoin:round">{e(txt)}</text>')
    for n in N.values():
        fill,st=sty(n); tx='var(--bg,#fff)' if fill=='currentColor' else 'currentColor'
        P.append(f'<rect x="{n["x"]}" y="{n["y"]}" width="{BW}" height="{BH}" rx="4" fill="{fill}" stroke="{st}" stroke-width="1.6"/>'
          f'<text x="{n["x"]+BW/2}" y="{n["y"]+20}" text-anchor="middle" font-size="13" font-weight="600" style="fill:{tx}">{e(n["name"])}</text>'
          f'<text x="{n["x"]+BW/2}" y="{n["y"]+37}" text-anchor="middle" font-size="11" style="fill:{tx};opacity:.85">{e(n["val"][:18])}</text>')
    P+=L; P.append('</svg>')
    return f'<figure class="flowfig"><div class="flowscroll">{"".join(P)}</div><figcaption>{e(caption)}</figcaption></figure>'
if len(sys.argv)>1:
    src,key,cap=sys.argv[1],sys.argv[2],sys.argv[3]
    ts=tables(open(src,encoding='utf-8').read())
    nodes=[t for t in ts if t and t[0][0]=='id'][-1]; edges=[t for t in ts if t and t[0][0]=='from'][-1]
    open(f'circuit-{key}.html','w',encoding='utf-8').write(render(nodes,edges,cap,cap)); print(key,len(nodes)-1,len(edges)-1); sys.exit()
md=open('circuits.md',encoding='utf-8').read()
secs=re.split(r'^## ',md,flags=re.M)[1:]
caps={'A':'건물 한 채가 만들어지는 회로: 공공 외곽·건축물대장·상가·OSM·현장 관찰이 결합 규칙을 거쳐 지붕·입면·1층 상가·외벽 부품이 되고 조각 층과 개별 모형으로 나갑니다. 빨간 테두리는 실제로 났던 문제, 거기서 나가는 선이 고친 방법입니다.',
'B':'땅·물·다리 회로: 위성 고도·등고선·교량·도로면·OSM·토지 피복이 땅 조각·물·다리·먼 땅이 됩니다. 빨간 테두리는 이음매·수면 단처럼 실제로 났던 문제입니다.',
'C':'촬영 지점 장면 회로: 코스 장소와 촬영 지점 목록, 주인공 모형, 장소 그림이 미션 화면이 됩니다. 빨간 테두리는 12-07 새 코스 100곳 누락 같은 실제 문제입니다.'}
out={}
for s in secs:
    key=s[0]; ts=tables(s)
    nodes=[t for t in ts if t[0][0]=='id'][0]; edges=[t for t in ts if t[0][0]=='from'][0]
    out[key]=render(nodes,edges,s.splitlines()[0],caps.get(key,''))
for k,v in out.items(): open(f'circuit-{k}.html','w',encoding='utf-8').write(v)
print({k:len(v) for k,v in out.items()})
