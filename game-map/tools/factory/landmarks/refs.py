# 정본: [서울 명소 규칙](../../../../records/SEOUL-LANDMARK-RULES-20261219.md)
"""명소의 빈 면을 설계 10.3의 일곱 단계 순서로 찾는다. 단계마다 검색어와 결과를 searches.jsonl에, 찾은 자료를 references.json에 적는다.

1 사용자 자료   seoul/user/<명소>/ 폴더, 팀 보관 사진(photo-annotations.json: 직접 열어 면을 적은 것), 정본·근접 목록에 적힌 사진 주소(공용 파일은 되받는다)
2 대장·GIS     건물 외곽 크기·높이·층수(면의 치수). 사진이 아니므로 searches에만 'found'로 적고 사진 면은 계속 찾는다
3 공식 자료     국가유산청 목록·사진 API(SearchKindOpenapiDt/SearchImageOpenapi), 서울시 문화공간 대표이미지 주소(robots가 막으므로 주소만),
               OSM·위키데이터·문화공간의 공식 누리집 첫 화면 og:image(robots.txt가 허용할 때만)
4 설계사무소·건축 매체  찾기 에이전트 단계. 검색 결과 쪽 사이트는 긁지 않으므로 검색어만 적고 'blocked'
5 공개 사진     위키데이터(한국어 → 영어 → 옛 이름 → 별칭, 좌표 400m 안) → 공용 분류 → 공용 좌표 검색(150m 이상 건물 크기) → 공용 글 검색
6 거리·항공 사진 찾기 에이전트 단계(토큰이 필요한 서비스). 'blocked'
7 드론·답사 영상 찾기 에이전트 단계. 'blocked'
받은 사진은 photos/<명소>/에만 두고 저장소에 올리지 않는다. 사진을 직접 받는 주소는 robots.txt가 허용한 것만.
사용: refs.py run --zone jongno [--scope core|all] [--ids a,b] [--limit N] [--force]"""
import argparse
import hashlib
import time
import json
import re
import sys
import urllib.robotparser
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlparse

from common import HUB, OUT, PHOTOS, SEOUL, input_hashes, meters
from faces import bearing, face_from_bearing, plan_faces
from common import compact
from ledger import NEEDS, Ledger, LedgerError, counts
from roster import variants
from wikimedia import SKIP_TITLE, GOOD_MIME, category_files, claim, file_infos, geosearch, text_search, wd_entities, wd_find
from web import get, now, trace_take

BLOCKED_HOSTS = {"culture.seoul.go.kr"}
_robots = {}


def robots_ok(url):
    u = urlparse(url)
    if u.netloc in BLOCKED_HOSTS:
        return False
    if u.netloc not in _robots:
        body, st, _ = get(f"{u.scheme}://{u.netloc}/robots.txt", tries=2)
        rp = urllib.robotparser.RobotFileParser()
        if st == 200:
            rp.parse(body.splitlines())
            _robots[u.netloc] = rp
        else:
            _robots[u.netloc] = None if st in (404, 410) else False
    rp = _robots[u.netloc]
    if rp is None:
        return True
    if rp is False:
        return False
    return rp.can_fetch("LocationQuestFactory", url)


def download(landmark, url, hint=""):
    """사진 하나를 photos/<명소>/에 받는다. (파일 상대 경로, sha256) 또는 (None, 사유)."""
    if not robots_ok(url):
        return None, "robots.txt가 막은 주소"
    body, st, final = get(url, binary=True, timeout=60)
    if st != 200 or len(body) < 2000:
        return None, f"받기 실패 {st}"
    sha = hashlib.sha256(body).hexdigest()
    ext = {b"\xff\xd8\xff": ".jpg", b"\x89PNG": ".png", b"RIFF": ".webp"}.get(body[:4], {b"\xff\xd8\xff": ".jpg"}.get(body[:3], ".jpg"))
    d = PHOTOS / landmark
    d.mkdir(parents=True, exist_ok=True)
    path = d / f"{sha[:16]}{ext}"
    path.write_bytes(body)
    return str(path.relative_to(OUT)), sha


def year_of(text):
    m = re.search(r"(1[5-9]\d\d|20\d\d)", text or "")
    return int(m.group(1)) if m else None


def old_look(taken, entry):
    built = year_of(str(entry["facts"].get("approved") or ""))
    t = year_of(taken)
    return bool(built and t and t < built)


def camera_of(bear, away):
    return {"bearing": round(bear), "away": round(away), "middleAway": None, "eye": None, "aim": None, "fov": None, "target": None}


class Ctx:
    def __init__(self):
        self.items = json.loads((OUT / "list.json").read_text())["items"]
        self.roster = {e["key"]: e for e in json.loads((OUT / "roster.json").read_text())["entries"]}
        self.ann = json.loads((Path(__file__).parent / "photo-annotations.json").read_text())["photos"]
        pi = json.loads((OUT / "photos-index.json").read_text())
        self.sha = {p["path"].replace(str(HUB) + "/", ""): p for p in pi["photos"]}
        self.listed = pi["listed"]
        self.ledger = Ledger()
        self.photo_index = defaultdict(list)
        for it in self.items:
            e = self.roster[it["rosterKey"]]
            for v in variants(e["name"]) | {x for a in e["aliases"] for x in variants(a)}:
                self.photo_index[v].append(it)

    def sight(self, e, camera_ll):
        """카메라에서 건물 가운데로 그은 선이 그 건물에 먼저 닿으면 True, 키 큰 옆 건물(6m 이상)에 먼저 닿으면 False, 건물 번호가 없으면 None."""
        target = set(e["ids"]["gis"])
        if not target or not camera_ll:
            return None
        if getattr(self, "_gis", None) is None:
            from gis_link import Gis
            self._gis = Gis()
        hits = self._gis.segment_hits(camera_ll, e["lonlat"])
        mine = [d for d, g, h in hits if g in target]
        if not mine:
            return None
        first = min(mine)
        return not any(d < first - 1 and (h or 0) >= 6 and g not in target for d, g, h in hits)

    def local_photos(self, it):
        """photo-annotations.json 가운데 이 명소의 사진(면을 설계 이름으로 바꿔 돌려준다)."""
        out = []
        for p in self.ann:
            if p["kind"] in ("not_building", "render"):
                continue
            for s in p["subjects"]:
                if s["building"].startswith("("):
                    continue
                hit = [c for v in variants(s["building"]) for c in self.photo_index.get(v, [])]
                if not hit:
                    continue
                zone_hint = "samseong" if "samseong" in p["file"] else ("dongdaemun" if "dongdaemun" in p["file"] else ("jongno" if "jongno-" in p["file"] else None))
                best = sorted({c["id"]: c for c in hit}.values(), key=lambda c: (zone_hint is not None and c["zone"] != zone_hint, c["class"] != "명소", abs(len(c["name"]) - len(s["building"]))))[0]
                if best["id"] == it["id"]:
                    out.append((p, s))
        return out


def step1(ctx, it, e, rnd, covered):
    led, q = ctx.ledger, ["seoul/user/%s/" % it["id"], "photo-annotations.json(직접 열어 면을 적은 사진)", "정본·근접 목록의 사진 주소"]
    n = 0
    ufolder = SEOUL / "user" / it["id"]
    if ufolder.exists():
        for f in sorted(ufolder.iterdir()):
            if f.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp"):
                sha = hashlib.sha256(f.read_bytes()).hexdigest()
                led.add_reference(it["id"], 1, [], rnd, file=str(f.relative_to(SEOUL.parent)), title=f.name, credit="사용자 제공", sha256=sha, query=q[0], state="pending")
                n += 1
    for p, s in ctx.local_photos(it):
        faces = plan_faces(s["faces"])
        if p["kind"] == "interior":
            faces = []
        rel = p["file"]
        sha = ctx.sha.get(rel, {}).get("sha256")
        src = HUB / rel
        dest = PHOTOS / it["id"]
        dest.mkdir(parents=True, exist_ok=True)
        target = dest / (sha[:16] + src.suffix.lower()) if sha else None
        if target and src.exists() and not target.exists():
            target.write_bytes(src.read_bytes())
        led.add_reference(it["id"], 1, faces, rnd, url=p.get("source"), file=str(target.relative_to(OUT)) if target else None, title=f"{src.name}: {s['note']}", credit=p.get("credit"),
                          sha256=sha, query=q[1], old_look=False, state="pending", unused_reason="내부 사진은 외관 면을 채우지 않는다" if p["kind"] == "interior" else None,
                          same_building=s.get("sameBuilding"))
        n += 1
    # 정본·근접 목록에 적힌 공용 사진 주소: 되받고, 근접 목록의 방위와 건물 정면 방위로 면을 정한다
    urls = []
    for r in e.get("canonRefs", []):
        urls.append((r["url"], None, r.get("title")))
    for ph in e.get("closeupPhotos", []) or []:
        if ph.get("source") and "commons.wikimedia.org/wiki/File:" in ph["source"]:
            urls.append((ph["source"], ph, ph.get("file")))
    seen = set()
    for url, ph, title in urls:
        if url in seen:
            continue
        seen.add(url)
        t = "File:" + re.sub(r"^.*File:", "", url).replace("_", " ")
        from urllib.parse import unquote
        t = unquote(t)
        info = file_infos([t]).get(t)
        if not info or info["mime"] not in GOOD_MIME:
            continue
        face = face_from_bearing(e.get("closeupFront"), ph["bearing"]) if ph and ph.get("bearing") is not None else None
        file, sha = download(it["id"], info["thumb"])
        cam = camera_of(ph["bearing"], ph["away"]) if ph and ph.get("bearing") is not None and ph.get("away") is not None else None
        led.add_reference(it["id"], 1, [face] if face else [], rnd, url=info["pageUrl"], file=file, title=info["title"], credit=f"{info['author']} · {info['license']}", taken_on=(info["date"] or "")[:7].replace(":", "-") or None,
                          sha256=sha if file else None, camera=cam, old_look=old_look(info["date"], e), query="정본·근접 목록의 사진 주소",
                          sight_first=ctx.sight(e, info["camera"]) if info["camera"] else None)
        n += 1
    return q, n


def step3(ctx, it, e, rnd, dims):
    led, q, n = ctx.ledger, [], 0
    ids = e["ids"]
    if ids.get("heritageAsno"):
        from heritage import fetch_images
        q.append(f"khs SearchImageOpenapi ccbaKdcd={ids['heritageKdcd']} ccbaAsno={ids['heritageAsno']}")
        imgs, url = fetch_images(ids["heritageKdcd"], ids["heritageAsno"], ids.get("heritageCtcd", "11"))
        for im in imgs[:30]:
            file, sha = download(it["id"], im["imageUrl"].replace("http://", "https://"))
            led.add_reference(it["id"], 3, [], rnd, url=im["imageUrl"], file=file, title=im["ccimDesc"], credit=f"국가유산청 (공공누리 {im['imageNuri']})", taken_on=str(year_of(im["ccimDesc"]) or "") or None,
                              sha256=sha if file else None, query=q[-1], old_look=old_look(im["ccimDesc"], e), unused_reason=None if file else sha)
            n += 1
    off = e.get("official") or {}
    if off.get("image"):
        q.append("서울시 문화공간 대표이미지 주소")
        led.add_reference(it["id"], 3, [], rnd, url=off["image"], file=None, title="서울시 문화공간 대표이미지", credit="서울시 문화공간 정보 OA-15487", query=q[-1],
                          state="pending", unused_reason="culture.seoul.go.kr이 robots.txt로 막아 주소만 적는다")
        n += 1
    site = off.get("homepage") or (e.get("osmTags") or {}).get("website")
    if site and site.startswith("http") and urlparse(site).netloc not in BLOCKED_HOSTS:
        q.append(f"공식 누리집 {site}")
        if robots_ok(site):
            html, st, final = get(site, tries=2, timeout=15)
            m = re.search(r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)', html or "", re.I)
            if m:
                from urllib.parse import urljoin
                img = urljoin(final, m.group(1))
                file, sha = download(it["id"], img)
                led.add_reference(it["id"], 3, [], rnd, url=img, file=file, title=f"공식 누리집 대표 그림 {final}", credit=f"{urlparse(final).netloc}", sha256=sha if file else None,
                                  query=q[-1], unused_reason=None if file else sha)
                n += 1
    return q or ["국가유산청·서울시·시설 공식 자료(해당 번호 없음)"], n


def step5(ctx, it, e, rnd):
    light = it["class"] != "명소"  # 주요 건물은 이름 둘(한국어·영어)과 좌표 검색만, 명소는 별칭·옛 이름·글 검색까지
    led, qs, n = ctx.ledger, [], 0
    tags = e.get("osmTags") or {}
    names = [("ko", e["name"]), ("en", tags.get("name:en")), ("ko", tags.get("old_name")), ("ko", tags.get("alt_name"))] + [("ko" if re.search("[가-힣]", a) else "en", a) for a in e["aliases"][:3]]
    names = [x for x in names if x[1]]
    if light:
        names = names[:2]
    ent, tried = wd_find(names, e["lonlat"])
    qs += [t["query"] for t in tried]
    cat = None
    wd = None
    if ent:
        wd = ent["id"]
        cats = claim(ent["entity"], "P373")
        cat = cats[0] if cats else None
        qs.append(f"위키데이터 {wd}" + (f" 분류 {cat}" if cat else ""))
    gb = e["gisBuildings"][0] if e.get("gisBuildings") else None
    radius = 150
    cands, files = [], {}
    if cat:
        titles, url, st = category_files(cat)
        for t in titles:
            cands.append((t, "category", None))
        qs.append("공용 분류 " + cat)
    geo, gurl, gst = geosearch(e["lonlat"], radius)
    qs.append(f"공용 좌표 {radius}m {e['lonlat'][1]:.5f},{e['lonlat'][0]:.5f}")
    for g in geo:
        cands.append((g["title"], "geosearch", g["dist"]))
    blocked = False
    for text in ([] if light else [e["name"], tags.get("name:en"), f"{e['name']} {tags.get('architect', '')}".strip() if tags.get("architect") else None]):
        if not text:
            continue
        titles, url, st, bl = text_search(text)
        qs.append(f"공용 글 검색 {text}")
        blocked = blocked or bl
        for t in titles:
            cands.append((t, "search:" + text, None))
    uniq = {}
    for t, how, dist in cands:
        if t not in uniq and not SKIP_TITLE.search(t):
            uniq[t] = (how, dist)
    infos = file_infos(list(uniq)[:120])
    toks = [v for v in variants(e["name"]) | variants(tags.get("name:en") or "")] if True else []
    scored = []
    for t, info in infos.items():
        how, dist = uniq[t]
        if info["mime"] not in GOOD_MIME or info["w"] < 600:
            continue
        d = dist if dist is not None else (meters(info["camera"], e["lonlat"]) if info["camera"] else None)
        name_hit = any(v and v in re.sub(r"[\W_]+", "", (t + " " + (info["desc"] or "")).lower()) for v in toks)
        if how.startswith("search") and not name_hit:
            continue
        if how == "geosearch" and not (name_hit or (d is not None and d <= 60)):
            continue
        scored.append((0 if how == "category" else 1, 0 if name_hit else 1, d if d is not None else 9999, t, info, how, d))
    scored.sort(key=lambda x: x[:3])
    for _, _, _, t, info, how, d in scored[:12]:
        cam = face = None
        if info["camera"]:
            b = bearing(e["lonlat"], info["camera"])
            cam = camera_of(b, meters(info["camera"], e["lonlat"]))
            face = face_from_bearing(e.get("closeupFront"), b)
        file, sha = download(it["id"], info["thumb"])
        led.add_reference(it["id"], 5, [face] if face else [], rnd, url=info["pageUrl"], file=file, title=info["title"], credit=f"{info['author']} · {info['license']}",
                          taken_on=(info["date"] or "")[:7].replace(":", "-") or None, sha256=sha if file else None, camera=cam, old_look=old_look(info["date"], e),
                          query=how if not how.startswith("search") else how[7:], unused_reason=None if file else sha,
                          sight_first=ctx.sight(e, info["camera"]) if info["camera"] else None)
        n += 1
    return qs, n, blocked, wd, len(uniq)


def run_one(ctx, it, force=False, phase="all"):
    """phase: official = 1~4단계(사용자·대장·공식·건축 매체), commons = 5~7단계(공개 사진 이하), all = 둘 다.
    공식 단계만 먼저 돌아 둔 바퀴는 commons가 같은 바퀴에서 5단계부터 이어 간다. 단계마다 걸린 시간을 searches 줄(seconds)과 timing.jsonl에 적는다."""
    led = ctx.ledger
    led.reload()
    e = ctx.roster[it["rosterKey"]]
    if not e["lonlat"]:
        return {"id": it["id"], "skipped": "위치 없음"}
    last = led.rounds(it["id"])
    done = {s["step"] for s in led.searches if s["landmark"] == it["id"] and s["round"] == last}
    if not force and last and 7 in done and phase != "official":
        return {"id": it["id"], "skipped": "이미 찾음"}
    if not force and last and 4 in done and phase == "official":
        return {"id": it["id"], "skipped": "공식 단계 끝남"}
    if not force and last and 4 in done and 5 not in done and phase in ("commons", "all"):
        rnd, do_official, do_commons = last, False, True  # 공식 단계가 끝난 바퀴를 이어 간다
    else:
        rnd, do_official, do_commons = last + 1, phase in ("official", "all"), phase in ("commons", "all")
        if phase == "commons" and not do_official:
            do_official = True  # 공식 단계 기록이 없으면 먼저 한다(앞 단계 기록 없이는 5단계를 받지 않는다)
    dims = {}
    if e.get("gisBuildings"):
        g = e["gisBuildings"][0]
        dims = {"heightM": g.get("heightM"), "floors": g.get("floors"), "use": g.get("use"), "structure": g.get("structure"), "approved": g.get("approved")}
    timing = {}

    def covered():
        return {f for r in led.refs if r["landmark"] == it["id"] and counts(r) for f in r["faces"]}

    def pending(step):
        return sum(1 for r in led.refs if r["landmark"] == it["id"] and r["step"] == step and not counts(r))

    def log_step(step, queries, seen, secs, **extra):
        """면마다 한 줄. 그 단계 자료가 면을 채우면 found, 오류가 있으면 blocked, 아니면 none. 본 결과 수·주소·걸린 시간을 함께 적는다."""
        urls, err = trace_take()
        timing[f"step{step}"] = round(secs, 1)
        timing[f"requests{step}"] = len(urls)
        for f in NEEDS:
            ok = any(r["landmark"] == it["id"] and r["step"] == step and f in r["faces"] and counts(r) for r in led.refs)
            led.log(it["id"], f, rnd, step, queries, "found" if ok else ("blocked" if err else "none"), results=seen, urls=urls[:12], error=err, pending=pending(step), seconds=round(secs, 1), **extra)

    t_all = time.time()
    n1 = n3 = n5 = 0
    wd = None
    if do_official:
        trace_take()
        t = time.time()
        q1, n1 = step1(ctx, it, e, rnd, None)
        log_step(1, q1, n1, time.time() - t, referencesAdded=n1)
        trace_take()
        led_dims = dims if any(v is not None for v in dims.values()) else None
        for f in NEEDS:
            led.log(it["id"], f, rnd, 2, ["건축물대장·GIS건물통합정보 " + ", ".join(it["keys"][:3])], "found" if led_dims else "none", results=len(e.get("gisBuildings") or []),
                    urls=["vworld AL_D010_11_20261209"], error=None, seconds=0, **({"dims": led_dims} if led_dims else {}))
        t = time.time()
        q3, n3 = step3(ctx, it, e, rnd, dims)
        log_step(3, q3, n3, time.time() - t, referencesAdded=n3)
        arch = (e.get("osmTags") or {}).get("architect")
        q4 = [f"{e['name']} 설계", f"{e['name']} {arch}" if arch else f"{e['name']} 건축 설계사무소"]
        for f in NEEDS:
            led.log(it["id"], f, rnd, 4, q4, "blocked", results=0, urls=[], error="찾기 에이전트 단계: 설계사무소·건축 매체의 검색 결과는 프로그램이 긁지 않는다", seconds=0)
    if do_commons:
        trace_take()
        t = time.time()
        q5, n5, blocked, wd, seen5 = step5(ctx, it, e, rnd)
        log_step(5, q5, seen5, time.time() - t, referencesAdded=n5, wikidata=wd)
        trace_take()
        for st, qq in ((6, [f"{e['name']} 거리 사진", f"{e['name']} 항공 사진"]), (7, [f"{e['name']} 드론", f"{e['name']} 답사 영상"])):
            for f in NEEDS:
                led.log(it["id"], f, rnd, st, qq, "blocked", results=0, urls=[], error="찾기 에이전트 단계: 토큰이 필요하거나 영상을 열어 장면을 골라야 한다", seconds=0)
    led.save(input_hashes([OUT / "list.json"]))
    timing["total"] = round(time.time() - t_all, 1)
    with open(OUT / "timing.jsonl", "a") as w:
        w.write(compact({"landmark": it["id"], "name": it["name"], "at": now(), "round": rnd, "phase": phase, **timing}) + "\n")
    return {"id": it["id"], "name": it["name"], "round": rnd, "phase": phase, "seconds": timing, "refs": {"1": n1, "3": n3, "5": n5}, "wikidata": wd, "covered": sorted(covered())}


def core(ctx):
    out = []
    for it in ctx.items:
        e = ctx.roster[it["rosterKey"]]
        src = {r["source"] for r in e["reasons"]}
        hd = e.get("heritageDetail") or {}
        if it["class"] == "명소" and (src & {"canon", "places", "legacy", "closeups"} or (e.get("heritageType") in ("국보", "보물", "사적", "명승", "국가등록문화유산", "국가민속문화유산") and hd.get("gcodeName") == "유적건조물")):
            out.append(it)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["run"])
    ap.add_argument("--zone")
    ap.add_argument("--scope", default="core", choices=["core", "all"])
    ap.add_argument("--ids")
    ap.add_argument("--limit", type=int)
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--phase", default="all", choices=["all", "official", "commons"], help="official=1~4단계(국가유산청·서울시·구청 등 공식), commons=5~7단계(공개 사진 저장소)")
    ap.add_argument("--rank", type=int, help="list.json의 길 찾기 순위(1~3) 이하만")
    ap.add_argument("--klass", default="명소", choices=["명소", "주요", "둘 다"])
    ap.add_argument("--retry-blocked", action="store_true", help="마지막 바퀴의 5단계가 blocked(오류)였던 명소만 다시 한 바퀴 찾는다")
    a = ap.parse_args()
    ctx = Ctx()
    pool = core(ctx) if a.scope == "core" else [i for i in ctx.items if a.klass == "둘 다" or i["class"] == a.klass]
    def heritage_first(i):
        e = ctx.roster[i["rosterKey"]]
        return 0 if e["ids"].get("heritage") else 1
    pool = sorted(pool, key=lambda i: (i.get("rank", 3), i["class"] != "명소", heritage_first(i)))  # 명소 → 국가유산 → 나머지, 시설(순위 4)은 맨 뒤
    if a.rank:
        pool = [i for i in pool if i.get("rank", 3) <= a.rank]
    if a.ids:
        want = set(a.ids.split(","))
        pool = [i for i in ctx.items if i["id"] in want or i["name"] in want]
    elif a.zone:
        pool = [i for i in pool if i["zone"] == a.zone]
    if a.retry_blocked:
        last = {}
        for sl in ctx.ledger.searches:
            if sl["step"] == 5:
                last[sl["landmark"]] = sl
        blocked = {k for k, v in last.items() if v["result"] == "blocked" and v.get("error")}
        pool = [i for i in pool if i["id"] in blocked]
        a.force = True
    if a.limit:
        pool = pool[: a.limit]
    results = []
    for n, it in enumerate(pool, 1):
        try:
            r = run_one(ctx, it, a.force, a.phase)
        except LedgerError as ex:
            r = {"id": it["id"], "error": str(ex)}
        results.append(r)
        print(n, len(pool), json.dumps(r, ensure_ascii=False), flush=True)
    print(json.dumps({"done": len(results), "errors": sum(1 for r in results if r.get("error")), "skipped": sum(1 for r in results if r.get("skipped"))}, ensure_ascii=False))


if __name__ == "__main__":
    sys.exit(main())
