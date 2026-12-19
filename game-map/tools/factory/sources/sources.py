"""Source registry commands.

  sources.py scan [--no-hash]     the start check: names every file in no group or two groups, every missing or changed file,
                                   every rejected group. Exit 0 clean, 2 when anything is named (EDITOR-PLAN.md 4.1)
  sources.py report [--run ID] [--readers a,b] [--files] [--json]
                                   adds up F/*/reads.jsonl. Exit 1 when a Seoul source that is marked used shows 0 rows read, when a
                                   (reader, layer) use shows 0 rows, when rows lie inside the zone but nothing was adopted (inZone > 0
                                   and adopted 0), or when a named Seoul source has no file (없는 서울 자료); otherwise 0
  sources.py ledger --zone Z      the zone's reading ledger (zonecut.py must have read the zone): one verdict per Seoul file, `쓴다` or
                                   `안 쓴다`(참고할 데이터 없음). Names blanks and refusals, writes work orders for the refused. Exit 1 when any
  sources.py ledger --building K  every source row that touches one building key, in the same form
  sources.py groups               every group with its file count and uses
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import registry as R


def cmd_scan(args):
    reg = R.load()
    res = R.check(reg, verify_hash=not args.no_hash)
    lines = R.summary_lines(res)
    for line in lines:
        print(line)
    if lines:
        print(f"시작 검사 실패: {len(lines)}건", file=sys.stderr)
        return 2
    n = len(R.walk(reg, R.root_paths(reg)))
    print(f"시작 검사 통과: 파일 {n}개, 묶음 {len(reg['groups'])}개")
    return 0


def read_lines(fdir, run=None, readers=None):
    out = []
    for path in sorted(Path(fdir).glob("*/reads.jsonl")):
        for line in path.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            d = json.loads(line)
            if run and d.get("run") != run:
                continue
            if readers and d["reader"] not in readers:
                continue
            out.append(d)
    return out


def tally(lines):
    t = {}
    for d in lines:
        k = (d["source"], d["reader"], d["layer"])
        a = t.setdefault(k, {"rows": 0, "inZone": 0, "adopted": 0, "files": set(), "unlisted": False})
        a["rows"] += d["rows"]
        a["inZone"] += d["inZone"]
        a["adopted"] += sum(d.get("adopted", {}).values())
        a["files"].add(d["file"])
        a["unlisted"] = a["unlisted"] or bool(d.get("unlisted"))
    return t


def cmd_report(args):
    reg = R.load()
    fdir = Path(args.dir) if args.dir else R.factory_dir(reg)
    readers = set(args.readers.split(",")) if args.readers else None
    lines = read_lines(fdir, args.run, readers)
    t = tally(lines)
    fails, notes, rows_out = [], [], []
    members = None
    for g in reg["groups"]:
        if not g.get("use"):
            continue
        uses = [u for u in g["uses"] if not readers or u["reader"] in readers]
        total = sum(a["rows"] for (s, _, _), a in t.items() if s == g["id"])
        if uses and total == 0:
            fails.append(f"읽은 행 0: {g['id']} ({', '.join(sorted({u['reader'] + ' ' + str(u['stage']) for u in uses}))}가 읽어야 한다)")
        for u in uses:
            a = t.get((g["id"], u["reader"], u["layer"]), {"rows": 0, "inZone": 0, "adopted": 0, "files": set(), "unlisted": False})
            rows_out.append({"source": g["id"], "reader": u["reader"], "stage": u["stage"], "layer": u["layer"], **{k: a[k] for k in ("rows", "inZone", "adopted")}, "files": len(a["files"])})
            if total and a["rows"] == 0:
                fails.append(f"읽은 행 0: {g['id']} · {u['reader']} · {u['layer']}")
            elif a["rows"] and a["inZone"] == 0:
                notes.append(f"구역 안 0: {g['id']} · {u['reader']} · {u['layer']} (읽은 행 {a['rows']:,})")
            if a["inZone"] > 0 and a["adopted"] == 0:
                fails.append(f"구역 안 {a['inZone']:,}행이 있으나 채택 0: {g['id']} · {u['reader']} · {u['layer']}")
    for (s, r, l), a in sorted(t.items()):
        if a["unlisted"]:
            notes.append(f"등록부 uses에 없는 읽기: {s} · {r} · {l}")
    for a in reg.get("absent", []):
        fails.append(f"없는 서울 자료: {a['id']} {a['title']} (묶음 {a['group']}, {a['where']})")
    unread = []
    if args.files:
        seen = {(d["source"], d["file"]) for d in lines}
        m = R.Matcher(reg)
        rts = R.root_paths(reg)
        for r, p, _ in R.walk(reg, rts):
            try:
                g = m.group_of(r, p)
            except KeyError:
                continue
            if g.get("use") and (g["id"], p) not in seen:
                unread.append(f"{g['id']}: {r}:{p}")
        if args.strict_files and unread:
            fails.append(f"읽지 않은 파일 {len(unread)}개")
    if args.json:
        print(json.dumps({"rows": rows_out, "fails": fails, "notes": notes, "unread": unread}, ensure_ascii=False, indent=1))
    else:
        print(f"{'자료':<20}{'읽은 곳':<11}{'층':<5}{'읽은 행':>12}{'구역 안':>10}{'채택':>10}{'파일':>6}")
        for r in rows_out:
            print(f"{r['source']:<20}{r['reader'] + ' ' + str(r['stage']):<11}{r['layer']:<5}{r['rows']:>12,}{r['inZone']:>10,}{r['adopted']:>10,}{r['files']:>6}")
        for n in notes:
            print("참고 " + n)
        for u in unread[:50]:
            print("안 읽은 파일 " + u)
        if len(unread) > 50:
            print(f"안 읽은 파일 … 모두 {len(unread)}개")
        for f in fails:
            print("실패 " + f)
        print(f"읽기 기록 {len(lines)}줄 · 실패 {len(fails)}건")
    return 1 if fails else 0


def cmd_groups(args):
    reg = R.load()
    m = R.Matcher(reg)
    rts = R.root_paths(reg)
    count = {}
    for r, p, _ in R.walk(reg, rts):
        g = m.groups_of(r, p)
        if len(g) == 1:
            count[g[0]["id"]] = count.get(g[0]["id"], 0) + 1
    for g in reg["groups"]:
        uses = "; ".join(f"{u['reader']} {u['stage']} {u['layer']}" for u in g.get("uses", [])) or g.get("reason", "")
        print(f"{g['id']:<18}{count.get(g['id'], 0):>6}  {'쓴다' if g['use'] else '안 씀'}  {uses}")
    return 0


def cmd_ledger(args):
    import ledger
    if args.building or args.at:
        return ledger.cmd_building(args)
    if not args.zone:
        print("--zone 또는 --building이 필요하다", file=sys.stderr)
        return 2
    return ledger.cmd_zone(args)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("scan", aliases=["sources"])
    p.add_argument("--no-hash", action="store_true")
    p.set_defaults(fn=cmd_scan)
    p = sub.add_parser("report")
    p.add_argument("--run")
    p.add_argument("--dir")
    p.add_argument("--readers")
    p.add_argument("--files", action="store_true", help="also list registered files no reader opened")
    p.add_argument("--strict-files", action="store_true", help="fail on an unread file (implies --files)")
    p.add_argument("--json", action="store_true")
    p.set_defaults(fn=cmd_report)
    p = sub.add_parser("ledger")
    p.add_argument("--zone")
    p.add_argument("--building")
    p.add_argument("--at", help="E,N in EPSG:5186 instead of a map tile key (needs --zone): the zone's GIS building that holds the point")
    p.add_argument("--json", action="store_true")
    p.add_argument("--dry", action="store_true", help="print the ledger without writing files, orders or read lines")
    p.add_argument("--final", action="store_true", help="also fail on reference material (judging standards) no agent call carried; run at the end of the judging stage")
    p.set_defaults(fn=cmd_ledger)
    p = sub.add_parser("groups")
    p.set_defaults(fn=cmd_groups)
    args = ap.parse_args(argv)
    if getattr(args, "strict_files", False):
        args.files = True
    return args.fn(args)


if __name__ == "__main__":
    sys.exit(main())
