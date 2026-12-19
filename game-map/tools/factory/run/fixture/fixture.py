"""Stand-ins for the factory's modules that are not finished, writing the files of the design's chapter 1 from the real tiles' buildings.
Each is called as a real module is (chapter 3.1): fixture.py <module> --tiles a,b --run <run> --out <F/module> [--zone <zone>].
They are deterministic. LQ_FIXTURE_* variables switch on the failures the run has to survive:
  LQ_FIXTURE_FAULTS=0        no building fails its checks (default: about 1 in 61 keeps failing V3, 1 in 37 fails V1 once)
  LQ_FIXTURE_B1_ROUNDS=n     the baseline fails B1 (자료를 안 읽음) until the layers have been made n times
  LQ_FIXTURE_TRAP_PASS=1     the judge passes a planted wrong comparison
  LQ_FIXTURE_LIMIT=n         the agents stop with n landmarks left, for a usage limit, until asked again
  LQ_FIXTURE_ADOPT0=1        the layers module reads rows in the zone and adopts none
  LQ_FIXTURE_CRASH=<module>  that module exits 1
They are test files in the format of chapter 1, not the modules' results: a run marks every check they decided as made with them."""
import argparse
import hashlib
import json
import os
import random
import secrets
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import jsonio  # noqa: E402
import tiles as tilemod  # noqa: E402
from paths import GAME_MAP, HERE  # noqa: E402
import layout  # noqa: E402
from layout import F  # noqa: E402

FACES = ["front", "left", "right", "rear", "roof", "entrance", "feature"]


def number(key, salt=""):
    return int(hashlib.sha256((salt + key).encode()).hexdigest()[:8], 16)


def buildings(tile):
    """The tile's buildings from its structures layer, wherever the factory or the repository holds it."""
    root = tilemod.root_of(tile)
    if not root:
        raise SystemExit(f"조각 {tile}이 어느 조각 폴더에도 없다")
    index = json.loads((Path(root) / "index.json").read_text())["tiles"][tile]
    base = Path(root) / tile / f"structures-{index['layers']['structures'][0][:12]}.json"
    path = base.with_name(base.name + ".gz") if base.with_name(base.name + ".gz").is_file() else base
    data = jsonio.read(path)["data"]["buildings"]
    seen, out = set(), {}
    for item in data:
        key = item.get("sourceId") or item["id"].split(":")[0]
        if key not in seen:
            seen.add(key)
            out[key] = item
    return out, root, index


def reads(module, run, rows):
    """The reads.jsonl line of chapter 1.2, one per source and layer."""
    for line in rows:
        jsonio.append_line(F / module / "reads.jsonl", {"run": run, **line})


def tile_list(args):
    return args.tiles.split(",") if args.tiles else []


def layers(args):
    for tile in tile_list(args):
        items, root, index = buildings(tile)
        folder = Path(args.out) / tile
        count = Path(F / "run" / "fixture-state" / f"layers-{tile}.count")
        count.parent.mkdir(parents=True, exist_ok=True)
        count.write_text(str(int(count.read_text() or 0) + 1 if count.is_file() else 1))
        street = None
        path = Path(root) / tile / f"street-{index['layers']['street'][0][:12]}.json"
        for candidate in (path.with_name(path.name + ".gz"), path):
            if candidate.is_file():
                street = jsonio.read(candidate)
        if street:
            jsonio.write(folder / "street.json.gz", street)
        fences = len(street["data"].get("fences", [])) if street else 0
        made = int(count.read_text())
        jsonio.write(folder / "report.json", {"v": 1, "made": made, "tiles": {tile: {"street.fences": {"before": fences, "after": fences, "source": {"fixture": fences}, "drawn": 1.0}}},
                                              "absent": [{"layer": "surface.riverZone", "tiles": [tile], "checked": ["water", "osm"], "found": 0}]})



def facts(args):
    for tile in tile_list(args):
        items, root, index = buildings(tile)
        out = {}
        foundfile = F / "agents" / "found" / f"{os.environ.get('LQ_ZONE', '')}.json"
        found = {(x["key"], x["item"]): x for x in jsonio.read(foundfile)["found"]} if foundfile.is_file() else {}
        for key, item in items.items():
            height = item.get("heightM") or 3.2
            floors = item.get("floors") or max(1, round(height / 3.2))
            origin = "v" if item["source"] == "gis_buildings" else "o"
            out[key] = {"id": {"pnu": None, "center": item["point"], "areaM2": None},
                        "outline": {"use": origin, "ring": None, "shared": False},
                        "floors": {"use": floors, "from": origin, "seen": [[origin, floors, "행"], ["r", None, None]], "differs": False, "down": 0 if item.get("floors") else 1},
                        "height": {"use": height, "from": origin, "seen": [[origin, height, "행"], ["r", None, None]], "differs": False, "down": 0},
                        "roof": {"use": item.get("roof", "flat"), "material": "concrete", "from": origin, "seen": [], "down": 0},
                        "use": {"use": item.get("use"), "from": origin, "seen": []}, "structure": {"use": item.get("structure"), "from": origin, "seen": []},
                        "approved": {"use": item.get("year"), "from": origin, "seen": []}, "name": {"use": item.get("name"), "from": origin, "seen": []},
                        "entrance": {"use": None, "from": None, "seen": []}, "empty": [name for name in ("use", "structure", "approved", "name") if not item.get({"approved": "year"}.get(name, name)) and (key, name) not in found], "computed": [name for name in ("floors", "height") if ((name == "floors" and not item.get("floors")) or (name == "height" and not item.get("heightM"))) and (key, name) not in found], "notes": ["시험 파일"] + [f"{name}: 사진 {value['step']}단계에서 찾음" for (k, name), value in found.items() if k == key]}
        jsonio.write(Path(args.out) / f"{tile}.json.gz", {"v": 1, "tile": tile, "inputs": {"structures": index["layers"]["structures"][0][:12]},
                                                        "sources": {"v": "vworld", "r": "register-title", "o": "osm"}, "buildings": out})
        empty = sum(len(value["empty"]) for value in out.values())
        jsonio.write(Path(args.out) / "summary" / f"{tile}.json", {"v": 1, "tile": tile, "buildings": len(out), "empty": empty, "down": sum(v["floors"]["down"] for v in out.values()),
                                                                  "use": sum(1 for v in out.values() if v["use"]["use"]) / max(1, len(out)), "floors": 1.0})



def lamps_of(tile):
    items, root, index = buildings(tile)
    path = Path(root) / tile / f"street-{index['layers']['street'][0][:12]}.json"
    for candidate in (path.with_name(path.name + ".gz"), path):
        if candidate.is_file():
            return len(jsonio.read(candidate)["data"].get("lamps", []))
    return 0


def read_layers(args, orders):
    """The reading command of the layers module: reads the zone's street layers and writes the reads line."""
    mode = os.environ.get("LQ_FIXTURE_LEDGER", "")
    rows = sum(lamps_of(tile) for tile in tile_list(args))
    notes = F / "sources" / "notes.jsonl"
    first = not (notes.is_file() and any(n.get("run") == args.run for n in jsonio.read_lines(notes)))
    if mode == "reject3" or (mode == "reject" and first):
        jsonio.append_line(notes, {"source": "lamps", "reader": "layers", "layer": "가로등", "reason": "관련 없음" if mode == "reject" else "중복", "run": args.run})
        reads("layers", args.run, [{"source": "lamps", "file": "fixture", "reader": "layers", "layer": "가로등", "rows": rows, "inZone": rows, "adopted": {}}])
        return
    reads("layers", args.run, [{"source": "lamps", "file": "fixture", "reader": "layers", "layer": "가로등", "rows": rows, "inZone": rows,
                                "adopted": {"가로등": 0 if os.environ.get("LQ_FIXTURE_ADOPT0") == "1" else rows}}])


def read_facts(args, orders):
    gis = 0
    for tile in tile_list(args):
        gis += sum(1 for key in buildings(tile)[0] if key.startswith("gis_buildings/"))
    reads("facts", args.run, [{"source": "vworld", "file": "fixture", "reader": "facts", "layer": "건물", "rows": gis, "inZone": gis, "adopted": {"층수": gis}},
                              {"source": "register-title", "file": "fixture", "reader": "facts", "layer": "건물", "rows": gis, "inZone": gis, "adopted": {"높이": gis}}])


def read_landmarks(args, orders):
    pass


READ = {"layers": read_layers, "facts": read_facts, "landmarks": read_landmarks}


def empty_tasks(args):
    """Steps 9 (public and aerial photographs) and 10 (street photographs) of the fallback, called one after the other by the run for the items facts left empty."""
    tasks = json.loads(Path(args.empty_tasks).read_text())["tasks"]
    found = []
    stay = os.environ.get("LQ_FIXTURE_EMPTY") == "stay"
    for task in tasks:
        n = number(task["key"], task["item"])
        if args.step == 9 and n % 2 == 0 and not (stay and n % 3 == 0):
            found.append({"key": task["key"], "item": task["item"], "value": f"사진에서 읽은 {task['item']}", "step": 9, "evidence": "fixture/aerial"})
        if args.step == 10 and n % 2 == 1 and not (stay and n % 3 == 0):
            found.append({"key": task["key"], "item": task["item"], "value": f"거리 사진에서 읽은 {task['item']}", "step": 10, "evidence": "fixture/street"})
    path = F / "agents" / "found" / f"{args.zone}.json"
    old = jsonio.read(path)["found"] if path.is_file() else []
    keep = [x for x in old if (x["key"], x["item"]) not in {(y["key"], y["item"]) for y in found}]
    jsonio.write(path, {"v": 1, "zone": args.zone, "found": keep + found})


def shape(args):
    for tile in tile_list(args):
        table = jsonio.read(F / "facts" / f"{tile}.json.gz")["buildings"]
        out, why = {}, {}
        for key, entry in table.items():
            out[key] = {"v": 1, "facts": {"floors": entry["floors"]["use"], "heightM": round(entry["height"]["use"], 2)},
                        "facade": {"preset": ["brick-stonebase", "concrete-grey", "tile-beige"][number(key) % 3], "tone": number(key, "t") % 16},
                        "roof": {"shape": entry["roof"]["use"] if entry["roof"]["use"] in ("flat", "gable", "hip") else "flat"}}
            why[key] = {"facade": "13/2", "roof": "r1", "entrance": "e1"}
        jsonio.write(Path(args.out) / f"{tile}.json.gz", {"v": 1, "tile": tile, "inputs": {"facts": jsonio.file_hash(F / "facts" / f"{tile}.json.gz")}, "buildings": out})
        jsonio.write(Path(args.out) / f"{tile}.why.json.gz", why)


def verify(args):
    faults = os.environ.get("LQ_FIXTURE_FAULTS", "1") != "0"
    for tile in tile_list(args):
        table = jsonio.read(F / "facts" / f"{tile}.json.gz")["buildings"]
        settings = jsonio.read(F / "shape" / f"{tile}.json.gz")["buildings"]
        out = {}
        for key, entry in table.items():
            checks = {name: {"ok": True, "value": 0.0, "want": 0.0} for name in ("V1", "V2", "V3", "V4", "V5", "V6", "V7", "T1", "T2", "T3", "T4", "T5")}
            checks["V1"]["want"] = entry["height"]["use"]
            attempts = []
            state = "통과"
            if faults and number(key) % 61 == 0:
                for round_ in range(3):
                    attempts.append({"reason": "V3", "change": ["facts.outline ← v", "facts.outline ← o", "facts.outline ← n"][round_], "ok": False})
                checks["V3"] = {"ok": False, "value": 0.87, "want": 0.98}
                state = "뒤로 보냄"
            elif faults and number(key) % 37 == 0:
                attempts.append({"reason": "V1", "change": "roof.shape ← flat", "ok": True})
            out[key] = {"by": "settings" if key in settings else "auto", "checks": checks, "parts": ["기단", "1층", "벽 몸통"], "triangles": 200 + number(key) % 900,
                        "attempts": attempts, "state": state}
        jsonio.write(Path(args.out) / f"{tile}.json.gz", {"v": 1, "tile": tile, "inputs": {"shape": jsonio.file_hash(F / "shape" / f"{tile}.json.gz")}, "buildings": out})


def zone_tiles(args):
    return tile_list(args)


def sheets(args):
    jsonio.write(F / "run" / "sheets" / f"{args.zone}.json", {"v": 1, "zone": args.zone, "checks": {"T6": {"ok": True}, "T7": {"ok": True}, "T8": {"ok": True}},
                                                              "verdict": "pass", "items": [{"item": "지면", "ok": True}, {"item": "건물", "ok": True}], "by": "fixture-judge"})


def landmarks(args):
    from zones import landmarks_of
    items, known = [], {}
    for tile in zone_tiles(args):
        known.update(buildings(tile)[0])
    listed = []
    for number_, place in enumerate(landmarks_of(args.zone)):
        osm = place.get("osm")
        keys = [f"osm/{osm}"] if osm and f"osm/{osm}" in known else []
        listed.append({"id": f"{args.zone}-{number_:03d}", "name": place["name"], "kind": place.get("kind", "building"), "zone": args.zone, "keys": keys, "class": "명소",
                       "today": {"by": "auto", "model": None}, "needs": FACES})
    path = F / "landmarks" / "list.json"
    others = [item for item in (jsonio.read(path) if path.is_file() else []) if item.get("zone") != args.zone]
    jsonio.write(path, others + listed)
    rows = [{"landmark": item["id"], "face": face, "round": 1, "step": 1, "queries": [item["name"]], "result": "none", "results": 0, "urls": [], "error": None, "at": datetime.now().isoformat()}
            for item in listed for face in FACES]
    old = [row for row in jsonio.read_lines(F / "landmarks" / "searches.jsonl") if not row["landmark"].startswith(args.zone + "-")]
    (F / "landmarks" / "searches.jsonl").write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in old + rows))


def spots(args):
    zone_list = [item for item in jsonio.read(F / "landmarks" / "list.json") if item["zone"] == args.zone]
    jsonio.write(F / "run" / "spots" / f"{args.zone}.json", {"v": 1, "zone": args.zone, "spots": [{"id": item["id"], "hero": item["keys"][0] if item["keys"] else None, "name": item["name"]} for item in zone_list]})


def agents(args):
    """Judges every landmark that has a building key and plants wrong comparisons; the judge fails the planted ones unless LQ_FIXTURE_TRAP_PASS=1."""
    state_path = F / "agents" / "state.json"
    listed = [item for item in jsonio.read(F / "landmarks" / "list.json") if item["zone"] == args.zone and item["keys"]]
    limit = int(os.environ.get("LQ_FIXTURE_LIMIT", "0"))
    asked = jsonio.read(state_path).get("asked", 0) if state_path.is_file() else 0
    done = listed if not limit or asked else listed[: max(0, len(listed) - limit)]
    lines = [row for row in jsonio.read_lines(F / "agents" / "judgements.jsonl") if row.get("zone") != args.zone]
    settings = {}
    for tile in zone_tiles(args):
        settings.update({key: jsonio.hash12(jsonio.dumps(value)) for key, value in jsonio.read(F / "shape" / f"{tile}.json.gz")["buildings"].items()})
    for item in done:
        maker, judge = secrets.token_hex(4), secrets.token_hex(4)
        lines.append({"comparison": f"{item['id']}-c", "landmark": item["id"], "zone": args.zone, "against": "photo", "photo": {"file": "fixture/photo", "sha256": item["id"]},
                      "ours": {"file": "fixture/ours", "sha256": item["id"] + "-o"}, "settings": settings[item["keys"][0]], "maker": maker, "judge": judge, "verdict": "pass",
                      "items": [{"item": "같은 건물", "ok": True, "photo": "간판과 길 모양", "ours": "같음"}]})
    for number_, kind in enumerate(["옆 건물 사진", "민무늬 벽", "한 층 모자란 건물"] * 1 + ["옆 건물 사진"]):
        passed = os.environ.get("LQ_FIXTURE_TRAP_PASS") == "1" and number_ == 0
        lines.append({"comparison": f"{args.zone}-trap-{number_}", "landmark": None, "zone": args.zone, "trap": kind, "against": "photo", "maker": secrets.token_hex(4), "judge": secrets.token_hex(4),
                      "verdict": "pass" if passed else "fail", "items": []})
    (F / "agents").mkdir(parents=True, exist_ok=True)
    (F / "agents" / "judgements.jsonl").write_text("".join(json.dumps(row, ensure_ascii=False, sort_keys=True) + "\n" for row in lines))
    left = len(listed) - len(done)
    jsonio.write(state_path, {"v": 1, "zone": args.zone, "remaining": left, "reason": "limit" if left else None,
                              "resumeAt": (datetime.now().astimezone() + timedelta(seconds=1)).isoformat(timespec="seconds") if left else None, "asked": asked + 1})


def stills(args):
    items = jsonio.read(F / "run" / "spots" / f"{args.zone}.json")["spots"]
    jsonio.write(F / "run" / "stills" / f"{args.zone}.json", {"v": 1, "zone": args.zone, "stills": [{"id": item["id"], "hero": item["hero"] is not None or True, "file": f"fixture/{item['id']}.webp", "commonEntrance": False} for item in items]})


def audit(args):
    seed = secrets.token_hex(8)
    rng = random.Random(seed)
    pool = []
    for tile in zone_tiles(args):
        pool += [(tile, key) for key in sorted(buildings(tile)[0])]
    sample = rng.sample(pool, min(200, len(pool)))
    items = []
    for tile, key in sample:
        item = buildings(tile)[0][key]
        ours = jsonio.read(F / "facts" / f"{tile}.json.gz")["buildings"][key]["floors"]["use"]
        raw = item.get("floors") or max(1, round((item.get("heightM") or 3.2) / 3.2))
        items.append({"stage": 2, "check": "층수", "key": key, "ours": ours, "raw": raw, "ok": ours == raw, "evidence": f"{tile} structures"})
    jsonio.write(F / "audit" / f"{args.zone}.json", {"v": 1, "zone": args.zone, "seed": seed, "after": time.time(), "sample": [key for _, key in sample], "items": items,
                                                    "thresholdsSha": jsonio.file_hash(os.environ["LQ_THRESHOLDS"]) if os.environ.get("LQ_THRESHOLDS") else None})


def baseline(args):
    need = int(os.environ.get("LQ_FIXTURE_B1_ROUNDS", "0"))
    counts = [int((F / "run" / "fixture-state" / f"layers-{tile}.count").read_text() or 0) if (F / "run" / "fixture-state" / f"layers-{tile}.count").is_file() else 0 for tile in zone_tiles(args)]
    b1 = min(counts or [0]) >= need
    sheet = jsonio.read(F / "run" / "sheets" / f"{args.zone}.json")
    checks = {"B1": {"ok": b1, "items": [] if b1 else [{"layer": "street.fences", "want": 99.0, "value": 8.9, "drawn": 0.4, "cause": "자료를 안 읽음"}]},
              "B2": {"ok": True, "items": []}, "B3": {"ok": True, "items": []}, "B4": {"ok": True, "items": []},
              "B5": {"ok": True, "items": []}, "B6": {"ok": sheet["verdict"] == "pass", "items": [] if sheet["verdict"] == "pass" else [{"cause": "그림이 나쁨"}]}}
    jsonio.write(F / "baseline" / f"{args.zone}.json", {"v": 1, "zone": args.zone, "checks": checks})


def publish(args):
    tiles_ = {tile: jsonio.file_hash(F / "shape" / f"{tile}.json.gz") for tile in zone_tiles(args)}
    settings = {}
    for tile in zone_tiles(args):
        settings.update({key: jsonio.hash12(jsonio.dumps(value)) for key, value in jsonio.read(F / "shape" / f"{tile}.json.gz")["buildings"].items()})
    jsonio.write(F / "run" / "published" / f"{args.zone}.json", {"v": 1, "zone": args.zone, "revision": 1, "tiles": tiles_, "settings": settings})


def viaducts(args):
    jsonio.write(F / "run" / "viaducts" / f"{args.zone}.json", {"v": 1, "zone": args.zone, "viaducts": {"ways": 0, "lengthM": 0}, "bridges": {"ways": 0, "lengthM": 0},
                                                                "missing": [{"name": "시험 고가", "id": 1, "lengthM": 100}] if os.environ.get("LQ_FIXTURE_VIADUCT_LOST") == "1" else []})


def use(args):
    published = jsonio.read(F / "run" / "published" / f"{os.environ['LQ_ZONE']}.json")["settings"]
    for tile in tile_list(args):
        items = buildings(tile)[0]
        jsonio.write(F / "run" / "use" / f"{tile}.json", [{"key": key, "tile": tile, "kind": "settings", "model": None, "settings": published.get(key), "fallback": None, "civic": None,
                                                           "triangles": 300, "topM": items[key].get("heightM"), "floorsDrawn": items[key].get("floors"), "parts": ["기단", "1층", "벽 몸통"]} for key in items])


def sources(args):
    registry = json.loads((HERE / "fixture" / "registry.json").read_text())
    jsonio.write(F / "sources" / "check.json", {"v": 1, "ok": True, "missing": [], "groups": len(registry["groups"]), "registry": "fixture"})


MODULES = {name: function for name, function in globals().items() if name in (
    "sources", "layers", "facts", "shape", "verify", "sheets", "landmarks", "spots", "agents", "stills", "audit", "baseline", "publish", "use", "viaducts")}


PARTS = ["기단", "1층", "벽 몸통", "창틀", "문과 차양", "처마와 파라펫", "지붕", "옥상 설비", "간판", "배관과 실외기", "특징 부위"]


def queue_recheck(args):
    """A job's check: how many parts are wrong comes from the key; parts mended by a fix job are right. LQ_FIXTURE_QUEUE_FAIL=<text in the name> makes the call break."""
    job = json.loads(Path(args.recheck).read_text())
    if os.environ.get("LQ_FIXTURE_QUEUE_FAIL") and os.environ["LQ_FIXTURE_QUEUE_FAIL"] in (job.get("name") or ""):
        raise SystemExit(1)
    wrong = number(job.get("key") or job["name"], "queue") % 12
    if os.environ.get("LQ_FIXTURE_QUEUE_WRONG"):
        wrong = int(dict(x.split("=") for x in os.environ["LQ_FIXTURE_QUEUE_WRONG"].split(",")).get(job["name"], wrong))
    fixed_file = F / "run" / "fixture-state" / f"fixed-{job['id']}.json"
    fixed = json.loads(fixed_file.read_text()) if fixed_file.is_file() else []
    parts = [{"part": part, "ok": index >= wrong or part in fixed, "why": "" if index >= wrong or part in fixed else f"{part}이(가) 사진과 다르다"} for index, part in enumerate(PARTS)]
    if os.environ.get("LQ_FIXTURE_QUEUE_WAIT") and os.environ["LQ_FIXTURE_QUEUE_WAIT"] in (job.get("name") or ""):
        jsonio.write(F / "agents" / "recheck" / f"{job['id']}.json", {"v": 1, "waiting": True, "steps": {"정본 대조": {"ok": True, "detail": "높이·층수·윤곽"}}, "parts": [{"part": "(전체)", "ok": None, "why": "쓸 수 있는 사진이 없다"}]})
        return
    jsonio.write(F / "agents" / "recheck" / f"{job['id']}.json", {"v": 1, "steps": {"정본 대조": {"ok": True, "detail": "높이·층수·윤곽"}, "사진 대조": {"ok": wrong == 0, "detail": f"틀린 부위 {wrong}"},
                                                                       "광주 비교": {"ok": True, "detail": "광주 같은 종류와 견줌"}}, "parts": parts})


def queue_fix(args):
    job = json.loads(Path(args.fix).read_text())
    fixed_file = F / "run" / "fixture-state" / f"fixed-{job['parent']}.json"
    fixed = json.loads(fixed_file.read_text()) if fixed_file.is_file() else []
    fixed_file.parent.mkdir(parents=True, exist_ok=True)
    fixed_file.write_text(json.dumps(fixed + [job["part"]], ensure_ascii=False))
    jsonio.write(F / "agents" / "fix" / f"{job['id']}.json", {"v": 1, "ok": True, "part": job["part"], "why": ""})


def queue_apply(args):
    job = json.loads(Path(args.apply).read_text())
    commit = jsonio.hash12(jsonio.dumps([job["name"], job["verdict"]]))
    jsonio.append_line(layout.FIXTURE / "store" / f"{job['zone']}.jsonl", {"landmark": job["name"], "model": job["verdict"], "sources": [job.get("origin")], "emptyFaces": [], "updatedAt": datetime.now().isoformat()})
    jsonio.write(F / "agents" / "apply" / f"{job['id']}.json", {"v": 1, "commit": commit, "recorded": True})


def assign(args):
    """The agent path takes over a source the owner's reading command did not use: it reads it and writes the line (a Claude call in the real module)."""
    orders = json.loads(Path(args.assign).read_text())["orders"]
    for order in orders:
        rows = sum(lamps_of(tile) for tile in tile_list(args)) if order["source"] == "lamps" else 0
        reads(order["reader"], args.run, [{"source": order["source"], "file": "fixture", "reader": order["reader"], "layer": order["layer"], "rows": rows, "inZone": rows, "adopted": {"배정": rows}}])
        jsonio.append_line(F / "agents" / "assigned.jsonl", {"run": args.run, "source": order["source"], "reader": order["reader"], "layer": order["layer"]})


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("module")
    parser.add_argument("--tiles", default="")
    parser.add_argument("--run", default="")
    parser.add_argument("--out", default="")
    parser.add_argument("--zone", default="")
    parser.add_argument("--read", action="store_true")
    parser.add_argument("--orders", default="")
    parser.add_argument("--assign", default="")
    parser.add_argument("--empty-tasks", default="")
    parser.add_argument("--recheck", default="")
    parser.add_argument("--fix", default="")
    parser.add_argument("--apply", default="")
    parser.add_argument("--skip", default="")
    parser.add_argument("--step", type=int, default=0)
    args = parser.parse_args()
    if os.environ.get("LQ_FIXTURE_CRASH") == args.module:
        raise SystemExit(1)
    Path(args.out).mkdir(parents=True, exist_ok=True) if args.out else None
    if args.read:
        READ[args.module](args, json.loads(Path(args.orders).read_text())["orders"] if args.orders else [])
    elif args.assign and args.module == "agents":
        assign(args)
    elif args.recheck and args.module == "agents":
        queue_recheck(args)
    elif args.fix and args.module == "agents":
        queue_fix(args)
    elif args.apply and args.module == "agents":
        queue_apply(args)
    elif args.empty_tasks and args.module == "agents":
        empty_tasks(args)
    else:
        MODULES[args.module](args)


if __name__ == "__main__":
    main()
