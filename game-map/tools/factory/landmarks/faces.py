# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""면 이름 바꾸기와 면별 자료 현황.

필요한 면은 설계 10.3의 일곱이다: front 정면, left 좌측, right 우측, rear 뒤, roof 지붕, entrance 입구, feature 특징 부위.
사진을 직접 열어 적은 목록(photo-annotations.json)은 back→rear, detail:<부위>→feature로 바꿔 쓴다.
면 판정: 건물 정면 방위(front)와 건물에서 카메라로 향하는 방위의 차로 정한다(|차| ≤ 35° 정면, > 145° 뒤, 그 사이는 차의 부호로 우·좌).
사용: faces.py   → seoul/factory/landmarks/faces.json (list.json과 references.json에서 센 면별 현황)"""
import json
import math
import sys
from collections import Counter
from pathlib import Path

from common import OUT, write_json
from ledger import NEEDS, counts

LABEL = {"front": "정면", "left": "좌측", "right": "우측", "rear": "뒤", "roof": "지붕", "entrance": "입구", "feature": "특징 부위"}
FROM_ANNOTATION = {"front": "front", "left": "left", "right": "right", "back": "rear", "roof": "roof", "entrance": "entrance"}


def plan_faces(faces):
    out = []
    for f in faces:
        g = "feature" if f.startswith("detail:") else FROM_ANNOTATION.get(f)
        if g and g not in out:
            out.append(g)
    return out


def face_from_bearing(front, camera_bearing):
    if front is None or camera_bearing is None:
        return None
    d = (camera_bearing - front + 540) % 360 - 180
    if abs(d) <= 35:
        return "front"
    if abs(d) > 145:
        return "rear"
    return "right" if d < 0 else "left"


def bearing(frm, to):
    """frm(lon,lat)에서 to로 향하는 방위(0=북, 시계 방향)."""
    dx = (to[0] - frm[0]) * math.cos(math.radians((frm[1] + to[1]) / 2))
    return (math.degrees(math.atan2(dx, to[1] - frm[1])) + 360) % 360


def main():
    items = json.loads((OUT / "list.json").read_text())["items"]
    refs = json.loads((OUT / "references.json").read_text())["items"] if (OUT / "references.json").exists() else []
    searches = [json.loads(l) for l in (OUT / "searches.jsonl").open()] if (OUT / "searches.jsonl").exists() else []
    by = {}
    for r in refs:
        by.setdefault(r["landmark"], []).append(r)
    searched = {s["landmark"] for s in searches}
    rows, c = [], Counter()
    for it in items:
        rs = by.get(it["id"], [])
        faces = {}
        for f in NEEDS:
            ok = [r for r in rs if f in r["faces"] and counts(r)]
            old = [r for r in rs if f in r["faces"] and r["oldLook"]]
            unv = [r for r in rs if f in r["faces"] and not r["oldLook"] and not counts(r)]
            faces[f] = {"status": "있음" if ok else ("옛 모습만" if old else ("확인 전" if unv else "없음")), "steps": sorted({r["step"] for r in ok}), "count": len(ok)}
            c[faces[f]["status"]] += 1 if it["id"] in searched or ok else 0
        rows.append({"id": it["id"], "name": it["name"], "zone": it["zone"], "class": it["class"], "searched": it["id"] in searched, "faces": faces,
                     "unclassified": sum(1 for r in rs if not r["faces"]), "missing": [f for f in NEEDS if faces[f]["status"] in ("없음", "옛 모습만", "확인 전")]})
    write_json(OUT / "faces.json", {"label": LABEL, "searchedLandmarks": len(searched), "faceStatus": dict(c), "items": rows})
    print(json.dumps({"landmarks": len(items), "searched": len(searched), "faceStatus": dict(c)}, ensure_ascii=False))


if __name__ == "__main__":
    sys.exit(main())
