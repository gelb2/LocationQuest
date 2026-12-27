# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""국가유산청 열린 API(키 없음)에서 서울 국가유산 목록을 받아 캐시한다.

목록: https://www.khs.go.kr/cha/SearchKindOpenapiList.do?ccbaCtcd=11  (국보·보물·사적·명승·국가등록·국가민속·시도지정 모두, 좌표 포함)
상세: https://www.khs.go.kr/cha/SearchKindOpenapiDt.do?ccbaCpno=<번호>  (소재지·지정일·사진 주소·설명)
사용: heritage.py list   → seoul/factory/landmarks/khs-seoul-list.json
      heritage.py detail <ccbaCpno> → 상세 한 건(refs.py가 부른다)"""
import json
import re
import sys
import xml.etree.ElementTree as ET

from common import OUT, write_json
from web import get, now

LIST = "https://www.khs.go.kr/cha/SearchKindOpenapiList.do"
DETAIL = "https://www.khs.go.kr/cha/SearchKindOpenapiDt.do"


def parse_items(xml):
    root = ET.fromstring(re.sub(r"^\s*<\?xml[^>]*\?>", "", xml).strip())
    return root, [{c.tag: (c.text or "").strip() for c in it} for it in root.iter("item")]


def fetch_list():
    items, page = [], 1
    while True:
        body, status, _ = get(LIST, {"ccbaCtcd": 11, "pageUnit": 100, "pageIndex": page})
        if status != 200:
            raise SystemExit(f"목록 {page}쪽 실패 {status}")
        root, rows = parse_items(body)
        total = int(root.findtext("totalCnt") or 0)
        items += rows
        if not rows or len(items) >= total:
            break
        page += 1
    write_json(OUT / "khs-seoul-list.json", {"fetchedAt": now(), "source": LIST + "?ccbaCtcd=11", "total": len(items), "items": items})
    return items


def detail(cpno):
    body, status, url = get(DETAIL, {"ccbaCpno": cpno})
    if status != 200:
        return None, url
    root, rows = parse_items(body)
    return (rows[0] if rows else None), url


def fetch_images(kdcd, asno, ctcd="11"):
    """국가유산청 사진 목록: (사진 목록, 호출 주소). 한 건 {imageUrl, ccimDesc, imageNuri}."""
    body, status, url = get("https://www.khs.go.kr/cha/SearchImageOpenapi.do", {"ccbaKdcd": kdcd, "ccbaAsno": asno, "ccbaCtcd": ctcd})
    if status != 200:
        return [], url
    xml = re.sub(r"^\s*<\?xml[^>]*\?>", "", body).strip()
    out, cur = [], {}
    for m in re.finditer(r"<(sn|imageNuri|imageUrl|ccimDesc)>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?</\1>", xml, re.S):
        k, v = m.group(1), m.group(2).strip()
        if k == "sn" and cur:
            out.append(cur)
            cur = {}
        cur[k] = v
    if cur:
        out.append(cur)
    return [o for o in out if o.get("imageUrl")], url


def fetch_details():
    """좌표가 있는 유형 국가유산 상세를 모두 받아 khs-detail.jsonl에 덧붙인다(이어받기 가능). 분류(gcodeName)·소재지·사진 주소가 들어 있다."""
    items = json.loads((OUT / "khs-seoul-list.json").read_text())["items"]
    path = OUT / "khs-detail.jsonl"
    done = set()
    if path.exists():
        done = {json.loads(l)["cpno"] for l in path.open() if l.strip()}
    n = 0
    with path.open("a") as w:
        for it in items:
            cp = it["ccbaCpno"]
            if cp in done or it["ccmaName"] in ("국가무형유산", "시도무형유산"):
                continue
            try:
                if float(it["longitude"]) <= 0:
                    continue
            except ValueError:
                continue
            d, url = detail(cp)
            w.write(json.dumps({"cpno": cp, "url": url, "fetchedAt": now(), "detail": d}, ensure_ascii=False) + "\n")
            w.flush()
            n += 1
    return n


if __name__ == "__main__":
    if sys.argv[1:] == ["list"]:
        got = fetch_list()
        print(json.dumps({"items": len(got)}, ensure_ascii=False))
    elif sys.argv[1:] == ["details"]:
        print(json.dumps({"fetched": fetch_details()}))
    elif sys.argv[1:2] == ["detail"]:
        print(json.dumps(detail(sys.argv[2]), ensure_ascii=False, indent=1))
    else:
        raise SystemExit(__doc__)
