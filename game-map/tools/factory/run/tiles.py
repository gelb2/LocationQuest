"""Tile making for a zone: the zone's tiles that are missing, or that lack buildings of the original data, are built into the cache.
The map's own tools do the work (collect_city.py, osm_tiles.py, build_tiles.py, pack_tiles.py, pack-tile-coordinates.mjs, the map's checkIndex);
this file only orders them, keeps what they write under F/run/tiles/<zone>/ and never writes game-map/public.

F/run/tiles/<zone>/raw/            what collect_city.py and osm_tiles.py wrote for the zone's box
F/run/tiles/<zone>/public/tiles/   the built tiles and their index.json, packed as the map's build packs them
F/run/tiles/<zone>/steps.json      which steps ended, so a stopped build goes on
build_tiles.py writes its build record and area names inside a copy of the tools (F/run/shadow), so the repository's geodata stays as it is."""
import hashlib
import json
import re
import time
import os
import shutil
import subprocess
from pathlib import Path

import jsonio
from paths import CACHE, CONFIG, GAME_MAP, PUBLIC_TILES, REPO, RUN, python, F as F_REAL

GEOGRAPHY = GAME_MAP / "tools" / "geography"


def work_dir(zone):
    return RUN / "tiles" / zone


def cache_roots():
    """Tile folders the factory built, then the repository's own."""
    roots = [path for path in sorted((RUN / "tiles").glob("*/public/tiles")) if (path / "index.json").is_file()]
    return [str(path) for path in roots] + ([str(PUBLIC_TILES)] if (PUBLIC_TILES / "index.json").is_file() else [])


def root_of(tile):
    """The tile folder that holds a tile (the factory's before the repository's), or None."""
    for root in cache_roots():
        if tile in json.loads((Path(root) / "index.json").read_text())["tiles"]:
            return root
    return None


def tile_revision(entries):
    data = json.dumps(entries, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n"
    return hashlib.sha256(data.encode()).hexdigest()


def layer_input(zone, tiles):
    """Stage the exact set read by the layer builder. Its output replaces this staging area, never public."""
    base = work_dir(zone) / "public" / "tiles"
    candidates = [base, *(Path(name) for name in cache_roots() if Path(name) != base)]
    entries, metadata, keep = {}, {}, {}
    for folder in candidates:
        listing = folder / "index.json"
        if not listing.is_file():
            continue
        index = json.loads(listing.read_text())
        if folder == base:
            keep = index["tiles"]
        for key in tiles:
            if key not in entries and key in index["tiles"] and (folder / key).is_dir():
                entries[key] = (folder, index["tiles"][key])
                if not metadata:
                    metadata = index
    missing = sorted(set(tiles) - entries.keys())
    if missing:
        raise FileNotFoundError("층 제작에 쓸 지도 조각이 없다: " + ", ".join(missing))
    roots = {src for src, _ in entries.values()}
    if roots == {base}:
        return base
    target = base
    target.mkdir(parents=True, exist_ok=True)
    for key, (folder, entry) in entries.items():
        if folder == base:
            continue
        for layer, (digest, *_) in entry["layers"].items():
            name = f"{layer}-{digest[:12]}.json"
            file = folder / key / name
            if not file.is_file():
                file = file.with_name(name + ".gz")
            (target / key).mkdir(exist_ok=True)
            shutil.copyfile(file, target / key / file.name)
    merged = json.loads(jsonio.dumps({**keep, **{key: row for key, (_, row) in entries.items()}}))
    jsonio.write(target / "index.json", {**metadata, "tiles": merged, "revision": tile_revision(merged)})
    for root in sorted(roots):
        if (root / "areas.json").is_file():
            if root != target:
                shutil.copyfile(root / "areas.json", target / "areas.json")
            break
    return target


def parse(tile):
    east, south = tile.split("_")
    return int(east), int(south)


def heavy(command):
    """The coordinator's slot script keeps three heavy computations at a time on this Mac: LQ_FACTORY_HEAVY (default the script of the shared tmp folder) wraps the command when it exists."""
    script = Path(os.environ.get("LQ_FACTORY_HEAVY", CONFIG["heavyScript"])).expanduser()
    return ["bash", str(script), "compute", *command] if script.is_file() else command


def run(command, log, env=None):
    Path(log).parent.mkdir(parents=True, exist_ok=True)
    command = heavy(command) if str(command[0]) != "node" else command
    with open(log, "ab") as stream:
        start = stream.tell()
        stream.write(("$ " + " ".join(map(str, command)) + "\n").encode())
        stream.flush()
        done = subprocess.run(command, stdout=stream, stderr=subprocess.STDOUT, env={**os.environ, **(env or {})})
    if done.returncode:
        tail = [line[:200] for line in Path(log).read_bytes()[start:].decode(errors="replace").splitlines() if "Possible issue" not in line][-4:]
        raise RuntimeError(f"{[Path(str(c)).name for c in command if str(c).endswith(('.py', '.mjs'))][:1]} 종료 코드 {done.returncode}: " + " | ".join(tail))


def shadow(zone):
    """A copy of the geography tools and geodata that the map's build tools write their records into, one for each zone: zones are made side by side. Returns its game-map folder."""
    top = RUN / "shadow" / zone / "game-map"
    for name, source in (("tools/geography", GEOGRAPHY), ("geodata", GAME_MAP / "geodata")):
        target = top / name
        if target.exists():
            shutil.rmtree(target)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(source, target, ignore=shutil.ignore_patterns("__pycache__"))
    return top


def box_of(tiles, margin):
    """The WGS84 box that holds all the tiles and `margin` metres more."""
    code = ("import os,sys,json;os.environ['LQ_CITY']='seoul';sys.path.insert(0,sys.argv[1]);import tiles;"
            "t=[tuple(map(int,x.split('_'))) for x in sys.argv[3].split(',')];m=float(sys.argv[2]);"
            "b=[tiles.wgs_bounds(e,s,m) for e,s in t];print(json.dumps([min(x[0] for x in b),min(x[1] for x in b),max(x[2] for x in b),max(x[3] for x in b)]))")
    out = subprocess.run([python(), "-c", code, str(GEOGRAPHY), str(margin), ",".join(tiles)], capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def cover_file():
    target = RUN / "cover" / CONFIG["coverFile"]
    if not target.is_file():
        for candidate in CONFIG["coverSources"]:
            source = Path(candidate).expanduser()
            if source.is_file():
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(source, target)
                break
    if not target.is_file():
        raise RuntimeError("ESA WorldCover 창 파일을 찾지 못했다: " + ", ".join(CONFIG["coverSources"]))
    return target


def facts_hashes(tiles):
    """{tile: hash of its facts file}: what the tiles were made from. A file that changes while they are made fails the build."""
    return {tile: str(jsonio.file_hash(F_REAL / "facts" / f"{tile}.json.gz")) for tile in tiles}


def facts_version(zone):
    """The facts version written for the zone (F/facts/version.json) and, when it is on the list of discarded versions, why."""
    path = F_REAL / "facts" / "version.json"
    if not path.is_file():
        return None, None
    data = json.loads(path.read_text())
    version = (data.get("zones") or {}).get(zone)
    version = version.get("version") if isinstance(version, dict) else version
    version = version or data.get("version")
    discarded = json.loads((Path(__file__).parent / "discarded-facts.json").read_text())["versions"]
    return version, discarded.get(version)


def removed_keys(tiles):
    """The buildings facts found pulled down, in the tiles' facts files."""
    keys = set()
    for tile in tiles:
        path = F_REAL / "facts" / f"{tile}.json.gz"
        if path.is_file():
            keys |= set(jsonio.read(path).get("removed", {}))
    return sorted(keys)


COLLECTED = ("buildings.ndjson.gz", "shops.ndjson", "contours.ndjson.gz", "street.ndjson.gz",
             "streams.ndjson.gz", "trees.ndjson.gz", "bridges.ndjson.gz", "admin/HangJeongDong_ver20261001.geojson")


def collected_hashes(raw):
    hashes = {}
    for name in COLLECTED:
        with (raw / name).open("rb") as stream:
            hashes[name] = hashlib.file_digest(stream, "sha256").hexdigest()
    return hashes


def reusable(raw, receipt, tiles, tools):
    if not set(tiles) <= set(receipt.get("tiles", ())) or receipt.get("tools") != tools:
        return False
    try:
        return collected_hashes(raw) == receipt.get("files")
    except OSError:
        return False


def tool_hash():
    """Hash of the map tools that decide which buildings a tile holds. When it changes, the zone's tiles are made again."""
    digest = hashlib.sha256()
    for name in ("collect_city.py", "build_tiles.py", "official_buildings.py", "layers.py", "geometry.py"):
        digest.update((GEOGRAPHY / name).read_bytes())
    digest.update((Path(__file__).resolve().parents[1] / "sources/registry.json").read_bytes())
    digest.update(json.dumps(json.loads((GAME_MAP / "geodata" / "cities.json").read_text())["cities"]["seoul"]["collect"], sort_keys=True).encode())
    return digest.hexdigest()[:12]


def steps(zone):
    path = work_dir(zone) / "steps.json"
    return json.loads(path.read_text()) if path.is_file() else {}


def mark(zone, name, value):
    data = steps(zone)
    data[name] = value
    (work_dir(zone) / "steps.json").write_text(json.dumps(data, ensure_ascii=False, indent=1))


def coverage(zone, tiles):
    """{tile: {raw, missing, keys}} for tiles that exist, counted from the zone's raw buildings (coverage.py)."""
    present = [tile for tile in tiles if root_of(tile)]
    if not present:
        return {}
    out = work_dir(zone) / "coverage.json"
    raw_file = work_dir(zone) / "raw" / "buildings.ndjson.gz"
    replaced = F_REAL / "facts" / "replaced.json"
    removed_file = work_dir(zone) / "raw" / "removed-buildings.json"
    if removed_file.is_file() and set(json.loads(removed_file.read_text())["keys"]) != set(removed_keys(tiles)):
        jsonio.write(removed_file, {"v": 1, "keys": removed_keys(tiles), "factsHash": facts_hashes(tiles)})
    key = hashlib.sha256(json.dumps([str(jsonio.file_hash(Path(__file__).parent / "coverage.py")), str(jsonio.file_hash(replaced)), str(jsonio.file_hash(work_dir(zone) / "raw" / "removed-buildings.json")), present, raw_file.stat().st_size if raw_file.is_file() else 0, [json.loads((Path(root_of(t)) / "index.json").read_text())["tiles"][t]["layers"]["structures"] for t in present]]).encode()).hexdigest()[:16]
    if out.is_file() and steps(zone).get("coverageKey") == key:
        return json.loads(out.read_text())
    run([python(), str(Path(__file__).parent / "coverage.py"), "--raw", str(work_dir(zone) / "raw"), f"--tiles={','.join(present)}",
         "--roots", ":".join(cache_roots()), "--out", str(out), f"--ids={F_REAL / 'facts' / 'ids.tsv.gz'}", *([f"--replaced={replaced}"] if replaced.is_file() else []), *([f"--removed={work_dir(zone) / 'raw' / 'removed-buildings.json'}"] if (work_dir(zone) / 'raw' / 'removed-buildings.json').is_file() else [])], work_dir(zone) / "log.txt", {"PYTHONWARNINGS": "ignore"})
    mark(zone, "coverageKey", key)
    return json.loads(out.read_text())


def ensure(zone, tiles, log=print, workers=2):
    """Makes the zone's tiles exist and hold every building of the original data (design chapter 20, item 21)."""
    work = work_dir(zone)
    (work / "raw").mkdir(parents=True, exist_ok=True)
    raw = work / "raw"
    tools = tool_hash()
    prior = steps(zone).get("collect", {})
    collected = prior.get("tiles") == sorted(tiles) and reusable(raw, prior, tiles, tools)
    if not collected:
        log(f"  원자료를 구역 상자로 자른다({len(tiles)}조각)")
        began = time.time()
        bbox = box_of(tiles, CONFIG["collectMarginM"])
        run([python(), str(GEOGRAPHY / "collect_city.py"), str(raw), "--bbox", *map(str, bbox), "--cache", str(CACHE)], work / "log.txt",
            {"LQ_CITY": "seoul", "PYTHONWARNINGS": "ignore"})
        mark(zone, "collect", {"tiles": sorted(tiles), "bbox": bbox, "tools": tools, "files": collected_hashes(raw)})
        mark(zone, "seconds", steps(zone).get("seconds", {}) | {"원자료 자르기": round(time.time() - began)})
    missing = [tile for tile in tiles if root_of(tile) is None]
    before = coverage(zone, tiles)
    thin = [tile for tile, item in before.items() if item["missing"]]
    built = steps(zone).get("built", {})
    rebuild = (not collected or steps(zone).get("toolsHash") != tools) and bool(built)
    if rebuild:
        # The map tools changed after these tiles were made: make them again, into a staging folder that replaces the live one at the end.
        log("  조각 도구가 바뀌어 구역의 조각을 다시 만든다")
        built = {}
        mark(zone, "built", {})
        mark(zone, "registered", None)
        thin = list(tiles)
    facts_now = facts_hashes(tiles)
    version, discarded = facts_version(zone)
    if discarded:
        log(f"  대조표 판 {version}은 버린 목록에 있다({discarded}). 조각에 넣지 않는다")
    elif (steps(zone).get("factsHash") not in (None, facts_now) or "sites" not in (steps(zone).get("composed") or {"sites": 1})) and not rebuild and root_of(tiles[0]) == str(work / "public" / "tiles") and all(root_of(x) == str(work / "public" / "tiles") for x in tiles):
        compose_live(zone, tiles, facts_now, log)
    todo = sorted((set(missing) | set(thin)) - {tile for tile, how in built.items() if how == "whole"}, key=parse)
    out = work / "public" / "tiles"
    done = json.loads((out / "index.json").read_text())["tiles"] if (out / "index.json").is_file() else {}
    if todo and not rebuild and all(tile in done for tile in todo):
        # A stopped run had built them: only the packing is left.
        log(f"  끊긴 실행이 만든 조각 {len(todo)}개를 이어 받아 묶는다")
        pack(zone, out)
        mark(zone, "built", steps(zone).get("built", {}) | {tile: "whole" for tile in todo})
        mark(zone, "toolsHash", tools)
    elif todo:
        log(f"  조각 {len(todo)}개를 만든다(없음 {len(missing)}, 원본보다 모자람 {len(thin)})")
        began = time.time()
        jsonio.write(raw / "removed-buildings.json", {"v": 1, "keys": removed_keys(tiles), "factsHash": facts_now})
        build(zone, todo, raw, workers, log, facts_now)
        mark(zone, "factsHash", facts_now)
        mark(zone, "seconds", steps(zone).get("seconds", {}) | {"조각 만들기": round(time.time() - began)})
    registered = steps(zone).get("registered")
    if (steps(zone).get("built") or todo) and not registered and (work / "public" / "tiles" / "index.json").is_file():
        log("  구역을 구역 목록·조각 목록의 구역 원점·구역 이름 자료에 넣는다")
        registered = register(zone, tiles, log)
    return {"registered": registered, "built": todo, "had": [tile for tile in tiles if tile not in todo], "missing": missing, "thin": thin, "coverage": coverage(zone, tiles)}


def build(zone, tiles, raw, workers, log, facts_now=None):
    """Builds into a staging folder, packs and registers there, and only then puts it in place of `public` in one move, so a reader of F/run/tiles/<zone>/public/tiles never finds it empty."""
    work, text = work_dir(zone), work_dir(zone) / "log.txt"
    pbf = CACHE / "seoul" / "osm" / "seoul-261211.osm.pbf"
    top = shadow(zone)
    staging = work / "staging"
    if staging.exists() and not (staging / "public" / "tiles-inputs").exists() and not (staging / "public" / "tiles").exists():
        shutil.rmtree(staging)
    live = work / "public"
    if live.exists() and not (staging / "public" / "tiles").exists():
        # A rebuild of some tiles starts from the tiles that are there; hard links keep it cheap.
        shutil.rmtree(staging, ignore_errors=True)
        shutil.copytree(live, staging / "public", copy_function=os.link)
    (staging / "public").mkdir(parents=True, exist_ok=True)
    link = top / "public" / "cities" / "seoul"
    link.parent.mkdir(parents=True, exist_ok=True)
    if link.is_symlink():
        link.unlink()
    link.symlink_to(staging / "public")
    env = {"LQ_CITY": "seoul", "PYTHONWARNINGS": "ignore"}
    geography = top / "tools" / "geography"
    wanted = [tile for tile in tiles if not (raw / "osm" / f"{tile}.osm.gz").is_file()]
    if wanted:
        log(f"  OpenStreetMap 조각 추출 {len(wanted)}개")
        run([python(), str(geography / "osm_tiles.py"), str(pbf), str(raw), f"--only={','.join(wanted)}", "--day", CONFIG["osmDay"]], text, env)
    out = staging / "public" / "tiles"
    if out.exists() and not (out / "index.json").is_file():
        # What a build that stopped half way left: the next one starts clean.
        shutil.rmtree(out)
        shutil.rmtree(str(out) + "-inputs", ignore_errors=True)
    target = staging / "public" / "tiles-next" if out.exists() else out
    if target != out and target.exists():
        shutil.rmtree(target)
    command = [python(), str(geography / "build_tiles.py"), str(raw), "--day", CONFIG["osmDay"], f"--only={','.join(tiles)}", "--output", str(target),
               "--cache", str(CACHE), "--cover", str(cover_file()), "--jobs", str(min(workers, 2))]
    if target.exists():
        command.append("--resume")
    log("  build_tiles.py (staging)")
    run(command, text, env)
    if target != out:
        merge(out, target)
    compose(zone, tiles, out)
    pack(zone, out, staging / "public")
    register(zone, tiles, log, staging / "public")
    if facts_now is not None and facts_hashes(tiles) != facts_now:
        raise RuntimeError("대조표가 조각을 만드는 동안 바뀌었다. 만든 조각은 쓰지 않는다(지금 쓰는 조각 폴더는 그대로)")
    # One move: the old folder is set aside, the finished one takes its place.
    old = work / "public-previous"
    shutil.rmtree(old, ignore_errors=True)
    if live.exists():
        os.rename(live, old)
    os.rename(staging / "public", live)
    shutil.rmtree(staging, ignore_errors=True)
    shutil.rmtree(old, ignore_errors=True)
    mark(zone, "built", steps(zone).get("built", {}) | {tile: "whole" for tile in tiles})
    mark(zone, "toolsHash", tool_hash())


def compose(zone, tiles, folder):
    """The facts step's building list goes into the structures layer of the tiles, whole (compose_structures.py)."""
    done = subprocess.run([python(), str(Path(__file__).parent / "compose_structures.py"), str(folder), ",".join(tiles), str(F_REAL / "facts"), str(work_dir(zone) / "raw" / "removed-buildings.json")], capture_output=True, text=True, env={**os.environ, "PYTHONWARNINGS": "ignore"})
    if done.returncode:
        raise RuntimeError("compose_structures.py 종료 코드 %d: %s" % (done.returncode, " | ".join(done.stderr.strip().splitlines()[-3:])))
    result = json.loads(done.stdout.strip().splitlines()[-1])
    mark(zone, "composed", result)
    return result


def compose_live(zone, tiles, facts_now, log=print):
    """Only the building list again, from a new facts file set: a copy of the live folder is composed, packed and put in place in one move."""
    work = work_dir(zone)
    # The buildings the new facts files took out are the ones the coverage check accepts as missing from the original.
    jsonio.write(work / "raw" / "removed-buildings.json", {"v": 1, "keys": removed_keys(tiles), "factsHash": facts_now})
    staging = work / "staging-compose"
    shutil.rmtree(staging, ignore_errors=True)
    live = work / "public"
    shutil.copytree(live, staging / "public", copy_function=os.link)
    result = compose(zone, tiles, staging / "public" / "tiles")
    pack(zone, staging / "public" / "tiles", staging / "public")
    if facts_hashes(tiles) != facts_now:
        shutil.rmtree(staging, ignore_errors=True)
        raise RuntimeError("대조표가 건물 목록을 넣는 동안 바뀌었다. 쓰지 않는다")
    old = work / "public-previous"
    shutil.rmtree(old, ignore_errors=True)
    os.rename(live, old)
    os.rename(staging / "public", live)
    shutil.rmtree(staging, ignore_errors=True)
    shutil.rmtree(old, ignore_errors=True)
    mark(zone, "factsHash", facts_now)
    log(f"  건물 목록을 대조표대로 다시 넣었다: 건물 {result['buildings']}채, 뺀 {result['dropped']}, 더한 {result['added']}")
    return result


def pack(zone, out, public=None):
    """pack_tiles.py and the map's coordinate packing, as the map's build does. Safe to repeat: packed files stay as they are."""
    work, text = work_dir(zone), work_dir(zone) / "log.txt"
    env = {"LQ_CITY": "seoul", "PYTHONWARNINGS": "ignore"}
    run([python(), str(GEOGRAPHY / "pack_tiles.py"), str(out)], text, env)
    run(["node", "--input-type=module", "-e",
         f"import {{ packTileCoordinates }} from {json.dumps((GAME_MAP / 'tools/pack-tile-coordinates.mjs').as_uri())}; packTileCoordinates({json.dumps(str(public or work / 'public'))});"], text)


def register(zone, tiles, log=print, public=None):
    """Adds the zone to the region list, the tiles' region origins and the area names (register_zone.py). Files go to F/run/tiles/<zone>/register and the tile folder."""
    from zones import landmarks_of
    work = work_dir(zone)
    out_folder = (public or work / "public") / "tiles"
    if not (out_folder / "index.json").is_file():
        return None
    top = shadow(zone)
    lonlat = work / "register-landmarks.json"
    lonlat.write_text(json.dumps([p["lonlat"] for p in landmarks_of(zone) if p.get("lonlat")]))
    done = subprocess.run([python(), str(Path(__file__).parent / "register_zone.py"), str(top), zone, str(lonlat), str(out_folder), str(work / "register"), str(work / "raw")],
                          capture_output=True, text=True, env={**os.environ, "PYTHONWARNINGS": "ignore"})
    if done.returncode:
        raise RuntimeError("register_zone.py 종료 코드 %d: %s" % (done.returncode, " | ".join(done.stderr.strip().splitlines()[-3:])))
    result = json.loads(done.stdout.strip().splitlines()[-1])
    mark(zone, "registered", result)
    return result


KEY = re.compile(r"(?:gis_buildings|ngii|osm)/(?:way/|relation/)?[A-Za-z0-9_-]+")


def dangling_refs(zone, tiles):
    """Other layers (shops, entrances, fences, open spaces, …) that name a building key: each key must be a building that a tile of the zone or of its neighbours holds.
    Returns {"checked": n, "dangling": {layer: [key, …]}, "files": n}. Keys inside the structures layer itself are the buildings; everything else is a reference."""
    import gzip
    held, files, found = set(), 0, {}
    names = set(tiles)
    for tile in tiles:
        east, south = parse(tile)
        for de in (-1, 0, 1):
            for ds in (-1, 0, 1):
                names.add(f"{east + de}_{south + ds}")
    for tile in sorted(names):
        root = root_of(tile)
        if not root:
            continue
        entry = json.loads((Path(root) / "index.json").read_text())["tiles"][tile]
        for layer, info in entry["layers"].items():
            base = Path(root) / tile / f"{layer}-{info[0][:12]}.json"
            path = base.with_name(base.name + ".gz") if base.with_name(base.name + ".gz").is_file() else base
            if not path.is_file():
                continue
            raw = path.read_bytes()
            text = (gzip.decompress(raw) if path.suffix == ".gz" else raw).decode("utf-8", "replace")
            if layer == "structures":
                for item in json.loads(text)["data"]["buildings"]:
                    held.add(item["sourceId"])
            elif tile in tiles:
                files += 1
                for key in set(KEY.findall(text)):
                    # Roads, water and their ways are OpenStreetMap ids too: an osm id counts as a building reference only in the layer that paints buildings.
                    if key.startswith("osm/") and layer != "edge":
                        continue
                    found.setdefault(layer, set()).add(key)
    # The edge layer paints the buildings of the next tiles, which need not be built: there a reference is wrong only when it names a building the facts step removed.
    gone = set(removed_keys(tiles))
    dangling = {layer: sorted(k for k in keys if (k in gone if layer == "edge" else k not in held)) for layer, keys in found.items()}
    return {"checked": sum(len(v) for v in found.values()), "files": files, "dangling": {k: v for k, v in dangling.items() if v}}


def merge_layers(zone, tiles):
    """The layers module's new layers (F/layers-set/<zone>/tiles: the tiles with the layers it filled put in) replace the zone's tile folder in one move.
    Returns {"merged": n, "layers": {...}} or None when there is no such folder or it lacks a tile of the zone."""
    source = F_REAL / "layers-set" / zone / "tiles"
    live = work_dir(zone) / "public"
    if not (source / "index.json").is_file() or not (live / "tiles" / "index.json").is_file():
        return None
    theirs = json.loads((source / "index.json").read_text())["tiles"]
    ours = json.loads((live / "tiles" / "index.json").read_text())["tiles"]
    if any(tile not in theirs for tile in tiles):
        return None
    # The layers module made its folder from some version of our tiles: only a folder made from the tiles that stand now is taken (the base layers must be the same).
    base = ("elevation", "structures")
    if any(theirs[tile]["layers"][name][0] != ours[tile]["layers"][name][0] for tile in tiles for name in base):
        return {"stale": True}
    changed = [tile for tile in tiles if theirs[tile]["layers"] != ours[tile]["layers"]]
    if not changed:
        return {"merged": 0, "tiles": 0}
    staging = work_dir(zone) / "staging-layers"
    shutil.rmtree(staging, ignore_errors=True)
    shutil.copytree(live, staging / "public", copy_function=os.link)
    shutil.rmtree(staging / "public" / "tiles")
    shutil.copytree(source, staging / "public" / "tiles", copy_function=os.link)
    # The region origins and area names the run wrote stay.
    for name in ("areas.json",):
        source_file, target_file = live / "tiles" / name, staging / "public" / "tiles" / name
        if source_file.is_file() and not (target_file.exists() and os.path.samefile(source_file, target_file)):
            shutil.copy2(source_file, target_file)
    index = json.loads((staging / "public" / "tiles" / "index.json").read_text())
    index["regions"] = json.loads((live / "tiles" / "index.json").read_text()).get("regions", index.get("regions"))
    # The list is written as a file of its own: through the hard link it would change the layers module's folder too, and that module's next run would change ours.
    (staging / "public" / "tiles" / "index.json").unlink()
    (staging / "public" / "tiles" / "index.json").write_bytes((json.dumps(index, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode())
    old = work_dir(zone) / "public-previous"
    shutil.rmtree(old, ignore_errors=True)
    os.rename(live, old)
    os.rename(staging / "public", live)
    shutil.rmtree(staging, ignore_errors=True)
    shutil.rmtree(old, ignore_errors=True)
    kinds = sorted({name for tile in changed for name in theirs[tile]["layers"] if theirs[tile]["layers"][name] != ours[tile]["layers"].get(name)})
    mark(zone, "layersMerged", {"tiles": changed, "layers": kinds})
    return {"merged": len(changed), "layers": kinds}


def merge(out, aside):
    """Adds the tiles of the aside folder to the list in `out` and moves their files."""
    first = json.loads((out / "index.json").read_text())
    second = json.loads((aside / "index.json").read_text())
    for tile in second["tiles"]:
        if (out / tile).exists():
            shutil.rmtree(out / tile)
        shutil.move(str(aside / tile), str(out / tile))
    first["tiles"].update(second["tiles"])
    first["tiles"] = {key: first["tiles"][key] for key in sorted(first["tiles"], key=parse)}
    encoded = lambda value: (json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n").encode()
    first["revision"] = tile_revision(first["tiles"])
    (out / "index.json").write_bytes(encoded(first))
    shutil.rmtree(aside)
    shutil.rmtree(str(aside) + "-inputs", ignore_errors=True)


def check(zone, tiles):
    """The map's list check and a file check over the zone's built tiles, then `npm run check:map`. Returns (ok, lines)."""
    out = work_dir(zone) / "public" / "tiles"
    lines, ok = [], True
    index = json.loads((out / "index.json").read_text())["tiles"] if (out / "index.json").is_file() else {}
    mine = [tile for tile in tiles if tile in index]
    if mine:
        done = subprocess.run(["node", str(Path(__file__).parent / "tile_check.mjs"), str(out), ",".join(mine)], capture_output=True, text=True)
        ok &= done.returncode == 0
        lines.append("조각 검사 " + (done.stdout.strip() or done.stderr.strip()))
    done = subprocess.run(["npm", "run", "-s", "check:map"], cwd=REPO, capture_output=True, text=True)
    ok &= done.returncode == 0
    lines.append("check:map " + ((done.stdout or done.stderr).strip()[-300:]))
    return ok, lines
