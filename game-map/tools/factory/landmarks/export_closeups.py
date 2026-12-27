# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""closeups.mjs의 fromList가 읽는 모양으로 명단과 사진 장부를 내보낸다(--list <폴더>/list.json 옆에 references.json 배열).

list.json: 명단 항목의 배열(설계 1.5 그대로). references.json: 면을 채운 것으로 세는 자료(counts)의 배열
  {landmark, file(절대 경로), camera({bearing, away, middleAway, eye, aim, fov, target} 또는 null), credit, title, faces, step, pageUrl}
카메라가 없는 자료도 담는다(closeups는 카메라가 있는 줄만 비교 사진으로 쓴다).
사용: export_closeups.py [--zone 구역] [--rank 최대순위]   → seoul/factory/landmarks/closeups-input/"""
import argparse
import json
import sys

from common import OUT
from ledger import counts


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--zone")
    ap.add_argument("--rank", type=int)
    a = ap.parse_args()
    items = json.loads((OUT / "list.json").read_text())["items"]
    if a.zone:
        items = [i for i in items if i["zone"] == a.zone]
    if a.rank:
        items = [i for i in items if i.get("rank", 3) <= a.rank]
    ids = {i["id"] for i in items}
    refs = json.loads((OUT / "references.json").read_text())["items"]
    out = [{"landmark": r["landmark"], "file": str(OUT / r["file"]), "camera": r["camera"], "credit": r["credit"] or "", "title": r["title"], "faces": r["faces"], "step": r["step"], "pageUrl": r["url"]}
           for r in refs if r["landmark"] in ids and r["file"] and counts(r)]
    d = OUT / "closeups-input"
    d.mkdir(exist_ok=True)
    (d / "list.json").write_text(json.dumps(items, ensure_ascii=False, indent=1))
    (d / "references.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
    print(json.dumps({"list": len(items), "references": len(out), "withCamera": sum(1 for r in out if r["camera"])}, ensure_ascii=False))


if __name__ == "__main__":
    sys.exit(main())
