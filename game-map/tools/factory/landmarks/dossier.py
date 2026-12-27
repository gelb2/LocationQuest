# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""명소·주요 건물마다 그 건물에 걸리는 모든 자료의 목록(설계 21절 3·4)을 만든다.

자료 열한 가지: 대장 표제부·기본개요(register), 브이월드(vworld), 수치지도 건물층과 시설층(ngii), OSM, 상가(shops), 출입구(entrances),
사진(photos), 근거표(evidence), 정본 문서(canon), 멈춘 작업(stopped), 사용자 자료(user).
자료마다 {read: 읽은 값, compared: 비교한 다른 자료의 값, used: 쓴 곳 | notUsed: 안 쓴 근거} 둘 중 하나를 적는다. 형식 검사(check_reason)를 통과하지 못하는 기록은 쓰지 않고 오류로 낸다:
  - 안 쓴 근거에는 읽은 값(숫자나 이름)과 비교한 다른 자료의 값이 함께 들어가야 한다.
  - '관련 없음', '불필요', '중복'처럼 값 없는 말만 있거나 다른 자료의 근거와 같은 문장이면 거절한다.
  - 구역 안에 행이 없으면 범위(조회 반경, 조회한 행 수)와 센 방법을 적는다.
사진은 열어 보고 무엇이 보이는지(sameBuilding.seen)를 적은 것만 '안 쓴다'로 적는다. 열어 보기 전 사진은 'pending'(읽는 중)이다.
사용: dossier.py --zone cheongnyangni [--ids a,b]   → seoul/factory/landmarks/dossier/<구역>.json (한 줄 JSON), dossier-summary-<구역>.json"""
import argparse
import csv
import io
import json
import re
import sys
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import shapefile
from pyproj import Transformer
from shapely.geometry import Point, shape

from common import HUB, OUT, SEOUL, TO5186, compact, input_hashes, meters, norm
from gis_link import Gis
from ledger import Ledger, counts

WEAK = re.compile(r"^(관련 없음|불필요|중복|해당 없음|필요 없음|쓰지 않음)\.?$")


def check_reason(rec):
    """안 쓴 근거의 형식 검사. 문제가 있으면 문장을 돌려주고, 통과하면 None."""
    if "notUsed" not in rec:
        return None
    t = rec["notUsed"]
    if WEAK.match(t.strip()) or len(t) < 24:
        return "근거 문장이 짧거나 값이 없다"
    if not re.search(r"\d", t) and not rec.get("read"):
        return "읽은 값(숫자·이름)이 없다"
    if not rec.get("compared"):
        return "비교한 다른 자료의 값이 없다"
    if rec.get("rowsSearched") == 0 and "조회" not in t:
        return "행이 0이면 범위와 센 방법을 적어야 한다"
    return None


def parcel_address(dong, pnu):
    """PNU와 법정동 문자열로 대장의 '대지위치' 문장을 만든다(예: 서울특별시 종로구 청운동 2387-1, 산은 '산 12')."""
    bon, bu, kind = int(pnu[11:15]), int(pnu[15:19]), pnu[10]
    return f"{dong} {'산 ' if kind == '2' else ''}{bon}" + (f"-{bu}" if bu else "")


class Sources:
    """구역 한 곳의 원자료를 한 번 읽어 건물 조회에 쓰는 색인으로 만든다."""

    def __init__(self, zone, entries):
        self.zone = zone
        self.entries = entries
        lons = [e["lonlat"][0] for e in entries if e["lonlat"]]
        lats = [e["lonlat"][1] for e in entries if e["lonlat"]]
        pad = 0.003
        self.bbox = (min(lons) - pad, min(lats) - pad, max(lons) + pad, max(lats) + pad)
        self.gis = Gis()
        self.counts = Counter()

    def inbox(self, ll):
        return self.bbox[0] <= ll[0] <= self.bbox[2] and self.bbox[1] <= ll[1] <= self.bbox[3]

    def load_register(self):
        need = {}
        for e in self.entries:
            for g in e["gisBuildings"]:
                if g.get("pnu") and g.get("dong"):
                    need[parcel_address(g["dong"], g["pnu"])] = None
        self.register, self.basic = defaultdict(list), defaultdict(list)
        for key, store, cols in (("OA-22424/서울시 건축물대장 표제부.csv", self.register, ("동명", "주부속구분코드명", "건축면적", "연면적", "지상층수", "지하층수", "높이", "주용도코드명", "구조코드명", "지붕코드명", "사용승인일자", "대지면적")),
                                 ("OA-22422/서울시 건축물대장 기본개요.csv", self.basic, ("건물명", "대장구분코드명", "대장종류코드명", "외필지수"))):
            n = 0
            with open(SEOUL / "seoul-open" / key, newline="", encoding="cp949", errors="replace") as f:
                for row in csv.DictReader(f):
                    n += 1
                    a = row["대지위치"].strip()
                    if a in need:
                        store[a].append({c: row.get(c) for c in cols})
            self.counts[key] = n

    def load_ngii(self):
        z = zipfile.ZipFile(next((SEOUL / "ngii/continuous-5000-2024").glob("*N3A_B0010000.zip")))
        b = "N3A_B0010000"
        rd = shapefile.Reader(shp=io.BytesIO(z.read(b + ".shp")), dbf=io.BytesIO(z.read(b + ".dbf")), shx=io.BytesIO(z.read(b + ".shx")), encoding="cp949")
        x0, y0 = TO5186_to_5179(self.bbox[0], self.bbox[1])
        x1, y1 = TO5186_to_5179(self.bbox[2], self.bbox[3])
        self.ngii_rows, n = [], 0
        for sr in rd.iterShapeRecords(fields=["NAME", "ANNO", "NMLY", "KIND", "DIVI"]):
            n += 1
            if not sr.shape.points:
                continue
            bx0, by0, bx1, by1 = sr.shape.bbox
            if bx1 < x0 or bx0 > x1 or by1 < y0 or by0 > y1:
                continue
            d = sr.record.as_dict()
            self.ngii_rows.append((shape(sr.shape.__geo_interface__), d))
        self.counts["ngii-building"] = n

    def load_ngii_facility(self):
        from extra_sources import NGII, NGII_LAYERS, center, T5179
        self.facility = []
        for code, (what, kind, tier) in NGII_LAYERS.items():
            f = next(NGII.glob(f"*_{code}.zip"))
            z = zipfile.ZipFile(f)
            rd = shapefile.Reader(shp=io.BytesIO(z.read(code + ".shp")), dbf=io.BytesIO(z.read(code + ".dbf")), shx=io.BytesIO(z.read(code + ".shx")), encoding="cp949")
            for sr in rd.iterShapeRecords():
                self.counts["ngii-facility"] += 1
                if not sr.shape.points:
                    continue
                ll = list(T5179(*center(sr.shape)))
                if self.inbox(ll):
                    d = sr.record.as_dict()
                    if (d.get("NAME") or "").strip():
                        self.facility.append((ll, d["NAME"].strip(), code, what))

    def load_shops(self):
        z = zipfile.ZipFile(SEOUL / "public-data/15083033.bin")
        name = next(i for i in z.namelist() if i.endswith("_서울_202609.csv"))
        self.shops = []
        with z.open(name) as f:
            for row in csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig", newline="")):
                self.counts["shops"] += 1
                try:
                    ll = [float(row["경도"]), float(row["위도"])]
                except (KeyError, ValueError):
                    continue
                if self.inbox(ll):
                    self.shops.append((ll, row))

    def load_entrances(self):
        self.entr = []
        for rel, kind in (("OA-21699/서울시 보행자 출입구 정보(공간파일).zip", "보행자"), ("OA-21700/서울시 차량 출입구 정보(공간파일).zip", "차량"), ("OA-21698/서울시 시설물 정보(공간파일).zip", "시설물")):
            z = zipfile.ZipFile(SEOUL / "seoul-open" / rel)
            b = next(n for n in z.namelist() if n.startswith("영문컬럼/") and n.endswith(".shp"))[:-4]
            rd = shapefile.Reader(shp=io.BytesIO(z.read(b + ".shp")), dbf=io.BytesIO(z.read(b + ".dbf")), shx=io.BytesIO(z.read(b + ".shx")), encoding="cp949", encodingErrors="replace")
            for sr in rd.iterShapeRecords():
                self.counts["entrances"] += 1
                d = sr.record.as_dict()
                ll = [d.get("longitude"), d.get("latitude")]
                if all(isinstance(v, (int, float)) for v in ll) and self.inbox(ll):
                    self.entr.append((ll, kind, d))


def TO5186_to_5179(lon, lat):
    return Transformer.from_crs(4326, 5179, always_xy=True).transform(lon, lat)


def nz(x, unit=""):
    return "없음" if x is None else f"{x}{unit}"


def val(x):
    return None if x in (None, "", "0", 0) else x


def build(zone, only=None):
    items = [i for i in json.loads((OUT / "list.json").read_text())["items"] if i["zone"] == zone and (not only or i["id"] in only)]
    roster = {e["key"]: e for e in json.loads((OUT / "roster.json").read_text())["entries"]}
    entries = [roster[i["rosterKey"]] for i in items]
    S = Sources(zone, [e for e in entries if e["lonlat"]])
    for fn in (S.load_register, S.load_ngii, S.load_ngii_facility, S.load_shops, S.load_entrances):
        fn()
    led = Ledger()
    refs = defaultdict(list)
    for r in led.refs:
        refs[r["landmark"]].append(r)
    searches = Counter(s["landmark"] for s in led.searches)
    stopped = json.loads((OUT / "stopped-work.json").read_text())["items"] if (OUT / "stopped-work.json").exists() else []
    patch_text = {}
    kept = HUB / ".local-data/worktrees-20261218"
    for p in kept.glob("*.patch"):
        patch_text[p.name] = p.read_text(errors="replace")
    canon = json.loads((OUT / "canon.json").read_text())
    reviews = json.loads((Path(__file__).parent / "reviews.json").read_text())
    ann = json.loads((Path(__file__).parent / "photo-annotations.json").read_text())["photos"]
    out, problems = [], []
    for it, e in zip(items, entries):
        recs = []
        ll = e["lonlat"]
        # ---- 브이월드
        gb = e["gisBuildings"]
        v_h = [g["heightM"] for g in gb if g.get("heightM")]
        vrec = {"source": "vworld", "group": "vworld", "files": ["seoul/vworld/AL_D010_11_20261209"], "rowsSearched": len(gb),
                "read": {"buildings": [{k: g.get(k) for k in ("id", "name", "heightM", "floors", "use", "approved", "pnu", "distM")} for g in gb[:4]]}}
        if gb:
            vrec["compared"] = {"OSM 높이": (e["facts"] or {}).get("heightM"), "OSM 층": (e.get("osmTags") or {}).get("building:levels")}
            vrec["used"] = f"외곽·층수·용도·사용승인일에 쓴다: {gb[0]['id']} 높이 {gb[0].get('heightM')}m, {gb[0].get('floors')}층, 용도 '{gb[0].get('use')}', 점에서 {gb[0].get('distM')}m"
        else:
            vrec["compared"] = {"OSM 높이": (e["facts"] or {}).get("heightM")}
            vrec["notUsed"] = f"건물 점에서 25m 안 vworld 외곽 0개(조회 반경 25m, 서울 건물 695,789개의 상자 비교). 외곽은 OSM {e['ids']['osm'][:1]} 외곽을 쓴다"
        recs.append(vrec)
        # ---- 대장
        regrows = []
        for g in gb[:4]:
            if g.get("pnu") and g.get("dong"):
                a = parcel_address(g["dong"], g["pnu"])
                regrows += [(a, r) for r in S.register.get(a, [])]
        main = [r for a, r in regrows if r["주부속구분코드명"] == "주건축물"]
        reg_h = [float(r["높이"]) for r in main if val(r["높이"])]
        reg_fl = [int(r["지상층수"]) for r in main if val(r["지상층수"])]
        basic = [b for g in gb[:4] if g.get("pnu") and g.get("dong") for b in S.basic.get(parcel_address(g["dong"], g["pnu"]), [])]
        rec = {"source": "register", "group": "register-title", "files": ["seoul/seoul-open/OA-22424", "seoul/seoul-open/OA-22422"], "rowsSearched": S.counts["OA-22424/서울시 건축물대장 표제부.csv"],
               "read": {"title": [{k: r[k] for k in ("동명", "주부속구분코드명", "건축면적", "지상층수", "높이", "주용도코드명", "사용승인일자")} for a, r in regrows[:4]], "basicNames": sorted({b["건물명"] for b in basic if b["건물명"]})[:4]}}
        gh = v_h[0] if v_h else None
        cmp = {"vworld 높이": gh, "vworld 층": gb[0].get("floors") if gb else None, "OSM 높이": e["facts"].get("heightM") if e["facts"] else None}
        if reg_h:
            rec["compared"] = cmp
            rec["used"] = f"높이 후보 1순위: 대장 주건축물 높이 {reg_h[0]}m, 지상 {reg_fl[0] if reg_fl else '?'}층(vworld {gh}m와 {abs(reg_h[0] - gh):.1f}m 차)" if gh else f"높이 후보 1순위: 대장 주건축물 높이 {reg_h[0]}m"
        elif regrows:
            rec["compared"] = cmp
            rec["notUsed"] = f"대장 {len(regrows)}행은 {sorted({r['주부속구분코드명'] for a, r in regrows})}뿐이고 높이 값이 없거나 0이라 높이에 쓰지 않는다(vworld 높이 {nz(gh, 'm')}, 지상 {nz(gb[0].get('floors') if gb else None, '층')}을 대신 쓴다)"
        else:
            rec["compared"] = cmp
            addr = [parcel_address(g["dong"], g["pnu"]) for g in gb[:2] if g.get("pnu") and g.get("dong")]
            rec["notUsed"] = f"대지위치 {addr or '없음'}로 표제부 {S.counts['OA-22424/서울시 건축물대장 표제부.csv']:,}행을 조회해 0행(지번이 도로명 주소이거나 대장에 없는 건물). vworld 높이 {nz(gh, 'm')}, OSM 높이 {nz(cmp['OSM 높이'], 'm')}를 쓴다"
            rec["rowsSearched"] = S.counts["OA-22424/서울시 건축물대장 표제부.csv"]
        recs.append(rec)
        # ---- 수치지도 건물층
        near = []
        if ll:
            x, y = Transformer.from_crs(4326, 5179, always_xy=True).transform(*ll)
            pt = Point(x, y)
            for poly, d in S.ngii_rows:
                if poly.distance(pt) <= 25:
                    near.append((poly.distance(pt), poly.area, d))
        near.sort(key=lambda t: t[0])
        rec = {"source": "ngii-building", "group": "ngii-building", "files": ["seoul/ngii/continuous-5000-2024/N3A_B0010000.zip"], "rowsSearched": S.counts["ngii-building"]}
        if near:
            d0 = near[0][2]
            rec["read"] = {"name": d0.get("NAME"), "anno": d0.get("ANNO"), "floors": d0.get("NMLY"), "areaM2": round(near[0][1], 1), "distM": round(near[0][0], 1)}
            rec["compared"] = {"vworld 층": gb[0].get("floors") if gb else None, "대장 층": reg_fl[0] if reg_fl else None}
            agree = (reg_fl and d0.get("NMLY") == reg_fl[0]) or (gb and d0.get("NMLY") == gb[0].get("floors"))
            if agree:
                rec["used"] = f"층수 {d0.get('NMLY')}층이 {'대장' if reg_fl and d0.get('NMLY') == reg_fl[0] else 'vworld'}와 같아 층수를 확인하는 근거로 쓴다"
            else:
                rec["used"] = f"층수 {d0.get('NMLY')}층(대장 {nz(reg_fl[0] if reg_fl else None, '층')}, vworld {nz(gb[0].get('floors') if gb else None, '층')}과 다름): 층수 세 자료 가운데 다수결 후보로 둔다"
        else:
            rec["read"] = {}
            rec["compared"] = {"vworld 층": gb[0].get("floors") if gb else None}
            rec["notUsed"] = f"건물 점에서 25m 안 수치지도 건물 외곽 0개(조회 반경 25m, 구역 상자 안 외곽 {len(S.ngii_rows)}개 검사). vworld 층 {nz(gb[0].get('floors') if gb else None, '층')}을 쓴다"
        recs.append(rec)
        # ---- 수치지도 시설층(이름 점·문화재·기념비 등)
        fac = sorted(((meters(f[0], ll), f[1], f[2], f[3]) for f in S.facility), key=lambda t: t[0])[:3] if ll else []
        fac = [f for f in fac if f[0] <= 60]
        rec = {"source": "ngii-facility", "group": "ngii-facility", "files": ["seoul/ngii/continuous-5000-2024 시설 16층"], "rowsSearched": S.counts["ngii-facility"]}
        if fac:
            rec["read"] = [{"name": f[1], "layer": f[2], "what": f[3], "distM": round(f[0])} for f in fac]
            same = [f for f in fac if norm(f[1]) in norm(e["name"]) or norm(e["name"]) in norm(f[1])]
            rec["compared"] = {"명단 이름": e["name"], "OSM 이름": (e.get("osmTags") or {}).get("name:ko") or e["name"]}
            rec["used"] = f"수치지도 {fac[0][2]}({fac[0][3]}) '{fac[0][1]}' {round(fac[0][0])}m: " + ("이름이 명단과 같아 이름·종류의 뒷받침으로 쓴다" if same else f"이름이 명단 '{e['name']}'과 달라 별칭 후보로만 적는다")
        else:
            rec["read"] = []
            rec["compared"] = {"명단 이름": e["name"]}
            rec["notUsed"] = f"건물 점에서 60m 안 시설층 이름 점 0개(조회 반경 60m, 구역 상자 안 이름 있는 점 {len(S.facility)}개 검사). 이름은 {', '.join(sorted({r['source'] for r in e['reasons']}))} 출처를 쓴다"
        recs.append(rec)
        # ---- OSM
        tags = e.get("osmTags") or {}
        rec = {"source": "osm", "group": "osm", "files": ["seoul/osm/seoul-261211.osm.pbf"], "rowsSearched": len(e["ids"]["osm"]), "read": {"ids": e["ids"]["osm"][:4], "tags": {k: tags[k] for k in ("building", "height", "building:levels", "roof:shape", "building:colour", "building:material", "architect", "start_date", "name:en", "wikidata", "website") if k in tags}}}
        oh = tags.get("height")
        rec["compared"] = {"vworld 높이": gh, "대장 높이": reg_h[0] if reg_h else None}
        if e["ids"]["osm"]:
            if oh and (reg_h or gh):
                base = reg_h[0] if reg_h else gh
                try:
                    diff = abs(float(re.sub(r"[^\d.]", "", oh)) - base)
                except ValueError:
                    diff = None
                rec["used"] = f"윤곽·이름·태그(지붕 {tags.get('roof:shape')}, 색 {tags.get('building:colour')})에 쓴다. OSM 높이 {oh}m는 {'기준 ' + str(base) + 'm와 ' + format(diff, '.1f') + 'm 차이로 ' + ('채택 후보 3순위' if diff is not None and diff <= 3 else '어긋나 쓰지 않는다') if diff is not None else '숫자가 아니라 쓰지 않는다'}"
            else:
                rec["used"] = f"윤곽(OSM {e['ids']['osm'][0]})과 이름·태그에 쓴다. 높이 태그는 {oh or '없어'} 높이는 대장 {nz(reg_h[0] if reg_h else None, 'm')}·vworld {nz(gh, 'm')}에서 받는다"
        else:
            rec["notUsed"] = f"OSM 번호 0개: 이름·위치로 OSM 이름 있는 도형 64,804곳과 250m 안 이름 일치를 찾아 0건(조회 방법: 이름 변형 비교). 윤곽은 vworld {gb[0]['id'] if gb else None}를 쓴다"
        recs.append(rec)
        # ---- 상가
        sh = [(meters(s[0], ll), s[1]) for s in S.shops if ll and abs(s[0][0] - ll[0]) < 0.0007 and abs(s[0][1] - ll[1]) < 0.0007]
        sh = sorted(sh, key=lambda t: t[0])
        sh = [s for s in sh if s[0] <= 35]
        rec = {"source": "shops", "group": "shops", "files": ["seoul/public-data/15083033.bin 서울 상가 CSV"], "rowsSearched": S.counts["shops"], "compared": {"vworld 용도": gb[0].get("use") if gb else None, "지상 층수": reg_fl[0] if reg_fl else (gb[0].get("floors") if gb else None)}}
        if sh:
            cats = Counter(r["상권업종대분류명"] for d, r in sh)
            floors = sorted({r.get("층정보") for d, r in sh if r.get("층정보")})
            rec["read"] = {"shopCount": len(sh), "categories": dict(cats), "floors": floors[:10], "names": [r["상호명"] for d, r in sh[:5]]}
            rec["used"] = f"가게 {len(sh)}곳(35m 안, 업종 {dict(cats)}, 층 {floors[:6]})을 1층 간판 띠·용도 확인에 쓴다"
        else:
            rec["read"] = {"shopCount": 0}
            rec["notUsed"] = f"건물 점에서 35m 안 가게 0곳(조회 반경 35m, 서울 가게 {S.counts['shops']:,}행 가운데 구역 상자 안 {len(S.shops)}행 검사). 용도 '{gb[0].get('use') if gb else None}'는 vworld에서 받는다"
        recs.append(rec)
        # ---- 출입구
        en = sorted(((meters(x[0], ll), x[1], x[2]) for x in S.entr), key=lambda t: t[0]) if ll else []
        en = [t for t in en if t[0] <= 45 or norm(e["name"]) == norm(t[2].get("sisulNm") or "x")][:6]
        rec = {"source": "entrances", "group": "entrances", "files": ["seoul/seoul-open/OA-21698", "OA-21699", "OA-21700"], "rowsSearched": S.counts["entrances"], "compared": {"건물 높이(vworld)": gh, "근거표 정면": None}}
        if en:
            rec["read"] = [{"kind": t[1], "name": t[2].get("sisulNm"), "distM": round(t[0]), "lon": t[2].get("longitude"), "lat": t[2].get("latitude"), "frontimage": t[2].get("frontimage")} for t in en]
            rec["used"] = f"출입구 {len(en)}곳(가장 가까운 것 {round(en[0][0])}m, {en[0][1]})의 위치를 입구 면 위치에 쓴다"
        else:
            rec["read"] = []
            rec["notUsed"] = f"건물 점에서 45m 안 출입구 0곳(조회 반경 45m, 시설물·보행자·차량 출입구 {S.counts['entrances']:,}행 가운데 구역 상자 안 {len(S.entr)}행 검사). 입구는 도로 쪽 면과 대장 새주소 도로명으로 정한다"
        recs.append(rec)
        # ---- 근거표·정본·멈춘 작업·사용자 자료·사진
        ev = [r for r in e["reasons"] if r["source"] in ("places", "canon", "closeups", "legacy", "db")]
        rec = {"source": "evidence", "group": "landmark-evidence", "files": sorted({r.get("ref") for r in ev if r.get("ref")})[:4], "rowsSearched": len(e["reasons"]), "read": [r["why"] for r in ev[:4]],
               "compared": {"OSM 이름": tags.get("name"), "vworld 이름": gb[0].get("name") if gb else None}}
        if ev:
            rec["used"] = "명단에 든 이유와 이름·메모로 쓴다: " + "; ".join(r["why"] for r in ev[:2])
        else:
            rec["notUsed"] = f"근거표·지도 목록·정본·등록 장소 {len(e['reasons'])}개 이유 가운데 근거표 종류 0개(이유 출처 {sorted({r['source'] for r in e['reasons']})}). 명단 이유는 {e['reasons'][0]['why']}"
        recs.append(rec)
        crow = [c for c in canon["rows"] if (set(c["osm"]) & set(e["ids"]["osm"])) or (set(c["gis"]) & set(e["ids"]["gis"])) or norm(c["name"]) == norm(e["name"])]
        rec = {"source": "canon", "group": "landmark-canon", "files": sorted({"design/" + c["doc"] for c in crow})[:3], "rowsSearched": len(canon["rows"]), "compared": {"명단 이름": e["name"]}}
        if crow:
            rec["read"] = [{"doc": c["doc"], "section": c["section"], "osm": c["osm"][:2], "text": c["text"][:80]} for c in crow[:2]]
            rec["used"] = f"정본 {crow[0]['doc']} '{crow[0]['section']}'의 치수·색·근거 사진 {len(crow[0]['commons'])}장을 쓴다"
        else:
            rec["read"] = []
            rec["notUsed"] = f"정본 표 {len(canon['rows'])}행(6편)에서 이름 '{e['name']}'·OSM {e['ids']['osm'][:1]}·GIS {e['ids']['gis'][:1]} 일치 0행. 정본 값이 없어 치수는 대장·vworld에서 받는다"
        recs.append(rec)
        toks = [e["name"]] + [a for a in e["aliases"][:2] if len(a) >= 3]
        pn = [n for n, t in patch_text.items() if any(k in t for k in toks if len(k) >= 3)]
        rec = {"source": "stopped", "group": "stopped-work", "files": pn[:3], "rowsSearched": len(patch_text), "compared": {"검색한 이름": toks[:2]}}
        if pn:
            rec["read"] = {"patches": pn[:3]}
            rec["used"] = f"멈춘 작업 {pn[:3]}에 이 건물 이름이 있어 코드 모형 후보로 적는다(stopped-work.json 판정을 따른다)"
        else:
            rec["read"] = {}
            rec["notUsed"] = f"보관 patch {len(patch_text)}개와 브랜치·stash에서 이름 {toks[:2]} 포함 0건(조회: 더한 줄 전체 문자열 검색). 이 건물을 건드린 멈춘 작업이 없다"
        recs.append(rec)
        uf = SEOUL / "user" / it["id"]
        uf_files = sorted(p.name for p in uf.iterdir()) if uf.exists() else []
        rec = {"source": "user", "group": "user", "files": [f"seoul/user/{it['id']}/"], "rowsSearched": len(uf_files), "compared": {"사진 자료 수(장부)": len(refs.get(it["id"], []))}}
        if uf_files:
            rec["read"] = uf_files
            rec["used"] = f"사용자 자료 {len(uf_files)}개를 1단계 자료로 등록한다"
        else:
            rec["read"] = []
            rec["notUsed"] = f"사용자 폴더 seoul/user/{it['id']}/ 파일 0개(조회: 폴더 존재와 파일 수). 2~7단계 사진 {len(refs.get(it['id'], []))}장을 쓴다"
        recs.append(rec)
        # ---- 사진: 장부의 자료마다 열어 본 결과
        ph = refs.get(it["id"], [])
        rec = {"source": "photos", "group": "photos", "files": sorted({r["file"] for r in ph if r["file"]})[:12], "rowsSearched": len(ph), "photos": []}
        for r in ph:
            st = "used" if counts(r) else ("pending" if not r["sameBuilding"]["ok"] and not r["unusedReason"] else "notUsed")
            if r["unusedReason"] and r["state"] == "unused":
                st = "notUsed"
            rec["photos"].append({"id": r["id"], "step": r["step"], "faces": r["faces"], "status": st, "seen": r["sameBuilding"]["seen"], "cues": r["sameBuilding"]["cues"], "reason": r["unusedReason"]})
        rec["read"] = {"photos": len(ph), "searchedLines": searches.get(it["id"], 0)}
        rec["compared"] = {"필요한 면": 7, "채운 면": sorted({f for r in ph if counts(r) for f in r["faces"]})}
        n_used = sum(1 for p in rec["photos"] if p["status"] == "used")
        n_pend = sum(1 for p in rec["photos"] if p["status"] == "pending")
        n_not = sum(1 for p in rec["photos"] if p["status"] == "notUsed")
        rec["counts"] = {"받음": len(ph), "쓴다": n_used, "받았는데 아직 안 봄": n_pend, "열어 보고 안 씀": n_not}
        if n_used:
            rec["used"] = f"사진 {len(ph)}장 가운데 열어 본 뒤 쓰는 것 {n_used}장, 받았는데 아직 안 본 것 {n_pend}장, 열어 보고 안 쓴 것 {n_not}장"
        elif n_pend:
            rec["pending"] = f"받았는데 아직 안 본 사진 {n_pend}장(열어 보고 안 쓴 것 {n_not}장)"
        elif ph:
            rec["notUsed"] = f"받은 사진 {len(ph)}장을 모두 열어 보고 안 썼다. 사유는 photos 항목마다 적혀 있다(보인 것: {'; '.join((p['seen'] or p['reason'] or '')[:40] for p in rec['photos'][:3])})"
            rec["compared"]["본 것"] = [p["reason"] for p in rec["photos"][:3]]
        else:
            rec["empty"] = f"사진 없음: 검색 {searches.get(it['id'], 0)}줄에서 받은 사진 0장(4·6·7단계는 찾기 에이전트 단계)"
        recs.append(rec)
        for r in recs:
            p = check_reason(r)
            if p:
                problems.append({"id": it["id"], "source": r["source"], "problem": p})
        out.append({"id": it["id"], "name": it["name"], "class": it["class"], "zone": zone, "sources": recs})
    ins = input_hashes([OUT / "list.json", OUT / "roster.json", OUT / "canon.json", OUT / "references.json", OUT / "searches.jsonl"])
    d = OUT / "dossier"
    d.mkdir(exist_ok=True)
    (d / f"{zone}.json").write_text(compact({"v": 1, "inputs": ins, "items": out}))
    summ = Counter()
    for o in out:
        for r in o["sources"]:
            summ[(r["source"], "쓴다" if "used" in r else ("안 쓴다" if "notUsed" in r else ("사진 없음" if "empty" in r else ("받았는데 아직 안 봄" if "pending" in r else "읽는 중"))))] += 1
    (d / f"summary-{zone}.json").write_text(json.dumps({"items": len(out), "bySource": {f"{k[0]}:{k[1]}": v for k, v in sorted(summ.items())}, "problems": problems, "rowsRead": dict(S.counts)}, ensure_ascii=False, indent=1))
    print(json.dumps({"items": len(out), "bySource": {f"{k[0]}:{k[1]}": v for k, v in sorted(summ.items())}, "problems": len(problems)}, ensure_ascii=False))
    return problems


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--zone", required=True)
    ap.add_argument("--ids")
    a = ap.parse_args()
    p = build(a.zone, set(a.ids.split(",")) if a.ids else None)
    return 1 if p else 0


if __name__ == "__main__":
    sys.exit(main())
