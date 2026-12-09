import re,os,json,base64,sys
sys.argv=[sys.argv[0]]
exec(open('circuit.py',encoding='utf-8').read().split("if len(sys.argv)>1:")[0])
parts=[('summary','요약','summary.md'),('pitch','말하기','pitch.md'),('pre','0장','prerequisites.md'),('req','0-2장','requirements-to-product.md'),('sources','1장','sources.md'),('crossval','1-2장','sources-crossval.md'),('map','2장','graphics.md'),('buildings','2-2장','buildings-method.md'),('circuits','2-3장','circuits.md'),('agents','3장','agents-server.md'),('decisions','4장','product-decisions.md'),('baselines','5장','baselines.md'),('trouble','6장','troubleshooting.md'),('models','별첨 1','models-appendix.md'),('ledger','별첨 2','LEDGER.md')]
imgs={p:'data:image/'+('png' if p.endswith('png') else 'jpeg')+';base64,'+base64.b64encode(open('img/'+os.path.basename(p),'rb').read()).decode() for p in ['s8/compare-g3-terminal.jpg','s8/compare-g1-market.jpg','s11/crop-g3-terminal.png']}
nfig=0
QUAD='''<figure class="flowfig"><div class="flowscroll"><svg viewBox="0 0 520 300" role="img" aria-label="사각형 면 하나는 버텍스 4개와 트라이앵글 2개로 그려지고, 인덱스 버퍼 0,1,2 / 0,2,3이 버텍스를 함께 씁니다" style="width:100%;max-width:640px;height:auto;color:currentColor"><polygon points="60,250 300,250 300,40" fill="#0b4f8a" fill-opacity=".18" stroke="#0b4f8a" stroke-width="2"/><polygon points="60,250 300,40 60,40" fill="#c1121f" fill-opacity=".14" stroke="#c1121f" stroke-width="2"/><line x1="60" y1="250" x2="300" y2="40" stroke="currentColor" stroke-dasharray="5 4"/><g font-size="15" font-weight="600" fill="currentColor"><circle cx="60" cy="250" r="6"/><circle cx="300" cy="250" r="6"/><circle cx="300" cy="40" r="6"/><circle cx="60" cy="40" r="6"/><text x="36" y="275">0</text><text x="310" y="275">1</text><text x="310" y="36">2</text><text x="36" y="36">3</text></g><text x="215" y="215" font-size="14" fill="#0b4f8a" text-anchor="middle">트라이앵글 A (0,1,2)</text><text x="140" y="95" font-size="14" fill="#c1121f" text-anchor="middle">트라이앵글 B (0,2,3)</text><g font-size="13" fill="currentColor"><text x="340" y="80">버텍스 4개</text><text x="340" y="104">트라이앵글 2개</text><text x="340" y="128">인덱스 버퍼</text><text x="340" y="150">[0,1,2, 0,2,3]</text><text x="340" y="182">버텍스 0과 2를</text><text x="340" y="202">두 트라이앵글이 함께 씀</text></g></svg></div><figcaption>벽 한 면(사각형)은 버텍스 4개를 대각선으로 이어 트라이앵글 2개로 그립니다. 인덱스 버퍼가 버텍스 번호를 가리켜 0번과 2번을 두 트라이앵글이 함께 씁니다.</figcaption></figure>'''
def figurize(md,title):
    global nfig
    lines=md.split('\n'); out=[]; i=0
    while i<len(lines):
        l=lines[i]
        hdr=[x.strip() for x in l.strip().strip('|').split('|')] if l.startswith('|') else []
        if hdr[:1]==['id'] and '열' in hdr and '행' in hdr:
            # collect node table
            j=i; 
            while j<len(lines) and lines[j].startswith('|'): j+=1
            nt=[[x.strip().strip('`') for x in r.strip().strip('|').split('|')] for r in lines[i:j] if not r.startswith('| ---')]
            # find next edge table
            k=j
            while k<len(lines) and not (lines[k].startswith('|') and lines[k].split('|')[1].strip()=='from'): k+=1
            if k<len(lines):
                m=k
                while m<len(lines) and lines[m].startswith('|'): m+=1
                et=[[x.strip().strip('`') for x in r.strip().strip('|').split('|')] for r in lines[k:m] if not r.startswith('| ---')]
                # reorder node table columns to id,name,kind,col,row,val
                ix=[hdr.index(c) if c in hdr else None for c in ['id','이름','종류','열','행','실측']]
                nt2=[[ (r[x] if x is not None and x<len(r) else '') for x in ix] for r in nt]
                cap=f'{title}: 노드·간선 표를 그대로 그린 회로도. 빨간 테두리는 실제 문제, 거기서 나가는 선이 고친 방법입니다.'
                try:
                    fig=render(nt2,et,cap,cap); nfig+=1
                    out.append(''); out.append(fig); out.append('')
                except Exception as ex: print('fig fail',title,ex)
        out.append(l); i+=1
    md='\n'.join(out)
    if title.startswith('0장'):
        k=md.find('0, 2, 3')
        if k>=0:
            e2=md.find('\n\n',k)
            md=md[:e2]+'\n\n'+QUAD+'\n'+md[e2:]
    for p,u in imgs.items():
        md=re.sub(r'(`[^`\n]*'+re.escape(p)+r'`[^\n]*)', lambda mo: mo.group(1)+f'\n\n<figure class="shot"><img src="{u}" alt="{p}" loading="lazy"><figcaption>{p}</figcaption></figure>\n',md,count=1)
    return md
t=open('template.tmpl',encoding='utf-8').read()
blocks='';plist=[]
for pid,tag,f in parts:
    if not os.path.exists(f): continue
    s=open(f,encoding='utf-8').read()
    first=s.splitlines()[0].lstrip('# ').strip()
    s=figurize(s,first)
    assert '</script' not in s.lower(), f
    blocks+=f'<script type="text/plain" id="md-{pid}">\n{s}\n</script>\n'
    plist.append({'id':pid,'tag':tag,'src':'md-'+pid})
t=t.replace('__PARTS__',json.dumps(plist,ensure_ascii=False)).replace('<!--MD-->',blocks)
t=t.replace('.loading{color:var(--mute)}','.loading{color:var(--mute)}\n.shot{margin:16px 0}.shot img{max-width:100%;height:auto;border:1px solid var(--line)}.shot figcaption{font-size:13px;color:var(--mute)}')
open('index.html','w',encoding='utf-8').write(t)
print('parts',len(plist),'figs',nfig,'bytes',len(t.encode()))
