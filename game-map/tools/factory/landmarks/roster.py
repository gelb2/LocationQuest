# 정본: [서울 명소 규칙](../../../../records/SEOUL-LANDMARK-RULES-20261219.md)
"""서울 명소와 주요 건물 명단을 명령으로 만든다. 사람이 고르지 않는다.

원천(모두 읽기만):
  places     seoul/places/*-landmarks.json   40구역 랜드마크 238곳(서울관광 방문지·장소 후보·높은 건물·교량, OSM·GIS·대장 근거 포함)
  db         db/places/seoul/*.json          게임에 등록된 장소(문화공간·공원·성곽)
  legacy     game-map/geodata/cities/seoul/landmarks.json 과 landmarks/<구역>.json  지도가 이미 모형으로 세우는 명소
  canon      design/ 정본 6편(canon_scan.py)  이름·OSM·GIS 번호·근거 사진
  heritage   국가유산청 열린 API(heritage.py)  서울 국가유산(좌표가 있는 유형 문화유산)
  culture    서울시 문화공간 OA-15487        박물관·미술관·공연장·도서관·문화원
  tall       GIS건물통합정보                 구역별 높이 상위 12동(이름 없어도)
  osm        OSM 이름 있는 건물·명소 도형     (osm_scan.py)
병합: OSM 번호·GIS 번호가 같거나, 정규화한 이름이 같고 250m 안이거나(한쪽이 다른 쪽을 품으면 120m 안) 같은 대상으로 본다.
등급: 1 = 정본·랜드마크·등록 장소·국가 지정 유산, 2 = 높이 상위·문화공간·OSM 명소 태그·시도 지정 유산, 3 = OSM 이름 있는 그 밖의 건물.
산출: seoul/factory/landmarks/roster.json(등급 1·2 전체)과 roster-tier3.jsonl(등급 3). 항목마다 왜 들었는지(reasons)를 남긴다.
사용: roster.py"""
import csv
import hashlib
import io
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path
from difflib import SequenceMatcher

from common import HUB, OUT, SEOUL, meters, norm, write_json
from gis_link import Gis
from zones import ORDER, TITLES, zone_of

GRID = 0.003  # 약 300m
SIGHT_TOUR = {"attraction", "museum", "gallery", "artwork", "zoo", "theme_park", "viewpoint"}
NATIONAL = {"국보", "보물", "사적", "명승", "천연기념물", "국가민속문화유산", "국가등록문화유산", "사적 및 명승"}
SKIP_HERITAGE = {"국가무형유산", "시도무형유산"}
FIXTURE_KINDS = {"공원", "홍대시설", "삼성거리시설", "도로"}  # 지도 지물이 달린 점이라 건물 명단에서 뺀다(공원 이름은 따로 센다)


def variants(name):
    """이름 비교용 변형: 전체, 괄호 뺀 것, 괄호 안, '서울 ' 머리말 뺀 것."""
    name = re.sub(r"^서울\s+", "", name or "")
    out = {norm(name), norm(re.sub(r"\([^)]*\)", "", name))}
    if name.endswith(")"):  # 'DDP(동대문디자인플라자)'처럼 괄호가 끝에 올 때만 안쪽 이름도 같은 이름이다('몽촌토성(평화의문)역'은 평화의 문이 아니다)
        for inner in re.findall(r"\(([^)]*)\)", name):
            out.add(norm(inner))
    return {v for v in out if len(v) >= 2}


def kind_of(name, hint=None):
    for k in ("교량", "공원", "문", "탑", "조형물", "유적", "시설"):
        if hint == k:
            return k
    if re.search(r"(대교|[^학]교)$", name or "") and not re.search(r"(학교|대학교|교회|천주교|성공회교|사범대학교)$", name or ""):
        return "교량"
    if re.search(r"(공원|숲|광장)$", name or ""):
        return "공원"
    if re.search(r"(문|관문)$", name or ""):
        return "문"
    if re.search(r"(타워|탑)$", name or ""):
        return "탑"
    if re.search(r"(상|동상|조형물|비)$", name or ""):
        return "조형물"
    return "건물"


class Cand:
    def __init__(self, name, lonlat, src, why, tier, **kw):
        self.names = [name] if name else []
        self.lonlat = lonlat
        self.zone_hint = kw.pop("zone", None)
        self.osm, self.gis = set(kw.pop("osm", [])), set(kw.pop("gis", []))
        self.ids = kw.pop("ids", {})
        self.kind = kw.pop("kind", None)
        self.tier = tier
        self.reasons = [{"source": src, "why": why, **({"ref": kw.pop("ref")} if "ref" in kw else {})}]
        self.facts = kw.pop("facts", {})
        self.aliases = set(kw.pop("aliases", []))
        self.refs = kw.pop("refs", [])
        self.extra = kw

    def absorb(self, o):
        self.names += [n for n in o.names if n not in self.names]
        self.aliases |= o.aliases
        self.osm |= o.osm
        self.gis |= o.gis
        for k, v in o.ids.items():
            self.ids.setdefault(k, v)
        self.tier = min(self.tier, o.tier)
        self.reasons += o.reasons
        self.refs += o.refs
        for k, v in o.facts.items():
            self.facts.setdefault(k, v)
        for k, v in o.extra.items():
            self.extra.setdefault(k, v)
        self.kind = self.kind or o.kind
        self.lonlat = self.lonlat or o.lonlat
        self.zone_hint = self.zone_hint or o.zone_hint

    def vset(self):
        s = set()
        for n in self.names + sorted(self.aliases):
            s |= variants(n)
        return s


def load_places():
    out = []
    for f in sorted((SEOUL / "places").glob("*-landmarks.json")):
        d = json.loads(f.read_text())
        for l in d["landmarks"]:
            osm = [] if l["osm"] in ("원천 없음", None) or "점(외곽 없음)" in str(l.get("outline")) and False else [l["osm"]]
            gis = [g["id"] for g in l["gis"]] if isinstance(l["gis"], list) else []
            facts = {}
            if isinstance(l["gis"], list) and l["gis"]:
                g = l["gis"][0]
                facts = {k: g[k] for k in ("heightM", "floors", "use", "approved") if g.get(k) not in (None, "")}
            reg = l["register"] if isinstance(l["register"], list) else []
            tags = l.get("osm_tags") or {}
            out.append(Cand(l["name"], l.get("lonlat"), "places", l["memo"], 1, zone=d["zone"], osm=osm if osm and osm[0] != "원천 없음" else [], gis=gis,
                            kind=kind_of(l["name"], {"bridge": "교량", "park": "공원", "site": "유적", "gate": "문"}.get(l["kind"])),
                            facts=facts, aliases=[l["osm_name"]] if l.get("osm_name") and l["osm_name"] != l["name"] else [],
                            ref=f"places/{f.name}", register=reg[:1], registerShape=l.get("register_shape"), outline=l.get("outline"), osmTags=tags))
    return out


def load_db():
    out = []
    for f in sorted((HUB / "db/places/seoul").glob("*.json")):
        d = json.loads(f.read_text())
        for p in d["places"]:
            if p["kind"] == "버스정류장":
                continue
            ids = {"db": p["record"]}
            if p["record"].startswith("OA-15487/"):
                ids["oa15487"] = p["record"].split("/")[1]
            out.append(Cand(p["name"], [p["longitude"], p["latitude"]], "db", f"게임 등록 장소({p['kind']}, {p['record']})", 1, ids=ids,
                            kind=kind_of(p["name"], "공원" if p["kind"] == "공원" else None), ref=f"db/places/seoul/{f.name}", dbKind=p["kind"]))
    return out


def load_legacy():
    out, seen = [], set()
    rows = json.loads((HUB / "game-map/geodata/cities/seoul/landmarks.json").read_text())
    for r in rows:
        lat, lon, kind, name = r[0], r[1], r[2], r[3]
        if kind in FIXTURE_KINDS and kind != "공원":
            continue
        if kind == "공원":  # 같은 이름·같은 자리(30m 칸)만 한 번. 공원 안 쉼터·정자는 자리가 다르면 시설 항목으로 남긴다
            sub = r[4] if len(r) > 4 and r[4] else ""
            nm = f"{name} {sub}".strip() if name in ("쉼터",) and sub else name
            cell = (nm, round(lat * 3300), round(lon * 4100))
            if cell in seen:
                continue
            seen.add(cell)
            out.append(Cand(nm, [lon, lat], "legacy", "지도가 지물을 세우는 공원" + (f"({sub})" if sub else ""), 2, kind="공원", ref="game-map/geodata/cities/seoul/landmarks.json"))
            continue
        hint = {"성문": "문", "누문": "문", "시장문": "문", "홍대정문": "문", "타워": "탑", "동상": "조형물", "비석": "조형물", "조형물": "조형물", "묘소": "유적", "봉수대": "유적", "팔각정": "유적"}.get(kind)
        out.append(Cand(name, [lon, lat], "legacy", f"지도 모형 대상({kind}{', ' + r[4] if len(r) > 4 and r[4] else ''})", 1, kind=kind_of(name, hint),
                        ref="game-map/geodata/cities/seoul/landmarks.json", legacyKind=kind))
    for f in sorted((HUB / "game-map/geodata/cities/seoul/landmarks").glob("*.json")):
        for r in json.loads(f.read_text()):
            out.append(Cand(r[3], [r[1], r[0]], "legacy", f"구역 모형 대상({f.stem}, {r[2]})", 1, kind=kind_of(r[3]), ref=f"game-map/geodata/cities/seoul/landmarks/{f.name}"))
    return out


def load_canon():
    d = json.loads((OUT / "canon.json").read_text())
    out = []
    for r in d["rows"]:
        out.append(Cand(r["name"], None, "canon", f"정본 {r['doc']} · {r['section']}", 1, osm=r["osm"], gis=r["gis"], kind=kind_of(r["name"]),
                        refs=[{"kind": "canon-commons", "title": c["title"], "url": c["url"], "doc": r["doc"]} for c in r["commons"]], ref=f"design/{r['doc']}"))
    return out


def heritage_kind(name, t, dd):
    """국가유산청 분류(세부 분류 mcodeName·scodeName)로 종류를 정한다: 탑·석등·비는 조형물, 묘·능·터·성곽은 유적, 나머지는 이름으로."""
    m = " ".join((dd or {}).get(k) or "" for k in ("mcodeName", "scodeName"))
    if re.search(r"탑|석등|비석|비$|부도|당간|석상|석조", m + " " + name):
        return "조형물"
    if re.search(r"묘|능|원$|터|성곽|보루|봉수|태실|유적", m + " " + name) or "사적" in t:
        return "유적"
    return kind_of(name)


def load_heritage():
    d = json.loads((OUT / "khs-seoul-list.json").read_text())
    out, skipped = [], Counter()
    det = {}
    if (OUT / "khs-detail.jsonl").exists():
        for l in (OUT / "khs-detail.jsonl").open():
            r = json.loads(l)
            det[r["cpno"]] = r["detail"] or {}
    for it in d["items"]:
        t = it["ccmaName"]
        dd = det.get(it["ccbaCpno"])
        if dd and dd.get("gcodeName") not in ("유적건조물", "자연유산", "복합유산", ""):
            skipped["건물 아님(유물·기록유산)"] += 1
            continue
        if t in SKIP_HERITAGE:
            skipped["무형"] += 1
            continue
        try:
            lon, lat = float(it["longitude"]), float(it["latitude"])
        except ValueError:
            skipped["좌표 없음"] += 1
            continue
        if lon <= 0 or lat <= 0:
            skipped["좌표 없음"] += 1
            continue
        name = re.sub(r"^서울\s+", "", it["ccbaMnm1"])
        out.append(Cand(name, [lon, lat], "heritage", f"국가유산청 {t}", 1 if t in NATIONAL else 2, ids={"heritage": it["ccbaCpno"], "heritageKdcd": it["ccbaKdcd"], "heritageAsno": it["ccbaAsno"]},
                        kind=heritage_kind(name, t, dd), aliases=[it["ccbaMnm2"]] if it["ccbaMnm2"] else [], heritageType=t, district=it["ccsiName"], heritageDetail=({k: dd.get(k) for k in ("gcodeName", "bcodeName", "mcodeName", "scodeName", "ccbaLcad", "ccceName", "ccbaAsdt", "imageUrl")} if dd else None),
                        ref=f"https://www.khs.go.kr/cha/SearchKindOpenapiDt.do?ccbaCpno={it['ccbaCpno']}"))
    return out, skipped


def load_closeups():
    out = []
    for f in sorted((HUB / "game-map/geodata/closeups").glob("*.json")):
        if f.stem == "forest":
            continue
        for c in json.loads(f.read_text()):
            out.append(Cand(c["name"], [c["lon"], c["lat"]], "closeups", f"근접 대조 목록 {f.name}({c['id']})", 1, kind=kind_of(c["name"]),
                            ref=f"game-map/geodata/closeups/{f.name}", closeupId=c["id"], closeupFront=c.get("front"),
                            closeupPhotos=[{k: ph.get(k) for k in ("file", "credit", "source", "bearing", "away", "eye", "aim", "fov", "middleAway")} for ph in c.get("photos", [])]))
    return out


def load_official_links():
    """official-links.json: 위치·번호가 없는 근거표 항목을 공식 자료(안내문의 이름·치수)로 OSM·GIS 대상에 잇는다. 공식 안내 주소·가져온 날·문장을 남긴다."""
    out = []
    for o in json.loads((Path(__file__).parent / "official-links.json").read_text()):
        out.append(Cand(o["name"], None, "official", o["why"], 1, osm=o.get("osm", []), gis=o.get("gis", []), aliases=o.get("aliases", []), kind=o.get("kind"),
                        facts=o.get("facts", {}), ref=o["source"]["url"], officialSource=o["source"]))
    return out


def load_requested():
    """requested.json: 다른 담당이 사진·문서에서 찾아 요청한 건물. 열린 자료에 위치가 없으면 위치 없이 등급 2로 넣고 이유와 요청한 쪽을 남긴다."""
    out = []
    for o in json.loads((Path(__file__).parent / "requested.json").read_text()):
        out.append(Cand(o["name"], None, "requested", f"요청: {o['requestedBy']} · {o['why']}", 2, zone=o["zone"], aliases=o.get("aliases", []), kind=o.get("kind") and kind_of(o["name"]),
                        ref="requested.json"))
    return out


def load_culture():
    b = (SEOUL / "seoul-open/OA-15487/서울시 문화공간 정보.csv").read_bytes()
    out = []
    for r in csv.DictReader(io.StringIO(b.decode("cp949"))):
        try:
            lat, lon = float(r["위도"]), float(r["경도"])
        except ValueError:
            continue
        out.append(Cand(r["문화시설명"], [lon, lat], "culture", f"서울시 문화공간 OA-15487 {r['번호']} ({r['주제분류']})", 2, ids={"oa15487": r["번호"]}, kind=kind_of(r["문화시설명"]),
                        official={"homepage": r["홈페이지"] or None, "image": r["대표이미지"] or None, "address": r["주소"], "opened": r["개관일자"] or None}, ref="OA-15487", cultureKind=r["주제분류"]))
    return out


def load_tall(gis_rows):
    by_zone = defaultdict(list)
    for r in gis_rows:
        z = zone_of(r["lonlat"])
        if z and r.get("heightM"):
            by_zone[z].append(r)
    out = []
    for z, rows in by_zone.items():
        top = sorted(rows, key=lambda r: -r["heightM"])
        for r in [r for i, r in enumerate(top) if i < 12 or r["heightM"] >= 100]:
            name = r["name"] or f"무명 고층({r['dong'].split()[-1]} {r['lot'] or r['gis']})"
            out.append(Cand(name, r["lonlat"], "tall", f"{TITLES[z]} 높이 상위 {r['heightM']}m" + (" (100m 이상)" if r["heightM"] >= 100 else ""), 2, gis=[r["gis"]], zone=z, kind="건물",
                            facts={k: r[k] for k in ("heightM", "floors", "use", "approved") if r.get(k) not in (None, "")}, ref="vworld AL_D010", unnamed=not r["name"]))
    return out


def load_gis_rows():
    return [json.loads(l) for l in open(OUT / "gis-candidates.jsonl")]


GENERIC_NAME = re.compile(r"^([A-Za-z]|\d{1,4}|[A-Za-z]\d?)동?$|^\d+동\b")


def osm_cand(r):
    t = r["tags"]
    sight = t.get("tourism") in SIGHT_TOUR or t.get("historic") or t.get("amenity") in {"theatre", "arts_centre", "courthouse", "planetarium"} \
        or t.get("man_made") == "tower"
    big = False
    try:
        big = float(re.sub(r"[^\d.]", "", t.get("height", "") or "0") or 0) >= 100
    except ValueError:
        pass
    area = r.get("areaM2") or 0
    try:
        h = float(re.sub(r"[^\d.]", "", t.get("height", "") or "0") or 0)
        lv = int(re.sub(r"\D", "", t.get("building:levels", "") or "0") or 0)
    except ValueError:
        h = lv = 0
    residential = t.get("building") in {"apartments", "residential", "house", "dormitory", "detached", "terrace", "semidetached_house"} or bool(GENERIC_NAME.match(r["name"]))
    major = (not residential) and (t.get("building") in {"university", "hospital", "train_station", "civic", "government", "stadium", "hotel", "retail", "department_store", "mall", "cathedral", "temple", "museum", "public", "transportation"}
                                   or area >= 4000 or h >= 60 or (t.get("building") == "commercial" and (h >= 40 or area >= 3000)))
    tier = 2 if (sight or t.get("wikidata") or t.get("wikipedia") or big or major) else 3
    alias = [t[k] for k in ("name:en", "name:ja", "old_name", "alt_name", "official_name", "official_name:en") if t.get(k)]
    facts = {}
    for k, dst in (("height", "heightM"), ("building:levels", "floors"), ("start_date", "approved")):
        if t.get(k):
            facts[dst] = t[k]
    hint = "교량" if False else ({"tower": "탑"}.get(t.get("man_made")) or ("조형물" if t.get("tourism") == "artwork" else ("유적" if t.get("historic") else None)))
    name = r["name"]
    if t.get("railway") == "station" and not name.endswith("역") and re.search("[가-힣]", name):
        name += "역"
    return Cand(name, r["lonlat"], "osm", "OSM 이름 있는 " + ("명소 도형" if sight else "건물"), tier, osm=[r["osm"]], aliases=alias, facts=facts, kind=kind_of(r["name"], hint),
                ids={k: t[k] for k in ("wikidata", "wikipedia") if t.get(k)}, osmTags=t, ref=r["osm"], areaM2=r.get("areaM2"))


class Grid:
    def __init__(self):
        self.cells = defaultdict(list)

    def key(self, ll):
        return int(ll[0] / GRID), int(ll[1] / GRID)

    def add(self, c):
        if c.lonlat:
            self.cells[self.key(c.lonlat)].append(c)

    def near(self, ll, rings=1):
        kx, ky = self.key(ll)
        for dx in range(-rings, rings + 1):
            for dy in range(-rings, rings + 1):
                yield from self.cells.get((kx + dx, ky + dy), [])


def same(a, b):
    va, vb = a.vset(), b.vset()
    if not va or not vb:
        return False
    d = meters(a.lonlat, b.lonlat) if a.lonlat and b.lonlat else None
    if va & vb:
        station = any(n.endswith("역") for n in a.names + b.names)
        return d is None or d <= (600 if station else 250)
    if d is not None and d <= 120:
        for x in va:
            for y in vb:
                short, long_ = sorted((x, y), key=len)
                if len(short) >= 3 and short in long_ and len(short) >= 0.5 * len(long_):
                    return True
    return False


def compatible(a, b):
    """같은 건물 번호를 나눠도 이름이 겹치거나 한쪽이 다른 쪽을 품을 때만 같은 장소로 본다. 한쪽에 이름이 없으면 합친다."""
    va, vb = a.vset(), b.vset()
    if not va or not vb or va & vb:
        return True
    for x in va:
        for y in vb:
            short, long_ = sorted((x, y), key=len)
            if len(short) >= 3 and short in long_ and len(short) >= 0.5 * len(long_):
                return True
    return False


def merge(cands):
    """OSM·GIS 번호가 같거나 이름·거리가 같은 후보를 하나로 합친다(처음 나온 것이 대표)."""
    kept, by_osm, by_gis, grid = [], {}, {}, Grid()
    for c in cands:
        hit = None
        for o in c.osm:
            hit = hit or by_osm.get(o)
        for g in c.gis:
            k = by_gis.get(g)
            if k and not hit and compatible(k, c):  # 같은 건물에 든 이름 다른 장소는 합치지 않는다(남대문시장 성당과 회현역)
                hit = k
        if not hit and c.lonlat:
            for k in grid.near(c.lonlat):
                if same(k, c):
                    hit = k
                    break
        if not hit and not c.lonlat:
            for k in kept:
                if not k.lonlat and c.vset() & k.vset():
                    hit = k
                    break
            if not hit:
                for k in kept:
                    if c.vset() & k.vset() and (c.osm & k.osm or not c.osm):
                        hit = k
                        break
        if hit:
            hit.absorb(c)
            c = hit
        else:
            kept.append(c)
            grid.add(c)
        for o in c.osm:
            by_osm[o] = c
        for g in c.gis:
            by_gis[g] = c
    return kept


def key_of(c, zone):
    base = sorted(c.osm)[0].replace("/", "") if c.osm else (sorted(c.gis)[0] if c.gis else None)
    if not base:
        base = c.ids.get("heritage") or (("oa" + c.ids["oa15487"]) if c.ids.get("oa15487") else hashlib.sha1(norm(c.names[0]).encode()).hexdigest()[:8])
    return f"{zone}-{base}"


GENERIC = re.compile(r"^([A-Za-z]|\d{1,3}|[A-Za-z]\d?)동$|^(본관|신관|별관|구관|Space \d+|-|기타.*|.*시설( 기타)?|공공청사|도서관|동사무소|주민센터|파출소|보건소|문화원|복지관|학교|주차장|학생회관|대강당|대학원|기숙사)$")


def load_places_geojson():
    """seoul/places/<구역>-places.geojson의 공원(공공 공원 자료와 OSM이 맞은 것)과 랜드마크. 공원 이름의 안쪽 공백은 줄인다."""
    out = []
    for f in sorted((SEOUL / "places").glob("*-places.geojson")):
        for ft in json.loads(f.read_text())["features"]:
            p = ft["properties"]
            if p["kind"] not in ("park", "landmark"):
                continue
            name = re.sub(r"\s+", "", p["name"])
            if p["kind"] == "park":
                if len(name) <= 3 and not name.endswith("공원"):
                    name_full = name + "공원"
                else:
                    name_full = name
                out.append(Cand(name_full, ft["geometry"]["coordinates"], "parks", f"공공 공원 자료와 OSM이 맞은 공원({'·'.join(s['id'] for s in p['sources'])})", 2, kind="공원",
                                aliases=[p["name"]] if p["name"] != name_full else [], ref=f"places/{f.name}"))
            else:
                out.append(Cand(p["name"], ft["geometry"]["coordinates"], "places-landmark", f"장소 후보 랜드마크({'·'.join(s['id'] for s in p['sources'])})", 1, kind=kind_of(p["name"]), ref=f"places/{f.name}"))
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    gis_rows = load_gis_rows()
    gis_by_id = {r["gis"]: r for r in gis_rows}
    osm_rows = [json.loads(l) for l in open(OUT / "osm-named.jsonl")]
    osm_by_id = {r["osm"]: r for r in osm_rows}
    heritage, skipped = load_heritage()
    from extra_sources import Extra
    extra = Extra(Cand, kind_of, zone_of)
    legacy_c, closeups_c, geo_c, culture_c = load_legacy(), load_closeups(), load_places_geojson(), load_culture()
    extra_c = extra.run()
    core = load_official_links() + load_requested() + load_canon() + load_places() + legacy_c + closeups_c + geo_c + load_db() + heritage + culture_c + load_tall(gis_rows) + extra_c
    stats = {"sourceCands": Counter(c.reasons[0]["source"] for c in core)}
    # 위치가 없는 후보(정본 표·OSM 없는 랜드마크)는 번호나 이름으로 위치를 얻는다.
    osm_by_name = defaultdict(list)
    for r in osm_rows:
        osm_by_name[norm(r["name"])].append(r)
    for c in core:
        if c.lonlat:
            continue
        for o in c.osm:
            if o in osm_by_id:
                c.lonlat = osm_by_id[o]["lonlat"]
                break
        if not c.lonlat:
            for g in c.gis:
                if g in gis_by_id:
                    c.lonlat = gis_by_id[g]["lonlat"]
                    break
        if not c.lonlat:
            hits = [r for n in c.names for r in osm_by_name.get(norm(n), [])]
            if hits and c.zone_hint:
                hits = [r for r in hits if zone_of(r["lonlat"]) == c.zone_hint] or hits
            if hits:
                c.lonlat = hits[0]["lonlat"]
                c.osm.add(hits[0]["osm"])
    merged = merge(core)
    extra.apply_stops(merged, meters)
    ev_counts = extra.evidence(merged, meters)
    stats["afterCoreMerge"] = len(merged)
    # OSM 이름 있는 도형: 번호나 이름으로 기존 항목에 붙이고, 없으면 새 항목
    by_osm = {o: c for c in merged for o in c.osm}
    grid = Grid()
    for c in merged:
        grid.add(c)
    new = []
    for r in osm_rows:
        c = osm_cand(r)
        hit = by_osm.get(r["osm"])
        if not hit:
            for k in grid.near(r["lonlat"]):
                if same(k, c):
                    hit = k
                    break
        if hit:
            hit.absorb(c)
            by_osm[r["osm"]] = hit
        else:
            if not zone_of(r["lonlat"]):
                continue
            new.append(c)
    merged += merge(new)
    # 구역 배정
    roster, outside = [], 0
    for c in merged:
        if c.lonlat is None:
            z = c.zone_hint
        else:
            z = zone_of(c.lonlat) or c.zone_hint
        if z is None:
            outside += 1
            continue
        c.zone = z
        roster.append(c)
    # GIS 번호 잇기(번호가 없는 항목은 위치로, 있는 항목은 사실 채우기)
    g = Gis()
    for c in roster:
        c.gisFacts = []
        for gid in sorted(c.gis):
            i = g.index.get(gid)
            if i is not None:
                c.gisFacts.append(g.fact(i))
        if not c.gis and c.lonlat and c.tier <= 2:
            area = c.extra.get("areaM2") or 0
            hits = g.near(c.lonlat, c.names[0], radius=min(150.0, max(25.0, (area ** .5) / 2)), big=area >= 1500)
            if not hits and (c.extra.get("official") or {}).get("address"):
                # 문화공간 점이 건물 밖이거나 큰 복합 건물 안(예: 상봉 이노시티 지하 2층)이면 반경을 120m로 넓혀 가장 큰 건물을 잇는다
                hits = g.near(c.lonlat, c.names[0], radius=120.0, big=True, limit=2)
            c.gisLinked = True
            for h in hits:
                c.gis.add(h["id"])
                c.gisFacts.append(h)
        elif not c.gis and c.lonlat:
            hits = g.near(c.lonlat, c.names[0], limit=1)
            c.gisLinked = True
            for h in hits:
                c.gis.add(h["id"])
                c.gisFacts.append(h)
    # 큰 복합 건물 안 입주 이름(수치지도 ANNO)으로 건물 잇기: 점이 건물 밖이거나 엉뚱한 큰 건물에 잇긴 항목을 고친다
    ng = defaultdict(list)
    if (OUT / "ngii-names.jsonl").exists():
        for l in open(OUT / "ngii-names.jsonl"):
            r = json.loads(l)
            for t in [r["name"]] + r["anno"]:
                if len(norm(t)) >= 3:
                    ng[norm(t)].append((r["lonlat"], r["ufid"], r["floors"], t))
    relinked = 0
    for c in roster:
        if c.tier > 2 or not c.lonlat or not getattr(c, "gisLinked", False):
            continue
        best = None
        for v in c.vset():
            for ll, uf, fl, nm in ng.get(v, []):
                d = meters(ll, c.lonlat)
                if d <= 400 and (best is None or d < best[0]):
                    best = (d, ll, uf, fl, nm)
        if not best:
            continue
        first = c.gisFacts[0] if c.gisFacts else None
        named = first and first.get("name") and (norm(c.names[0]) in norm(first["name"]) or norm(first["name"]) in norm(c.names[0]))
        if not first or (not named and first.get("distM", 0) > 40):
            hits = g.near(best[1], None, radius=30.0, big=True, limit=2)
            if hits:
                c.gis, c.gisFacts = {h["id"] for h in hits}, hits
                relinked += 1
            else:  # 브이월드에 이 건물이 없다(새 건물). 엉뚱한 큰 건물에 잇지 않고 수치지도 건물번호(ngii/<UFID>)로 둔다
                c.gis, c.gisFacts = set(), []
                relinked += 1
        c.ids.setdefault("ngii", best[2])
        c.extra.setdefault("ngiiMatch", {"ufid": best[2], "name": best[4], "floors": best[3], "distM": round(best[0])})
    stats["ngiiRelinked"] = relinked
    out1, out3 = [], []
    for c in sorted(roster, key=lambda c: (ORDER.index(c.zone), c.tier, norm(c.names[0]))):
        key = key_of(c, c.zone)
        f = dict(c.facts)
        for gf in c.gisFacts[:1]:
            for k in ("heightM", "floors", "use", "approved"):
                if gf.get(k) not in (None, "", 0) and k not in f:
                    f[k] = gf[k]
        nm = c.names[0]
        if GENERIC.match(nm) and c.gisFacts:
            g0 = c.gisFacts[0]
            nm = f"{nm} ({(g0['dong'] or '').split()[-1]} {g0['lot'] or ''})".replace("  ", " ").replace(" )", ")")
        e = {"key": key, "name": nm, "aliases": sorted((set(c.names[1:]) | c.aliases | ({c.names[0]} if nm != c.names[0] else set())) - {nm}), "zone": c.zone, "zoneTitle": TITLES[c.zone],
             "lonlat": c.lonlat, "kind": c.kind or kind_of(c.names[0]), "tier": c.tier,
             "ids": {"osm": sorted(c.osm), "gis": sorted(c.gis), **c.ids}, "facts": f,
             "gisBuildings": [{k: v for k, v in x.items()} for x in c.gisFacts[:4]], "reasons": c.reasons, "canonRefs": c.refs}
        for k in ("official", "heritageType", "district", "register", "registerShape", "osmTags", "legacyKind", "dbKind", "cultureKind", "unnamed", "areaM2", "closeupId", "closeupFront", "closeupPhotos", "heritageDetail", "officialSource", "ngiiMatch"):
            if k in c.extra:
                e[k] = c.extra[k]
        e["gisLinked"] = "위치로 이음" if getattr(c, "gisLinked", False) else ("원천에서 받음" if c.gis else "없음")
        (out3 if c.tier == 3 else out1).append(e)
    dup = Counter(e["key"] for e in out1 + out3)
    clashes = [k for k, n in dup.items() if n > 1]
    for lst in (out1, out3):
        seen = Counter()
        for e in lst:
            seen[e["key"]] += 1
            if dup[e["key"]] > 1:
                e["key"] += f"-{seen[e['key']]}"
    summary = {"tier1": sum(1 for e in out1 if e["tier"] == 1), "tier2": sum(1 for e in out1 if e["tier"] == 2), "tier3": len(out3),
               "zones": len({e["zone"] for e in out1 + out3}), "outsideZones": outside, "heritageSkipped": dict(skipped), "keyClashesRenamed": len(clashes),
               "withGis": sum(1 for e in out1 if e["ids"]["gis"]), "withOsm": sum(1 for e in out1 if e["ids"]["osm"]),
               "bySource": {k: v for k, v in stats["sourceCands"].items()}, "afterCoreMerge": stats["afterCoreMerge"], "ngiiRelinked": stats.get("ngiiRelinked")}
    from reads import track_generic
    base = lambda lst: Counter(Path(c.reasons[0].get("ref", "")).name for c in lst)
    cu_in = [c for c in culture_c if zone_of(c.lonlat)]
    reads_summary = track_generic(extra.tr, out1 + out3, base(legacy_c), base(closeups_c), {"rows": len(culture_c), "inZone": len(cu_in), "adopted": len(cu_in)}, base(geo_c))
    man = {}
    for f in sorted((SEOUL / "places").glob("*-manifest.json")):
        zname = f.name[:-len("-manifest.json")]
        cnt = json.loads(f.read_text()).get("counts", {})
        mine = [e for e in out1 + out3 if e["zone"] == zname and any(x["source"] in ("places", "places-landmark") for x in e["reasons"])]
        man[zname] = {"manifest": {"landmark": cnt.get("landmark"), "park": cnt.get("park")}, "roster": {"landmark": sum(1 for e in mine if e["kind"] != "park"), "park": sum(1 for e in mine if e["kind"] == "park")}}
    summary["manifests"] = man
    summary["evidenceReasons"] = ev_counts_report if (ev_counts_report := {k: v for k, v in ev_counts.items() if isinstance(k, str)}) else {}
    summary["reads"] = {"extra": extra.report, "generic": reads_summary}
    summary["extraSources"] = dict(Counter(c.reasons[0]["source"] for c in extra_c))
    write_json(OUT / "roster.json", {"summary": summary, "entries": out1})
    with open(OUT / "roster-tier3.jsonl", "w") as w:
        for e in out3:
            w.write(json.dumps(e, ensure_ascii=False) + "\n")
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == "__main__":
    sys.exit(main())
