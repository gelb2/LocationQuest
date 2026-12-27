# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""GIS건물통합정보(AL_D010, 서울 69만 동)에서 명단 후보만 한 번 뽑아 둔다.

뽑는 건물: 이름이 있고 높이 30m 이상이거나 문화·종교·관광 용도인 것, 이름이 없어도 높이 90m 이상인 것.
건물 번호는 `<시군구 5자리>-<A0>`이다(zone_landmarks.py의 GIS id와 같다).
사용: gis_scan.py   → seoul/factory/landmarks/gis-candidates.jsonl"""
import json
import sys

import shapefile

from common import OUT, SEOUL, FROM5186

USE = ("문화", "종교", "관광", "숙박", "판매", "업무", "교육연구", "운동", "의료", "방송통신", "운수", "발전", "위락", "공공")
KEEP_USE = ("문화및집회", "종교", "관광휴게", "전시", "공연", "박물관")
SRC = SEOUL / "vworld/AL_D010_11_20261209/AL_D010_11_20261209"


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    rd = shapefile.Reader(str(SRC), encoding="cp949")
    n = kept = 0
    with open(OUT / "gis-candidates.jsonl", "w") as w:
        for sr in rd.iterShapeRecords(fields=["A0", "A2", "A4", "A9", "A11", "A13", "A16", "A19", "A23", "A24", "A26", "A27"]):
            n += 1
            r = sr.record
            h, name, use = r["A16"] or 0, (r["A24"] or "").strip(), r["A9"] or ""
            if not sr.shape.points:
                continue
            cultural = any(k in use for k in KEEP_USE)
            if not ((name and (h >= 30 or cultural)) or h >= 90):
                continue
            x0, y0, x1, y1 = sr.shape.bbox
            lon, lat = FROM5186((x0 + x1) / 2, (y0 + y1) / 2)
            kept += 1
            w.write(json.dumps({
                "gis": f"{r['A23']}-{r['A0']}", "pnu": r["A2"], "name": name or None, "dong": r["A4"], "lot": r["A19"],
                "use": use, "structure": r["A11"], "approved": r["A13"], "heightM": h or None,
                "floors": r["A26"], "basement": r["A27"], "lonlat": [round(lon, 6), round(lat, 6)],
                "bboxM": [round(x1 - x0, 1), round(y1 - y0, 1)]}, ensure_ascii=False) + "\n")
    print(json.dumps({"scanned": n, "kept": kept}))


if __name__ == "__main__":
    sys.exit(main())
