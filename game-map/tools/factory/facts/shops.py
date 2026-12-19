"""소상공인시장진흥공단 상가(상권)정보 2026-09 (data.go.kr 15083033), Seoul rows: shop name, trade category, floor, address,
the shop's point, and the building management number whose first 19 digits are the parcel number."""
import csv
import io
import re
import sqlite3
from zipfile import ZipFile

from pyproj import Transformer

from .paths import OUT, SHOPS

DB = OUT / "work" / "shops.sqlite"
COLUMNS = ("id", "pnu", "mgmt", "name", "branch", "cat1", "cat2", "cat3", "cat3_code", "building_name", "road_address",
           "floor_text", "floor", "unit", "x", "y", "lon", "lat")
TO_GRID = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True)


def storey(text):
    """Floor as a number: 1, 2, ... above ground, -1, -2 below; None when the text is empty or not a floor."""
    text = (text or "").strip()
    if re.fullmatch(r"\d{1,2}", text):
        return int(text)
    match = re.fullmatch(r"(?:B|지하|-)\s*(\d{1,2})", text)
    return -int(match.group(1)) if match else None


def build(path=DB):
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        path.unlink()
    db = sqlite3.connect(path)
    db.execute(f"create table shop ({', '.join(COLUMNS)})")
    with ZipFile(SHOPS) as archive:
        name = next(n for n in archive.namelist() if "_서울_" in n and n.endswith(".csv"))
        with archive.open(name) as raw:
            reader = csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig", newline=""))
            batch, count = [], 0
            for row in reader:
                try:
                    lon, lat = float(row["경도"]), float(row["위도"])
                except ValueError:
                    continue
                x, y = TO_GRID.transform(lon, lat)
                batch.append((row["상가업소번호"], row["지번코드"], row["건물관리번호"], row["상호명"].strip(), row["지점명"].strip(),
                              row["상권업종대분류명"], row["상권업종중분류명"], row["상권업종소분류명"], row["상권업종소분류코드"],
                              row["건물명"].strip(), row["도로명주소"], row["층정보"].strip(), storey(row["층정보"]), row["호정보"].strip(),
                              round(x, 2), round(y, 2), lon, lat))
                count += 1
                if len(batch) >= 50000:
                    db.executemany(f"insert into shop values ({','.join('?' * len(COLUMNS))})", batch)
                    batch = []
            db.executemany(f"insert into shop values ({','.join('?' * len(COLUMNS))})", batch)
    db.execute("create index shop_pnu on shop (pnu)")
    db.commit()
    db.close()
    return count


class Shops:
    def __init__(self, path=DB):
        self.db = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
        self.db.row_factory = sqlite3.Row

    def parcel(self, pnu):
        return [dict(row) for row in self.db.execute("select * from shop where pnu=?", (pnu,))]

    def near(self, west, south, east, north):
        """Shops whose point lies in the box (for buildings that have no parcel match)."""
        return [dict(row) for row in self.db.execute("select * from shop where x between ? and ? and y between ? and ?", (west, east, south, north))]
