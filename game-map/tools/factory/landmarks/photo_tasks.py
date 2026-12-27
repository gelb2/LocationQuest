# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""일반 건물의 빈 항목(층수·높이·지붕·외벽)을 사진에서 읽기 위한 사진 후보를 찾는다(설계 21.2의 ⑨ 공개·항공 사진).

입력: facts가 내는 작업 목록 JSON [{"key": "gis_buildings/<14자리>", "lat": .., "lon": .., "missing": ["floors", "height", "roof", "wall"], "bearing": 방위 또는 null}]
방법: 위키미디어 공용 좌표 검색(반경 radius m)으로 작업 점마다 사진을 찾고, 같은 사진이 여러 작업의 반경 안에 있으면 한 장에 묶는다
      (한 장에 여러 건물이 보이면 한꺼번에 읽는다). 사진은 photos/tasks/<이름>/에만 두고, 촬영 위치에서 각 건물로 향하는 방위와 거리를 적는다.
      ⑩ 거리 사진(토큰이 필요한 서비스)은 자동으로 조회하지 않고 작업마다 blocked로 적는다.
출력: seoul/factory/landmarks/photo-tasks/<이름>.json  {"photos": [{file, pageUrl, camera, license, tasks: [{key, bearingFromCamera, distM, missing}]}], "none": [작업 키], "blocked": [...]}
사용: photo_tasks.py <작업 목록.json | facts:<구역>> <이름> [--radius 120] [--limit N]"""
import argparse
import json
import re
import sys

from common import OUT, meters
from faces import bearing
from refs import download
from web import now, trace_take
from wikimedia import GOOD_MIME, SKIP_TITLE, file_infos, geosearch


def grid_photos(tasks, step_m=700, radius=500):
    """작업 점들의 상자를 step_m 격자로 훑어 공용 좌표 검색을 하고 사진 제목별로 모은다(작업마다 부르지 않는다)."""
    import math
    lons, lats = [t["lon"] for t in tasks], [t["lat"] for t in tasks]
    dlat, dlon = step_m / 111320.0, step_m / (111320.0 * math.cos(math.radians(sum(lats) / len(lats))))
    found, errs, calls = {}, [], 0
    lat = min(lats)
    while lat <= max(lats) + dlat:
        lon = min(lons)
        while lon <= max(lons) + dlon:
            trace_take()
            geo, url, st = geosearch([lon, lat], radius, limit=500)
            urls, err = trace_take()
            calls += 1
            if err:
                errs.append({"at": [round(lon, 5), round(lat, 5)], "error": err, "urls": urls})
            for g in geo:
                found[g["title"]] = (g["lon"], g["lat"])
            lon += dlon
        lat += dlat
    return found, errs, calls


def run(tasks, name, radius=120, cap=300):
    found, errs, calls = grid_photos(tasks)
    infos = file_infos([t for t in found if not SKIP_TITLE.search(t)])
    cand = []
    for title, info in infos.items():
        if info["mime"] not in GOOD_MIME or info["w"] < 800 or not info["camera"]:
            continue
        hits = [(t, meters(info["camera"], [t["lon"], t["lat"]])) for t in tasks]
        hits = [(t, d) for t, d in hits if d <= radius]
        if hits:
            cand.append((len(hits), title, info, hits))
    cand.sort(key=lambda c: -c[0])
    photos = []
    for n, title, info, hits in cand[:cap]:
        file, sha = download(f"tasks/{name}", info["thumb"])
        photos.append({"file": file, "sha256": sha if file else None, "pageUrl": info["pageUrl"], "title": title, "camera": info["camera"], "license": info["license"], "author": info["author"],
                       "takenOn": (info["date"] or "")[:7].replace(":", "-") or None, "foundOn": now()[:10], "error": None if file else sha,
                       "tasks": [{"key": t["key"], "bearingFromCamera": round(bearing(info["camera"], [t["lon"], t["lat"]])), "distM": round(d), "missing": t.get("missing"), "lookBearing": t.get("bearing")} for t, d in hits]})
    covered = {x["key"] for p in photos for x in p["tasks"]}
    res = {"v": 1, "name": name, "at": now(), "radiusM": radius, "gridCalls": calls, "geotaggedPhotosInArea": len(found), "photos": photos, "none": [t["key"] for t in tasks if t["key"] not in covered],
           "blocked": errs, "step10": {"result": "blocked", "tasks": len(tasks), "note": "거리 사진 서비스는 토큰이 필요해 프로그램이 조회하지 않는다(찾기 에이전트 단계)"}}
    d = OUT / "photo-tasks"
    d.mkdir(exist_ok=True)
    (d / f"{name}.json").write_text(json.dumps(res, ensure_ascii=False, separators=(",", ":")))
    out = {"tasks": len(tasks), "gridCalls": calls, "geotaggedPhotosInArea": len(found), "photos": len(photos), "multiBuildingPhotos": sum(1 for p in photos if len(p["tasks"]) > 1),
           "tasksCovered": len(covered), "none": len(res["none"]), "blocked": len(errs)}
    print(json.dumps(out, ensure_ascii=False))
    return out


def from_facts(zone, limit=None):
    """facts 대조표(F/facts/<조각>.json.gz)의 find 칸에서 작업 목록을 만든다. 순서: (1) 층수·높이 둘 다 바닥 면적 추정인 건물(면적 큰 순)
    (2) 11층 이상인데 높이가 층수로 낸 계산값인 건물 (3) 길가 상업 건물의 출입구·1층."""
    import gzip
    from common import FROM5186, SEOUL
    from zones import BOXES
    e0, e1, s0, s1 = BOXES[zone]
    tasks = []
    for e in range(e0, e1 + 1):
        for s in range(s0, s1 + 1):
            p = SEOUL / "factory/facts" / f"{e}_{s}.json.gz"
            if not p.exists():
                continue
            for key, b in json.load(gzip.open(p))["buildings"].items():
                f = b.get("find")
                if not f or not f.get("items"):
                    continue
                c = b["id"].get("center")
                if not c:
                    continue
                lon, lat = FROM5186(*c)
                fl, hg = b.get("floors") or {}, b.get("height") or {}
                prio = None
                if fl.get("from") == "x" and hg.get("from") == "x":
                    prio = 1
                elif (fl.get("use") or 0) >= 11 and hg.get("from") == "F":
                    prio = 2
                elif "entrance" in f["items"] and re.search("판매|상업|근린|업무", str((b.get("use") or {}).get("use") or "")):
                    prio = 3
                if prio:
                    tasks.append({"key": key, "lon": lon, "lat": lat, "missing": f["items"], "bearing": (f.get("look") or {}).get("bearingDeg"), "priority": prio, "areaM2": b["id"].get("areaM2") or 0})
    tasks.sort(key=lambda t: (t["priority"], -t["areaM2"]))
    return tasks[:limit] if limit else tasks


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("tasks", help="작업 목록 JSON 또는 facts:<구역>")
    ap.add_argument("name")
    ap.add_argument("--radius", type=int, default=120)
    ap.add_argument("--limit", type=int)
    a = ap.parse_args()
    if a.tasks.startswith("facts:"):
        tl = from_facts(a.tasks[6:], a.limit)
    else:
        tl = json.loads(open(a.tasks).read())
        tl = tl["tasks"] if isinstance(tl, dict) else tl
        tl = tl[: a.limit] if a.limit else tl
    run(tl, a.name, a.radius)
