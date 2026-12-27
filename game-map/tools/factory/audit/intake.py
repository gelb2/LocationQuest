# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""제작기가 모듈마다 쓴 파일을 검수용 한 폴더(실행 폴더)로 모은다. 값은 옮기기만 하고 빠진 것은 빈 채로 두어 검사가 잡게 한다."""
from collections import Counter, defaultdict
import gzip
import json
from pathlib import Path
import re
import sqlite3

from raw import digest, to_degrees
from recompute import tile_buildings

NAMES = {"shops": "open-data", "entrances": "open-data", "public-facility": "open-data", "height-of-neighbour-building": "neighbour", "floors-of-neighbour-building": "neighbour", "register-title": "register", "ngii-building": "ngii", "height-from-floors": "floors", "floors-from-height": "height", "floor-area-estimate": "estimate", "height-from-register-ratio": "scaled"}
PARTS = {"같은 건물": "identity", "윤곽과 덩어리": "form", "특징 부위": "form", "비율": "proportion", "층 구분": "proportion", "창 모양과 간격": "windows", "창 간격": "windows",
         "외벽 마감과 색": "materials", "입구": "ground", "지붕": "roof", "간판과 이름": "signs", "주변": "surroundings"}
short = lambda key: key.removeprefix("gis_buildings/")


def document(path, empty):
    try:
        data = path.read_bytes()
        return json.loads(gzip.decompress(data) if path.suffix == ".gz" else data)
    except (OSError, ValueError):
        return empty


def lines(path):
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()] if path.is_file() else []


def entries(value):
    """묶음 파일의 목록. 목록 그대로이거나 {"v":1,"items":[…]}이다."""
    return value.get("items", []) if isinstance(value, dict) else value


def value(item, letters):
    """1.3의 seen → 찾아본 차례. 찾았는데 없던 자료는 값이 null인 줄이어야 한다."""
    if not item:
        return {}
    name = lambda letter: NAMES.get(letters.get(letter, letter), letters.get(letter, letter))
    # 원자료의 0은 비어 있다는 뜻이라 버린 값이 아니라 없는 값이다.
    tried = [{"source": name(row[0]), "value": row[1] or None, "ref": str(row[2] if len(row) > 2 and row[2] else "").removeprefix("gis_buildings/").split("@")[0], **({"rejected": row[3]} if row[1] and len(row) > 3 and row[3] else {})} for row in item.get("seen") or []]
    return {"value": item.get("use"), "source": name(item.get("from")), "tried": tried, "searching": item.get("state") == "찾는 중"}


def gather(factory, repo, city, zone, tiles, run, out):
    factory, out = Path(factory), Path(out)
    out.mkdir(parents=True, exist_ok=True)
    save = lambda name, rows: (out / name).write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows), encoding="utf-8")
    picture = lambda path: {"path": "cache:" + str(Path(path).relative_to(factory.parent)), "sha256": digest(path)} if path and Path(path).is_file() else {}
    listed = [item for item in entries(document(factory / "landmarks/list.json", [])) if item.get("zone") == zone]
    special = {short(key): item for item in listed for key in item.get("keys") or []}

    buildings, replaced = [], []
    for tile in tiles:
        facts, verified = document(factory / f"facts/{tile}.json.gz", {}), document(factory / f"verify/{tile}.json.gz", {}).get("buildings", {})
        # 조각이 뺀 도형. 새 건물이 있으면 바꿈, 없으면 빈 땅이다. 헐렸는지 정하지 못한 것은 찾는 중이다.
        for key, gone in facts.get("removed", {}).items():
            fresh = ((facts["buildings"].get(gone.get("newKey")) or {}).get("x") or {}).get("replaced") or {}
            replaced.append({"pnu": gone["parcel"], "state": "바꿈" if gone.get("newKey") else "빈 땅", "removed": [short(key)], "built": short(gone.get("newKey") or ""), "signals": gone.get("signals") or [gone.get("reason")],
                             "dates": {name: date for name, date in (fresh.get("dates") or {}).items() if name != "vworldApproved"}})
        for one in facts.get("demolishedLog", []):
            if one["key"] not in facts.get("removed", {}):
                replaced.append({"pnu": one["pnu"], "state": "찾는 중", "removed": [short(one["key"])], "built": None, "signals": one.get("signals"), "dates": {}})
        shown = tile_buildings(repo, city, tile, factory / f"run/tiles/{zone}/public/tiles")
        for key, item in facts.get("buildings", {}).items():
            checked, place = verified.get(key, {}), shown.get(key)
            outline = {}
            if item.get("outline", {}).get("ring"):
                east, north = item["id"]["center"]
                outline = {"ring": [[east + x / 100, north - y / 100] for x, y in item["outline"]["ring"]]}
            elif place:
                parts = [part for part in getattr(place["outline"], "geoms", [place["outline"]]) if part.geom_type == "Polygon"]
                outline = {"rings": [list(part.exterior.coords) for part in parts], "holes": [list(hole.coords) for part in parts for hole in part.interiors]}
            attempts = checked.get("attempts") or []
            swap = (item.get("x") or {}).get("replaced")
            if swap and "removed" not in facts:
                replaced.append({"pnu": swap["parcel"], "state": swap.get("state", "바꿈"), "removed": [short(one) for one in swap["removed"]], "built": short(key),
                                 "dates": {name: date for name, date in (swap.get("dates") or {}).items() if name != "vworldApproved"}})
            kind = special.get(short(key), {}).get("class")
            buildings.append({"id": short(key), "tile": tile, "name": (item.get("name") or {}).get("use"), "class": {"명소": "landmark", "주요": "major"}.get(kind, "general"), "outline": outline, "baseY": (place or {}).get("baseY"),
                              "values": {name: value(item.get(name), facts.get("sources", {})) for name in ("height", "floors")},
                              "state": {"통과": "built", "뒤로 보냄": "blocked"}.get(checked.get("state"), "missing"), "attempts": len(attempts),
                              "reason": "; ".join(f"{one.get('reason')} {one.get('change')}" for one in attempts) or ("브이월드에 없고 다른 지도 자료에 있는 건물" if not key.startswith("gis_buildings/") else "")})
    save("buildings.ndjson", buildings)
    swapped = {row["pnu"] for row in replaced}
    for parcel in document(factory / f"facts/replaced-{zone}.json", {}).get("parcels", []):
        if parcel["pnu"] not in swapped and not any("signals" in row for row in replaced):
            replaced.append({"pnu": parcel["pnu"], "state": parcel.get("state", "찾는 중"), "removed": [short(one["key"]) for one in parcel["old"]], "built": None, "dates": {}})
    save("replaced.ndjson", replaced)

    photos, searches = defaultdict(list), defaultdict(list)
    for item in entries(document(factory / "landmarks/references.json", [])):
        photos[item["landmark"]].append(item)
    for item in lines(factory / "landmarks/searches.jsonl"):
        searches[item["landmark"], item["face"]].append(item)
    steps, landmarks = ["given", "register", "official", "drawings", "commons", "street", "video"], []
    for item in listed:
        mine = [photo for photo in photos[item["id"]] if photo.get("state") == "used" and not photo.get("oldLook")]
        faces = {}
        for face in item.get("needs") or []:
            used = [photo["sha256"] for photo in mine if face in photo.get("faces", [])]
            last = max((row.get("round", 1) for row in searches[item["id"], face]), default=1)
            found = sorted((row for row in searches[item["id"], face] if row.get("round", 1) == last), key=lambda row: row["step"])
            faces[face] = {"photos": used} if used else {"estimated": True, "search": [
                {"step": steps[row["step"] - 1], "results": row.get("results"), "names": row.get("nameKinds") or [], "error": row.get("error") or ("막힘" if row.get("result") == "blocked" else None)} for row in found]}
        def seen(photo):
            camera = photo.get("camera") or {}
            spot = camera.get("eyeAt") or []
            lon, lat = to_degrees(*spot) if len(spot) == 2 else (None, None)
            # camera.bearing은 건물에서 본 카메라의 방위(closeups와 같음)라 바라보는 방향은 그 반대다.
            return {"sha256": photo["sha256"], "title": photo.get("title"), "source": photo.get("url") or photo.get("file"), "lat": lat, "lon": lon,
                    "bearing": (camera["bearing"] + 180) % 360 if isinstance(camera.get("bearing"), (int, float)) else None}
        landmarks.append({"name": item["name"], "aliases": [*(item.get("names", {}).get("old") or []), *filter(None, [item.get("names", {}).get("en")])], "buildings": [short(key) for key in item.get("keys") or []],
                          "noSuchName": [kind for kind, value in (("english", item.get("names", {}).get("en")), ("former", item.get("names", {}).get("old"))) if not value],
                          "photos": [seen(photo) for photo in mine], "faces": faces, "uses": [],
                          "unused": [{"path": photo.get("file") or photo.get("url"), "reason": photo.get("unusedReason")} for photo in photos[item["id"]] if photo.get("state") != "used"]})
    save("landmarks.ndjson", landmarks)

    registry, reads, uses = document(Path(repo) / "game-map/tools/factory/sources/registry.json", {}), defaultdict(list), Counter()
    for path in factory.glob("*/reads.jsonl"):
        for row in lines(path):
            if row.get("run") == run:
                reads[row["file"]].append(row)
                uses[row["file"]] += sum((row.get("adopted") or {}).values())
    groups, sources = registry.get("groups", []), []
    for file in {name for group in groups for name in group.get("sha256", {})} | set(reads):
        if not file.startswith(city + "/"):
            continue
        group = next((one for one in groups if re.search(one["match"], file)), {})
        rows = reads[file]
        sources.append({"id": file, "path": file.removeprefix(city + "/"), "sha256": group.get("sha256", {}).get(file), "rows": max((row["rows"] for row in rows), default=None),
                        "read": max((row["rows"] for row in rows), default=0), "adopted": uses[file]})
    save("sources.ndjson", sources)
    # 21.1의 '참고할 데이터 없음', 반려, 결과에 들어간 자리. 자료 경로는 서울 원천 폴더 기준이다.
    ours = lambda name: [{**row, "source": str(row.get("source")).removeprefix(city + "/"), "key": short(row["key"]) if row.get("key") else None}
                         for path in sorted(factory.glob(f"*/{name}")) for row in lines(path) if row.get("run") in (run, None) and row.get("zone") in (zone, None)]
    save("claims.ndjson", [{"id": f"{row['source']}|{row['key'] or zone}", "scope": "building" if row["key"] else "source", **row} for row in ours("claims.jsonl")])
    save("rejections.ndjson", ours("rejections.jsonl"))
    save("uses.ndjson", [{**row, "source": f"{city}/{row['source']}"} for row in ours("uses.jsonl")])
    if not (out / "claim-checks.ndjson").is_file():
        save("claim-checks.ndjson", [])

    stages, info, makers, state = [], {}, [], factory / "run/state.sqlite"
    if state.is_file():
        with sqlite3.connect(f"file:{state}?mode=ro", uri=True) as db:
            db.row_factory = sqlite3.Row
            info = dict(db.execute("SELECT * FROM runs WHERE run_id = ?", (run,)).fetchone() or {})
            checks = [dict(row) for row in db.execute("SELECT * FROM stage_results WHERE run_id = ? AND zone = ? ORDER BY stage, at", (run, zone))]
            makers = [{"agent": row["call_id"], "session": row["call_id"]} for row in db.execute("SELECT call_id, role FROM agent_calls") if row["role"] != "판정"]
        planned = document(Path(repo) / "game-map/tools/factory/run/checks.json", {})
        for stage in range(1, 8):
            mine = [row for row in checks if row["stage"] == stage]
            wanted = {one["id"] if isinstance(one, dict) else one for one in (planned.get(str(stage)) or []) if one} if isinstance(planned, dict) else set()
            done = mine and all(row["result"] == "통과" for row in mine) and wanted <= {row["check_id"] for row in mine}
            outputs = []
            for row in mine:
                for one in re.findall(r"[^\s,;]+\.[A-Za-z0-9]{2,6}", row["evidence"] or ""):
                    path = next((base / one for base in (Path(repo), factory) if (base / one).is_file()), None)
                    outputs.append({"path": ("repo:" if path and path.is_relative_to(repo) else "cache:factory/") + one, "sha256": digest(path) if path else None})
            stages.append({"stage": str(stage), "status": "done" if done else "pending" if any(row["result"] == "대기" for row in mine) else "failed" if mine else "안 함",
                           "finishedAt": mine[-1]["at"] if mine else None, "outputs": outputs})
    save("stages.ndjson", stages)

    told = document(factory / f"run/{run}.json", {})
    (out / "run.json").write_text(json.dumps({"id": f"{run}-{zone}", "region": zone, "status": "done" if info.get("ended") else "running", "startedAt": info.get("started"), "finishedAt": info.get("ended"),
                                              "makers": makers, **{name: told.get(name) for name in ("command", "humanSteps", "deployBlocked", "configFormat", "editorFormat", "limits", "controls", "readFinishedAt", "makeStartedAt", "complete")}}, ensure_ascii=False))
    save("captures.ndjson", [{**row, "building": short(row["key"]) if isinstance(row.get("key"), str) else None, "region": row.get("zone"), "image": picture(factory / row["file"])} for row in lines(factory / "run/captures.jsonl") if row.get("zone") == zone])
    by_id, reviews = {item["id"]: item for item in listed}, []
    judged = defaultdict(dict)
    for row in lines(factory / "agents/judgements.jsonl"):
        if row.get("zone") == zone:
            judged[row.get("landmark") or row.get("key")][row["against"]] = row
    for name, row in judged.items():
        photo, rival = row.get("photo") or {}, row.get("gwangju") or {}
        if not photo:
            continue
        key = short((by_id.get(name, {}).get("keys") or [name])[0])
        reviews.append({"target": key, "judge": {"agent": photo.get("judge"), "session": photo.get("judge")}, "at": photo.get("at"),
                        **{part: picture(factory / f"agents/{photo[field]}") if photo.get(field) else {} for part, field in (("photo", "photoFile"), ("ours", "oursFile"), ("sheet", "image"))},
                        "scores": {PARTS.get(one["item"], one["item"]): {"pass": one["ok"], "observed": f"사진 {one.get('photo', '')} / 화면 {one.get('ours', '')}"} for one in photo.get("items") or []},
                        "gwangju": {"image": picture(factory / f"agents/{rival['rivalFile']}") if rival.get("rivalFile") else {}, "kind": rival.get("kind"),
                                    "scores": {one["item"]: {"value": one.get("against") or ("same" if one.get("ok") else "worse"), "observed": f"광주 {one.get('photo', '')} / 화면 {one.get('ours', '')}"} for one in rival.get("items") or []}}})
    save("reviews.ndjson", reviews)
    save("server.ndjson", lines(factory / f"store/{zone}.jsonl"))
    for name, path in (("subjects.json", factory / f"run/{zone}/subjects.json"), ("performance.json", factory / f"run/{zone}/performance.json")):
        if path.is_file():
            (out / name).write_bytes(path.read_bytes())
    return out
