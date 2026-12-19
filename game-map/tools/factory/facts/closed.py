"""서울시 폐쇄말소대장 표제부 (OA-22432): the register's rows of buildings whose ledger was closed or erased, by parcel.

A ledger closed because the parcel number changed, the ledger was converted or merged (지번변경·전환·합병·표시변경에 의한 폐쇄) belongs to a building that
stands; only 말소 and 폐쇄 (a pulled-down or lost building) count as the building being gone."""
import csv
import sqlite3

from . import register
from .paths import OUT, SEOUL

SOURCE = SEOUL / "factory" / "sources" / "downloads" / "seoul-open" / "OA-22432" / "서울시 폐쇄말소대장 표제부.csv"
DB = OUT / "work" / "closed.sqlite"
GONE = ("말소", "폐쇄")
COLUMNS = ("serial", "pnu", "block", "role", "kind", "closed", "approved", "floors", "footprint", "height", "use")


def build(path=DB):
    codes = register.dong_codes()
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        path.unlink()
    db = sqlite3.connect(path)
    db.execute(f"create table closed ({', '.join(COLUMNS)})")
    rows = register.table(SOURCE)
    ix = next(rows)
    batch, count, lost = [], 0, 0
    for row in rows:
        town = codes.get(f"{row[ix['시군구코드명']]} {row[ix['법정동코드명']]}")
        if not town or row[ix["대지구분코드명"]] not in register.LAND:
            lost += 1
            continue
        pnu = town + register.LAND[row[ix["대지구분코드명"]]] + row[ix["주지번"]].zfill(4) + row[ix["부지번"]].zfill(4)
        batch.append((row[ix["건축물대장일련번호"]], pnu, row[ix["동명"]].strip(), row[ix["주부속구분코드명"]], row[ix["폐쇄말소구분코드명"]], row[ix["폐쇄말소일자"]],
                      row[ix["사용승인일자"]], register.to_number(row[ix["지상층수"]], int), register.to_number(row[ix["건축면적"]]), register.to_number(row[ix["높이"]]),
                      row[ix["주용도코드명"]]))
        count += 1
        if len(batch) >= 50000:
            db.executemany(f"insert into closed values ({','.join('?' * len(COLUMNS))})", batch)
            batch = []
    db.executemany(f"insert into closed values ({','.join('?' * len(COLUMNS))})", batch)
    db.execute("create index closed_pnu on closed (pnu)")
    db.commit()
    db.close()
    return count, lost


class Closed:
    def __init__(self, path=DB):
        self.db = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
        self.db.row_factory = sqlite3.Row

    def parcel(self, pnu):
        return [dict(r) for r in self.db.execute("select * from closed where pnu=?", (pnu,))]
