# 정본: [서울 명소 규칙](../../../../records/SEOUL-LANDMARK-RULES-20261219.md)
"""등록부(sources/registry.json)에서 읽는 모듈이 landmarks인 묶음 가운데 명단 후보를 내는 원천을 열어 읽고, 파일마다 읽기 기록(Tracker)을 남긴다.

수치지도 시설 16층(NAME·DIVI·TYPE), 버스 정류소 이름(정류소명), 지하철 출입구·엘리베이터(지하철역명), 공원(공원명·LABEL·DGM_NM),
문화공간·야경명소·공공문화체육시설·문화재 지정구역·역사마스터·도서관·박물관미술관·관광지 표준 자료, 장소 후보의 단일 출처 행.
읽은 행·구역 안 행·채택한 항목을 Tracker로 센다. 채택은 명단 후보로 만든 행이다(이름이 비면 읽기만 하고 채택하지 않는다).
Tracker는 sources 담당의 track.py(game-map/tools/factory/sources/)를 쓴다. 그 폴더가 없으면 작업 폴더 형제 wt/sources를 찾는다."""
import os
import csv
import io
import json
import re
import sys
import zipfile
from pathlib import Path

import openpyxl
import shapefile
from pyproj import Transformer

from common import HUB, REPO, SEOUL, norm

for cand in (REPO / "game-map/tools/factory/sources", Path(os.path.expanduser("~/Git/ProjectGameDev-Hub/LocationQuest/game-map/tools/factory/sources"))):
    if (cand / "track.py").exists():
        sys.path.insert(0, str(cand))
        break
from track import Tracker  # noqa: E402

LAYER = "명소"
T5179 = Transformer.from_crs(5179, 4326, always_xy=True).transform
T5174 = Transformer.from_crs(5174, 4326, always_xy=True).transform
NGII = SEOUL / "ngii/continuous-5000-2024"
# 수치지도 층: 코드 → (뜻, 종류, 등급)
NGII_LAYERS = {
    "N3A_C0186115": ("체육·여가 시설 면", "building", 3), "N3A_C0270000": ("야영장", "공원", 3), "N3A_C0290000": ("묘원", "유적", 1),
    "N3P_C0285311": ("건물 번지 점", None, 3), "N3A_C0305316": ("문화재 구역", "유적", 1), "N3A_C0390000": ("교량·구조물 면", None, 3),
    "N3A_C0423365": ("주유소", "건물", 3), "N3A_C0430000": ("주차장", "건물", 3), "N3A_C0443363": ("만남의 광장", "공원", 3),
    "N3P_C0556354": ("헬기장 등 점", "건물", 3), "N3P_C0310000": ("민속·유적 점", "유적", 1), "N3L_C0325315": ("성곽 선", "유적", 1),
    "N3P_C0330000": ("기념비·탑 점", "조형물", 1), "N3P_C0340000": ("학교·시설 점", "건물", 3), "N3P_C0380000": ("건물 이름 점", "건물", 3),
    "N3P_C0210000": ("기타 점", None, 3),
}


def center(shape):
    """도형의 가운데(점이면 그 점)."""
    if hasattr(shape, "bbox"):
        x0, y0, x1, y1 = shape.bbox
        return (x0 + x1) / 2, (y0 + y1) / 2
    return shape.points[0]


class Extra:
    def __init__(self, Cand, kind_of, zone_of):
        self.Cand, self.kind_of, self.zone_of = Cand, kind_of, zone_of
        self.tr = Tracker(reader="landmarks")
        self.out, self.stops = [], {}
        self.report = {}
        # 위치·이름 증거(명단 항목에 이유로 붙인다): 점·선 목록
        self.pts = {"N3P_C0285311": [], "N3P_C0340000": []}
        self.cul_lines, self.walk, self.under, self.trails = [], [], [], []

    def _count(self, key, r):
        self.report[key] = {"rows": r.rows, "inZone": r.inZone, "adopted": dict(r.adopted)}

    def _in(self, ll):
        return bool(ll) and self.zone_of(ll) is not None

    def _add(self, r, field, name, ll, src, why, tier, **kw):
        """이름이 있고 구역 안이면 후보로 채택한다."""
        if not name or not str(name).strip() or not ll:
            return
        c = self.Cand(str(name).strip(), ll, src, why, tier, **kw)
        self.out.append(c)
        r.adopt(field)

    # ---------- 수치지도
    def ngii(self):
        for code, (what, kind, tier) in NGII_LAYERS.items():
            f = next(NGII.glob(f"*_{code}.zip"))
            rel = f"seoul/ngii/continuous-5000-2024/{f.name}"
            with self.tr.read(rel, LAYER) as r, zipfile.ZipFile(f) as z:
                rd = shapefile.Reader(shp=io.BytesIO(z.read(code + ".shp")), dbf=io.BytesIO(z.read(code + ".dbf")), shx=io.BytesIO(z.read(code + ".shx")), encoding="cp949")
                seen_line = set()
                for sr in rd.iterShapeRecords():
                    r.row()
                    if not sr.shape.points:
                        continue
                    ll = list(T5179(*center(sr.shape)))
                    if not self._in(ll):
                        continue
                    r.in_zone()
                    d = sr.record.as_dict()
                    if code in self.pts:
                        self.pts[code].append((ll, d.get("UFID")))
                    name = (d.get("NAME") or "").strip()
                    if code == "N3L_C0325315":  # 성곽 선: 같은 이름은 한 번만
                        if name in seen_line:
                            continue
                        seen_line.add(name)
                    tag = " ".join(str(d.get(k)) for k in ("DIVI", "TYPE", "KIND") if d.get(k))
                    self._add(r, "NAME", name, ll, "ngii", f"수치지도 {code} {what}" + (f" {tag}" if tag else ""), tier, kind=self.kind_of(name, kind) if kind else None, ref=rel)
            self._count(rel, r)

    # ---------- 정류소: 이름 증거(후보로 만들지 않고 명단 항목의 이름을 뒷받침한다)
    def stops_names(self):
        with self.tr.read("seoul/public-data/15067528.bin", LAYER) as r:
            b = (SEOUL / "public-data/15067528.bin").read_bytes().decode("cp949", "replace")
            for row in csv.DictReader(io.StringIO(b)):
                r.row()
                try:
                    ll = [float(row["경도"]), float(row["위도"])]
                except (KeyError, ValueError):
                    continue
                if not (37.4 < ll[1] < 37.72 and 126.7 < ll[0] < 127.2) or not self._in(ll):
                    continue
                r.in_zone()
                self.stops.setdefault(norm(row["정류장명"]), []).append((ll, row["정류장명"], "15067528"))
        self._count("15067528", r)
        p = SEOUL / "seoul-open/OA-15067/서울시버스정류소위치정보(20261102).xlsx"
        with self.tr.read("seoul/seoul-open/OA-15067/서울시버스정류소위치정보(20261102).xlsx", LAYER) as r:
            wb = openpyxl.load_workbook(p, read_only=True)
            head = None
            for row in wb.worksheets[0].iter_rows(values_only=True):
                if head is None:
                    head = row
                    continue
                r.row()
                d = dict(zip(head, row))
                ll = [d["X좌표"], d["Y좌표"]]
                if self._in(ll):
                    r.in_zone()
                    self.stops.setdefault(norm(d["정류소명"]), []).append((ll, d["정류소명"], "OA-15067"))
        self._count("OA-15067", r)
        with self.tr.read("seoul/seoul-open/OA-15067/컬럼정의_서울시 버스정류소 위치정보.xlsx", LAYER) as r:
            wb = openpyxl.load_workbook(SEOUL / "seoul-open/OA-15067/컬럼정의_서울시 버스정류소 위치정보.xlsx", read_only=True)
            for row in wb.worksheets[0].iter_rows(values_only=True):
                r.row()

    def apply_stops(self, entries, meters):
        """명단 항목의 이름과 같은 정류소가 250m 안에 있으면 이유에 적는다. 채택 수를 Tracker에 더한다."""
        n = {}
        for e in entries:
            if not e.lonlat:
                continue
            got = set()
            for v in e.vset():
                for ll, nm, src in self.stops.get(v, []):
                    if src not in got and meters(ll, e.lonlat) <= 250:
                        e.reasons.append({"source": "stops", "why": f"버스 정류소 '{nm}'({src})와 이름이 같고 250m 안", "ref": src})
                        got.add(src)
                        n[src] = n.get(src, 0) + 1
        # 채택 수는 두 정류소 파일에 반반이 아니라 일치한 행 수이므로 전용 줄로 한 번 더 적는다
        with self.tr.read("seoul/public-data/15067528.bin", LAYER) as r:
            r.adopt("정류소명", n.get("15067528", 0))
        with self.tr.read("seoul/seoul-open/OA-15067/서울시버스정류소위치정보(20261102).xlsx", LAYER) as r:
            r.adopt("정류소명", n.get("OA-15067", 0))
        self.report["stopMatches"] = n

    # ---------- 위치·이름 증거: 이름 없는 점·선 자료를 명단 항목의 이유로 붙인다
    def evidence(self, entries, meters):
        import numpy as np
        from scipy.spatial import cKDTree
        K0, KY = 88800.0, 111200.0

        def xy(ll):
            return ((ll[0] - 127.0) * K0, (ll[1] - 37.5) * KY)

        def tree(rows):
            return cKDTree(np.array([xy(r) for r in rows])) if rows else None
        rel_ng = "seoul/ngii/continuous-5000-2024/"
        specs = {}
        for code, field, why, lim in (("N3P_C0285311", "UFID", "수치지도 건물 번지 점이 {d}m 안에 있어 위치가 건물 자리다", 30), ("N3P_C0340000", "UFID", "수치지도 학교·시설 점이 {d}m 안에 있다", 40)):
            f = next(NGII.glob(f"*_{code}.zip"))
            specs[code] = (rel_ng + f.name, field, why, lim, tree([p[0] for p in self.pts[code]]), [p[1] for p in self.pts[code]])
        cul_pts = [p for line, _ in self.cul_lines for p in line]
        cul_nm = [nm for line, nm in self.cul_lines for _ in line]
        t_cul, t_walk, t_under = tree(cul_pts), tree([w[0] for w in self.walk]), tree([u[0] for u in self.under])
        counts = {}
        trail_tok = {}
        for no, toks, nm in self.trails:
            for t in toks:
                trail_tok.setdefault(norm(t), (no, nm, t))
        for e in entries:
            if not e.lonlat:
                continue
            p = xy(e.lonlat)
            for code, (rel, field, why, lim, t, ids) in specs.items():
                if t is None:
                    continue
                d, i = t.query(p)
                if d <= lim:
                    e.reasons.append({"source": "location-evidence", "why": why.format(d=round(d)), "ref": rel})
                    counts[rel] = counts.get(rel, 0) + 1
                    counts[(rel, "id")] = ids[i]
            if t_cul is not None:
                d, i = t_cul.query(p)
                if d <= 40:
                    e.reasons.append({"source": "location-evidence", "why": f"문화재 지정구역(선형) OA-21138 '{cul_nm[i]}' 경계가 {round(d)}m 안이다", "ref": "OA-21138"})
                    counts["OA-21138"] = counts.get("OA-21138", 0) + 1
            if t_walk is not None and e.tier <= 2:
                d, i = t_walk.query(p)
                if d <= 50:
                    w = self.walk[i]
                    e.reasons.append({"source": "location-evidence", "why": f"보행 네트워크 OA-21208 {w[1]} 링크 {w[2]}가 {round(d)}m 안이다(출입구 쪽 길 후보)", "ref": "OA-21208"})
                    counts["OA-21208"] = counts.get("OA-21208", 0) + 1
            if t_under is not None:
                d, i = t_under.query(p)
                u = self.under[i]
                if d <= 400 and norm(re.sub(r"\(.*\)", "", u[1] or "")) and norm(re.sub(r"\(.*\)", "", u[1] or "")) in {norm(re.sub(r"역$", "", v)) for v in e.vset()} | set(e.vset()):
                    e.reasons.append({"source": "location-evidence", "why": f"지하철역 연계 지하도 OA-21213에 '{u[1]}' 역이 있다", "ref": "OA-21213"})
                    counts["OA-21213"] = counts.get("OA-21213", 0) + 1
            for v in e.vset():
                hit = trail_tok.get(v)
                if hit and len(v) >= 3 and e.tier <= 2:
                    e.reasons.append({"source": "location-evidence", "why": f"서울둘레길 {hit[0]}코스({hit[2]})에 적힌 이름이다", "ref": "OA-22438"})
                    counts["OA-22438"] = counts.get("OA-22438", 0) + 1
                    break
        self.report["evidence"] = {k: v for k, v in counts.items() if isinstance(k, str)}
        return counts

    # ---------- 도보·지하철
    def paths(self):
        base = SEOUL / "seoul-open"
        for rel, namecol in (("OA-21211/서울시 지하철 출입구 리프트 위치정보.csv", "지하철역명"), ("OA-21212/서울시 지하철역 엘리베이터 위치정보.csv", "지하철역명")):
            with self.tr.read("seoul/seoul-open/" + rel, LAYER) as r:
                for row in self._csv(base / rel):
                    r.row()
                    m = re.search(r"POINT\(([\d.]+) ([\d.]+)\)", row.get("노드 WKT", ""))
                    if not m:
                        continue
                    ll = [float(m.group(1)), float(m.group(2))]
                    if self._in(ll):
                        r.in_zone()
                        nm = (row.get(namecol) or "").strip()
                        if nm and not any(c.names[0] == nm + "역" for c in self.out if c.reasons[0]["source"] == "metro-gate"):
                            self._add(r, namecol, nm if nm.endswith("역") else nm + "역", ll, "metro-gate", f"서울시 지하철 출입구·엘리베이터({rel.split('/')[0]}) 역명", 2, kind="건물", ref=rel.split("/")[0])
            self._count(rel, r)
        for rel in ("OA-21208/서울시 자치구별 도보 네트워크 공간정보.csv", "OA-21213/서울시 지하철역 연계 지하도 공간정보.csv"):
            with self.tr.read("seoul/seoul-open/" + rel, LAYER) as r:
                for row in self._csv(base / rel):
                    r.row()
                    m = re.search(r"(?:POINT\(|LINESTRING\()([\d.]+) ([\d.]+)", (row.get("노드 WKT") or "") + (row.get("링크 WKT") or ""))
                    if m and self._in([float(m.group(1)), float(m.group(2))]):
                        r.in_zone()
                        ll = [float(m.group(1)), float(m.group(2))]
                        if "OA-21208" in rel:
                            self.walk.append((ll, row.get("읍면동명"), row.get("링크 ID")))
                        else:
                            self.under.append((ll, row.get("지하철역명"), row.get("읍면동명")))
            self._count(rel, r)
        for rel in ("OA-21247/서울시 한양도성 순성길 6개구간 정보(국문).csv", "OA-22438/서울둘레길 코스정보.csv"):
            with self.tr.read("seoul/seoul-open/" + rel, LAYER) as r:
                for row in self._csv(base / rel):
                    r.row()
                    m = re.search(r"([\d.]+) ([\d.]+)", row.get("구간정보") or "")
                    if m and self._in([float(m.group(2)), float(m.group(1))]):
                        r.in_zone()
                    if "OA-22438" in rel:
                        toks = [t.strip() for t in re.split(r"[,/]", (row.get("세부코스명") or "") + "," + (row.get("시작 위치") or "") + "," + (row.get("종료 위치") or "")) if t.strip()]
                        self.trails.append((row.get("둘레길 번호"), toks, row.get("둘레길 명")))
            self._count(rel, r)
        with self.tr.read("seoul/national/15109298.bin", LAYER) as r, zipfile.ZipFile(SEOUL / "national/15109298.bin") as z:
            r.row(len([n for n in z.namelist() if n.lower().endswith(".shp")]))
        self._count("15109298", r)

    @staticmethod
    def _csv(p):
        b = Path(p).read_bytes()
        for enc in ("utf-8-sig", "cp949"):
            try:
                return list(csv.DictReader(io.StringIO(b.decode(enc))))
            except UnicodeDecodeError:
                continue
        return list(csv.DictReader(io.StringIO(b.decode("cp949", "replace"))))

    # ---------- 공원
    def parks(self):
        base = SEOUL / "seoul-open"
        rel = "OA-394/서울시 주요 공원현황(2026 하반기).xlsx"
        with self.tr.read("seoul/seoul-open/" + rel, LAYER) as r:
            wb = openpyxl.load_workbook(base / rel, read_only=True)
            head = None
            for row in wb.worksheets[0].iter_rows(values_only=True):
                if head is None:
                    if row and "공원명" in row:
                        head = row
                    continue
                r.row()
                d = dict(zip(head, row))
                ll = [d.get("X좌표(WGS84)"), d.get("Y좌표(WGS84)")]
                if not all(isinstance(v, (int, float)) for v in ll) or not self._in(ll):
                    continue
                r.in_zone()
                self._add(r, "공원명", d.get("공원명"), ll, "parks", "서울시 주요 공원현황 OA-394", 2, kind="공원", official={"homepage": d.get("바로가기"), "image": d.get("안내도"), "address": d.get("공원주소"), "opened": str(d.get("개원일") or "")}, ref="OA-394")
        self._count(rel, r)
        for rel, field, tier in (("OA-15529/UPIS_SHP_ZON216.zip", "LABEL", 3), ("OA-21129/533_UQ153_도시계획시설(공간시설)_202609.zip", "DGM_NM", 3), ("OA-21135/561_UQ142_용도구역(도시자연공원구역)_202609.zip", "DGM_NM", 2)):
            self._shp_zip(base / rel, "seoul/seoul-open/" + rel, field, lambda n: n, "parks", f"{rel.split('/')[0]} 공원·녹지 {field}", tier, "공원")
        rel = "standard/std-15012890.json"
        with self.tr.read("seoul/" + rel, LAYER) as r:
            for d in json.loads((SEOUL / rel).read_text()):
                r.row()
                try:
                    ll = [float(d["경도"]), float(d["위도"])]
                except (KeyError, ValueError):
                    continue
                if self._in(ll):
                    r.in_zone()
                    self._add(r, "공원명", d.get("공원명"), ll, "parks", f"전국도시공원 표준데이터 {d.get('공원구분')}", 2, kind="공원", ref="std-15012890")
        self._count(rel, r)

    def _shp_zip(self, path, ref, field, fn, src, why, tier, kind=None, transform=None):
        transform = transform or T5174
        with self.tr.read(ref, LAYER) as r, zipfile.ZipFile(path) as z:
            shp = next(n for n in z.namelist() if n.lower().endswith(".shp"))
            b = shp[:-4]
            rd = shapefile.Reader(shp=io.BytesIO(z.read(b + ".shp")), dbf=io.BytesIO(z.read(b + ".dbf")), shx=io.BytesIO(z.read(b + ".shx")), encoding="cp949")
            for sr in rd.iterShapeRecords():
                r.row()
                if not sr.shape.points:
                    continue
                ll = list(transform(*center(sr.shape)))
                if not self._in(ll):
                    continue
                r.in_zone()
                nm = fn((sr.record.as_dict().get(field) or "").strip())
                if "OA-21138" in ref:
                    step = max(1, len(sr.shape.points) // 60)
                    self.cul_lines.append(([list(transform(*p)) for p in sr.shape.points[::step]], sr.record.as_dict().get("LAYER")))
                self._add(r, field, nm, ll, src, why, tier, kind=kind, ref=ref.split("/")[2] if ref.count("/") > 1 else ref)
        self._count(ref, r)

    # ---------- 문화·역사
    def landmark_lists(self):
        base = SEOUL / "seoul-open"
        rel = "OA-22579/서울시 야경명소 정보.csv"
        with self.tr.read("seoul/seoul-open/" + rel, LAYER) as r:
            for d in self._csv(base / rel):
                r.row()
                try:
                    ll = [float(d["경도"]), float(d["위도"])]
                except (KeyError, ValueError):
                    continue
                if self._in(ll):
                    r.in_zone()
                    self._add(r, "장소명", d["장소명"], ll, "night-sights", f"서울시 야경명소 OA-22579 ({d.get('분류')})", 1, kind="건물", official={"homepage": d.get("홈페이지 URL") or None, "image": None, "address": d.get("주소")}, ref="OA-22579")
        self._count(rel, r)
        self._shp_zip(base / "OA-20961/534_UQ155_도시계획시설(공공문화체육시설)_202609.zip", "seoul/seoul-open/OA-20961/534_UQ155_도시계획시설(공공문화체육시설)_202609.zip", "DGM_NM", lambda n: n, "facility-plan", "서울시 도시계획시설(공공문화체육시설) OA-20961", 2)
        self._shp_zip(base / "OA-21137/544_CUL211_문화재지정구역_202609.zip", "seoul/seoul-open/OA-21137/544_CUL211_문화재지정구역_202609.zip", "LAYER", lambda n: re.sub(r"^.*?제\d+호_", "", n), "heritage-area", "문화재 지정구역 OA-21137", 1, "유적")
        self._shp_zip(base / "OA-21138/545_CUL210_문화재지정구역(선형)_202609.zip", "seoul/seoul-open/OA-21138/545_CUL210_문화재지정구역(선형)_202609.zip", "LAYER", lambda n: "" if n == "문화재지정지역" else n, "heritage-area", "문화재 지정구역(선형) OA-21138", 1, "유적")
        rel = "OA-21232/서울시 역사마스터 정보.csv"
        with self.tr.read("seoul/seoul-open/" + rel, LAYER) as r:
            for d in self._csv(base / rel):
                r.row()
                try:
                    ll = [float(d["경도"]), float(d["위도"])]
                except (KeyError, ValueError):
                    continue
                if self._in(ll):
                    r.in_zone()
                    nm = d["역사명"].strip()
                    self._add(r, "역사명", nm if nm.endswith("역") else nm + "역", ll, "stations", f"서울시 역사마스터 OA-21232 ({d.get('호선')})", 2, kind="건물", ref="OA-21232")
        self._count(rel, r)
        for rel, field, why, tier in (("std-15013109.json", "도서관명", "전국도서관 표준데이터", 2), ("std-15017323.json", "시설명", "전국박물관미술관 표준데이터", 2), ("std-15021141.json", "관광지명", "전국관광지 표준데이터", 1)):
            with self.tr.read("seoul/standard/" + rel, LAYER) as r:
                for d in json.loads((SEOUL / "standard" / rel).read_text()):
                    r.row()
                    try:
                        ll = [float(d["경도"]), float(d["위도"])]
                    except (KeyError, ValueError):
                        continue
                    if self._in(ll):
                        r.in_zone()
                        self._add(r, field, d.get(field) or d.get("박물관미술관명") or d.get("시설명"), ll, "standard", f"{why} {rel[4:-5]}", tier, kind="건물", official={"homepage": d.get("홈페이지주소") or None, "image": None, "address": d.get("소재지도로명주소")}, ref=rel)
            self._count(rel, r)

    # ---------- 장소 후보(단일 출처)와 manifest
    def place_candidates(self):
        for f in sorted((SEOUL / "places").glob("*-single-source.json")):
            with self.tr.read(f"seoul/places/{f.name}", LAYER) as r:
                for d in json.loads(f.read_text()):
                    r.row()
                    ll = [d["lon"], d["lat"]]
                    if self._in(ll):
                        r.in_zone()
                        if d["kind"] in ("landmark", "park"):
                            self._add(r, "name", d["name"], ll, "single-source", f"장소 후보 단일 출처({d['source']} {d['id']})", 3, kind="공원" if d["kind"] == "park" else None, ref=f.name)
            self._count(f.name, r)
        for f in sorted((SEOUL / "places").glob("*-manifest.json")):
            with self.tr.read(f"seoul/places/{f.name}", LAYER) as r:
                d = json.loads(f.read_text())
                r.row()
                r.in_zone()
                r.adopt("zone")
            self._count(f.name, r)

    def run(self):
        self.ngii()
        self.stops_names()
        self.paths()
        self.parks()
        self.landmark_lists()
        self.place_candidates()
        return self.out
