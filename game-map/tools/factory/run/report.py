"""`report --zone <id>`: gathers what a report to the user needs into one folder, F/run/report/<zone>/.

summary.json   status, the checks table, tile and building counts, source use, the neighbour edges
failures.json  checks that did not pass, deferred buildings with their reasons, units that broke, edges that do not meet
timing.json    each run's start and end, the seconds of tile making and of every module
pictures.json  the comparison pictures the run points to (photo, our screen, Gwangju baseline) and whether each file exists; pictures/ holds copies of those that do
report.md      the same in short sentences
Nothing here decides a result; it reads the state and the files the run wrote."""
import json
import shutil
from datetime import datetime
from pathlib import Path

import jsonio
import tiles as tilemod
import zones
from paths import CACHE, CHECKS, RUN, REPO
import layout
from layout import F
from store import Store


def seconds_between(start, end):
    if not start or not end:
        return None
    return round((datetime.fromisoformat(end) - datetime.fromisoformat(start)).total_seconds())


def find(path):
    """A picture path from a module's file: under F, the cache or the repository."""
    if not path:
        return None
    candidate = Path(path)
    for base in (Path("/"), F, CACHE, REPO):
        full = candidate if candidate.is_absolute() else base / candidate
        if full.is_file() and base != Path("/") or (candidate.is_absolute() and candidate.is_file()):
            return candidate if candidate.is_absolute() else full
    return None


def pictures(zone, folder):
    items = []
    sources = []
    stills = F / "run" / "stills" / f"{zone}.json"
    if stills.is_file():
        for still in jsonio.read(stills).get("stills", []):
            sources.append({"kind": "장소 그림", "id": still["id"], "files": {"우리 화면": still.get("file")}})
    judged = F / "agents" / "judgements.jsonl"
    names = {i["id"]: i["name"] for i in (jsonio.read(F / "landmarks" / "list.json") if (F / "landmarks" / "list.json").is_file() else []) if i.get("zone") == zone}
    for row in jsonio.read_lines(judged):
        if row.get("zone") != zone or row.get("trap"):
            continue
        files = {"실물 사진": (row.get("photo") or {}).get("file"), "우리 화면": (row.get("ours") or {}).get("file"), "광주 기준 그림": (row.get("gwangju") or {}).get("file")}
        sources.append({"kind": "명소 비교", "id": row["landmark"], "name": names.get(row["landmark"]), "verdict": row["verdict"], "files": files})
    sheet = F / "run" / "sheets" / f"{zone}.json"
    if sheet.is_file():
        for number, image in enumerate(jsonio.read(sheet).get("images", [])):
            sources.append({"kind": "구역 시트", "id": f"sheet-{number}", "files": {"시트": image}})
    (folder / "pictures").mkdir(parents=True, exist_ok=True)
    for source in sources:
        entry = {k: v for k, v in source.items() if k != "files"} | {"files": {}}
        for label, file in source["files"].items():
            found = find(file)
            copied = None
            if found:
                copied = f"pictures/{source['kind']}-{source['id']}-{label}{found.suffix}".replace(" ", "_").replace("/", "_")
                shutil.copy2(found, folder / copied.replace("pictures_", "pictures/", 1) if "/" not in copied else folder / copied)
            entry["files"][label] = {"path": file, "exists": bool(found), "copy": copied}
        items.append(entry)
    return items


def tile_seconds(zone, steps):
    """Seconds of tile making: what the run measured, else the last timing line build_tiles.py wrote to the zone's log."""
    import re
    seconds = dict(steps.get("seconds", {}))
    log = tilemod.work_dir(zone) / "log.txt"
    if "조각 만들기" not in seconds and log.is_file():
        found = re.findall(r"^-?\d+_-?\d+ (\d+) s$", log.read_text(errors="replace"), re.M)
        if found:
            seconds["조각 만들기(build_tiles.py의 마지막 조각까지)"] = int(found[-1])
    return seconds


def build(zone, store=None):
    store = store or Store()
    runs = [dict(r) for r in store.all("SELECT run_id, started, ended, code FROM runs WHERE zone=? ORDER BY started", zone)]
    if not runs:
        raise SystemExit(f"구역 {zone}의 실행 기록이 없다")
    run_id = runs[-1]["run_id"]
    layout.set_origins({r["module"]: r["origin"] for r in store.all("SELECT module, origin FROM units WHERE zone=?", zone)})
    table = store.table(zone)
    from runner import Zone
    status = Zone.status(table)
    folder = RUN / "report" / zone
    if folder.exists():
        shutil.rmtree(folder)
    folder.mkdir(parents=True)
    tile_ids = zones.tiles_of(zone)
    steps = tilemod.steps(zone)
    made = tilemod.work_dir(zone) / "public" / "tiles" / "index.json"
    built = [t for t in tile_ids if made.is_file() and t in json.loads(made.read_text())["tiles"]]
    edges = F / "run" / "edges" / f"{zone}.json"
    edge = jsonio.read(edges) if edges.is_file() else None
    buildings = {r["state"]: r["c"] for r in store.all("SELECT state, COUNT(*) c FROM buildings WHERE zone=? GROUP BY state", zone)}
    classes = {r["class"]: r["c"] for r in store.all("SELECT class, COUNT(*) c FROM buildings WHERE zone=? GROUP BY class", zone)}
    sources = [dict(r) for r in store.all("SELECT source, SUM(rows_read) rows_read, SUM(in_zone) in_zone, SUM(values_adopted) values_adopted FROM source_use WHERE run_id=? GROUP BY source", run_id)]
    origin = {r["origin"]: r["c"] for r in store.all("SELECT origin, COUNT(*) c FROM units WHERE zone=? GROUP BY origin", zone)}
    counts = {}
    for stage in range(1, 8):
        rows = [c for c in table if c["stage"] == stage]
        counts[stage] = {"이름": CHECKS["stages"][str(stage)], **{k: sum(1 for c in rows if c["result"] == k) for k in ("통과", "실패", "대기", "안 함")}}
    summary = {"v": 1, "zone": zone, "status": status, "run": run_id, "tiles": {"전체": len(tile_ids), "이 실행기가 만든 조각": len(built), "저장소에 있던 조각": len(tile_ids) - len(built)},
               "buildings": buildings, "buildingClasses": classes, "stages": counts, "checks": [{k: c[k] for k in ("id", "stage", "name", "result", "value", "problem")} for c in table],
               "sources": sources, "edges": None if not edge else {k: edge[k] for k in ("edges", "worstHeightDiffM", "roadCrossings", "unmatchedRoads", "roadMatch", "neighbourZones", "ok")},
               "moduleOrigin": origin, "coverage": steps.get("coverageSummary")}
    jsonio.write(folder / "summary.json", summary)
    deferred = [dict(r) for r in store.all("SELECT key, tile, reason, attempts, reason_count FROM buildings WHERE zone=? AND reason_count>=3 ORDER BY order_no", zone)]
    broken = [dict(r) for r in store.all("SELECT module, tile, state, reason, attempts FROM units WHERE zone=? AND state!='끝'", zone)]
    failures = {"v": 1, "zone": zone, "checks": [c for c in summary["checks"] if c["result"] != "통과"], "deferredBuildings": deferred, "brokenUnits": broken,
                "edges": [r for r in (edge or {}).get("rows", []) if r["maxHeightDiffM"] > edge["heightLimitM"] or r["unmatchedRoads"]][:50]}
    jsonio.write(folder / "failures.json", failures)
    modules = [dict(r) for r in store.all("SELECT module, COUNT(*) units, ROUND(SUM(seconds),1) seconds, origin FROM units WHERE zone=? GROUP BY module, origin", zone)]
    timing = {"v": 1, "zone": zone, "runs": [{**r, "seconds": seconds_between(r["started"], r["ended"])} for r in runs], "tileSeconds": tile_seconds(zone, steps), "modules": modules}
    jsonio.write(folder / "timing.json", timing)
    pics = pictures(zone, folder)
    jsonio.write(folder / "pictures.json", {"v": 1, "zone": zone, "items": pics})
    (folder / "report.md").write_text(markdown(summary, failures, timing, pics), encoding="utf-8")
    return folder, summary


def markdown(summary, failures, timing, pics):
    zone = summary["zone"]
    total = sum(r["seconds"] or 0 for r in timing["runs"])
    lines = [f"# 구역 {zone} 제작 결과", "", f"구역은 **{summary['status']}**이다. 실행 {summary['run']}.", ""]
    lines += ["| 단계 | 통과 | 실패 | 대기 | 안 함 |", "| --- | ---: | ---: | ---: | ---: |"]
    for stage, c in summary["stages"].items():
        lines.append(f"| {stage} {c['이름']} | {c['통과']} | {c['실패']} | {c['대기']} | {c['안 함']} |")
    t = summary["tiles"]
    lines += ["", "## 숫자", "", f"- 조각 {t['전체']}개: 이 실행기가 만든 {t['이 실행기가 만든 조각']}개, 저장소에 있던 {t['저장소에 있던 조각']}개",
              "- 건물: " + ", ".join(f"{k} {v}채" for k, v in summary["buildings"].items()),
              "- 명소와 주요 건물: " + ", ".join(f"{k} {v}채" for k, v in summary["buildingClasses"].items() if k != "일반") if any(k != "일반" for k in summary["buildingClasses"]) else "- 명소와 주요 건물: 건물 표에 아직 없음"]
    if summary["edges"]:
        e = summary["edges"]
        lines.append(f"- 이웃 조각과 맞닿는 변 {e['edges']}개(이웃 구역 {', '.join(e['neighbourZones']) or '없음'}): 높이 차 최대 {e['worstHeightDiffM']}m, 도로 {e['roadCrossings']}곳 가운데 어긋난 {e['unmatchedRoads']}곳")
    if summary["moduleOrigin"].get("fixture"):
        lines.append(f"- 시험 파일로 만든 일 {summary['moduleOrigin']['fixture']}개, 실제 모듈로 만든 일 {summary['moduleOrigin'].get('real', 0)}개")
    lines += ["", "## 서울 자료 사용", "", "| 자료 | 읽은 행 | 구역 안 | 채택 |", "| --- | ---: | ---: | ---: |"]
    lines += [f"| {s['source']} | {s['rows_read']} | {s['in_zone']} | {s['values_adopted']} |" for s in summary["sources"]]
    lines += ["", "## 걸린 시간", "", f"- 실행 전체 {total}초(실행 {len(timing['runs'])}번의 시작부터 끝까지)"]
    lines += [f"- 조각 만들기 {name} {sec}초" for name, sec in timing["tileSeconds"].items()]
    lines += [f"- {m['module']}({m['origin']}) {m['units']}개 {m['seconds']}초" for m in timing["modules"] if m["seconds"] is not None]
    lines += ["", "## 실패와 남은 것", ""]
    if not failures["checks"] and not failures["deferredBuildings"] and not failures["brokenUnits"]:
        lines.append("없음")
    lines += [f"- {c['id']} {c['name']}: {c['result']}" + (f" · {c['value']}" if c["value"] else "") + (f" · {c['problem']}" if c["problem"] else "") for c in failures["checks"]]
    lines += [f"- 뒤로 보낸 건물 {d['key']}: {d['reason']}" for d in failures["deferredBuildings"][:20]]
    lines += [f"- 깨진 일 {b['module']} {b['tile']}: {b['reason']}" for b in failures["brokenUnits"][:20]]
    lines += ["", "## 나란히 놓은 그림", ""]
    if not pics:
        lines.append("그림 파일이 아직 없다. 장소 그림과 명소 비교 그림을 만드는 모듈이 파일을 내면 이 폴더의 pictures에 복사된다.")
    for p in pics:
        have = [label for label, f in p["files"].items() if f["exists"]]
        lines.append(f"- {p['kind']} {p.get('name') or p['id']}: " + (", ".join(have) if have else "파일 없음") + (f" · 판정 {p['verdict']}" if p.get("verdict") else ""))
    return "\n".join(lines) + "\n"
