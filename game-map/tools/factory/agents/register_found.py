# 정본: 설계 10.3, 10.4(찾기 에이전트가 돌려준 글은 자료로만 쓴다. 형식 검사를 통과한 항목만 저장하고 파일은 프로그램이 받는다).
"""찾기 호출이 돌려준 사진 목록을 landmarks의 장부(refs.py·ledger.py)로 받고 등록한다. 파일 받기는 landmarks의 download(robots.txt 확인, 해시 이름으로 저장)를 그대로 쓴다.
  register_found.py download <found.json>   → 사진마다 받아서 file(landmarks 폴더 기준)·sha256·bytes를 더해 표준 출력으로
  register_found.py register <checked.json> → 검사를 통과한 사진을 장부에 단계 순서대로 등록하고 찾은 기록(searches.jsonl)을 적는다
LQ_CACHE는 landmarks와 같다."""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(sys.argv[1]))
from common import OUT  # noqa: E402
from ledger import Ledger, LedgerError  # noqa: E402
from refs import download  # noqa: E402
from common import write_bundle  # noqa: E402

MAGIC = (b"\xff\xd8\xff", b"\x89PNG", b"RIFF")
MAX = 20 * 1024 * 1024


def do_download(data):
    out = []
    for p in data["photos"]:
        if not p["imageUrl"].startswith("https://"):
            out.append({**p, "file": None, "why": "https 주소가 아니다"})
            continue
        rel, sha = download(data["landmark"], p["imageUrl"])
        if not rel:
            out.append({**p, "file": None, "why": sha})
            continue
        path = OUT / rel
        head = path.read_bytes()[:12]
        if not any(head.startswith(m) for m in MAGIC) or path.stat().st_size > MAX:
            path.unlink(missing_ok=True)
            out.append({**p, "file": None, "why": "JPEG·PNG·WebP가 아니거나 20MB를 넘는다"})
            continue
        out.append({**p, "file": rel, "sha256": sha, "bytes": path.stat().st_size})
    return {**data, "photos": out}


def do_register(data):
    led, landmark = Ledger(), data["landmark"]
    rnd = max(led.rounds(landmark), 1)
    logged = 0
    for s in data["searches"]:
        led.log(landmark, s["face"], rnd, s["step"], s["queries"], s["result"], results=s["results"], urls=s["urls"], error=s["error"])
        logged += 1
    added, refused = [], []
    for p in data["photos"]:
        if not p.get("file"):
            refused.append({"url": p["imageUrl"], "why": p.get("why")})
            continue
        check = p["check"]
        try:
            ref = led.add_reference(landmark, p["step"], p["faces"] or check["faces"], rnd, url=p["imageUrl"], file=p["file"], title=p["title"], credit=p["credit"], taken_on=p["takenOn"], query=p["query"],
                                    old_look=p.get("oldLook", False), sha256=p["sha256"], camera=None, state="reviewed",
                                    same_building={"cues": check["cues"], "seen": check["seen"], "ok": bool(check["ok"] and len(check["cues"]) >= 2)}, sight_first=check["sightFirst"])
            added.append(ref["id"])
        except LedgerError as e:
            refused.append({"url": p["imageUrl"], "why": str(e)})
    led.save()
    return {"landmark": landmark, "round": rnd, "searchLines": logged, "added": added, "refused": refused}


def patch_refs(change):
    """디스크의 references.json을 새로 읽어 자료마다 change(ref)를 적용해 그대로 쓴다. Ledger.save는 디스크의 reviewed·unused를 앞세워 고친 값을 되돌리므로 쓰지 않는다."""
    led = Ledger()
    items = json.loads(led.rp.read_text())["items"]
    done = [r["id"] for r in items if change(r)]
    write_bundle(led.rp, items, led.inputs)
    return done


def do_update(data):
    """다시 열어 본 결과로 장부의 같은 건물 확인과 시선, 면을 고쳐 적는다."""
    by = {u["id"]: u["check"] for u in data["updates"]}
    out = []

    def change(ref):
        c = by.get(ref["id"])
        if not c:
            return False
        ok = bool(c["ok"] and len(c["cues"]) >= 2)
        ref["sameBuilding"] = {"cues": c["cues"], "seen": c["seen"], "ok": ok}
        ref["sightFirst"] = c["sightFirst"]
        if c["faces"]:
            ref["faces"] = c["faces"]
        ref["state"] = "reviewed"
        ref["unusedReason"] = None if ok and c["sightFirst"] is not False else ("카메라에서 건물로 향한 시선이 옆 건물에 먼저 닿는다" if ok else "같은 건물 근거가 둘 미만이다: " + c["seen"][:120])
        out.append({"id": ref["id"], "ok": ok, "sightFirst": c["sightFirst"], "counts": ok and c["sightFirst"] is not False})
        return True

    patch_refs(change)
    return {"landmark": data["landmark"], "updated": out}


def do_mark(data):
    """사진 확인이 잘못 통과시킨 자료를 장부에서 안 쓴다로 돌린다(이유 필수)."""
    why = {u["id"]: u["reason"] for u in data["marks"]}

    def change(ref):
        if ref["id"] not in why:
            return False
        ref["sameBuilding"] = {**ref["sameBuilding"], "ok": False}
        ref["state"] = "unused"
        ref["unusedReason"] = why[ref["id"]]
        return True

    return {"marked": patch_refs(change)}


def do_confirm(data):
    """사람(조정자)이 사진을 직접 열어 본 확인을 장부에 적는다. 확인한 사람과 근거를 seen에 남긴다."""
    by = {u["id"]: u for u in data["confirms"]}

    def change(ref):
        u = by.get(ref["id"])
        if not u:
            return False
        ref["sameBuilding"] = {"cues": u["cues"], "seen": u["seen"], "ok": True, "reviewedBy": u["by"]}
        ref["sightFirst"] = True
        ref["state"] = "reviewed"
        ref["unusedReason"] = None
        if u.get("faces"):
            ref["faces"] = u["faces"]
        return True

    return {"confirmed": patch_refs(change)}


if __name__ == "__main__":
    cmd, src = sys.argv[2], sys.argv[3]
    data = json.loads(Path(src).read_text())
    print(json.dumps({"download": do_download, "register": do_register, "update": do_update, "mark": do_mark, "confirm": do_confirm}[cmd](data), ensure_ascii=False))
