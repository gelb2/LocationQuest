"""Search data.seoul.go.kr datasets and print id, sheet/file kind and title.

정본: [서울 원천](../../../../SOURCE-PIPELINE-CANON.md#서울-원천) · 기록: [서울 원천 수집](../../../../records/SEOUL-SOURCES-20261212.md)

    python3 -I search_seoul_open.py <keyword>...
"""

import re, subprocess, sys, urllib.parse, html
for kw in sys.argv[1:]:
    seen = set()
    for page in (1, 2):
        url = ('https://data.seoul.go.kr/dataList/datasetList.do?searchKey=all&pageIndex=%d&searchValue=' % page) + urllib.parse.quote(kw)
        h = subprocess.run(['curl', '-s', '-m', '60', url], capture_output=True).stdout.decode('utf-8', 'replace')
        for m in re.finditer(r'data-rel="(OA-\d+)/(\w)/1/datasetView\.do" class="goView">(.*?)</a>', h, re.S):
            oid = m[1]
            if oid in seen: continue
            seen.add(oid)
            title = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', m[3]))).strip()
            print(f'{kw}\t{oid}\t{m[2]}\t{title[:90]}')
