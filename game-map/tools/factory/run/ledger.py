"""The reading ledger before anything is made (EDITOR-PLAN.md 21, 21.1, 21.2).

Order of a run: the start check, reading everything, the check of what is not used, then making. The ledger lists, for every Seoul source and every (reader, layer) use,
what was read in the zone's range: rows, rows in the zone, values adopted. An entry is
  쓴다      rows read and values adopted
  안 쓴다   allowed only with the reason `참고할 데이터 없음`, the file read to the end and 0 rows in the zone, counted again by the program
  빈칸      nothing read
Any other reason, or rows in the zone with nothing adopted, is rejected. A blank or a rejected entry becomes a work order that goes back to the owning module's reading
command, and this repeats until the ledger has neither. An entry rejected three times is given to the agent path instead of being skipped.
Until the ledger is clean the writers (layers, shape, agents) and what follows them are not called, and there is no option that skips this."""
import json
import subprocess
import sys
from pathlib import Path

import jsonio
import layout
from layout import F
from paths import HERE, MODULES

OK_REASON = "참고할 데이터 없음"


def normalise(item):
    return {"source": item["source"], "reader": item["reader"], "layer": item["layer"], "stage": item.get("stage"), "status": item.get("status"), "rows": item.get("rows", 0), "inZone": item.get("inZone", 0),
            "adopted": item.get("adopted", 0) if not isinstance(item.get("adopted"), dict) else sum(item["adopted"].values()), "reason": item.get("reason"), "verified": item.get("verified", True)}


def gate_entries(data, readers):
    """The entries that can hold up making, from the ledger's own JSON: the refused ones that block the third stage (`blocking`) and the blanks of a source that stage 1 or 2 reads.
    Entries of stage 3 and after (the reference pictures, the landmark evidence) are checked when those stages end."""
    out, seen = [], set()

    def add(item, status, reason):
        used = item.get("usedAt") or []
        early = [u for u in used if (u.get("stage") or 2) <= 2]
        if not early:
            return
        key = (item["source"], item.get("file"))
        if key in seen:
            return
        seen.add(key)
        pick = next((u for u in early if u["reader"] != "run"), early[0])
        if pick["reader"] not in readers and early[0]["reader"] in readers:
            pick = early[0]
        if pick["reader"] not in readers:
            return
        out.append({"source": item["source"], "reader": pick["reader"], "layer": pick.get("layer", ""), "stage": pick.get("stage"), "status": status, "rows": item.get("rows", 0),
                    "inZone": item.get("inZone", 0), "adopted": item.get("adoptedTotal", 0), "reason": reason, "verified": True, "file": item.get("file")})

    by_file = {item.get("file"): item for item in data.get("refused", [])}
    for blocked in data.get("blocking", []):
        item = by_file.get(blocked.get("file")) or blocked
        add({**item, "source": blocked["source"]}, "안 쓴다", "반려: " + str(blocked.get("refused", "")))
    # What holds up making is what the ledger itself lists as blocking the third stage; its other blanks (files nobody has to read for the zone yet) are checked when their stage ends.
    return out


def real_entries(z, readers):
    """From `sources.py ledger --zone` when that command exists, else from `sources.py report --json`, whose rows hold the same counts."""
    folder = z.sources_dir()
    env = z.sources_env()
    done = subprocess.run([sys.executable, str(folder / "sources.py"), "ledger", "--zone", z.zone, "--json"], capture_output=True, text=True, env=env)
    if done.returncode in (0, 1):
        try:
            data = json.loads(done.stdout)
            if "blocking" in data or "blanks" in data:
                return gate_entries(data, readers), "sources.py ledger"
            return [normalise(e) for e in (data.get("entries") or data.get("rows") or []) if e["reader"] in readers], "sources.py ledger"
        except (json.JSONDecodeError, KeyError):
            pass
    done = subprocess.run([sys.executable, str(folder / "sources.py"), "report", "--json"], capture_output=True, text=True, env=env)
    out = []
    for row in json.loads(done.stdout)["rows"]:
        if row["reader"] not in readers:
            continue
        e = normalise(row)
        if e["adopted"] > 0:
            e["status"] = "쓴다"
        elif e["rows"] == 0:
            e["status"] = "빈칸"
        elif e["inZone"] == 0:
            e["status"], e["reason"] = "안 쓴다", OK_REASON
        else:
            e["status"], e["reason"] = "안 쓴다", ""
        out.append(e)
    return out, "sources.py report"


def fixture_entries(z, readers):
    """The same entries from the test registry and the test reads lines of this run."""
    registry = json.loads((HERE / "fixture" / "registry.json").read_text())
    runs = {r["run_id"] for r in z.store.all("SELECT run_id FROM runs WHERE zone=?", z.zone)}
    lines = []
    for path in layout.glob_all("*/reads.jsonl"):
        lines += [d for d in jsonio.read_lines(path) if d.get("run") in runs]
    notes = jsonio.read_lines(F / "sources" / "notes.jsonl") if (F / "sources" / "notes.jsonl").is_file() else []
    out = []
    for group in registry["groups"]:
        for use in group.get("uses", []):
            if use["reader"] not in readers:
                continue
            mine = [d for d in lines if d["source"] == group["id"] and d["reader"] == use["reader"] and d["layer"] == use["layer"]]
            rows, in_zone = sum(d["rows"] for d in mine), sum(d["inZone"] for d in mine)
            adopted = sum(sum(d["adopted"].values()) for d in mine)
            note = [n for n in notes if n["source"] == group["id"] and n["reader"] == use["reader"] and n.get("run") in runs]
            e = {"source": group["id"], "reader": use["reader"], "layer": use["layer"], "rows": rows, "inZone": in_zone, "adopted": adopted, "reason": None, "verified": True}
            if adopted > 0:
                e["status"] = "쓴다"
            elif note:
                e["status"], e["reason"] = "안 쓴다", note[-1]["reason"]
            elif rows == 0:
                e["status"] = "빈칸"
            elif in_zone == 0:
                e["status"], e["reason"] = "안 쓴다", OK_REASON
            else:
                e["status"], e["reason"] = "안 쓴다", ""
            out.append(e)
    return out, "시험 장부"


def verdict(e):
    """ok, blank or rejected."""
    if e["status"] == "쓴다":
        return "ok" if e["adopted"] > 0 and e["rows"] > 0 else "blank"
    if e["status"] == "안 쓴다":
        return "ok" if e["reason"] == OK_REASON and e["rows"] > 0 and e["inZone"] == 0 and e["verified"] else "rejected"
    return "blank"


def readers_of(z):
    """Readers whose entries are checked: the run itself, every connected real module, and the test files' modules (checked against the test ledger)."""
    real, fixture, missing = {"run"}, set(), []
    for name in ("sources", "layers", "facts", "landmarks", "shape", "materials", "verify", "agents", "baseline", "audit", "store"):
        if name == "sources":
            continue
        if name not in MODULES["modules"]:
            continue
        origin = z.resolve(name)[0]
        (real if origin == "real" else fixture if origin == "fixture" else set()).add(name) if origin else missing.append(name)
    return real, fixture, missing


def collect(z):
    real, fixture, missing = readers_of(z)
    out, how = [], []
    if z.sources_dir():
        entries, via = real_entries(z, real)
        out += entries
        how.append(via)
    if fixture:
        entries, via = fixture_entries(z, fixture)
        out += entries
        how.append(via)
    return out, how, missing


def reject_count(z, key):
    row = z.store.one("SELECT reason_count c FROM units WHERE zone=? AND module='reject' AND tile=?", z.zone, key)
    return row["c"] if row else 0


def set_reject(z, key, count, reason):
    from store import now
    z.store.do("INSERT OR REPLACE INTO units(zone,module,tile,input_hash,state,attempts,reason,reason_count,origin,at) VALUES(?,?,?,?,?,?,?,?,?,?)", z.zone, "reject", key, "-", "끝", count, reason, count, "run", now())


def write_orders(z, round_number, orders):
    path = F / "run" / "orders" / z.run_id / f"{z.zone}-{round_number}.json"
    jsonio.write(path, {"v": 1, "zone": z.zone, "round": round_number, "orders": orders})
    return path


def phase(z):
    """Fills the ledger. Returns (clean?, last entries). Records R1."""
    from layout import F as root
    limit = z.limit
    last, via, missing = [], [], []
    for round_number in range(1, limit("ledgerRounds") + 1):
        last, via, missing = collect(z)
        # Only the reads of stage 1 and 2 hold up making: the entries of later stages (the reference pictures of stage 3, the landmark evidence of stage 4) are checked when those stages end.
        gate = [e for e in last if (e.get("stage") or 2) <= 2]
        blanks = [e for e in gate if verdict(e) == "blank"]
        rejected = [e for e in gate if verdict(e) == "rejected"]
        ledger_file = F / "run" / "evidence" / z.run_id / f"ledger-{round_number}.json"
        jsonio.write(ledger_file, {"zone": z.zone, "round": round_number, "via": via, "entries": last})
        if not blanks and not rejected:
            break
        orders = []
        for e in blanks + rejected:
            key = f"{e['source']}|{e['reader']}|{e['layer']}"
            # A blank no module can fill by itself (the run's own readers, a module without a reading command) is sent back like a rejection, so after three rounds it goes to the agent path.
            callable_ = e["reader"] != "run" and z.can(e["reader"], "read")
            count = reject_count(z, key) + (1 if verdict(e) == "rejected" or not callable_ else 0)
            if verdict(e) == "rejected" or not callable_:
                set_reject(z, key, count, f"{e['reason'] or '채택 0' if verdict(e) == 'rejected' else '읽는 모듈에 읽기 명령이 없음'}")
            orders.append({"key": key, "source": e["source"], "reader": e["reader"], "layer": e["layer"], "why": "반려" if verdict(e) == "rejected" else "빈칸",
                           "reasonGiven": e["reason"], "rows": e["rows"], "inZone": e["inZone"], "attempt": count,
                           "instruction": f"{e['source']}의 {e['layer']}을(를) 이 구역의 범위에서 읽고 결과에 쓴다. 쓸 행이 없으면 참고할 데이터 없음만 적는다"})
        z.log(f"  읽기 장부 {round_number}회: 빈칸 {len(blanks)}, 반려 {len(rejected)} · 일감을 담당 모듈에 돌려보낸다")
        acted = False
        again = [o for o in orders if o["why"] == "반려" and o["attempt"] >= limit("rejectionsBeforeAgent")]
        by_reader = {}
        for order in orders:
            if order not in again:
                by_reader.setdefault(order["reader"], []).append(order)
        for reader, items in by_reader.items():
            if reader == "run" or not z.can(reader, "read"):
                acted = True  # nothing to call: the count above moves it towards the agent path
                continue
            acted |= bool(z.run_read(reader, write_orders(z, round_number, items)))
        if again:
            acted |= z.assign(write_orders(z, round_number, again))
        if not acted:
            break
    gate = [e for e in last if (e.get("stage") or 2) <= 2]
    blanks = [e for e in gate if verdict(e) == "blank"]
    rejected = [e for e in gate if verdict(e) == "rejected"]
    later = [e for e in last if (e.get("stage") or 2) > 2 and verdict(e) != "ok"]
    clean = not blanks and not rejected
    names = [f"{e['source']}({e['reader']} {e['layer']})" for e in blanks + rejected]
    text = f"장부 {len(last)}칸 모두 쓴다 또는 참고할 데이터 없음" if clean else f"빈칸 {len(blanks)} · 반려 {len(rejected)}: " + ", ".join(names[:5])
    if missing:
        text += f" · 읽는 모듈이 연결되지 않아 장부에 못 넣은 곳: {', '.join(missing)}"
    if later:
        text += f" · 3단계 이후 읽기 {len(later)}곳은 그 단계가 끝날 때 검사한다(만들기를 막지 않음)"
    z.record(2, "R1", "통과" if clean else "실패", text, [ledger_file], origin_note=False)
    return clean, last
