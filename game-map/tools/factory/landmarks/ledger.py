# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""자료 찾기 장부(설계 1.5, 10.3): searches.jsonl과 references.json.

규칙: 면마다 1단계부터 차례로 찾고, 앞 단계(1~step-1)의 기록이 같은 명소·같은 면에 없으면 자료 등록을 거절한다(LedgerError).
같은 건물 확인(sameBuilding): 간판·주소·길 모양·옆 건물 가운데 둘을 적어야 ok다. ok가 아니거나 sightFirst가 false인 자료는 면을 채운 것으로 세지 않는다.
면을 아직 못 정한 자료(faces가 빈 배열)는 앞 단계 기록이 그 명소에 면 하나 이상으로 있으면 받는다.
searches.jsonl 한 줄: {landmark, face, round, step, queries[], result(found none blocked), results(본 결과 수), urls[](본 주소), error(오류면 문장, 이때 result=blocked), at, ...}
references.json 한 건: id, landmark, step, faces, url, file, title, credit, takenOn, foundOn, query, oldLook, sha256, camera, state, unusedReason, sameBuilding{cues, seen, ok}, sightFirst."""
import json
import uuid
from pathlib import Path

from common import OUT, compact, write_bundle
from web import now

NEEDS = ["front", "left", "right", "rear", "roof", "entrance", "feature"]
SEARCHES = OUT / "searches.jsonl"
REFERENCES = OUT / "references.json"
NS = uuid.UUID("5f6f3a52-9a4b-4d2c-8d0e-0a1b2c3d4e5f")


class LedgerError(Exception):
    pass


class Ledger:
    def __init__(self, searches=SEARCHES, references=REFERENCES):
        self.sp, self.rp = Path(searches), Path(references)
        self.searches = [json.loads(l) for l in self.sp.open() if l.strip()] if self.sp.exists() else []
        self.refs = json.loads(self.rp.read_text())["items"] if self.rp.exists() else []
        self.inputs = json.loads(self.rp.read_text())["inputs"] if self.rp.exists() else {}

    def reload(self):
        """다른 프로세스(공식 단계만 도는 쪽)가 적은 줄을 다시 읽는다."""
        if self.sp.exists():
            self.searches = [json.loads(l) for l in self.sp.open() if l.strip()]
        if self.rp.exists():
            disk = json.loads(self.rp.read_text())["items"]
            have = {r["id"] for r in self.refs}
            self.refs += [d for d in disk if d["id"] not in have]

    def rounds(self, landmark):
        return max([s["round"] for s in self.searches if s["landmark"] == landmark] or [0])

    def logged(self, landmark, face, rnd):
        return {s["step"] for s in self.searches if s["landmark"] == landmark and s["face"] == face and s["round"] == rnd}

    def log(self, landmark, face, rnd, step, queries, result, *, results=0, urls=None, error=None, **extra):
        """한 줄을 적는다. results=본 결과 수, urls=본 주소, error=호출 오류. 오류가 있으면 result는 none이 아니라 blocked이다."""
        if result not in ("found", "none", "blocked"):
            raise LedgerError(f"result {result}")
        if error and result != "blocked" and not (result == "found" and results):
            result = "blocked"
        if result == "none" and error:
            raise LedgerError("오류가 있는 검색은 none으로 적지 않는다")
        if step < 1 or step > 7:
            raise LedgerError(f"step {step}")
        line = {"landmark": landmark, "face": face, "round": rnd, "step": step, "queries": queries, "result": result, "results": results, "urls": urls or [], "error": error, "at": now(), **extra}
        self.searches.append(line)
        with self.sp.open("a") as w:
            w.write(compact(line) + "\n")
        return line

    def add_reference(self, landmark, step, faces, rnd, *, url=None, file=None, title=None, credit=None, taken_on=None, query=None, old_look=False,
                      sha256=None, camera=None, state="pending", unused_reason=None, found_on=None, same_building=None, sight_first=None):
        for f in faces or [None]:
            targets = [f] if f else sorted({s["face"] for s in self.searches if s["landmark"] == landmark and s["round"] == rnd})
            if not targets and step > 1:
                raise LedgerError(f"{landmark}: 앞 단계 기록이 없다")
            for t in targets:
                miss = [k for k in range(1, step) if k not in self.logged(landmark, t, rnd)]
                if miss:
                    raise LedgerError(f"{landmark} {t}: {miss}단계 기록이 없어 {step}단계 자료를 받을 수 없다")
        if not (url or file):
            raise LedgerError("url이나 file이 있어야 한다")
        rid = str(uuid.uuid5(NS, f"{landmark}|{sha256 or url or file}"))
        item = {"id": rid, "landmark": landmark, "step": step, "faces": list(faces), "url": url, "file": file, "title": title, "credit": credit,
                "takenOn": taken_on, "foundOn": found_on or now()[:10], "query": query, "oldLook": bool(old_look), "sha256": sha256, "camera": camera,
                "state": state, "unusedReason": unused_reason,
                "sameBuilding": same_building or {"cues": [], "seen": None, "ok": False}, "sightFirst": sight_first}
        if not item["sameBuilding"]["ok"] and not item["unusedReason"]:
            item["unusedReason"] = "사진을 열어 같은 건물인지 확인하기 전(간판·주소·길 모양·옆 건물 가운데 둘)"
        if sight_first is False and not item["unusedReason"]:
            item["unusedReason"] = "카메라에서 건물로 향한 시선이 옆 건물에 먼저 닿는다"
        if any(r["id"] == rid for r in self.refs):
            return next(r for r in self.refs if r["id"] == rid)
        self.refs.append(item)
        return item

    def save(self, inputs=None):
        """저장 직전에 디스크 판을 다시 읽어 합친다: 디스크에만 있는 자료는 더하고, 직접 열어 본 결과(state reviewed·unused)는 디스크 쪽을 따른다."""
        if self.rp.exists():
            disk = json.loads(self.rp.read_text())["items"]
            mem = {r["id"]: i for i, r in enumerate(self.refs)}
            for d in disk:
                if d["id"] not in mem:
                    self.refs.append(d)
                elif d["state"] in ("reviewed", "unused"):
                    self.refs[mem[d["id"]]] = d
        write_bundle(self.rp, self.refs, inputs if inputs is not None else self.inputs)


def counts(ref):
    """이 자료가 면을 채운 것으로 세어지는가: 파일이나 주소가 있고, 옛 모습이 아니고, 같은 건물 확인 둘이 ok이고, 시선이 옆 건물에 먼저 닿지 않는다."""
    return bool((ref["file"] or ref["url"]) and not ref["oldLook"] and ref["sameBuilding"]["ok"] and ref["sightFirst"] is not False and not ref["unusedReason"])
