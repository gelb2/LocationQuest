"""건축물대장 표제부 (서울 OA-22424, 열린데이터광장) and 기본개요 (OA-22422) as one lookup by parcel number.

The register has no coordinates. A row is placed by its parcel: 법정동 code (from the V-World rows, which list the same dong
names), 대지구분, 본번, 부번 give the 19 digit number the V-World rows carry in A2. 기본개요 adds the building's name by
the register's own serial number, and the name of a complex by the parent serial."""
import csv
import json
import sqlite3

from . import shp, vworld
from .paths import OUT, REGISTER_MAIN, REGISTER_OVERVIEW, VWORLD

DB = OUT / "work" / "register.sqlite"
LAND = {"대지": "1", "산": "2", "블록": "3"}
COLUMNS = ("serial", "pnu", "block", "role", "kind", "footprint", "total", "floors", "basement", "height", "structure",
           "structure_note", "use", "use_note", "roof", "roof_note", "permit", "start", "approved", "households", "road",
           "road_main", "road_sub", "lot_address", "elevators", "name", "complex", "collected", "extra", "outer_lots")


def dong_codes():
    """'서울특별시 종로구 통의동' -> '1111010600' from the V-World rows (A4 and A3)."""
    sf = shp.open_folder(VWORLD)
    found = {}
    for row in range(len(sf)):
        rec = sf.record(row, ("A3", "A4"))
        if rec["A4"] and rec["A3"] and rec["A4"] not in found:
            found[rec["A4"]] = rec["A3"]
    return found


def to_number(text, cast=float):
    try:
        return cast(float(text))
    except ValueError:
        return 0


def table(path):
    with path.open(encoding="cp949", errors="replace", newline="") as stream:
        reader = csv.reader(stream)
        header = next(reader)
        index = {name: i for i, name in enumerate(header)}
        yield index
        yield from reader


def names():
    """serial -> (name, parent serial) for every register row of 기본개요 that has a name or a parent."""
    found, children, outer = {}, {}, {}
    rows = table(REGISTER_OVERVIEW)
    index = next(rows)
    serial, parent, kind, name = (index[k] for k in ("건축물대장일련번호", "상위건축물대장일련번호", "대장종류코드명", "건물명"))
    lots = index["외필지수"]
    for row in rows:
        if len(row) <= name:
            continue
        if row[lots] not in ("", "0") and row[kind] != "전유부":
            outer[row[serial]] = int(float(row[lots] or 0))
        label = row[name].strip()
        if row[kind] == "전유부":
            # An exclusive part carries the name of its building, so a building without a name of its own can take it.
            if label and row[parent] and row[parent] not in children:
                children[row[parent]] = label
            continue
        found[row[serial]] = (label, row[parent])
    return found, children, outer


EXTRA = (  # the register columns beyond the ones a fact is chosen from: sizes, annexes, lifts, parking, households, grades, quake design
    ("lot_area", "대지면적"), ("coverage", "건폐율"), ("far", "용적률"), ("far_area", "용적률산정연면적"), ("total_all", "총동연면적"), ("annex_count", "부속건축물수"),
    ("annex_area", "부속건축물면적"), ("emergency_lifts", "비상용승강기수"), ("families", "가구수"), ("units", "호수"), ("special_name", "특수지명"),
    ("block_no", "블록번호"), ("lot_no", "로트번호"), ("start", "착공일자"), ("indoor_mech_n", "옥내기계식대수"), ("indoor_mech_m2", "옥내기계식면적"),
    ("outdoor_mech_n", "옥외기계식대수"), ("outdoor_mech_m2", "옥외기계식면적"), ("indoor_self_n", "옥내자주식대수"), ("indoor_self_m2", "옥내자주식면적"),
    ("outdoor_self_n", "옥외자주식대수"), ("outdoor_self_m2", "옥외자주식면적"), ("energy", "에너지효율등급값"), ("energy_saving", "에너지절감률"), ("epi", "EPI점수"),
    ("eco", "친환경건축물등급값"), ("eco_score", "친환경건축물인증점수"), ("smart", "지능형건축물등급값"), ("smart_score", "지능형건축물인증점수"),
    ("seismic", "내진설계적용여부"), ("seismic_note", "내진능력내용"), ("ledger_kind", "대장종류코드명"), ("ledger", "대장구분코드명"), ("road_ground", "새주소지상지하구분코드명"),
)


def extra_of(row, ix):
    """The columns of EXTRA that have a value, numbers as numbers."""
    out = {}
    for key, column in EXTRA:
        text = row[ix[column]].strip()
        if text in ("", "0", "0.0", "0.00"):
            continue
        try:
            out[key] = float(text) if "." in text else int(text)
        except ValueError:
            out[key] = text
    return out


def build(path=DB):
    codes = dong_codes()
    named, children, outer = names()
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        path.unlink()
    db = sqlite3.connect(path)
    db.execute(f"create table register ({', '.join(COLUMNS)})")
    rows = table(REGISTER_MAIN)
    ix = next(rows)
    count = lost = 0
    batch = []
    for row in rows:
        town = codes.get(f"{row[ix['시군구코드명']]} {row[ix['법정동코드명']]}")
        if not town or row[ix["대지구분코드명"]] not in LAND:
            lost += 1
            continue
        pnu = town + LAND[row[ix["대지구분코드명"]]] + row[ix["주지번"]].zfill(4) + row[ix["부지번"]].zfill(4)
        serial = row[ix["건축물대장일련번호"]]
        own, parent = named.get(serial, ("", ""))
        batch.append((
            serial, pnu, row[ix["동명"]].strip(), row[ix["주부속구분코드명"]], row[ix["대장종류코드명"]],
            to_number(row[ix["건축면적"]]), to_number(row[ix["연면적"]]), to_number(row[ix["지상층수"]], int),
            to_number(row[ix["지하층수"]], int), to_number(row[ix["높이"]]), row[ix["구조코드명"]], row[ix["기타구조정보"]].strip(),
            row[ix["주용도코드명"]], row[ix["기타용도내용"]].strip(), row[ix["지붕코드명"]], row[ix["기타지붕명"]].strip(),
            row[ix["허가일자"]], row[ix["착공일자"]], row[ix["사용승인일자"]], to_number(row[ix["세대수"]], int),
            row[ix["새주소도로코드명"]], row[ix["새주소주지번"]], row[ix["새주소부지번"]], row[ix["대지위치"]],
            to_number(row[ix["승용승강기수"]], int), own or children.get(serial, ""), named.get(parent, ("", ""))[0] if parent else "",
            row[ix["데이터수집일"]][:10], json.dumps(extra_of(row, ix), ensure_ascii=False, separators=(",", ":")), outer.get(serial, 0)))
        count += 1
        if len(batch) >= 50000:
            db.executemany(f"insert into register values ({','.join('?' * len(COLUMNS))})", batch)
            batch = []
    db.executemany(f"insert into register values ({','.join('?' * len(COLUMNS))})", batch)
    db.execute("create index by_pnu on register (pnu)")
    db.commit()
    db.close()
    return count, lost


class Register:
    def __init__(self, path=DB):
        self.db = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
        self.db.row_factory = sqlite3.Row

    def parcel(self, pnu):
        rows = [dict(row) for row in self.db.execute("select * from register where pnu=?", (pnu,))]
        for row in rows:
            row["extra"] = json.loads(row["extra"] or "{}")
        return rows
