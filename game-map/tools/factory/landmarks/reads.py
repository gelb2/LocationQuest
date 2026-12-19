# 정본: [서울 명소 규칙](../../../../records/SEOUL-LANDMARK-RULES-20261219.md)
"""등록부의 landmarks 묶음 가운데 extra_sources가 열지 않는 파일(근거표, 장소 후보 지도 점, 사진, 정본, 지도 목록, 근접 목록, 멈춘 작업, 문화공간)을
열어 읽기 기록을 남긴다. 구역 안 행과 채택 수는 명단에서 센다.

채택: 근거표 행은 모두 명단 후보가 된다. 장소 후보 지도 점은 공원·랜드마크 종류만 후보가 된다. 지도 목록·근접 목록·문화공간·정본 표는 roster.py의 읽기 함수가 후보로 바꾼 수다.
사진은 photo-annotations.json이 건물에 이은 사진이 채택이고, 게임 화면 캡처는 건물 사진이 아니므로 구역 안 0이다.
사용: roster.py가 부른다(reads.track_generic(tracker, entries))."""
import os
import csv
import io
import json
import re
import tarfile
from collections import Counter
from pathlib import Path

from common import HUB, OUT, SEOUL
from zones import zone_of

IMG = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic"}
VID = {".mp4", ".mov", ".webm"}


def lines(p):
    try:
        return len(Path(p).read_text(errors="replace").splitlines())
    except Exception:
        return 0


def rows_of(path):
    """(행 수, 좌표 목록 또는 None). 파일 종류에 따라 센다."""
    p = Path(path)
    s = p.suffix.lower()
    if s in IMG or s in VID:
        return 1
    if s == ".json":
        d = json.loads(p.read_text())
        if isinstance(d, dict):
            for k in ("landmarks", "places", "features", "items", "photos", "list"):
                if isinstance(d.get(k), list):
                    return len(d[k])
            return 1
        return len(d)
    if s == ".geojson":
        return len(json.loads(p.read_text())["features"])
    if s == ".csv":
        return max(0, lines(p) - 1)
    if s in (".tgz", ".tar", ".gz"):
        try:
            with tarfile.open(p) as t:
                return len(t.getmembers())
        except Exception:
            return 1
    return lines(p)


def track_generic(tr, entries, legacy, closeups, culture, places_geojson_used):
    """entries: roster 항목(dict 목록). legacy·closeups·culture: roster 읽기 함수가 낸 후보 수(ref 이름 → 수). places_geojson_used: 파일 이름 → 채택한 지도 점 수."""
    reg_inv = Path(os.path.expanduser("~/Git/ProjectGameDev-Hub/LocationQuest/game-map/tools/factory/sources/inventory.json"))
    inv = json.loads(reg_inv.read_text())["files"]
    ann = json.loads((Path(__file__).parent / "photo-annotations.json").read_text())["photos"]
    ann_files = {a["file"].split("/")[-1]: a for a in ann if any(s["faces"] for s in a["subjects"])}
    by_ref = Counter()
    for e in entries:
        for r in e["reasons"]:
            if r.get("ref"):
                by_ref[r["ref"]] += 1
    canon = json.loads((OUT / "canon.json").read_text())
    canon_rows = Counter(r["doc"] for r in canon["rows"])
    groups = {"landmark-evidence", "place-candidates", "photos", "team-photos", "team-captures", "stopped-work", "landmark-canon", "map-lists", "closeups"}
    summary = {}
    for key, v in inv.items():
        g = v["group"]
        if g not in groups and not key.endswith("OA-15487/서울시 문화공간 정보.csv"):
            continue
        if g == "place-candidates" and not key.endswith("-places.geojson"):
            continue  # manifest·single-source는 extra_sources가 읽는다
        root, rel = key.split(":", 1)
        path = (HUB / {"cache": "game-map/.terrain-cache", "team": ".git/team", "local": ".local-data", "repo": "."}[root] / rel)
        if not path.exists():
            continue
        name = path.name
        n = rows_of(path)
        inz = adopt = 0
        field = "name"
        if g == "landmark-evidence":
            inz = adopt = n
        elif g == "place-candidates":
            inz, adopt = n, places_geojson_used.get(name, 0)
        elif g == "map-lists":
            inz, adopt = n, legacy.get(name, 0)
            field = "name"
        elif g == "closeups":
            inz, adopt = (0, 0) if name == "forest.json" else (n, closeups.get(name, 0))
        elif g == "landmark-canon":
            inz, adopt, field = n, canon_rows.get(name, 0), "name"
        elif g in ("photos", "team-photos"):
            inz = 1 if name in ann_files else 0
            adopt = inz
            field = "photo"
        elif g == "team-captures":
            inz = adopt = 0
        elif g == "stopped-work":
            inz = adopt = 0
        elif name == "서울시 문화공간 정보.csv":
            inz, adopt, field = culture["inZone"], culture["adopted"], "문화시설명"
            n = culture["rows"]
        with tr.read(key, "명소") as r:
            r.row(n)
            r.in_zone(inz)
            if adopt:
                r.adopt(field, adopt)
        s = summary.setdefault(g, Counter())
        s["files"] += 1
        s["rows"] += n
        s["inZone"] += inz
        s["adopted"] += adopt
    return {k: dict(v) for k, v in summary.items()}
