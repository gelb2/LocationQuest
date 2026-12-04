import sys,re,json,subprocess,urllib.parse
out=sys.argv[1]
def curl(*a): return subprocess.run(['curl','-s','-m','280',*a],capture_output=True).stdout
for pk in sys.argv[2:]:
    page=curl(f'https://www.data.go.kr/data/{pk}/fileData.do').decode('utf-8','replace')
    lic=re.search(r'이용허락범위[^<]*<[^>]*>\s*(?:<[^>]+>\s*)*([^<]{2,60})',page)
    m=re.search(r"fn_fileDataDown\('(\d+)',\s*'([^']+)',\s*'[^']*',\s*'(\d*)'",page)
    print(pk, re.search(r'<title>([^<]*)',page)[1].strip()[:60], '|', lic and lic[1].strip(), '|', bool(m))
    if not m: continue
    info=json.loads(curl('-X','POST','https://www.data.go.kr/tcs/dss/selectFileDataDownload.do','--data-urlencode','publicDataPk='+m[1],'--data-urlencode','publicDataDetailPk='+m[2],'--data-urlencode','fileDetailSn='+(m[3] or '1'),'-H','X-Requested-With: XMLHttpRequest'))
    fid=info.get('atchFileId') or ''; sn=str(info.get('fileDetailSn') or m[3] or 1)
    if not fid: print('  no id',list(info)[:8]); continue
    h=curl('-D','-','-o',f'{out}/{pk}.bin',f'https://www.data.go.kr/cmm/cmm/fileDownload.do?atchFileId={fid}&fileDetailSn={sn}').decode('utf-8','replace')
    print('  ',re.search(r'filename="?([^"\r\n]+)',h) and re.search(r'filename="?([^"\r\n]+)',h)[1])
