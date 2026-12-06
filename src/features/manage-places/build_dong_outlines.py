"""Writes dong-outlines.ts: the 16 administrative dongs (행정동) of 경기도 광주시, simplified, so the operator screens name the dong
a coordinate lies in instead of an internal area code.  python3 build_dong_outlines.py <HangJeongDong_ver20261001.geojson>

Source: 통계청 SGIS 행정동 경계 (공공누리 제1유형) as vuski/admdongkor publishes it (CC BY 4.0), ver20261001, kept in the team folder
graphics-sources/raw/admin/ (design/TERRAIN-DATA-CANON.md lists its SHA-256). Each ring is thinned with Douglas-Peucker at 0.0002°
(about 20 m) and rounded to 5 decimals (about 1 m), enough to tell dongs apart away from their borders."""
import json
import sys
from pathlib import Path

CITY = "41610"
TOLERANCE = 0.0002


def thin(points, tolerance):
    """Douglas-Peucker on [lon, lat] points."""
    if len(points) < 3:
        return points
    (x1, y1), (x2, y2) = points[0], points[-1]
    dx, dy = x2 - x1, y2 - y1
    norm = (dx * dx + dy * dy) ** 0.5 or 1e-12
    far, index = 0.0, 0
    for i in range(1, len(points) - 1):
        x, y = points[i]
        distance = abs(dy * x - dx * y + x2 * y1 - y2 * x1) / norm if (dx or dy) else ((x - x1) ** 2 + (y - y1) ** 2) ** 0.5
        if distance > far:
            far, index = distance, i
    if far <= tolerance:
        return [points[0], points[-1]]
    return thin(points[:index + 1], tolerance)[:-1] + thin(points[index:], tolerance)


def rings(geometry):
    polygons = geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]
    for polygon in polygons:
        for ring in polygon:
            kept = [[round(x, 5), round(y, 5)] for x, y in thin(ring, TOLERANCE)]
            if len(kept) >= 4:
                yield kept


features = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))["features"]
dongs = sorted(((row["properties"]["adm_nm"].split()[-1], list(rings(row["geometry"])))
                for row in features if row["properties"]["sgg"] == CITY), key=lambda dong: dong[0])
if len(dongs) != 16:
    raise SystemExit(f"expected 16 dongs of {CITY}, found {len(dongs)}")
body = ",\n".join(f"  {{ name: {json.dumps(name, ensure_ascii=False)}, rings: {json.dumps(found, separators=(',', ':'))} }}" for name, found in dongs)
out = Path(__file__).with_name("dong-outlines.ts")
out.write_text("// Written by build_dong_outlines.py from 통계청 SGIS 행정동 경계 via vuski/admdongkor ver20261001 (CC BY 4.0). Do not edit.\n"
               "/** The administrative dongs of 경기도 광주시: name and [lon, lat] rings (outer rings and holes alike). */\n"
               f"export const gwangjuDongs: {{ name: string; rings: [number, number][][] }}[] = [\n{body},\n]\n", encoding="utf-8")
print(out, out.stat().st_size, "bytes,", sum(len(r) for _, rs in dongs for r in rs), "points")
