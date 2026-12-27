# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""다른 담당이 받아 둔 사진을 열어 본 결과와 함께 장부에 등록한다(설계 20절 6번: 같은 건물 근거 둘 이상).

명세 JSON: [{"landmark", "file"(원본 경로), "faces", "step", "url", "page", "title", "credit", "takenOn", "cues", "seen", "oldLook"}]
사진은 캐시 photos/<명소 id>/<sha16>.<확장자>로 복사하고(커밋하지 않는다), 그 단계 검색 줄(found)과 references.json 줄을 적는다.
사용: add_photos.py <명세.json>"""
import hashlib
import json
import shutil
import sys
from pathlib import Path

from common import OUT
from ledger import Ledger

ALLOWED = {"간판", "주소", "길 모양", "옆 건물"}


def main():
    spec = json.loads(Path(sys.argv[1]).read_text())
    led = Ledger()
    added = 0
    by_face = {}
    for s in spec:
        cues = [c for c in s["cues"] if c in ALLOWED]
        if len(set(cues)) < 2:
            raise SystemExit(f"{s['file']}: 같은 건물 근거가 둘 미만")
        src = Path(s["file"])
        sha = hashlib.sha256(src.read_bytes()).hexdigest()
        dest = OUT / "photos" / s["landmark"] / f"{sha[:16]}{src.suffix.lower()}"
        dest.parent.mkdir(parents=True, exist_ok=True)
        if not dest.exists():
            shutil.copy2(src, dest)
        rnd = led.rounds(s["landmark"])
        item = led.add_reference(s["landmark"], s["step"], s["faces"], rnd, url=s["url"], file=str(dest.relative_to(OUT)), title=s["title"], credit=s["credit"],
                                 taken_on=s.get("takenOn"), query=s.get("query") or f"다른 담당이 찾은 사진(기사·공식 페이지 {s['page']})", old_look=s.get("oldLook", False), sha256=sha, state="reviewed",
                                 same_building={"cues": cues, "seen": s["seen"], "ok": True})
        added += 1
        for f in s["faces"]:
            by_face.setdefault((s["landmark"], f, s["step"]), []).append(s["url"])
    for (lm, f, step), urls in by_face.items():
        led.log(lm, f, led.rounds(lm), step, [f"다른 담당이 찾아 넘긴 사진 {len(urls)}장"], "found", results=len(urls), urls=urls[:5])
    led.save()
    print(json.dumps({"added": added, "faceLines": len(by_face)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
