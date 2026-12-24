"""The facts step for all of Seoul.

    python -m facts prepare            cut the raw files into lookups and per-tile shards, hash the inputs (once per raw edition)
    python -m facts tiles [--zone jongno | --only a,b] [--jobs 8]
                                       resolve tiles into F/facts/<tile>.json.gz; tiles already written are skipped (resumes)
    python -m facts summary            summary.json, the "to find" list, the building index
    python -m facts compare            the buildings of the map as it is now that differ from the facts
    python -m facts report             floor-height table accuracy, buildings with no floors and height, tall building names
    python -m facts check [--zone z]   every V-World row has one entry (the pass is counted against the raw file); exit 2 if not
    python -m facts run                all of the above
    python -m facts verify <key> ...   check a model's height, floors and outline against a building's facts"""
from pathlib import Path
import argparse
import gzip
import json
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor, as_completed

from . import grid, letters, rules, stats
from .paths import OUT

SOURCES = ("vworld", "register", "shops", "ngii", "osm", "points", "closed", "more", "solar", "redevelopment")


def map_zones():
    # 경계의 직사각형은 다른 구역까지 포함한다. 실행기가 쓰는 서울 분할표를 그대로 읽는다.
    from .paths import GAME_MAP
    return json.loads((GAME_MAP / "geodata/cities/seoul/zone-tiles.json").read_text())


def zone_tiles(name):
    return [grid.parse(t) for t in map_zones()[name]]


def prepare_one(name):
    started = time.time()
    if name == "vworld":
        from . import vworld
        result = vworld.build_index()
    elif name == "register":
        from . import register
        result = register.build()
    elif name == "shops":
        from . import shops
        result = shops.build()
    elif name == "ngii":
        from . import ngii
        result = ngii.cut()
    elif name == "osm":
        from . import osm
        result = osm.cut()
    elif name == "closed":
        from . import closed
        result = closed.build()
    elif name == "more":
        from . import more
        result = more.build()
    elif name == "solar":
        from . import more
        result = more.cut_solar()
    elif name == "redevelopment":
        from . import more
        result = more.cut_redevelopment()
    elif name == "points":
        from . import points
        result = {"pois": points.pois(), "entrances": points.entrances(), "areas": points.areas()}
    else:
        raise SystemExit("unknown source " + name)
    return name, result, round(time.time() - started, 1)


def prepare(only=None, jobs=6):
    from . import inputs, storey
    # A partial refresh may not sign off on unprocessed files from a different edition.
    before = inputs.load() if only else inputs.snapshot()
    names = [n for n in SOURCES if not only or n in only]
    log = {}
    with ProcessPoolExecutor(max_workers=jobs) as pool:
        for future in as_completed([pool.submit(prepare_one, n) for n in names]):
            name, result, seconds = future.result()
            log[name] = {"result": result, "seconds": seconds}
            print(f"prepared {name}: {result} in {seconds}s", flush=True)
    started = time.time()
    log["storey"] = {"result": storey.build(), "seconds": round(time.time() - started, 1)}
    print("prepared storey table:", log["storey"], flush=True)
    inputs.build(before)
    OUT.mkdir(parents=True, exist_ok=True)
    old = json.loads((OUT / "prepare.json").read_text()) if (OUT / "prepare.json").exists() else {}
    (OUT / "prepare.json").write_text(json.dumps({**old, **log}, ensure_ascii=False, indent=1))
    return log


_resources = None


def tile_job(args):
    from . import tile as tile_module
    global _resources
    col, row, force, root, verified = args
    from pathlib import Path
    root = Path(root)
    path = root / f"{grid.tile_id(col, row)}.json.gz"
    if path.exists() and not force:
        try:
            with gzip.open(path, "rt", encoding="utf-8") as stream:
                held = json.load(stream)
            if held.get("tile") == grid.tile_id(col, row) and held.get("inputs") == verified and isinstance(held.get("buildings"), dict) and letters.steps_known(held):
                return grid.tile_id(col, row), None, 0.0
        except (OSError, ValueError, EOFError, AttributeError, KeyError, TypeError):
            pass  # 다시 만든 뒤 묶음 검사를 통과해야 기존 파일을 바꾼다.
    started = time.time()
    if _resources is None:
        _resources = tile_module.Resources()
    entries = tile_module.build_tile(col, row, _resources)
    tile_module.write_tile(root, col, row, entries, verified)
    return grid.tile_id(col, row), len(entries), round(time.time() - started, 1)


def requested_tiles(only, zone):
    # A tile without V-World rows may still contain NGII or OSM buildings. It also needs a source record.
    if only:
        selected = {grid.parse(t) for t in only}
        if zone and not selected.issubset(zone_tiles(zone)):
            raise ValueError("요청한 조각이 구역 밖에 있다")
        return sorted(selected)
    if zone:
        return sorted(set(zone_tiles(zone)))
    from .vworld import Index
    return sorted(set(Index().tile_ids()) | {grid.parse(t) for ids in map_zones().values() for t in ids})


def tiles(only=None, zone=None, jobs=8, force=False, stage=True):
    """Resolves tiles. With `stage` (the default) the tiles are written to F/facts/stage/<zone or all>/, checked as a set, and moved into
    F/facts/ together, so a reader never sees a mix of two builds; `version.json` names the build."""
    from . import inputs
    verified = inputs.load()
    found = requested_tiles(only, zone)
    # Zones are made side by side, so each call by name has a staging folder of its own.
    root = OUT / "stage" / (zone or "all" if not only else f"some-{os.getpid()}") if stage else OUT
    root.mkdir(parents=True, exist_ok=True)
    started, done, total = time.time(), 0, 0
    with ProcessPoolExecutor(max_workers=jobs) as pool:
        for future in as_completed([pool.submit(tile_job, (c, r, force, str(root), verified)) for c, r in found]):
            tile, count, seconds = future.result()
            done += 1
            total += count or 0
            if done % 25 == 0 or done == len(found):
                print(f"tiles {done}/{len(found)} buildings written so far {total} elapsed {time.time() - started:.0f}s", flush=True)
    if stage:
        print("one tile per building:", json.dumps(one_tile_per_building(root, found), ensure_ascii=False), flush=True)
        result = coverage(zone, root=root, only=found)
        print(json.dumps(result, ensure_ascii=False), flush=True)
        if result["missing"] or result["duplicates"] or result["wrongTile"] or result["vworldPriorityViolations"]["count"] or result["replacedOverlaps"] or result["oldWithNewName"]:
            raise SystemExit(f"staged tiles failed the check; left in {root}")
        if inputs.load() != verified:
            raise ValueError("조각 제작 중 건물 대조표의 원본이 바뀌었습니다.")
        for t in found:
            os.replace(root / f"{grid.tile_id(*t)}.json.gz", OUT / f"{grid.tile_id(*t)}.json.gz")
        try:
            root.rmdir()
        except OSError:
            pass
        write_eye_notes(zone, found)
        print("version", write_version(zone), flush=True)
    return len(found)


def write_eye_notes(zone, found):
    """F/facts/eye-notes-<zone>.json: every building whose aerial look (없음·공사장·다른 건물·모름) did not take it out of the tile, with the reason."""
    from .store import Facts
    store = Facts()
    notes = []
    eyes = {}
    for file in OUT.glob("aerial-eyes-*.ndjson"):
        with open(file, encoding="utf-8") as stream:
            for d in map(json.loads, stream):
                eyes[d["key"]] = d["verdict"]
    for t in found:
        for x in store.tile(f"{grid.tile_id(*t)}").get("demolishedLog") or []:
            if x["decision"] == "protected" and eyes.get(x["key"]) in ("없음", "빈 땅", "공사장", "다른 건물"):
                notes.append({"key": x["key"], "tile": f"{grid.tile_id(*t)}", "decision": "protected", "eye": eyes[x["key"]], "why": "눈 판정은 헐렸다는 쪽이지만 보호 대상이라 빼지 않음: " + "; ".join(x["protectedBy"]),
                              "signals": x["signals"]})
            elif x["decision"] in ("eye_not_applied", "held_unknown"):
                notes.append({"key": x["key"], "tile": f"{grid.tile_id(*t)}", "decision": x["decision"], "eye": x.get("eye") or "모름", "why": x.get("why") or "눈 판정이 모름이라 자동 근거만으로는 빼지 않음",
                              "signals": x["signals"]})
    queue = []
    for t in found:
        for x in store.tile(f"{grid.tile_id(*t)}").get("demolishedLog") or []:
            if x.get("streetQueue") or x["decision"] == "held_large":
                queue.append({"key": x["key"], "tile": f"{grid.tile_id(*t)}", "queue": "street" if x.get("streetQueue") else "look_again_wide", "signals": x["signals"], "center": x.get("center"),
                              "areaM2": x.get("areaM2"), "name": x.get("name")})
    (OUT / f"street-queue-{zone or 'all'}.json").write_text(json.dumps({"v": 1, "zone": zone, "count": len(queue), "items": queue}, ensure_ascii=False, indent=1))
    (OUT / f"eye-notes-{zone or 'all'}.json").write_text(json.dumps({"v": 1, "zone": zone, "count": len(notes), "notes": notes}, ensure_ascii=False, indent=1))


def write_version(zone=None):
    """F/facts/version.json: a 12-digit build number from the hashes of every tile file in F/facts/, the inputs and the code."""
    import hashlib
    h = hashlib.sha256()
    files = sorted(p for p in OUT.glob("*.json.gz") if p.name[0].isdigit() or p.name[0] == "-")
    if zone:
        names = {f"{grid.tile_id(*t)}.json.gz" for t in zone_tiles(zone)}
        files = [p for p in files if p.name in names]
    for p in files:
        h.update(p.name.encode() + hashlib.sha256(p.read_bytes()).digest())
    code = hashlib.sha256()
    for p in sorted(Path(__file__).parent.glob("*.py")) + [Path(__file__).parent / "thresholds.json"]:
        code.update(p.name.encode() + p.read_bytes())
    inputs_hash = hashlib.sha256((OUT / "inputs.json").read_bytes()).hexdigest()[:12] if (OUT / "inputs.json").exists() else None
    info = {"version": h.hexdigest()[:12], "scope": zone or "all", "tiles": len(files), "inputs": inputs_hash, "code": code.hexdigest()[:12], "writtenAt": time.strftime("%Y-%m-%d %H:%M:%S")}
    path = OUT / "version.json"
    previous = json.loads(path.read_text()) if path.exists() else {}
    zones = {**previous.get("zones", {}), info["scope"]: info}
    # one build number per zone: the last write of another zone does not replace this zone's number
    path.write_text(json.dumps({**info, "zones": zones}, ensure_ascii=False, indent=1))
    return info["version"]


COMMERCIAL = ("근린생활", "판매", "숙박", "업무", "위락", "문화및집회")


def work_item(key, tile, e):
    """A job for steps 9 and 10 (photos, street views), in the order of the size of the likely error:
    1 neither floors nor height has a source (larger footprint first), 2 eleven floors or more with a computed height,
    3 a commercial building whose entrance or ground floor is open, 4 the rest."""
    items = e["find"]["items"]
    floors, height = e["floors"], e["height"]
    if floors["from"] == "x":
        tier = 1
    elif (floors["use"] or 0) >= 11 and height["from"] in ("F", "N", "x"):
        tier = 2
    elif any(w in (e["use"]["use"] or "") for w in COMMERCIAL) and ("entrance" in items or "groundFloor" in items):
        tier = 3
    else:
        tier = 4
    return {"tier": tier, "key": key, "tile": tile, "name": e["name"]["use"], "areaM2": e["id"]["areaM2"], "floors": floors["use"], "center": e["id"]["center"],
            "items": items, "look": e["find"]["look"], "landmark": bool(e["x"]["landmark"])}


def summary():
    from .store import Facts
    store = Facts()
    total = stats.new()
    ids = gzip.open(OUT / "ids.tsv.gz", "wt", encoding="utf-8")
    find = gzip.open(OUT / "to_find.ndjson.gz", "wt", encoding="utf-8")
    work_rows = []
    examples = {}
    done = store.tiles()
    for tile in done:
        for rkey, rinfo in (store.tile(tile).get("removed") or {}).items():
            for sig in rinfo.get("signals", []) if rinfo.get("reason") == "demolished" else []:
                total["removedBySignal"][sig] += 1
        for key, e in store.tile(tile)["buildings"].items():
            stats.add(total, key, e)
            ids.write(f"{key}\t{tile}\n")
            for field in ("floors", "height", "roof", "use", "structure", "approved", "name", "entrance"):
                letter = e[field].get("from")
                if letter and len(examples.setdefault(letter, [])) < 3:
                    examples[letter].append({"path": f"cache:factory/facts/{tile}.json.gz", "id": key})
            if "find" in e:
                work_rows.append(work_item(key, tile, e))
            fields = list(e["empty"])
            landmark = bool(e["x"]["landmark"])
            if landmark:
                fields += [f"colours.{k}" for k, v in e["colours"].items() if not v]
            if fields:
                find.write(json.dumps({"key": key, "tile": tile, "name": e["name"]["use"], "landmark": landmark, "center": e["id"]["center"], "fields": fields},
                                      ensure_ascii=False, separators=(",", ":")) + "\n")
    ids.close()
    find.close()
    work_rows.sort(key=lambda r: (r["tier"], -r["areaM2"], r["key"]))
    with gzip.open(OUT / "work.ndjson.gz", "wt", encoding="utf-8") as stream:
        for rank, row in enumerate(work_rows, 1):
            row["rank"] = rank
            stream.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")
    result = {"tiles": len(done), **stats.plain(total)}
    result["version"] = json.loads((OUT / "version.json").read_text()) if (OUT / "version.json").exists() else {"version": write_version()}
    from . import replaced as replaced_module
    if (OUT / "replaced.json").exists():
        result["replacedApplied"] = replaced_module.merge_log(store)
        assert result["replacedApplied"]["certainRows"] == result["replacedApplied"]["accounted"], "certain parcels not all accounted for"
    write_uses(result, examples)
    from . import report
    result["storeyAccuracy"] = report.storey_accuracy()
    result["workByTier"] = {str(t): sum(1 for r in work_rows if r["tier"] == t) for t in (1, 2, 3, 4)}
    from . import tracking
    tracking.record(result, {"vworld": result["vworldColumns"], "register": result["registerColumns"], "shops": result["shopColumns"],
                             "shopRows": json.loads((OUT / "prepare.json").read_text())["shops"]["result"]})
    (OUT / "summary.json").write_text(json.dumps(result, ensure_ascii=False, indent=1, sort_keys=True))
    return result


def write_uses(result, examples):
    """F/facts/uses.jsonl and claims.jsonl in the format the audit reads (EDITOR-PLAN 21.6): the adoption count of every source group with
    examples that exist in the result files; a group with no adoption is a claim `참고할 데이터 없음` with the rows read."""
    from .tracking import ADOPT
    run = os.environ.get("FACTORY_RUN") or "facts-seoul"
    uses, claims = [], []
    for letter, (group, _) in ADOPT.items():
        count = sum((per.get(letter, 0) for per in result["adopted"].values()))
        line = {"run": run, "zone": "seoul", "source": group, "count": count, "at": examples.get(letter, [])}
        (uses if count else claims).append(line if count else {**line, "key": "", "rows": result["buildings"], "reason": "참고할 데이터 없음"})
    (OUT / "uses.jsonl").write_text("".join(json.dumps(x, ensure_ascii=False) + "\n" for x in uses))
    (OUT / "claims.jsonl").write_text("".join(json.dumps(x, ensure_ascii=False) + "\n" for x in claims))


def vworld_priority(store, allowed=None):
    """Every positive V-World measurement has to match both the adopted value and the source, except in a pair no building can have
    (rules.squashed). The pair is read from the V-World rows, not from the reasons the entry gives."""
    bad = []
    for tile in store.tiles():
        if allowed is not None and grid.parse(tile) not in allowed:
            continue
        for key, e in store.tile(tile)["buildings"].items():
            if not key.startswith("gis_buildings/"):
                continue
            rows = {field: next((r for r in e[field]["seen"] if r[0] == "v" and r[1] and r[1] > 0), None) for field in ("floors", "height")}
            if all(rows.values()) and rules.squashed(rows["height"][1], rows["floors"][1]) and not rules.squashed(e["height"]["use"], e["floors"]["use"]):
                continue
            for field, row in rows.items():
                if row and (e[field]["from"] != "v" or e[field]["use"] != row[1]):
                    bad.append(f"{key}:{field}")
    return {"count": len(bad), "examples": bad[:10]}


def reads(zone):
    """Writes F/facts/reads.jsonl (the read ledger, through the sources' Tracker) for a zone without writing tiles: the zone's tiles are built
    in this process, the adoption counts come from them. run calls this as the facts read command."""
    from . import tile as tile_module, tracking
    from .store import Facts
    res = tile_module.Resources()
    total = stats.new()
    total["keptRoof"] = 0
    for c, r in zone_tiles(zone) if zone else sorted(res.ix.tile_ids()):
        entries = tile_module.build_tile(c, r, res)
        total["keptRoof"] += sum(1 for x in entries.demolished_log if x["decision"] == "kept_roof")
        for key, e in entries.items():
            stats.add(total, key, e)
        for info in entries.removed.values():
            for sig in info.get("signals", []) if info.get("reason") == "demolished" else []:
                total["removedBySignal"][sig] += 1
    result = stats.plain(total)
    result["aerialLabels"] = len(res.presence)
    out = tracking.record(result, {"vworld": result["vworldColumns"], "register": result["registerColumns"], "shops": result["shopColumns"],
                                   "shopRows": json.loads((OUT / "prepare.json").read_text())["shops"]["result"]})
    return {"zone": zone, "readsFile": str(out), "buildings": result["buildings"], "adopted": {f: result["adopted"].get(f, {}) for f in ("floors", "height", "approved", "use", "name")}}


def one_tile_per_building(root, found):
    """A building key that two tiles of a build both carry (a new outline that two neighbouring parcels both picked) stays in the tile that holds
    the outline's centre, or the first tile when none of them does; the other tiles drop it and log the drop in their replacedLog."""
    import gzip
    from pathlib import Path
    from . import tile as tile_module
    root = Path(root)
    def read(t):
        path = root / f"{grid.tile_id(*t)}.json.gz"
        with gzip.open(path, "rt", encoding="utf-8") as stream:
            return json.load(stream)

    # Keep one tile id per key. The full records (observations, rings, votes) stay on disk.
    found = sorted(set(found))
    first, repeated = {}, {}
    for t in found:
        for key in read(t)["buildings"]:
            if key in first:
                repeated.setdefault(first[key], {}).setdefault(key, []).append(t)
            else:
                first[key] = t
    del first
    changed, examples, count = {}, [], 0
    for original in found:
        if original not in repeated:
            continue
        records = read(original)["buildings"]
        for key, record in records.items():
            others = repeated[original].get(key)
            if not others:
                continue
            tiles_of = [original, *others]
            home = grid.tile_of(*record["id"]["center"])
            keep = grid.tile_id(*(home if home in tiles_of else min(tiles_of)))
            for t in tiles_of:
                tile_id = grid.tile_id(*t)
                if tile_id == keep:
                    continue
                changed.setdefault(t, []).append((key, keep))
                count += 1
                if len(examples) < 10:
                    examples.append([key, tile_id, keep])
    for t, duplicates in changed.items():
        data = read(t)
        for key, keep in duplicates:
            del data["buildings"][key]
            data.setdefault("replacedLog", []).append({"key": key, "decision": "dropped_second_copy", "keptIn": keep})
        tile_module.dump_tile(root / f"{grid.tile_id(*t)}.json.gz", data)
    return {"dropped": count, "examples": examples}


def coverage(zone=None, root=None, only=None):
    """EDITOR-PLAN 20.21: the pass is counted against the V-World file, not against the tiles. Every polygon row the map's collect step
    keeps must have exactly one entry. Returns the counts and writes the missing keys to coverage-missing.txt."""
    import numpy as np
    from .vworld import Index
    ix = Index()
    rows = np.flatnonzero(ix.keep)
    wanted = {}
    # A build of a list of tiles (--only) is counted against those tiles, not against the whole city.
    allowed = set(zone_tiles(zone)) if zone else set(only) if only else None
    for r in rows:
        tile = (int(ix.tiles[r][0]), int(ix.tiles[r][1]))
        if allowed is None or tile in allowed:
            wanted[f"gis_buildings/{ix.keys[r]}"] = grid.tile_id(*tile)
    seen, duplicate, wrong_tile = set(), 0, 0
    from .store import Facts
    store = Facts(root or OUT)
    selected = [t for t in store.tiles() if allowed is None or grid.parse(t) in allowed]
    replacements = {}
    for tile in selected:
        data = store.tile(tile)
        for key, entry in data["buildings"].items():
            if (entry.get("x") or {}).get("replaced"):
                replacements[key] = entry
        for key in [*data["buildings"], *(data.get("removed") or {})]:
            if key in seen:
                duplicate += 1
            seen.add(key)
            if key in wanted and wanted[key] != tile:
                wrong_tile += 1
    violations = vworld_priority(store, allowed)
    from . import replaced as replaced_module
    standing = (row for tile in selected for row in store.tile(tile)["buildings"].items())
    replaced_bad = replaced_module.check_against(replacements, standing)
    missing = sorted(k for k in wanted if k not in seen)
    (OUT / "coverage-missing.txt").write_text("\n".join(missing) + ("\n" if missing else ""))
    result = {"vworldRows": len(wanted), "entries": sum(1 for k in seen if k in wanted), "missing": len(missing), "duplicates": duplicate, "wrongTile": wrong_tile,
              "vworldPriorityViolations": violations, "replacedOverlaps": len(replaced_bad["overlap"]), "oldWithNewName": len(replaced_bad["oldWithNewName"]),
              "replacedExamples": {k: v[:5] for k, v in replaced_bad.items()}, "extraEntries": sum(1 for k in seen if k not in wanted and allowed is None)}
    tiles_missing = sorted({wanted[k] for k in missing})
    result["tilesWithMissing"] = tiles_missing[:50]
    return result


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    if argv and argv[0] == "verify":
        from . import verify
        return verify.main(argv[1:])
    parser = argparse.ArgumentParser(prog="facts", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=("prepare", "storey", "tiles", "summary", "compare", "check", "report", "replaced", "reads", "run"))
    parser.add_argument("--only", help="prepare: source names; tiles: tile ids, comma separated")
    parser.add_argument("--zone", choices=sorted(map_zones()), help="서울 제작 구역 이름")
    parser.add_argument("--jobs", type=int, default=min(8, os.cpu_count() or 4))
    parser.add_argument("--force", action="store_true", help="tiles: rebuild tiles that exist")
    parser.add_argument("--no-stage", action="store_true", help="tiles: write straight into F/facts/ (default: stage, check, then move in together)")
    args = parser.parse_args(argv)
    only = args.only.split(",") if args.only else None
    if args.command == "reads":
        print(json.dumps(reads(args.zone), ensure_ascii=False, indent=1))
    if args.command == "replaced":
        from . import replaced
        zone = set(zone_tiles(args.zone)) if args.zone else None
        summary_ = replaced.run(zone, OUT / "replaced.json")
        if args.zone:
            (OUT / f"replaced-{args.zone}.json").write_bytes((OUT / "replaced.json").read_bytes())
        print(json.dumps(summary_, ensure_ascii=False, indent=1))
    if args.command == "storey":
        from . import storey
        print("storey table cells:", storey.build())
    if args.command in ("prepare", "run"):
        prepare(only if args.command == "prepare" else None, min(args.jobs, 6))
    if args.command in ("tiles", "run"):
        tiles(only if args.command == "tiles" else None, args.zone, args.jobs, args.force, stage=not args.no_stage)
    if args.command in ("summary", "run"):
        result = summary()
        print(json.dumps({k: result[k] for k in ("tiles", "buildings", "byKind", "fallback", "differs", "empty")}, ensure_ascii=False, indent=1))
    if args.command in ("compare", "run"):
        from . import compare
        print(json.dumps(compare.run(), ensure_ascii=False, indent=1))
    if args.command in ("report", "run"):
        from . import report
        report.run()
        print("report.json written")
    if args.command in ("check", "run"):
        result = coverage(args.zone if args.command == "check" else None)
        print(json.dumps(result, ensure_ascii=False, indent=1))
        if result["missing"] or result["duplicates"] or result["wrongTile"] or result["vworldPriorityViolations"]["count"] or result["replacedOverlaps"] or result["oldWithNewName"]:
            return 2
    return 0
