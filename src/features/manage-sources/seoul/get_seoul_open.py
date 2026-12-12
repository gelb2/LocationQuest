"""List or download files of a data.seoul.go.kr dataset without logging in.

정본: [서울 원천](../../../../SOURCE-PIPELINE-CANON.md#서울-원천) · 기록: [서울 원천 수집](../../../../records/SEOUL-SOURCES-20261212.md)

Usage: get_seoul_open.py list <OA-id>...
       get_seoul_open.py get <folder> <OA-id> <seq>...      (seq from the list; 'latest' = newest 데이터 row)
       get_seoul_open.py sheet <folder> <OA-id>...         (sheet-only datasets: the whole table as CSV, CP949)
Prints dataset title, 이용허락범위/공공누리, 데이터 갱신일, and per file: seq, kind, name, MB, modified.
Downloads go to <folder>/<OA-id>/<served name> and print bytes and SHA-256."""
import hashlib, html, json, re, subprocess, sys, urllib.parse
from pathlib import Path


def curl(*a):
    return subprocess.run(['curl', '-s', '-m', '900', *a], capture_output=True).stdout


def text(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()


def meta(oid):
    h = curl(f'https://data.seoul.go.kr/dataList/{oid}/S/1/datasetView.do?tab=A').decode('utf-8', 'replace')
    if 'og:title' not in h or 'downloadFile' not in h:
        f = curl(f'https://data.seoul.go.kr/dataList/{oid}/F/1/datasetView.do').decode('utf-8', 'replace')
        h = f if 'og:title' in f else h
    t = re.search(r'<meta property="og:title" content="([^"]*)"', h)
    flat = text(re.sub(r'<!--.*?-->', ' ', h, flags=re.S))
    lic = re.findall(r'이용허락범위 (?!이용허락범위)((?:제한 없음|공공누리[^ ]* ?[^ ]*|[^ ]+ [^ ]+))', flat)
    kogl = sorted(set(re.findall(r'(?:공공누리\s*)?제\s?[1-4]\s?유형', flat)))
    upd = re.search(r'데이터 갱신일 ([0-9.]+)', flat)
    cyc = re.search(r'갱신주기 (\S+)', flat)
    org = re.search(r'저작권자 제공기관 (\S+)', flat)
    rows = []
    for m in re.finditer(r'<tr[^>]*>(.*?)</tr>', h, re.S):
        r = m.group(1)
        d = re.search(r"downloadFile\('(\d+)'", r)
        if d:
            cells = [text(c) for c in re.findall(r'<td[^>]*>(.*?)</td>', r, re.S)]
            rows.append({'seq': d[1], 'cells': cells})
    inf = re.search(r'name="frmFile".*?name="infSeq" value="(\d+)"', h, re.S)
    return {'infSeq': inf[1] if inf else '1', 'id': oid, 'title': text(t[1]) if t else '?', 'license': sorted(set(lic)), 'kogl': kogl,
            'updated': upd and upd[1], 'cycle': cyc and cyc[1], 'org': org and org[1], 'files': rows}


def get(folder, oid, seq, inf='1'):
    out = Path(folder) / oid
    out.mkdir(parents=True, exist_ok=True)
    tmp = out / f'.part-{seq}'
    hdr = curl('-X', 'POST', '-D', '-', '-o', str(tmp), '--data-urlencode', f'infId={oid}', '--data-urlencode', f'seq={seq}',
               '--data-urlencode', f'infSeq={inf}', '--data-urlencode', 'seqNo=',
               'https://datafile.seoul.go.kr/bigfile/iot/inf/nio_download.do?&useCache=false').decode('latin-1')
    m = re.search(r"filename\*?=(?:UTF-8'')?\"?([^\";\r\n]+)", hdr, re.I)
    name = m[1] if m else f'{oid}-{seq}.bin'
    try:
        name = urllib.parse.unquote(name.encode('latin-1').decode('utf-8', 'replace'))
    except Exception:
        name = urllib.parse.unquote(name)
    name = Path(name.replace('+', ' ')).name
    target = out / name
    tmp.rename(target)
    digest = hashlib.sha256(target.read_bytes()).hexdigest()
    print(json.dumps({'id': oid, 'seq': seq, 'file': str(target), 'bytes': target.stat().st_size, 'sha256': digest}, ensure_ascii=False))


def sheet(folder, oid):
    """Whole table as CSV, the same POST the page's 'CSV 내려받기' button sends."""
    v = curl(f'https://data.seoul.go.kr/dataList/sheetView.do?infId={oid}&infSeq=1&srvType=S&serviceKind=1').decode('utf-8', 'replace')
    order = re.search(r'name="strOrderby" id="strOrderby" value="([^"]*)"', v)
    out = Path(folder) / oid
    out.mkdir(parents=True, exist_ok=True)
    tmp = out / '.part-sheet'
    hdr = curl('-X', 'POST', '-D', '-', '-o', str(tmp), *sum([['--data-urlencode', f'{k}={val}'] for k, val in
               [('srvType', 'S'), ('infId', oid), ('serviceKind', '1'), ('pageNo', '1'), ('gridTotalCnt', ''),
                ('ssUserId', 'SAMPLE_VIEW'), ('strWhere', ''), ('strOrderby', order[1] if order else '')]], []),
               'https://datafile.seoul.go.kr/bigfile/iot/sheet/csv/download.do').decode('latin-1')
    m = re.search(r"filename\*?=(?:UTF-8'')?\"?([^\";\r\n]+)", hdr, re.I)
    name = m[1] if m else f'{oid}.csv'
    try:
        name = urllib.parse.unquote(name.encode('latin-1').decode('utf-8', 'replace'))
    except Exception:
        name = urllib.parse.unquote(name)
    target = out / Path(name.replace('+', ' ')).name
    tmp.rename(target)
    digest = hashlib.sha256(target.read_bytes()).hexdigest()
    print(json.dumps({'id': oid, 'seq': 'sheet', 'file': str(target), 'bytes': target.stat().st_size, 'sha256': digest}, ensure_ascii=False))


if __name__ == '__main__':
    if sys.argv[1] == 'sheet':
        for oid in sys.argv[3:]:
            sheet(sys.argv[2], oid)
        sys.exit()
    if sys.argv[1] == 'list':
        for oid in sys.argv[2:]:
            print(json.dumps(meta(oid), ensure_ascii=False))
    else:
        folder, oid = sys.argv[2], sys.argv[3]
        seqs = sys.argv[4:]
        info = meta(oid)
        if seqs == ['latest']:
            rows = [r for r in info['files'] if len(r['cells']) > 1 and '데이터' in r['cells'][1]]
            seqs = [rows[0]['seq']]
        for s in seqs:
            get(folder, oid, s, info['infSeq'])
