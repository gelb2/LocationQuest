"""Seoul's own point and area files that name or open a building: 보행자·차량 출입구 (OA-21699, OA-21700), 시설물 (OA-21698),
문화공간 (OA-15487), 야경명소 (OA-22579), 역사마스터 (OA-21232), 표준데이터 도서관·박물관미술관·관광지, 도시계획시설 공공·문화체육
(OA-20961) and 문화재지정구역 (OA-21137)."""
import csv
import json

import numpy as np
from pyproj import Transformer

from . import shards, shp
from .paths import CULTURE, ENTRANCE_CAR, ENTRANCE_WALK, FACILITY, HERITAGE, HERITAGE_LINE, NIGHT, PLANNING, STANDARD, STATIONS
from .vworld import polygons

TO_GRID = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True)
FROM_5174 = Transformer.from_crs("EPSG:5174", "EPSG:5186", always_xy=True)
POIS, ENTRANCES, AREAS = "pois", "entrances", "areas"


def csv_rows(path):
    import io
    raw = path.read_bytes()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("cp949", "replace")
    yield from csv.DictReader(io.StringIO(text, newline=""))


def pois():
    found = []
    for row in csv_rows(CULTURE):
        found.append(("문화공간 OA-15487", row["번호"], row["문화시설명"], row["주제분류"], row["주소"], row["위도"], row["경도"]))
    for row in csv_rows(NIGHT):
        found.append(("야경명소 OA-22579", row["번호"], row["장소명"], row["분류"], row["주소"], row["위도"], row["경도"]))
    for row in csv_rows(STATIONS):
        found.append(("역사마스터 OA-21232", row["역사_ID"], row["역사명"] + "역", row["호선"], "", row["위도"], row["경도"]))
    for name, source, label, kind, address in (
            ("std-15013109.json", "표준데이터 도서관 15013109", "도서관명", "도서관", "소재지도로명주소"),
            ("std-15017323.json", "표준데이터 박물관미술관 15017323", "시설명", "박물관·미술관", "소재지도로명주소"),
            ("std-15021141.json", "표준데이터 관광지 15021141", "관광지명", "관광지", "소재지도로명주소")):
        for index, row in enumerate(json.loads((STANDARD / name).read_text())):
            found.append((source, str(index), row.get(label, ""), row.get("박물관미술관구분") or row.get("도서관유형") or kind, row.get(address, ""),
                          row.get("위도", ""), row.get("경도", "")))
    sf, _ = shp.open_zip(FACILITY, "영문컬럼")
    for index in range(len(sf)):
        rec = sf.record(index, list(sf.fields))
        found.append(("시설물 OA-21698", rec["sisulId"], rec["sisulNm"], rec["sisulSpfc"], rec["rdnmadr"] or rec["lnmadr"], rec["latitude"], rec["longitude"]))
    spill = shards.Spill(POIS)
    kept = 0
    for source, ident, name, kind, address, lat, lon in found:
        try:
            x, y = TO_GRID.transform(float(lon), float(lat))
        except ValueError:
            continue
        if not name.strip() or not (180000 < x < 230000 and 530000 < y < 570000):
            continue
        spill.add(x, y, x, y, {"src": source, "id": ident, "name": name.strip(), "kind": kind, "address": address, "x": round(x, 2), "y": round(y, 2)})
        kept += 1
    spill.close()
    return kept


def entrances():
    spill = shards.Spill(ENTRANCES)
    kept = 0
    for path, label in ((ENTRANCE_WALK, "보행자 출입구 OA-21699"), (ENTRANCE_CAR, "차량 출입구 OA-21700")):
        sf, _ = shp.open_zip(path, "영문컬럼")
        names = list(sf.fields)
        for index in range(len(sf)):
            kind, bbox, parts = sf.shape(index)
            if kind != 1:
                continue
            x, y = TO_GRID.transform(*parts[0][0])
            rec = sf.record(index, names)
            attrs = {n: rec[n] for n in names if rec[n]}
            spill.add(x, y, x, y, {"src": label, "x": round(x, 2), "y": round(y, 2), "a": attrs, "facility": rec["sisulNm"], "facilityId": rec["sisulId"], "id": rec["id"]})
            kept += 1
    spill.close()
    return kept


def areas():
    spill = shards.Spill(AREAS)
    kept = 0
    for path, part, label, name_of in ((PLANNING, "UQ155", "도시계획시설 OA-20961", lambda r: r["DGM_NM"]),
                                       (HERITAGE, "CUL211", "문화재지정구역 OA-21137", lambda r: r["LAYER"]),
                                       (HERITAGE_LINE, "CUL210", "문화재지정구역(선형) OA-21138", lambda r: r.get("LAYER") or r.get("NAME", ""))):
        sf, _ = shp.open_zip(path, part)
        names = [f for f in sf.fields if not f.startswith("SHAPE")]
        for index in range(len(sf)):
            kind, bbox, parts = sf.shape(index)
            if kind != 5:
                continue
            found = [[np.round(np.column_stack(FROM_5174.transform(o[:, 0], o[:, 1])), 2).tolist(),
                      [np.round(np.column_stack(FROM_5174.transform(h[:, 0], h[:, 1])), 2).tolist() for h in holes]] for o, holes in polygons(parts)]
            if not found:
                continue
            xs = [p[0] for ring, _ in found for p in ring]
            ys = [p[1] for ring, _ in found for p in ring]
            rec = sf.record(index, names)
            spill.add(min(xs), min(ys), max(xs), max(ys), {"src": label, "id": rec.get("PRESENT_SN") or rec.get("MNG_NO") or str(index),
                                                              "name": name_of(rec), "p": found})
            kept += 1
    spill.close()
    return kept
