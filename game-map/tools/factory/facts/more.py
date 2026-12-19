"""The other Seoul building files the facts step reads (EDITOR-PLAN 21.2 step 7 and the registry groups solar-2018, gba, permits, apartments,
closed-register names, redevelopment): lookups by parcel, and point/polygon shards by tile.

  permits       OA-22404 기본개요, OA-22405 동별, OA-22406 층별: 착공·사용승인 날짜, 건축구분, 면적, 용도, 지상 최고층
  apartments    15106861 단지, 15106866 동: 단지 이름, 동 이름, 세대수, 동마다 지상층수
  closed names  OA-22430 폐쇄말소대장 기본개요: the name of a building whose ledger was closed
  solar-2018    OA-15944 건물 태양에너지 등급도: floors, a point per building (EPSG:5179)
  gba           GlobalBuildingAtlas parquet: a height per outline (the last step for a height)
  redevelopment OA-22712 UQ120 polygons, OA-22253 / OA-23112 / OA-23113 project lists (dong + lot)"""
import csv
import gzip
import io
import json
import re
import sqlite3
import zipfile

import numpy as np
from pyproj import Transformer

from . import register, shards
from .paths import OUT, SEOUL

DL = SEOUL / "factory" / "sources" / "downloads"
DB = OUT / "work" / "more.sqlite"
TO_GRID = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True)
FROM_5179 = Transformer.from_crs("EPSG:5179", "EPSG:5186", always_xy=True)
FROM_5174 = Transformer.from_crs("EPSG:5174", "EPSG:5186", always_xy=True)
SOLAR, GBA, REDEV = "solar", "gba", "redev"
PERMIT_FILES = (DL / "seoul-open/OA-22404/서울시 건축인허가 기본개요.csv", DL / "seoul-open/OA-22405/서울시 건축인허가 동별개요.csv", DL / "seoul-open/OA-22406/서울시 건축인허가 층별개요.csv")
APT_FILES = (DL / "public-data/15106861.bin", DL / "public-data/15106866.bin")
CLOSED_BASIC = DL / "seoul-open/OA-22430/서울시 폐쇄말소대장 기본개요.csv"
SOLAR_FILE = DL / "seoul-open/OA-15944/건물_태양에너지_등급도(2018년).zip"
GBA_FILE = DL / "gba/e125_n40_e130_n35.parquet"
UQ120 = DL / "seoul-open/OA-22712/532_UQ120_도시계획사업(서울플랜 )_202609.zip"
REDEV_LISTS = (DL / "seoul-open/OA-22253/서울시 정비사업 데이터(2021년).csv", DL / "seoul-open/OA-23112/서울시 도시계획사업(서울플랜 ) 정비사업 현황.csv",
               DL / "seoul-open/OA-23113/서울시 도시계획사업(서울플랜 ) 소규모정비사업 현황.csv")
STAGES = ("이주", "철거", "착공", "준공")  # the project stages that mean the old buildings are going or gone


def read_csv(path, encoding="cp949"):
    with open(path, encoding=encoding, errors="replace", newline="") as stream:
        yield from csv.DictReader(stream)


def to_float(text):
    try:
        return float(str(text).replace(",", ""))
    except ValueError:
        return 0.0


def pnu_of(codes, row, town_key="시군구코드명", dong_key="법정동코드명", land_key="대지구분코드명"):
    code = codes.get(f"{row[town_key].strip()} {row[dong_key].strip()}")
    land = register.LAND.get(row[land_key].strip())
    if not code or not land:
        return None
    return code + land + row["주지번"].zfill(4) + row["부지번"].zfill(4)


def build(path=DB):
    codes = register.dong_codes()
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        path.unlink()
    db = sqlite3.connect(path)
    counts = {}
    db.execute("create table permit (serial, pnu, kind, name, permit, start, approved, footprint, total, use, households, floors, structure, roof)")
    main, dongs, floors = PERMIT_FILES
    by_serial, n = {}, 0
    for row in read_csv(main):
        pnu = pnu_of(codes, row)
        if pnu:
            by_serial[row["허가대장일련번호"]] = [row["허가대장일련번호"], pnu, row["건축구분코드명"], row["건물명"].strip(), row["건축허가일자"], row["실제착공일자"], row["사용승인일자"],
                                                  to_float(row["건축면적"]), to_float(row["연면적"]), row["주용도코드명"], int(to_float(row["세대수"])), 0, "", ""]
            n += 1
    counts["permits"] = n
    top, structure = {}, {}
    for row in read_csv(floors):
        if row["층구분코드명"].strip() == "지상":
            number = int(to_float(row["층번호"]))
            serial = row["허가대장일련번호"]
            top[serial] = max(top.get(serial, 0), number)
    for row in read_csv(dongs):
        structure.setdefault(row["허가대장일련번호"], (row["구조코드명"], row["지붕코드명"]))
    for serial, item in by_serial.items():
        item[11] = top.get(serial, 0)
        item[12], item[13] = structure.get(serial, ("", ""))
    db.executemany("insert into permit values (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", by_serial.values())
    db.execute("create index permit_pnu on permit (pnu)")
    # apartments
    db.execute("create table apt_complex (complex, pnu, name_gov, name_ledger, kind, dongs, households, approved, road)")
    db.execute("create table apt_dong (complex, name_gov, name_ledger, floors)")
    n = 0
    with open(APT_FILES[0], encoding="cp949", errors="replace", newline="") as stream:
        rows = [(r["단지고유번호"].strip(), r["필지고유번호"].strip(), r["단지명_공시가격"], r["단지명_건축물대장"], r["단지종류"], int(to_float(r["동수"])), int(to_float(r["세대수"])),
                 r["사용승인일"], r["도로명주소"]) for r in csv.DictReader(stream)]
    db.executemany("insert into apt_complex values (?,?,?,?,?,?,?,?,?)", rows)
    counts["apartments"] = len(rows)
    with open(APT_FILES[1], encoding="cp949", errors="replace", newline="") as stream:
        rows = [(r["단지고유번호"].strip(), r["동명_공시가격"], r["동명_건축물대장"], int(to_float(r["지상층수"]))) for r in csv.DictReader(stream)]
    db.executemany("insert into apt_dong values (?,?,?,?)", rows)
    counts["apartmentDongs"] = len(rows)
    db.execute("create index apt_pnu on apt_complex (pnu)")
    db.execute("create index apt_cx on apt_dong (complex)")
    # closed ledgers: names
    db.execute("create table closed_name (serial, name)")
    rows, n = [], 0
    for row in read_csv(CLOSED_BASIC):
        if row["건물명"].strip():
            rows.append((row["건축물대장일련번호"], row["건물명"].strip()))
    db.executemany("insert into closed_name values (?,?)", rows)
    db.execute("create index closed_serial on closed_name (serial)")
    counts["closedNames"] = len(rows)
    # redevelopment project lists: (dong, main lot) -> project, stage
    db.execute("create table redev (dong, lot, project, stage, source)")
    db.execute("create table stage_code (code, name)")
    stage_rows = {}
    rows = []
    for row in read_csv(REDEV_LISTS[0]):
        rows.append((row["법정동명"].strip(), str(int(to_float(row["번"]))), row["정비 구역명"], row["시행단계"], "OA-22253"))
    for path_, label in ((REDEV_LISTS[1], "OA-23112"), (REDEV_LISTS[2], "OA-23113")):
        for row in read_csv(path_):
            m = re.match(r"(\S+동\d*가?)\s+(\d+)", row["사업위치"].strip())
            stage_rows[row["추진단계 코드"].strip()] = row["추진단계 코드명"].strip()
            if m:
                rows.append((m.group(1), m.group(2), row["사업명칭"], row["추진단계 코드명"], label))
    try:
        for row in read_csv(DL / "seoul-open/OA-20281/서울시 도시계획 정비사업 현황.csv", "utf-16"):
            m = re.match(r"(\S+동\d*가?)\s+(\d+)", (row.get("위치명") or "").strip())
            if m:
                rows.append((m.group(1), m.group(2), row.get("지역명") or row.get("위치명"), "", "OA-20281"))
    except UnicodeError:
        pass
    db.executemany("insert into redev values (?,?,?,?,?)", rows)
    db.execute("create index redev_k on redev (dong, lot)")
    db.executemany("insert into stage_code values (?,?)", stage_rows.items())
    counts["redevelopmentRows"] = len(rows)
    db.commit()
    db.close()
    return counts


class More:
    def __init__(self, path=DB):
        self.db = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
        self.db.row_factory = sqlite3.Row

    def permits(self, pnu):
        return [dict(r) for r in self.db.execute("select * from permit where pnu=?", (pnu,))]

    def apartments(self, pnu):
        out = []
        for c in self.db.execute("select * from apt_complex where pnu=?", (pnu,)):
            c = dict(c)
            c["dongList"] = [dict(r) for r in self.db.execute("select * from apt_dong where complex=?", (c["complex"],))]
            out.append(c)
        return out

    def closed_names(self, serials):
        names = []
        for serial in serials:
            names += [r[0] for r in self.db.execute("select name from closed_name where serial=?", (serial,))]
        return names

    def stage_names(self):
        return {r[0]: r[1] for r in self.db.execute("select code, name from stage_code")}

    def redevelopment(self, dong, lot):
        return [dict(r) for r in self.db.execute("select * from redev where dong=? and lot=?", (dong, lot))]


def cut_solar():
    spill = shards.Spill(SOLAR)
    kept = 0
    with zipfile.ZipFile(SOLAR_FILE) as z, z.open(z.namelist()[0]) as raw:
        reader = csv.DictReader(io.TextIOWrapper(raw, encoding="cp949", errors="replace", newline=""), delimiter=";")
        for row in reader:
            try:
                x, y = FROM_5179.transform(float(row["x좌표"]), float(row["y좌표"]))
            except ValueError:
                continue
            if not (180000 < x < 230000 and 530000 < y < 570000):
                continue
            spill.add(x, y, x, y, {"x": round(x, 2), "y": round(y, 2), "floors": int(to_float(row["층수"])), "height": to_float(row["건물높이"]), "area": round(to_float(row["건물면적"]), 1),
                                   "name": row["건물명"].strip()})
            kept += 1
    spill.close()
    return kept


def cut_gba():
    import pyarrow.compute as pc
    import pyarrow.parquet as pq
    import shapely
    spill = shards.Spill(GBA)
    kept = 0
    f = pq.ParquetFile(GBA_FILE)
    for group in range(f.num_row_groups):
        table = f.read_row_group(group, columns=["id", "height", "bbox", "geometry"])
        bbox = table["bbox"]
        mask = pc.and_(pc.and_(pc.greater_equal(pc.struct_field(bbox, "xmin"), 126.7), pc.less_equal(pc.struct_field(bbox, "xmax"), 127.25)),
                       pc.and_(pc.greater_equal(pc.struct_field(bbox, "ymin"), 37.4), pc.less_equal(pc.struct_field(bbox, "ymax"), 37.75)))
        if not pc.any(mask).as_py():
            continue
        for item in table.filter(mask).to_pylist():
            geom = shapely.from_wkb(item["geometry"])
            if geom.is_empty:
                continue
            geom = shapely.transform(geom, lambda c: np.column_stack(TO_GRID.transform(c[:, 0], c[:, 1])))
            parts = geom.geoms if geom.geom_type == "MultiPolygon" else [geom]
            ring = np.round(np.array(parts[0].exterior.coords), 2).tolist()
            west, south, east, north = geom.bounds
            spill.add(west, south, east, north, {"id": str(item["id"]), "height": round(float(item["height"] or 0), 2), "ring": ring})
            kept += 1
    spill.close()
    return kept


def cut_redevelopment():
    from . import shp
    from .vworld import polygons
    spill = shards.Spill(REDEV)
    sf, _ = shp.open_zip(UQ120, "UQ120")
    names = [f for f in sf.fields if not f.startswith("SHAPE")]
    kept = 0
    for index in range(len(sf)):
        kind, bbox, parts = sf.shape(index)
        if kind != 5:
            continue
        found = [[np.round(np.column_stack(FROM_5174.transform(o[:, 0], o[:, 1])), 2).tolist(), []] for o, _h in polygons(parts)]
        if not found:
            continue
        xs = [p[0] for ring, _ in found for p in ring]
        ys = [p[1] for ring, _ in found for p in ring]
        rec = sf.record(index, names)
        spill.add(min(xs), min(ys), max(xs), max(ys), {"id": rec.get("PRESENT_SN") or str(index), "name": rec.get("DGM_NM") or rec.get("PRESENT_SN"), "stage": rec.get("PROPEL_CD"), "p": found})
        kept += 1
    spill.close()
    return kept
