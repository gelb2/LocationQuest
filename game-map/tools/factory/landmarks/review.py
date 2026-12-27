# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""받은 사진을 직접 열어 본 결과(reviews.json)를 장부에 적용한다. 설계 20절 6번: 사진마다 그 건물이 맞는지 간판·주소·길 모양·옆 건물 가운데 둘로 확인해 적는다.

reviews.json: [{"landmark": id, "match": 사진 파일 이름 앞부분(sha16)이나 제목 일부, "faces": [..], "cues": [..둘 이상], "seen": 본 것, "reject": 사유(그 건물이 아니면)}]
적용: 면·sameBuilding·state를 바꾼다. reject면 state=unused, unusedReason에 사유를 적는다(면은 비운다).
시트: review.py sheet <명소 id> [시작]   → sheets/<id>-N.jpg 에 번호 붙은 접촉 시트를 만든다(열어 보는 용도)
사용: review.py apply"""
import os
import json
import sys
from pathlib import Path

from common import HERE, OUT, input_hashes, write_bundle
from ledger import Ledger

ALLOWED = {"간판", "주소", "길 모양", "옆 건물"}


def apply():
    led = Ledger()
    rv = json.loads((HERE / "reviews.json").read_text())
    n = bad = 0
    for r in rv:
        hits = [x for x in led.refs if x["landmark"] == r["landmark"] and (r["match"] in (x["file"] or "") or r["match"] in (x["title"] or "") or r["match"] in (x["url"] or ""))]
        if not hits:
            bad += 1
            print("못 찾음", r["landmark"], r["match"])
            continue
        for x in hits:
            if r.get("reject"):
                x.update({"faces": [], "state": "unused", "unusedReason": r["reject"]})
            else:
                cues = [c for c in r["cues"] if c in ALLOWED]
                if len(set(cues)) < 2:
                    raise SystemExit(f"{r['landmark']} {r['match']}: 같은 건물 근거가 둘 미만")
                x["faces"] = r["faces"]
                x["sameBuilding"] = {"cues": cues, "seen": r["seen"], "ok": True}
                x["unusedReason"] = None if x["sightFirst"] is not False else x["unusedReason"]
                x["state"] = "reviewed"
            n += 1
    led.save(input_hashes([OUT / "list.json", HERE / "reviews.json"]))
    print(json.dumps({"applied": n, "notFound": bad}))


def sheet(lid, start=0):
    from PIL import Image, ImageDraw, ImageFont
    led = Ledger()
    refs = [r for r in led.refs if r["landmark"] == lid and r["file"]]
    font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 14)
    cols, rows, tw, th = 4, 3, 440, 330
    chunk = refs[start:start + cols * rows]
    sh = Image.new("RGB", (cols * tw, rows * (th + 38)), "white")
    d = ImageDraw.Draw(sh)
    for k, r in enumerate(chunk):
        try:
            im = Image.open(OUT / r["file"]).convert("RGB")
            im.thumbnail((tw - 4, th - 4))
        except Exception:
            im = Image.new("RGB", (80, 80), "gray")
        x, y = (k % cols) * tw, (k // cols) * (th + 38)
        d.text((x + 3, y + 2), f"[{start + k}] {Path(r['file']).stem[:16]} s{r['step']}", fill="black", font=font)
        d.text((x + 3, y + 18), (r["title"] or "")[:60], fill="black", font=font)
        sh.paste(im, (x + 2, y + 38))
    out = Path(os.path.expanduser("~/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory/sheets")) / f"{lid}-{start // 12}.jpg"
    out.parent.mkdir(exist_ok=True)
    sh.save(out, quality=82)
    print(out, len(refs))


if __name__ == "__main__":
    if sys.argv[1:2] == ["apply"]:
        apply()
    elif sys.argv[1:2] == ["sheet"]:
        sheet(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 0)
    else:
        raise SystemExit(__doc__)
