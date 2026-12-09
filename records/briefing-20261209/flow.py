import re,html
md=open('sources-crossval.md',encoding='utf-8').read()
sec=md[md.index('### 노드'):]
def rows(block):
    out=[]
    for l in block.splitlines():
        if l.startswith('|') and not l.startswith('| ---') :
            c=[x.strip().strip('`') for x in l.strip('|').split('|')]
            out.append(c)
    return out[1:]
nodes=rows(sec[:sec.index('### 간선')]); edges=rows(sec[sec.index('### 간선'):])
N={n[0]:dict(id=n[0],name=n[1],kind=n[2],col=int(n[3]),val=n[4]) for n in nodes}
pos={'src_stop':(0,0),'src_std':(0,1),'src_city':(0,2),'src_survey':(0,3),'src_gis':(0,4),'src_osm':(0,5),'src_doc':(0,6),
'chk_hash':(1,1),'chk_rule':(2,2),'chk_shape':(2,4.6),'chk_word':(2,6),'chk_8m':(3,1.55),'chk_15m':(3,3.8),
'out_reject':(4,0),'ok_pos':(4,1.4),'out_drop':(4,2.6),'ok_two':(4,3.8),'hold':(4,5),'out_story':(4,6.2),
'chk_field':(5,3.4),'ok_human':(6,2),'out_diff':(6,4.6),'chk_dist':(7,1.4),'res_feat':(7,3.6),
'res_flag':(8,0),'res_place':(8,1.4),'res_sign':(8,2.8),'res_story':(8,6.2)}
assert sorted(pos)==sorted(N), set(N)^set(pos)
BW,BH,CX,RY,TOP,LEFT=136,46,200,80,44,16
H=TOP+RY*6.2+BH+70; W=LEFT*2+CX*8+BW
for i,(c,r) in pos.items():
    N[i]['dc']=c; N[i]['x']=LEFT+c*CX; N[i]['y']=TOP+r*RY
def color(n):
    if n['kind']=='원천': return 'none','currentColor'
    if n['id'].startswith('out_') : return 'none','#c1121f'
    if n['kind']=='대조': return 'none','#0b4f8a'
    if n['kind']=='결과': return 'currentColor','currentColor'
    return 'none','#0b4f8a'
e=html.escape
parts=[f'<svg viewBox="0 0 {W} {int(H)}" role="img" aria-label="원천 자료가 해시·규칙·거리 대조를 거쳐 통과·보류·제외로 갈리고, 사람 승인과 허용 거리 확인 뒤 공개 장소 232곳과 미션이 되는 판정 흐름" style="width:100%;min-width:1500px;height:auto;color:currentColor">',
'<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker><marker id="ahr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#c1121f"/></marker></defs>']
for (a,b),t in zip([(0,0),(1,3),(4,4),(5,7),(8,8)],['0 원천','1 대조','2 판정','3 현장·승인','4 공개']):
    x1=LEFT+a*CX; x2=LEFT+b*CX+BW
    parts.append(f'<text x="{(x1+x2)/2}" y="20" text-anchor="middle" font-size="13" font-weight="600" fill="currentColor">{t}</text><line x1="{x1}" y1="28" x2="{x2}" y2="28" stroke="currentColor" stroke-width="1" opacity=".4"/>')
T={('chk_hash','out_reject'):0.78,('chk_word','res_story'):0.55,('chk_word','out_story'):0.3,('src_survey','chk_8m'):0.12,('src_std','chk_word'):0.86,('src_city','chk_shape'):0.8,('chk_hash','res_flag'):0.1}
labels=[]
sib={}
for f,t,lab,val in edges:
    k=sib.get(f,0); sib[f]=k+1
    a,b=N[f],N[t]
    red=t.startswith('out_') or t=='res_flag'
    col='#c1121f' if red else 'currentColor'
    if b['dc']>a['dc']:
        x1,y1=a['x']+BW,a['y']+BH/2; x2,y2=b['x']-2,b['y']+BH/2
        dx=(x2-x1)*0.5
        d=f'M{x1},{y1} C{x1+dx},{y1} {x2-dx},{y2} {x2},{y2}'
        span=b['dc']-a['dc']
        tb=[0.32,0.58,0.8][k%3]
        tt=tb if span<=1 else max(0.08,tb*1.4/span)
        tt=T.get((f,t),tt)
        # cubic point at tt
        u=1-tt; mx=u**3*x1+3*u*u*tt*(x1+dx)+3*u*tt*tt*(x2-dx)+tt**3*x2; my=u**3*y1+3*u*u*tt*y1+3*u*tt*tt*y2+tt**3*y2
    elif b['dc']==a['dc']:
        x1,y1=a['x']+BW/2,a['y']+BH; x2,y2=b['x']+BW/2,b['y']-2
        d=f'M{x1},{y1} L{x2},{y2}'
        mx,my=x1+8,(y1+y2)/2
    else:
        x1,y1=a['x']+BW/2,a['y']+BH; x2,y2=b['x']+BW/2,b['y']+BH+2
        low=max(y1,y2)+60
        d=f'M{x1},{y1} C{x1},{low} {x2},{low} {x2},{y2}'
        mx,my=(x1+x2)/2,low+8
    parts.append(f'<path d="{d}" fill="none" stroke="{col}" stroke-width="1.3" opacity="{0.9 if red else 0.55}" marker-end="url(#{"ahr" if red else "ah"})"/>')
    txt=lab+('' if val in('—','') else f' {val}')
    labels.append(f'<text x="{mx:.0f}" y="{my+4:.0f}" text-anchor="{"start" if b["dc"]==a["dc"] else "middle"}" font-size="11" fill="{col}" style="paint-order:stroke;stroke:var(--bg,#fff);stroke-width:4px;stroke-linejoin:round">{e(txt)}</text>')
for n in N.values():
    fill,st=color(n); tx='var(--bg,#fff)' if fill=='currentColor' else 'currentColor'
    parts.append(f'<g><rect x="{n["x"]}" y="{n["y"]}" width="{BW}" height="{BH}" rx="4" fill="{fill}" stroke="{st}" stroke-width="1.6"/>'
      f'<text x="{n["x"]+BW/2}" y="{n["y"]+20}" text-anchor="middle" font-size="13" font-weight="600" fill="{tx}" style="fill:{tx}">{e(n["name"])}</text>'
      f'<text x="{n["x"]+BW/2}" y="{n["y"]+37}" text-anchor="middle" font-size="11" fill="{tx}" style="fill:{tx};opacity:.85">{e(n["val"][:17])}</text></g>')
parts+=labels; parts.append('</svg>')
fig='<figure class="flowfig"><div class="flowscroll">'+''.join(parts)+'</div><figcaption>원천 7종이 판본 해시·규칙·거리 대조를 거쳐 통과·보류·제외로 갈리고, 사람 승인과 허용 거리 확인을 지나 공개 장소 232곳과 미션 232개가 됩니다. 빨간 선과 빨간 테두리는 제외·거절로 가는 길입니다. 현장 확인은 0건이라 그 뒤 간선의 수는 0입니다.</figcaption></figure>'
open('flow.svg.html','w',encoding='utf-8').write(fig)
print(W,H,len(N),len(edges))
