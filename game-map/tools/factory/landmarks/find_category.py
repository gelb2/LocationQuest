# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""위키미디어 공용 분류(하위 분류 한 단계 포함)의 사진을 받아 열어 볼 후보로 모은다(설계 10.3 5단계).

받은 파일은 photos/<이름>/에만 두고(깃 제외), find-<이름>.json에 주소·작가·라이선스·크기·촬영 날짜·촬영 위치를 적는다.
429·'too busy'는 web.get이 늘려 가며 다시 하고, 끝내 안 되면 error에 적는다(없음으로 적지 않는다).
사용: find_category.py <분류 이름> <이름> [--limit 60] [--minw 1000] [--files 'File:A.jpg|File:B.jpg']"""
import argparse
import json
import sys

from common import OUT
from refs import download
from web import now, trace_take
from wikimedia import GOOD_MIME, SKIP_TITLE, category_files, file_infos


def run(category, name, limit=60, minw=1000, extra=()):
    trace_take()
    titles, url, st = category_files(category, 200)
    subs = []
    d, st2, u2 = None, None, None
    from web import get_json
    from wikimedia import COMMONS
    d, st2, u2 = get_json(COMMONS, {"action": "query", "list": "categorymembers", "cmtitle": "Category:" + category.replace("Category:", ""), "cmtype": "subcat", "cmlimit": 30, "format": "json"})
    for c in (d or {}).get("query", {}).get("categorymembers", [])[:12]:
        t, _, _ = category_files(c["title"], 60)
        titles += t
        subs.append(c["title"])
    titles = list(dict.fromkeys(list(extra) + titles))
    urls, err = trace_take()
    infos = file_infos([t for t in titles if not SKIP_TITLE.search(t)][:600])
    cand = sorted((i for i in infos.values() if i["mime"] in GOOD_MIME and i["w"] >= minw), key=lambda i: -i["w"] * i["h"])
    out = []
    for info in cand[:limit]:
        file, sha = download(f"find/{name}", info["thumb"])
        out.append({"file": file, "sha256": sha if file else None, "error": None if file else sha, "pageUrl": info["pageUrl"], "title": info["title"], "w": info["w"], "h": info["h"],
                    "license": info["license"], "author": info["author"], "takenOn": (info["date"] or "")[:7].replace(":", "-") or None, "camera": info["camera"]})
    for t in extra:  # 지정한 파일은 크기가 작아도 받는다
        info = infos.get(t)
        if info and not any(o["title"] == t for o in out):
            file, sha = download(f"find/{name}", info["thumb"])
            out.append({"file": file, "sha256": sha if file else None, "error": None if file else sha, "pageUrl": info["pageUrl"], "title": info["title"], "w": info["w"], "h": info["h"],
                        "license": info["license"], "author": info["author"], "takenOn": (info["date"] or "")[:7].replace(":", "-") or None, "camera": info["camera"]})
    res = {"v": 1, "category": category, "subcategories": subs, "at": now(), "listed": len(titles), "usable": len(cand), "photos": out, "error": err, "urls": urls[:8]}
    (OUT / f"find-{name}.json").write_text(json.dumps(res, ensure_ascii=False, indent=1))
    print(json.dumps({"listed": len(titles), "usable": len(cand), "downloaded": sum(1 for o in out if o["file"]), "failed": sum(1 for o in out if not o["file"]), "error": err}, ensure_ascii=False))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("category")
    ap.add_argument("name")
    ap.add_argument("--limit", type=int, default=60)
    ap.add_argument("--minw", type=int, default=1000)
    ap.add_argument("--files", default="")
    a = ap.parse_args()
    run(a.category, a.name, a.limit, a.minw, [f for f in a.files.split("|") if f])
