# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""수치지도 건물층(N3A_B0010000, 서울 96만 동)에서 이름(NAME)이나 건물 안 입주 이름(ANNO)이 있는 건물의 가운데와 층수를 한 번 뽑아 둔다.
문화공간 점이 큰 복합 건물 안에 있을 때(예: 상봉프레미어스엠코 안의 중랑아트센터) 입주 이름으로 건물을 찾는 데 쓴다.
사용: ngii_scan.py   → seoul/factory/landmarks/ngii-names.jsonl  {ufid, name, anno[], floors, lonlat}"""
import io
import json
import re
import sys
import zipfile

import shapefile
from pyproj import Transformer

from common import OUT, SEOUL

T = Transformer.from_crs(5179, 4326, always_xy=True).transform


def main():
    z = zipfile.ZipFile(next((SEOUL / "ngii/continuous-5000-2024").glob("*N3A_B0010000.zip")))
    b = "N3A_B0010000"
    rd = shapefile.Reader(shp=io.BytesIO(z.read(b + ".shp")), dbf=io.BytesIO(z.read(b + ".dbf")), shx=io.BytesIO(z.read(b + ".shx")), encoding="cp949")
    n = kept = 0
    with open(OUT / "ngii-names.jsonl", "w") as w:
        for sr in rd.iterShapeRecords(fields=["UFID", "NAME", "ANNO", "NMLY"]):
            n += 1
            d = sr.record.as_dict()
            name, anno = (d["NAME"] or "").strip(), (d["ANNO"] or "").strip()
            if not (name or anno) or not sr.shape.points:
                continue
            x0, y0, x1, y1 = sr.shape.bbox
            lon, lat = T((x0 + x1) / 2, (y0 + y1) / 2)
            kept += 1
            w.write(json.dumps({"ufid": d["UFID"], "name": name, "anno": [a.strip() for a in re.split(r"[,，]", anno) if a.strip()], "floors": d["NMLY"], "lonlat": [round(lon, 6), round(lat, 6)]}, ensure_ascii=False) + "\n")
    print(json.dumps({"scanned": n, "kept": kept}))


if __name__ == "__main__":
    sys.exit(main())
