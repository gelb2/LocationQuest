# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""명단을 다시 만들어 명소 번호가 바뀐 뒤 장부(searches.jsonl, references.json, photos/, reviews.json)의 옛 번호를 새 번호로 옮긴다.

짝짓기: 옛 list.json(list-prev.json)의 항목과 새 항목이 건물키(OSM·GIS)를 하나라도 나누면 같은 명소다. 키가 없으면 같은 구역·같은 이름이다.
한 옛 번호가 새 번호 여럿에 맞으면 이름이 같은 쪽, 그다음 거리가 가까운 쪽을 쓴다. 맞는 새 번호가 없으면 옮기지 않고 그대로 두고 출력에 적는다.
사용: migrate_ids.py   (list-prev.json 은 명단을 다시 만들기 전에 list.json을 복사해 둔 것)"""
import json
import re
import shutil
import sys

from common import OUT, compact, input_hashes, meters, norm, write_bundle


def main():
    prev = json.loads((OUT / "list-prev.json").read_text())["items"]
    new = json.loads((OUT / "list.json").read_text())["items"]
    newids = {i["id"] for i in new}
    by_key = {}
    for i in new:
        for k in i["keys"]:
            by_key.setdefault(k, []).append(i)
    mapping, lost = {}, []
    for o in prev:
        if o["id"] in newids:
            continue
        cands = {}
        for k in o["keys"]:
            for i in by_key.get(k, []):
                cands[i["id"]] = i
        if not cands:
            cands = {i["id"]: i for i in new if i["zone"] == o["zone"] and norm(i["name"]) == norm(o["name"])}
        if not cands:
            lost.append(o["id"])
            continue
        best = sorted(cands.values(), key=lambda i: (norm(i["name"]) != norm(o["name"]), meters([i["lon"], i["lat"]], [o["lon"], o["lat"]]) if i["lat"] and o["lat"] else 9e9))[0]
        mapping[o["id"]] = best["id"]
    if not mapping:
        print(json.dumps({"moved": 0, "lost": lost}, ensure_ascii=False))
        return
    # searches.jsonl
    lines = [json.loads(l) for l in (OUT / "searches.jsonl").open()]
    for s in lines:
        s["landmark"] = mapping.get(s["landmark"], s["landmark"])
    (OUT / "searches.jsonl").write_text("".join(compact(s) + "\n" for s in lines))
    # references.json와 photos/
    d = json.loads((OUT / "references.json").read_text())
    for r in d["items"]:
        old = r["landmark"]
        if old in mapping:
            r["landmark"] = mapping[old]
            if r["file"] and r["file"].startswith(f"photos/{old}/"):
                src, dst = OUT / r["file"], OUT / "photos" / mapping[old] / r["file"].split("/")[-1]
                dst.parent.mkdir(parents=True, exist_ok=True)
                if src.exists() and not dst.exists():
                    shutil.move(str(src), str(dst))
                r["file"] = f"photos/{mapping[old]}/{dst.name}"
    seen, items = set(), []
    for r in d["items"]:  # 옮긴 뒤 같은 (명소, 자료 번호)가 겹치면 판정이 있는 쪽 하나만 둔다
        key = (r["landmark"], r["sha256"] or r["url"] or r["file"])
        if key in seen:
            continue
        seen.add(key)
        items.append(r)
    write_bundle(OUT / "references.json", items, d["inputs"])
    rv = json.loads((__import__("pathlib").Path(__file__).parent / "reviews.json").read_text())
    for r in rv:
        r["landmark"] = mapping.get(r["landmark"], r["landmark"])
    (__import__("pathlib").Path(__file__).parent / "reviews.json").write_text(json.dumps(rv, ensure_ascii=False, indent=1))
    print(json.dumps({"moved": len(mapping), "lost": lost, "mapping": mapping}, ensure_ascii=False))


if __name__ == "__main__":
    sys.exit(main())
