# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""가진 사진을 전부 찾아 목록으로 만든다. 건물 사진(참고)과 게임 화면 캡처(렌더)를 갈라서 적는다.

찾는 곳(본 체크아웃 기준):
  .git/team/jongno-photo, graphics-sources, namsan-region/refs, namsan-region, jongno-region, reference
  game-map/.terrain-cache/seoul/photos
  game-map/geodata/closeups/*.json 의 photos[] (파일이 없으면 source 주소만 있는 '주소만 있음'으로 적는다)
  verification/namsan/proofs.json 의 photo·sidePhoto
  .local-data (게임 캡처 폴더는 개수만 센다)
사용: photo_inventory.py   → seoul/factory/landmarks/photos-index.json
각 사진은 sha256·가로세로·바이트·찾은 곳을 적는다. 어느 건물의 어느 면인지는 photo-annotations.json(사진을 직접 열어 적은 것)이 붙인다."""
import hashlib
import json
import sys
from pathlib import Path

from PIL import Image

from common import HUB, OUT, write_json

TEAM = HUB / ".git/team"
REF_DIRS = {  # 건물 사진이 들어 있는 폴더(렌더가 섞인 폴더는 이름으로 골라 담는다)
    TEAM / "jongno-photo": ("da-", "do-", "dt-", "em-", "em2-", "sf-", "tw-"),
    TEAM / "graphics-sources/dongdaemun-photos": ("",),
    TEAM / "graphics-sources/samseong": ("",),
    TEAM / "namsan-region/refs": ("",),
    TEAM / "jongno-region": ("woldae",),
    TEAM / "namsan-region": ("cable",),
    TEAM / "reference/astra-namsan": ("yt-",),
    HUB / "game-map/.terrain-cache/seoul/photos": ("",),
}
IMG = {".jpg", ".jpeg", ".png", ".webp"}
RENDER_DIRS = [  # 게임 화면 캡처. 건물 사진이 아니라 개수만 센다.
    TEAM / "jongno-photo/before", TEAM / "jongno-photo/after", TEAM / "jongno-photo/final", TEAM / "jongno-photo/final-stills",
    TEAM / "jongno-photo/stills", TEAM / "jongno-photo/wide", TEAM / "jongno-region", TEAM / "namsan-region",
    TEAM / "namsan-gaps", TEAM / "region-review-1215", TEAM / "log-gfx-dongdaemun", TEAM / "roof-detail",
    TEAM / "graphics-sources/samseong/closeups-20261213", TEAM / "graphics-sources/samseong/closeups-20261213b",
    HUB / ".local-data/captures", HUB / ".local-data/measurements", HUB / ".local-data/docs", HUB / ".local-data/job-tmp",
    HUB / "public/places", HUB / "public/maps",
]


def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def entry(p, where):
    try:
        with Image.open(p) as im:
            w, h = im.size
    except Exception:
        w = h = None
    return {"path": str(p), "name": p.name, "where": where, "bytes": p.stat().st_size, "w": w, "h": h, "sha256": digest(p)}


def main():
    items, seen = [], {}
    for root, prefixes in REF_DIRS.items():
        if not root.exists():
            continue
        for p in sorted(root.iterdir()):
            if p.suffix.lower() not in IMG or not p.is_file():
                continue
            if not any(p.name.startswith(x) for x in prefixes):
                continue
            e = entry(p, str(root.relative_to(HUB)))
            if e["sha256"] in seen:
                seen[e["sha256"]]["same"] = seen[e["sha256"]].get("same", []) + [e["path"]]
                continue
            seen[e["sha256"]] = e
            items.append(e)
    # 가져오는 도구가 남긴 사진 주소(파일은 없음)
    listed = []
    for f in sorted((HUB / "game-map/geodata/closeups").glob("*.json")):
        for c in json.loads(f.read_text()):
            for ph in c.get("photos", []):
                listed.append({"closeup": c["id"], "region": c.get("region"), "building": c["name"], "file": ph["file"], "credit": ph.get("credit"),
                               "source": ph.get("source"), "bearing": ph.get("bearing"), "away": ph.get("away"),
                               "onDisk": any(Path(i["path"]).name == ph["file"] for i in items)})
    proofs = json.loads((HUB / "verification/namsan/proofs.json").read_text())
    for gid, pr in proofs.items():
        for k in ("photo", "sidePhoto"):
            if pr.get(k):
                listed.append({"closeup": f"proof:{gid}", "region": "namsan", "building": pr["name"], "file": pr[k], "credit": pr.get("provider"),
                               "source": None, "sha256": pr.get(k + "Sha256"), "onDisk": any(Path(i["path"]).name == Path(pr[k]).name for i in items)})
    renders = {}
    for d in RENDER_DIRS:
        if d.exists():
            renders[str(d.relative_to(HUB))] = sum(1 for p in d.rglob("*") if p.suffix.lower() in IMG)
    write_json(OUT / "photos-index.json", {"photos": items, "listed": listed, "renderCaptureDirs": renders})
    print(json.dumps({"photos": len(items), "listed": len(listed), "listedOnDisk": sum(1 for x in listed if x["onDisk"]), "renderDirs": len(renders)}, ensure_ascii=False))


if __name__ == "__main__":
    sys.exit(main())
