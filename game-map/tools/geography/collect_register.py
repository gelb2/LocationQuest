"""Reduce the city building register and the national shop list to the buildings of one region.

The shop list supplies an address point for each building. The register supplies its floors, height,
structure, roof, use and area through the same parcel number."""
import argparse
from collections import defaultdict
import csv
import gzip
from hashlib import sha256
import io
import json
from pathlib import Path


def table(path):
    with path.open(encoding="cp949", errors="replace", newline="") as stream:
        yield from csv.DictReader(stream)


def number(value):
    try:
        return round(float(value), 2)
    except (TypeError, ValueError):
        return 0


def storey(value):
    text = (value or "").strip()
    if not text:
        return 1
    return int(text) if text.isdigit() and 0 < int(text) < 60 else None


def collect(shops, parcels, titles, bbox):
    west, south, east, north = bbox
    registered, documents = defaultdict(list), defaultdict(list)
    for row in table(parcels):
        key = tuple(row[name].strip().lstrip("0") for name in ("법정동", "건축물대장 본번", "건축물대장 부번"))
        registered[key].append(row["건축물 대장"])
    for row in table(titles):
        documents[row["건축물 대장"]].append(row)
    buildings = defaultdict(list)
    for shop in json.loads(shops.read_text()):
        lon, lat = float(shop["경도"]), float(shop["위도"])
        if west < lon < east and south < lat < north and shop["건물관리번호"]:
            buildings[shop["건물관리번호"]].append(shop)
    features = []
    for key in sorted(buildings):
        rows = buildings[key]
        first = rows[0]
        parcel = tuple((first[name] or "").strip().lstrip("0") for name in ("법정동명", "지번본번지", "지번부번지"))
        title = max((row for code in registered[parcel] for row in documents[code]),
                    key=lambda row: number(row["연면적"]), default={})
        tenants = sorted({(storey(row["층정보"]), row["상호명"].strip(), row["상권업종중분류명"]) for row in rows
                          if storey(row["층정보"])}, key=lambda row: (row[0], row[1]))
        highest = max((floor for floor, _, _ in tenants), default=0)
        properties = {
            "name": first["건물명"].strip() or None, "address": first["도로명주소"].strip(),
            "floors": int(number(title.get("지상층수"))) or None, "heightM": number(title.get("높이")) or None,
            "structure": (title.get("기타구조") or "").strip() or None, "roof": (title.get("기타지붕") or "").strip() or None,
            "use": (title.get("기타 용도") or "").strip() or None, "areaM2": number(title.get("건축면적")) or None,
            "approved": (title.get("사용승인일") or "").strip() or None,
            "highestTenant": highest or None, "shops": [list(row) for row in tenants],
        }
        features.append({"type": "Feature", "id": key, "properties": properties, "geometry": {
            "type": "Point", "coordinates": [round(float(first["경도"]), 7), round(float(first["위도"]), 7)]}})
    return {"type": "FeatureCollection", "features": features}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("shops", type=Path, help="rows of the shop list as JSON")
    parser.add_argument("parcels", type=Path, help="건축물대장 목록 CSV")
    parser.add_argument("titles", type=Path, help="건축물대장 표제부 CSV")
    parser.add_argument("output", type=Path)
    parser.add_argument("--bbox", nargs=4, type=float, default=(127.2541, 37.4079, 127.2667, 37.4152))
    args = parser.parse_args()
    document = collect(args.shops, args.parcels, args.titles, args.bbox)
    data = json.dumps(document, ensure_ascii=False, separators=(",", ":")).encode()
    packed = io.BytesIO()
    with gzip.GzipFile(fileobj=packed, mode="wb", mtime=0, filename="") as stream:
        stream.write(data)
    args.output.write_bytes(packed.getvalue())
    print(len(document["features"]), sum(bool(f["properties"]["floors"]) for f in document["features"]),
          len(packed.getvalue()), sha256(packed.getvalue()).hexdigest())
