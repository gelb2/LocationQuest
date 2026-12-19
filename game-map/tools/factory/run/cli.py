#!/usr/bin/env python3
"""npm run factory -- <command>: the factory's one command (design chapter 3).

  run --zone <구역>[,<구역>…] | --all [--failed] [--fresh]   자료 읽기부터 지도에 넣기까지 한 번에 만든다(line.py). 안 된 조각이 0일 때만 종료 코드 0
      --failed는 앞 실행에서 안 된 조각만, --fresh는 구역의 조각을 원자료에서 다시
  run --modules real|fixture … | --key <building key>   the checking run of the seven stages (runner.py). Exit 0 pass, 1 not a pass, 2 refused to start
  watch --zone <id> [--every 60] [--hours 12]   runs the zone again every minute until the reading ledger is closed, then it goes on to stage 3
  report --zone <id>   gathers the numbers, failure list, times and comparison pictures into F/run/report/<zone>/
  next [--zone] · status [--zone] [--json] · show <key> [--json] · retry [--zone] [--reason R] · sources · baseline · setup
  reference · find · compare · set · publish · rollback · rekey   handed to the module that owns them
Options of run: --modules auto|fixture|real (auto uses a connected module, else the test files of chapter 1), --no-build (do not make missing tiles),
--no-wait (do not wait for an agent usage window), --no-check-map."""
import argparse
import json
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import jsonio  # noqa: E402
import zones  # noqa: E402
from paths import CACHE, CHECKS, HERE, MODULES, REPO, RUN, common_checkout, python  # noqa: E402
from store import Store  # noqa: E402


def out(text=""):
    print(text, flush=True)


def cmd_run(args):
    if args.modules == "auto" and not args.key:
        # 구역 만들기: 자료 읽기부터 지도에 넣기까지(line.py)
        from line import run_zones
        names = list(zones.map_zones()) if args.all else [name for name in (args.zone or "").split(",") if name]
        if not names:
            out("--zone <구역>[,<구역>…] 또는 --all(지도에 있는 구역 모두)을 준다")
            return 1
        # 긴 일을 시작하기 전에 기계 코드 전체의 이름 오류를 본다.
        import precheck
        problems, count = precheck.check()
        if problems:
            out(f"기계 코드에 정의 안 된 이름이 있어 시작하지 않는다({len(problems)}건):\n  " + "\n  ".join(problems[:20]))
            return 2
        out(f"기계 코드 {count}개 파일에 정의 안 된 이름 없음")
        return run_zones(names, out, args.failed, args.fresh)
    from runner import Zone
    store = Store()
    opts = {"argv": sys.argv[sys.argv.index("run"):] if "run" in sys.argv else ["run"], "modules": args.modules, "build": not args.no_build, "wait": not args.no_wait, "check_map": not args.no_check_map}
    if args.key:
        row = store.one("SELECT zone, tile FROM buildings WHERE key=?", args.key)
        if not row:
            out(f"건물 {args.key}이 기록에 없다. 먼저 구역을 한 번 돌린다")
            return 1
        return Zone(row["zone"], opts | {"tiles": [row["tile"]]}, out, store).run()
    names = zones.order(zones.all_zones()) if args.all else [args.zone]
    if not args.all and not args.zone:
        out("--zone <구역> 또는 --all을 준다")
        return 1
    worst = 0
    for name in names:
        code = Zone(name, opts, out, store).run()
        worst = max(worst, code if code != 0 else 0)
        if code == 2 and not args.all:
            return 2
    return worst


def zone_names(args, store):
    return [args.zone] if getattr(args, "zone", None) else [r["zone"] for r in store.all("SELECT DISTINCT zone FROM runs ORDER BY zone")]


def cmd_status(args):
    from runner import render, Zone
    store = Store()
    data = {}
    for zone in zone_names(args, store):
        table = store.table(zone)
        data[zone] = {"status": Zone.status(table), "checks": [{k: c[k] for k in ("id", "stage", "name", "result", "value", "problem")} for c in table],
                      "buildings": {r["state"]: r["c"] for r in store.all("SELECT state, COUNT(*) c FROM buildings WHERE zone=? GROUP BY state", zone)},
                      "queue": __import__("workqueue").Queue(store).counts(zone),
                      "deferred": store.one("SELECT COUNT(*) c FROM buildings WHERE zone=? AND reason_count>=3", zone)["c"],
                      "sources": [dict(r) for r in store.all("SELECT source, SUM(rows_read) rows_read, SUM(in_zone) in_zone, SUM(values_adopted) values_adopted FROM source_use WHERE run_id=(SELECT run_id FROM runs WHERE zone=? ORDER BY started DESC LIMIT 1) GROUP BY source", zone)]}
    if args.json:
        out(json.dumps(data, ensure_ascii=False, indent=1))
        return 0
    for zone, item in data.items():
        run_id = store.one("SELECT run_id FROM runs WHERE zone=? ORDER BY started DESC LIMIT 1", zone)["run_id"]
        out(render(store.table(zone), zone, run_id, item["status"]))
        out(f"건물: " + ", ".join(f"{k} {v}" for k, v in item["buildings"].items()) + f" · 뒤로 보낸 {item['deferred']}")
        q = item["queue"]
        out(f"재검증 큐: 남은 {q['남은']}(사진 대기 {q['사진 대기']}) · 끝난 {q['끝난']} · 실패 {q['실패']} · 판정 " + ", ".join(f"{k} {v}" for k, v in q["판정"].items()) + f" · 고치는 일감 남은 {q['고치는 일감']['남은']}, 끝난 {q['고치는 일감']['끝난']}")
        for s in item["sources"]:
            out(f"  자료 {s['source']}: 읽은 행 {s['rows_read']} · 구역 안 {s['in_zone']} · 채택 {s['values_adopted']}")
        out()
    if not data:
        out("실행 기록이 없다. 모든 확인이 안 함이다")
    return 0


def cmd_next(args):
    store = Store()
    for zone in zone_names(args, store):
        table = store.table(zone)
        out(f"구역 {zone}")
        for c in table:
            if c["result"] in ("안 함", "실패", "대기"):
                out(f"  {c['stage']}단계 {c['id']:<3} {c['result']:<4} {c['name']}" + (f" — {c['value']}" if c["value"] else ""))
        for r in store.all("SELECT key, reason FROM buildings WHERE zone=? AND reason_count>=3 ORDER BY order_no LIMIT 20", zone):
            out(f"  뒤로 보낸 건물 {r['key']} — {r['reason']}")
    return 0


def cmd_show(args):
    store = Store()
    row = store.one("SELECT * FROM buildings WHERE key=?", args.key)
    if not row:
        out(f"건물 {args.key}이 기록에 없다")
        return 1
    tile = row["tile"]
    import layout
    layout.set_origins({r["module"]: r["origin"] for r in store.all("SELECT module, origin FROM units WHERE zone=?", row["zone"])})
    F = layout.F
    data = {"building": dict(row), "attempts": [dict(r) for r in store.all("SELECT attempt, reason, change, at FROM attempts WHERE key=? ORDER BY attempt", args.key)]}
    for name, path in (("facts", F / "facts" / f"{tile}.json.gz"), ("shape", F / "shape" / f"{tile}.json.gz"), ("verify", F / "verify" / f"{tile}.json.gz")):
        if path.is_file():
            data[name] = jsonio.read(path)["buildings"].get(args.key)
    use = F / "run" / "use" / f"{tile}.json"
    if use.is_file():
        data["use"] = next((r for r in jsonio.read(use) if r["key"] == args.key), None)
    out(json.dumps(data, ensure_ascii=False, indent=None if args.json else 1))
    return 0


def cmd_retry(args):
    from runner import Zone
    store = Store()
    total = 0
    for zone in zone_names(args, store):
        row = store.one("SELECT COUNT(*) c FROM buildings WHERE zone=? AND reason_count>=3" + (" AND reason LIKE ?" if args.reason else ""), *( [zone, f"{args.reason}%"] if args.reason else [zone]))
        with store.lock:
            store.do("UPDATE buildings SET reason_count=0, order_no=NULL WHERE zone=? AND reason_count>=3" + (" AND reason LIKE ?" if args.reason else ""), *([zone, f"{args.reason}%"] if args.reason else [zone]))
            store.do("DELETE FROM units WHERE zone=? AND state!='끝'", zone)
            store.do("DELETE FROM units WHERE zone=? AND module='verify'", zone)
        total += row["c"]
    out(f"앞으로 옮긴 건물 {total}채")
    return 0


def cmd_report(args):
    import report
    folder, summary = report.build(args.zone)
    out(f"보고 재료 {folder} · 구역 {summary['status']}")
    for name in sorted(p.name for p in folder.iterdir()):
        out("  " + name)
    return 0


def cmd_watch(args):
    """Checks the reading ledger every `--every` seconds by running the zone again (finished steps are skipped, nothing waits for a slot while it is blocked); the run that finds the
    ledger closed goes on to the third stage by itself. Stops when the run got past the ledger or after `--hours`."""
    import time
    from runner import Zone
    store = Store()
    began = time.time()
    opts = {"modules": "real", "build": True, "wait": True, "check_map": True, "argv": ["run", "--zone", args.zone, "--modules", "real"]}
    while True:
        zone = Zone(args.zone, opts, out, store)
        code = zone.run()
        table = {c["id"]: c for c in store.table(args.zone)}
        closed = table["R1"]["result"] == "통과"
        out(f"감시: {time.strftime('%H:%M:%S')} 읽기 장부 {'닫힘' if closed else '열림'}, 종료 코드 {code}")
        if closed:
            started = RUN / "stage3-started.txt"
            started.parent.mkdir(parents=True, exist_ok=True)
            started.write_text(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {zone.run_id}\n")
        if closed or time.time() - began > args.hours * 3600:
            return code
        time.sleep(args.every)


def cmd_setup(args):
    cache = CACHE
    venv = cache / "venv"
    if not (venv / "bin" / "python").is_file():
        subprocess.run(["python3.13", "-m", "venv", str(venv)], check=True)
    subprocess.run([str(venv / "bin" / "pip"), "install", "-r", str(REPO / "game-map/tools/geography/requirements.txt")], check=True)
    out(f"준비됨: {venv}")
    return 0


def cmd_module(name):
    def run(args):
        module = MODULES["commands"].get(name) or name
        spec = MODULES["modules"].get(module)
        if not spec or not spec.get("cmd") or not (REPO / spec["present"]).is_file():
            out(f"{module} 모듈이 연결되지 않았다(modules.json). {name} 명령을 할 수 없다")
            return 1
        return subprocess.run([*[c.replace("{py}", python()) for c in spec["cmd"]], name, *args.rest], cwd=REPO / spec.get("cwd", ".")).returncode
    return run


def main(argv=None):
    parser = argparse.ArgumentParser(prog="factory", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    run = sub.add_parser("run")
    run.add_argument("--zone")
    run.add_argument("--all", action="store_true")
    run.add_argument("--key")
    run.add_argument("--modules", choices=["auto", "fixture", "real"], default="auto")
    run.add_argument("--no-build", action="store_true")
    run.add_argument("--no-wait", action="store_true")
    run.add_argument("--no-check-map", action="store_true")
    run.add_argument("--failed", action="store_true")
    run.add_argument("--fresh", action="store_true")
    run.set_defaults(func=cmd_run)
    for name, func in (("next", cmd_next), ("status", cmd_status), ("retry", cmd_retry)):
        item = sub.add_parser(name)
        item.add_argument("--zone")
        item.add_argument("--json", action="store_true")
        item.add_argument("--reason")
        item.set_defaults(func=func)
    show = sub.add_parser("show")
    show.add_argument("key")
    show.add_argument("--json", action="store_true")
    show.set_defaults(func=cmd_show)
    sub.add_parser("setup").set_defaults(func=cmd_setup)
    item = sub.add_parser("watch")
    item.add_argument("--zone", required=True)
    item.add_argument("--every", type=int, default=60)
    item.add_argument("--hours", type=float, default=12)
    item.set_defaults(func=cmd_watch)
    item = sub.add_parser("report")
    item.add_argument("--zone", required=True)
    item.set_defaults(func=cmd_report)
    for name in ("sources", "baseline", "reference", "find", "compare", "set", "publish", "rollback", "rekey"):
        item = sub.add_parser(name)
        item.add_argument("rest", nargs=argparse.REMAINDER)
        item.set_defaults(func=cmd_module(name))
    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
