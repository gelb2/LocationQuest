"""Build address-book.sqlite, which turns a Seoul address into a position, from the files the map is built from.

Usage: game-map/.terrain-cache/venv/bin/python address_book.py <game-map/.terrain-cache/seoul> <output.sqlite>
Reads the cadastral map (every parcel and its number), the building register (road address to parcel), the building map
(names and codes of the 동) and OpenStreetMap (places with a Korean name, buildings with a road address). Nothing is downloaded.
Canon: SOURCE-PIPELINE-CANON.md, 장소의 자리.
"""
import csv
import mmap
from pathlib import Path
import re
import sqlite3
import struct
import sys

import osmium
from pyproj import Transformer
from shapely.geometry import Polygon

BACK = Transformer.from_crs("EPSG:5186", "EPSG:4326", always_xy=True).transform
# OpenStreetMap names left out: offices, stops and administrative borders.
SKIPPED = ("office", "boundary", "route", "public_transport")
KINDS = ("natural", "tourism", "historic", "leisure", "waterway", "man_made", "railway", "amenity", "highway", "shop", "building")


def table(path, wanted):
    """The rows of a .dbf file as lists of the wanted columns, in the order of the file."""
    with path.open("rb") as stream, mmap.mmap(stream.fileno(), 0, access=mmap.ACCESS_READ) as data:
        count, header, length = struct.unpack("<IHH", data[4:12])
        fields, offset, start = {}, 32, 1
        while data[offset] != 13:
            width = data[offset + 16]
            fields[data[offset:offset + 11].split(b"\0")[0].decode()] = (start, start + width)
            offset, start = offset + 32, start + width
        for row in range(count):
            line = data[header + row * length:header + (row + 1) * length]
            yield [line[slice(*fields[name])].decode("cp949", "replace").replace("\0", "").strip() for name in wanted]


def outlines(path):
    """The largest ring of every shape of a .shp file, in the order of the file."""
    offsets = path.with_suffix(".shx").read_bytes()[100:]
    with path.open("rb") as stream, mmap.mmap(stream.fileno(), 0, access=mmap.ACCESS_READ) as shapes:
        for row in range(len(offsets) // 8):
            at = struct.unpack_from(">I", offsets, row * 8)[0] * 2 + 8
            if struct.unpack_from("<I", shapes, at)[0] != 5:
                yield None
                continue
            count, total = struct.unpack_from("<2I", shapes, at + 36)
            parts = [*struct.unpack_from(f"<{count}I", shapes, at + 44), total]
            rings = [[struct.unpack_from("<2d", shapes, at + 44 + 4 * count + 16 * i) for i in range(a, b)] for a, b in zip(parts, parts[1:])]
            yield max((Polygon(ring) for ring in rings if len(ring) > 3), key=lambda one: one.area, default=None)


def parcels(folder):
    best = {}
    for (pnu,), shape in zip(table(folder / "LSMD_CONT_LDREG_11_202612.dbf", ["PNU"]), outlines(folder / "LSMD_CONT_LDREG_11_202612.shp")):
        if shape is None or len(pnu) != 19 or shape.area <= best.get(pnu, (0,))[0]:
            continue
        point = shape.centroid if shape.contains(shape.centroid) else (shape if shape.is_valid else shape.buffer(0)).representative_point()
        best[pnu] = (shape.area, point.x, point.y)
    for pnu, (area, x, y) in best.items():
        longitude, latitude = BACK(x, y)
        yield pnu, round(latitude, 6), round(longitude, 6), round(area)


def bare(name):
    return re.sub(r"\([^)]*\)|[^0-9A-Za-z가-힣]", "", name).lower()


def names(path):
    for item in osmium.FileProcessor(str(path)).with_locations().with_areas():
        tags = item.tags
        name = bare(tags.get("name:ko") or tags.get("name") or "")
        street, number = (tags.get("addr:street") or "").replace(" ", ""), tags.get("addr:housenumber") or ""
        if street and re.fullmatch(r"\d+(-\d+)?", number) and (item.is_node() or item.is_area()):
            point = item.location if item.is_node() else next((node.location for ring in item.outer_rings() for node in ring), None)
            if point and point.valid():
                yield f"@{street} {number}", round(point.lat, 6), round(point.lon, 6), 0, "address"
        if len(name) < 2 or any(key in tags for key in SKIPPED) or tags.get("highway") == "bus_stop":
            continue
        if item.is_node():
            points = [item.location]
        elif item.is_area():
            points = [node.location for ring in item.outer_rings() for node in ring]
        elif item.is_way() and not item.is_closed():
            points = [node.location for node in item.nodes]
        else:
            continue
        points = [point for point in points if point.valid()]
        if points:
            lats, lons = [point.lat for point in points], [point.lon for point in points]
            yield name, round((min(lats) + max(lats)) / 2, 6), round((min(lons) + max(lons)) / 2, 6), round(max((max(lats) - min(lats)) * 111_000, (max(lons) - min(lons)) * 88_000)), next((key for key in KINDS if key in tags), "other")


def build(cache, output):
    part = output.with_suffix(".part")
    part.unlink(missing_ok=True)
    book = sqlite3.connect(part)
    book.executescript("""
        CREATE TABLE parcels (pnu TEXT PRIMARY KEY, lat REAL NOT NULL, lon REAL NOT NULL, area INTEGER NOT NULL) WITHOUT ROWID;
        CREATE TABLE dongs (gu TEXT NOT NULL, dong TEXT NOT NULL, code TEXT NOT NULL, lat REAL, lon REAL, PRIMARY KEY (gu, dong)) WITHOUT ROWID;
        CREATE TABLE roads (gu TEXT NOT NULL, road TEXT NOT NULL, main INTEGER NOT NULL, sub INTEGER NOT NULL, pnu TEXT NOT NULL, PRIMARY KEY (gu, road, main, sub)) WITHOUT ROWID;
        CREATE TABLE names (name TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL, span INTEGER NOT NULL, kind TEXT NOT NULL);""")
    book.executemany("INSERT INTO parcels VALUES (?, ?, ?, ?)", parcels(cache / "vworld/LSMD_CONT_LDREG_11_202612"))
    codes = {}
    for code, said in table(next((cache / "vworld/AL_D010_11_20261209").glob("*.dbf")), ["A3", "A4"]):
        words = said.split()
        if len(words) == 3 and len(code) == 10:
            codes[words[1], words[2]] = code
    book.executemany("INSERT INTO dongs SELECT ?, ?, ?, avg(lat), avg(lon) FROM parcels WHERE pnu >= ? AND pnu < ?", ((gu, dong, code, code, code + "a") for (gu, dong), code in codes.items()))

    def roads():
        with next((cache / "seoul-open/OA-22424").glob("*.csv")).open(encoding="cp949", errors="replace", newline="") as stream:
            for row in csv.DictReader(stream):
                gu, road, main, sub = row["시군구코드명"].split()[-1], row["새주소도로코드명"].strip(), row["새주소주지번"], row["새주소부지번"]
                code = codes.get((gu, row["법정동코드명"]))
                if code and road and main.isdigit() and row["주부속구분코드명"] == "주건축물":
                    yield gu, road, int(main), int(sub or 0), code + ("2" if row["대지구분코드명"] == "산" else "1") + row["주지번"].zfill(4) + row["부지번"].zfill(4)
    book.executemany("INSERT OR IGNORE INTO roads VALUES (?, ?, ?, ?, ?)", roads())
    book.executemany("INSERT INTO names VALUES (?, ?, ?, ?, ?)", names(next((cache / "osm").glob("seoul-*.osm.pbf"))))
    book.execute("CREATE INDEX names_name ON names (name)")
    book.commit()
    counts = {name: book.execute(f"SELECT count(*) FROM {name}").fetchone()[0] for name in ("parcels", "dongs", "roads", "names")}
    book.execute("VACUUM")
    book.close()
    part.replace(output)
    return counts


if __name__ == "__main__":
    print(build(Path(sys.argv[1]), Path(sys.argv[2])))
