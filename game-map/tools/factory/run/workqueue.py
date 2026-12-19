"""The work queue of what was made before (EDITOR-PLAN.md 22): every entry of revive/inventory.json is a `recheck` job; a wrong part becomes a `fix` job.

A job is taken out and goes through: the reference check (height, floors, outline), the photograph check, the comparison with Gwangju, a verdict (as it is · mended · new),
the map and the record in the ledger and on the server. One module call per step; the module that owns the steps knows how:
  --recheck=<job file>   writes F/agents/recheck/<job>.json   {"steps": {"정본 대조": {"ok","detail"}, "사진 대조": …, "광주 비교": …}, "parts": [{"part","ok","why"}]}
  --fix=<job file>       writes F/agents/fix/<job>.json       {"ok","part","why"}
  --apply=<job file>     writes F/agents/apply/<job>.json     {"commit","recorded"}   (the map, the ledger and the server)
The verdict is the program's, from the parts: no wrong part is `그대로`; at most half of the parts wrong is `고쳐서` (a fix job for each, then the check again); more is `새로`
(which part was wrong and why is written down). A job that fails writes its reason and the next job goes on. Nothing waits for a person.
New making of a building is not started while a recheck job of that building is open (the skip list handed to the agents)."""
import json
import os
from datetime import datetime
from pathlib import Path

from paths import F as REAL_F

OPEN = ("대기", "진행", "수리")


def now():
    return datetime.now().astimezone().isoformat(timespec="microseconds")


DONE = ("그대로", "고쳐서", "새로")


def inventory_path():
    """The ledger of what was made before: the revive module's inventory.json (LQ_FACTORY_REVIVE_DIR is its work folder), or LQ_FACTORY_INVENTORY."""
    if os.environ.get("LQ_FACTORY_INVENTORY"):
        return Path(os.environ["LQ_FACTORY_INVENTORY"])
    folder = Path(os.environ.get("LQ_FACTORY_REVIVE_DIR") or Path(__file__).resolve().parents[4] / "game-map" / "tools" / "factory" / "revive")
    return folder / "inventory.json"


def verdicts_path():
    """What this run decided, kept in the cache so the run never edits another module's tracked file."""
    return REAL_F / "run" / "inventory-verdicts.json"


def read_inventory():
    path = inventory_path()
    if not path.is_file():
        return []
    data = json.loads(path.read_text())
    items = (data.get("entries") or data.get("items") or []) if isinstance(data, dict) else data
    decided = json.loads(verdicts_path().read_text()) if verdicts_path().is_file() else {}
    return [{**item, **decided.get(ident_of(item), {})} for item in items]


def key_of(item):
    return item.get("key") or (item.get("keys") or [None])[0]


def ident_of(item):
    return "recheck|" + (item.get("name") or "") + "|" + (key_of(item) or "")


def where_from(item):
    place = item.get("from") or item.get("origin") or {k: item[k] for k in ("file", "stash", "commit", "branch", "patch", "tgz") if item.get(k)} or ""
    return place if isinstance(place, str) else json.dumps(place, ensure_ascii=False, sort_keys=True)


def is_stash(origin):
    return "stash" in (origin or "")


class Queue:
    def __init__(self, store):
        self.store = store

    def sync(self, zone_of):
        """One recheck job per inventory entry; an entry added to the ledger later gets its job the next time. An entry that already has a verdict is counted as done."""
        added = 0
        for item in read_inventory():
            ident = ident_of(item)
            if self.store.one("SELECT id FROM queue WHERE ident=?", ident):
                continue
            verdict = item.get("verdict") if item.get("verdict") in DONE else None
            self.store.do("INSERT INTO queue(kind, ident, name, key, zone, origin, state, verdict, commit_ref, created, updated) VALUES('recheck',?,?,?,?,?,?,?,?,?,?)", ident, item.get("name"),
                          key_of(item), item.get("zone") or zone_of(key_of(item)), where_from(item), "끝" if verdict else "대기", verdict, item.get("commit"), now(), now())
            added += 1
        return added

    def reset_interrupted(self):
        """A job that was being worked on when the run stopped is taken again."""
        self.store.do("UPDATE queue SET state='대기' WHERE state='진행'")

    def pending(self, zone):
        """Open jobs of this zone and of buildings whose zone is not known yet: mended parts first, then stash work, then in the order they came."""
        rows = self.store.all("SELECT * FROM queue WHERE state IN ('대기','수리') AND (zone=? OR zone IS NULL) ORDER BY id", zone)
        return sorted((dict(r) for r in rows), key=lambda r: (r["kind"] != "fix", not is_stash(r["origin"]), r["id"]))

    def open_keys(self):
        return sorted({r["key"] for r in self.store.all("SELECT DISTINCT key FROM queue WHERE state IN ('대기','진행','수리') AND key IS NOT NULL")})

    def counts(self, zone=None):
        where, args = (" WHERE zone=? OR zone IS NULL", (zone,)) if zone else ("", ())
        rows = self.store.all("SELECT state, verdict, kind, COUNT(*) c FROM queue" + where + " GROUP BY state, verdict, kind", *args)
        out = {"남은": 0, "끝난": 0, "실패": 0, "사진 대기": 0, "판정": {"그대로": 0, "고쳐서": 0, "새로": 0}, "고치는 일감": {"남은": 0, "끝난": 0}}
        for r in rows:
            if r["kind"] == "fix":
                out["고치는 일감"]["남은" if r["state"] in OPEN else "끝난"] += r["c"]
                continue
            if r["state"] in OPEN:
                out["남은"] += r["c"]
                if r["verdict"] == "정본 일치, 사진 대기":
                    out["사진 대기"] += r["c"]
            elif r["state"] == "실패":
                out["실패"] += r["c"]
            else:
                out["끝난"] += r["c"]
                if r["verdict"] in out["판정"]:
                    out["판정"][r["verdict"]] += r["c"]
        return out
