"""Save the 서울특별시 rows of national standard datasets on data.go.kr as std-<number>.json, without logging in.

정본: [서울 원천](../../../../SOURCE-PIPELINE-CANON.md#서울-원천) · 기록: [서울 원천 수집](../../../../records/SEOUL-SOURCES-20261212.md)

Same request as db/places/get_standard.py (Gwangju). A row is kept when one of its values names 서울특별시, or its
coordinates fall in Seoul's box and no value names 경기·인천. Phone columns are left out.
Usage: get_standard_seoul.py <folder> <number>..."""
import hashlib, json, subprocess, sys, urllib.parse
from pathlib import Path

BOX = (37.41, 37.72, 126.73, 127.20)


def get(url):
    return json.loads(subprocess.run(["curl", "-s", "-m", "300", url], capture_output=True, check=True).stdout)


def keep(row):
    text = " ".join(str(v) for v in row.values())
    if "서울특별시" in text or "서울시" in text:
        return True
    lat = next((v for k, v in row.items() if "위도" in k), 0)
    lon = next((v for k, v in row.items() if "경도" in k), 0)
    try:
        inside = BOX[0] < float(lat) < BOX[1] and BOX[2] < float(lon) < BOX[3]
    except (TypeError, ValueError):
        return False
    return inside and "경기" not in text and "인천" not in text


def save(folder, number):
    head = get(f"https://www.data.go.kr/download/columList.json?pk={number}&ext=CSV")
    table, names, total = head["tableVO"], {c["columCode"]: c["columNm"] for c in head["columList"]}, int(head["totalCount"])
    kept, page = [], 1
    while (page - 1) * 10000 < total:
        query = [("publicDataPk", number), *[("colNmList", n) for n in table["colNmList"]],
                 ("totalCount", total), ("svcTableNm", table["svcTableNm"]), ("perPage", 10000), ("page", page)]
        answer = get("https://www.data.go.kr/download/standard.json?" + urllib.parse.urlencode(query))
        found = answer if isinstance(answer, list) else next((v for v in answer.values() if isinstance(v, list)), [])
        if not found:
            break
        for row in found:
            row = {names.get(k, k): v for k, v in row.items() if v not in (None, "") and k in names and "전화" not in names[k]}
            if keep(row):
                kept.append(row)
        page += 1
    target = Path(folder) / f"std-{number}.json"
    target.write_text(json.dumps(kept, ensure_ascii=False))
    print(json.dumps({"number": number, "name": head["fileName"], "total": total, "kept": len(kept), "bytes": target.stat().st_size,
                      "sha256": hashlib.sha256(target.read_bytes()).hexdigest()}, ensure_ascii=False))


if __name__ == "__main__":
    for n in sys.argv[2:]:
        save(sys.argv[1], n)
