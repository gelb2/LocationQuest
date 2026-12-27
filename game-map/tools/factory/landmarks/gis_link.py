# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""명단 점을 GIS건물통합정보(AL_D010, 서울 69만 동)의 건물 번호에 잇는다.

점을 품은 건물 외곽이 있으면 그 건물, 없으면 25m 안에서 가장 가까운 건물이다. 이름이 비슷하면 먼저 둔다.
번호는 `<시군구 5자리>-<A0>`이고 zone_landmarks.py가 쓰는 번호와 같다. 이미 아는 번호는 같은 방법으로 사실(높이·층·용도)을 채운다."""
import json
import sys

import numpy as np
import shapefile
from shapely.geometry import Point, shape

from common import SEOUL, TO5186, norm

SRC = SEOUL / "vworld/AL_D010_11_20261209/AL_D010_11_20261209"
FIELDS = ["A0", "A2", "A4", "A9", "A11", "A13", "A16", "A19", "A23", "A24", "A26", "A27"]


class Gis:
    def __init__(self):
        self.rd = shapefile.Reader(str(SRC), encoding="cp949")
        n = len(self.rd)
        self.bbox = np.zeros((n, 4))
        self.ids, self.recs = [], []
        for i, sr in enumerate(self.rd.iterShapeRecords(fields=FIELDS)):
            self.bbox[i] = sr.shape.bbox if sr.shape.points else (1e12, 1e12, 1e12, 1e12)
            r = sr.record
            self.ids.append(f"{r['A23']}-{r['A0']}")
            self.recs.append((r["A24"] or "", r["A9"] or "", r["A16"] or 0, r["A26"], r["A27"], r["A13"], r["A4"], r["A19"], r["A2"], r["A11"] or ""))
        self.index = {g: i for i, g in enumerate(self.ids)}

    def fact(self, i, **extra):
        name, use, h, fl, bs, appr, dong, lot, pnu, struct = self.recs[i]
        return {"id": self.ids[i], "name": name or None, "use": use, "heightM": h or None, "floors": fl, "basement": bs, "approved": appr,
                "dong": dong, "lot": lot, "pnu": pnu, "structure": struct, **extra}

    def near(self, lonlat, want_name=None, radius=25.0, limit=3, big=False):
        """big=True면 반경 안 건물 가운데 외곽이 큰 것을 먼저 둔다(OSM 윤곽이 큰 역·학교·상가는 가운데 점 곁의 작은 부속동이 아니라 본동을 잇는다)."""
        x, y = TO5186(*lonlat)
        m = radius
        hit = np.where((self.bbox[:, 0] - m <= x) & (self.bbox[:, 2] + m >= x) & (self.bbox[:, 1] - m <= y) & (self.bbox[:, 3] + m >= y))[0]
        pt, out = Point(x, y), []
        for i in hit:
            poly = shape(self.rd.shape(int(i)).__geo_interface__)
            d = 0.0 if poly.contains(pt) else poly.distance(pt)
            if d <= radius:
                out.append((d, i, poly.area))
        if big:
            out.sort(key=lambda t: (-(bool(want_name) and bool(norm(self.recs[t[1]][0])) and (norm(want_name) in norm(self.recs[t[1]][0]) or norm(self.recs[t[1]][0]) in norm(want_name))), -t[2]))
            return [self.fact(int(i), distM=round(d, 1), footprintM2=round(a)) for d, i, a in out[:limit]]
        out = [(d, i) for d, i, a in out]
        out.sort(key=lambda t: (t[0] > 0, -(bool(want_name) and bool(norm(self.recs[t[1]][0])) and (norm(want_name) in norm(self.recs[t[1]][0]) or norm(self.recs[t[1]][0]) in norm(want_name))), t[0]))
        return [self.fact(int(i), distM=round(d, 1)) for d, i in out[:limit]]


    def segment_hits(self, a_ll, b_ll, pad=3.0):
        """a에서 b까지 직선이 지나는 건물 외곽: [(a에서 처음 닿는 거리 m, 건물 번호, 높이 m)] 가까운 순."""
        from shapely.geometry import LineString
        (x0, y0), (x1, y1) = TO5186(*a_ll), TO5186(*b_ll)
        lo_x, hi_x, lo_y, hi_y = min(x0, x1) - pad, max(x0, x1) + pad, min(y0, y1) - pad, max(y0, y1) + pad
        hit = np.where((self.bbox[:, 0] <= hi_x) & (self.bbox[:, 2] >= lo_x) & (self.bbox[:, 1] <= hi_y) & (self.bbox[:, 3] >= lo_y))[0]
        line, out = LineString([(x0, y0), (x1, y1)]), []
        for i in hit:
            poly = shape(self.rd.shape(int(i)).__geo_interface__)
            if poly.is_valid and poly.intersects(line):
                inter = poly.intersection(line)
                out.append((round(Point(x0, y0).distance(inter), 1), self.ids[int(i)], self.recs[int(i)][2] or None))
        return sorted(out)


if __name__ == "__main__":
    g = Gis()
    print(json.dumps(g.near((126.976815, 37.575944), "광화문"), ensure_ascii=False))
