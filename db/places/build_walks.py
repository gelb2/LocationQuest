"""Write walking courses from bus stops that two public records place within 8 m of each other.

Usage: python3 db/places/build_walks.py <folder>
The folder holds data.go.kr files named by number: 15067528 (national stop list, current names and sign numbers),
15120724 (city survey points), 15120688 (road surface), 15120746 (crosswalks) and 15120692 (contours).
"""
import csv
import heapq
import json
import math
from pathlib import Path
import re
import struct
import subprocess
import sys
from uuid import NAMESPACE_URL, uuid5
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]
PLACES = ROOT / "db/places"
WALK = 1.05  # metres a second with crossings
CELL, OFF_ROAD = 5, 5  # metres, and how much longer a metre away from any road counts
UNFIT = re.compile("초교|중교|고교|학교|초등|중학|고등|여고|초중|[가-힣]중·|[가-힣]초·|유치원|어린이|경찰|지구대|파출소|치안|미정차|가상|임시|경유|부대|차고지|회차|장례")
COURSES = [  # file, name, centre, radius in metres, number of places
    ("gyeongan-stops", "경안동 정류장 걷기", (37.4115, 127.2575), 620, 10),
    ("walk-songjeong", "송정동 정류장 걷기", (37.4165, 127.2575), 700, 8),
    ("walk-taejeon", "태전동 걷기", (37.3931, 127.2321), 700, 10),
    ("walk-taejeon-south", "태전 힐스테이트 걷기", (37.3789, 127.2309), 800, 8),
    ("walk-opo", "오포1동 걷기", (37.3670, 127.2285), 900, 8),
    ("walk-sinhyeon", "신현동 걷기", (37.3647, 127.1583), 800, 8),
    ("walk-chowol", "초월읍 걷기", (37.3907, 127.2906), 800, 9),
    ("walk-gonjiam", "곤지암읍 걷기", (37.3492, 127.3444), 800, 9),
    ("walk-jiwol", "지월리 걷기", (37.4185, 127.2929), 900, 8),
    ("walk-mokhyeon", "목현동 걷기", (37.4288, 127.2389), 900, 8),
]


def member(path, suffix):
    with ZipFile(path) as archive:
        return archive.read(next(name for name in archive.namelist() if name.lower().endswith(suffix)))


def shapes(path):
    """Yields (bounds, rings) in EPSG:5186 metres. A point has no rings."""
    data, at = member(path, ".shp"), 100
    while at < len(data):
        size, body = struct.unpack(">I", data[at + 4:at + 8])[0] * 2, at + 8
        kind = struct.unpack("<I", data[body:body + 4])[0]
        if kind in (1, 11):
            x, y = struct.unpack("<dd", data[body + 4:body + 20])
            yield (x, y, x, y), []
        elif kind in (3, 5, 13, 15):
            bounds = struct.unpack("<4d", data[body + 4:body + 36])
            parts, points = struct.unpack("<II", data[body + 36:body + 44])
            starts = [*struct.unpack(f"<{parts}I", data[body + 44:body + 44 + 4 * parts]), points]
            flat = struct.unpack(f"<{2 * points}d", data[body + 44 + 4 * parts:body + 44 + 4 * parts + 16 * points])
            ring = list(zip(flat[::2], flat[1::2]))
            yield bounds, [ring[a:b] for a, b in zip(starts, starts[1:])]
        else:
            yield None, []
        at = body + size


def to_degrees(east, north):
    """Korea 2000 central belt to latitude and longitude. Agrees with pyproj within 0.1 m over the city."""
    a, f = 6378137.0, 1 / 298.257222101
    e2 = f * (2 - f)
    ep, e1 = e2 / (1 - e2), (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2))
    arc = lambda p: a * ((1 - e2 / 4 - 3 * e2**2 / 64 - 5 * e2**3 / 256) * p - (3 * e2 / 8 + 3 * e2**2 / 32 + 45 * e2**3 / 1024) * math.sin(2 * p)
                         + (15 * e2**2 / 256 + 45 * e2**3 / 1024) * math.sin(4 * p) - 35 * e2**3 / 3072 * math.sin(6 * p))
    mu = (arc(math.radians(38)) + north - 600_000) / (a * (1 - e2 / 4 - 3 * e2**2 / 64 - 5 * e2**3 / 256))
    p = mu + (3 * e1 / 2 - 27 * e1**3 / 32) * math.sin(2 * mu) + (21 * e1**2 / 16 - 55 * e1**4 / 32) * math.sin(4 * mu) + 151 * e1**3 / 96 * math.sin(6 * mu)
    c, t = ep * math.cos(p)**2, math.tan(p)**2
    n, r = a / math.sqrt(1 - e2 * math.sin(p)**2), a * (1 - e2) / (1 - e2 * math.sin(p)**2)**1.5
    d = (east - 200_000) / n
    latitude = p - n * math.tan(p) / r * (d**2 / 2 - (5 + 3 * t + 10 * c - 4 * c**2 - 9 * ep) * d**4 / 24)
    longitude = (d - (1 + 2 * t + c) * d**3 / 6 + (5 - 2 * c + 28 * t - 3 * c**2 + 8 * ep + 24 * t**2) * d**5 / 120) / math.cos(p)
    return math.degrees(latitude), 127 + math.degrees(longitude)


def metres(a, b):
    return math.hypot((a[0] - b[0]) * 111_000, (a[1] - b[1]) * 111_320 * math.cos(math.radians(a[0])))


def confirmed(folder):
    surveyed = [(to_degrees(*bounds[:2]), bounds[:2]) for bounds, _ in shapes(folder / "15120724.bin") if bounds]
    text = (folder / "15067528.bin").read_bytes()
    for encoding in ("utf-8-sig", "cp949"):
        try:
            rows = csv.DictReader(text.decode(encoding).splitlines())
            break
        except UnicodeDecodeError:
            continue
    for row in rows:
        number, name = row["모바일단축번호"], re.sub(r"\s+", " ", row["정류장명"]).replace(".", "·").replace(",", "·").strip()
        if row["도시명"] != "경기도 광주시" or number in ("", "0") or UNFIT.search(name):
            continue
        listed = float(row["위도"]), float(row["경도"])
        point, plane = min(surveyed, key=lambda item: metres(item[0], listed))
        if metres(point, listed) <= 8:
            yield {"name": name + " 정류장", "number": number, "at": point, "plane": plane, "record": row["정류장번호"]}


def choose(stops, centre, radius, count, used):
    chosen = []
    for stop in sorted(stops, key=lambda stop: metres(stop["at"], centre)):
        if metres(stop["at"], centre) > radius or len(chosen) == count:
            break
        if stop["name"] not in used and all(metres(stop["at"], other["at"]) >= 170 for other in chosen):
            chosen.append(stop)
            used.add(stop["name"])
    return chosen


def walks(points, roads):
    """Walking metres between every two points along the recorded road surface."""
    west, north = min(x for x, _ in points) - 400, max(y for _, y in points) + 400
    columns, rows = (int((max(x for x, _ in points) + 400 - west) / CELL), int((north - min(y for _, y in points) + 400) / CELL))
    cost = [OFF_ROAD] * (columns * rows)
    for bounds, rings in roads:
        if not bounds or bounds[2] < west or bounds[0] > west + columns * CELL or bounds[1] > north or bounds[3] < north - rows * CELL:
            continue
        for row in range(max(0, int((north - bounds[3]) / CELL)), min(rows, int((north - bounds[1]) / CELL) + 1)):
            y = north - (row + 0.5) * CELL
            cuts = sorted(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]) for ring in rings for a, b in zip(ring, ring[1:]) if (a[1] > y) != (b[1] > y))
            for start, end in zip(cuts[::2], cuts[1::2]):
                for column in range(max(0, int((start - west) / CELL)), min(columns, int((end - west) / CELL) + 1)):
                    cost[row * columns + column] = 1
    cells = [int((north - y) / CELL) * columns + int((x - west) / CELL) for x, y in points]
    steps = [(dx + dy * columns, CELL * math.hypot(dx, dy)) for dx in (-1, 0, 1) for dy in (-1, 0, 1) if dx or dy]
    table = []
    for cell in cells:
        reached, queue, left = {cell: 0}, [(0, cell)], set(cells)
        while left:
            far, at = heapq.heappop(queue)
            if far > reached[at]:
                continue
            left.discard(at)
            for step, size in steps:
                to = at + step
                if 0 <= to < len(cost) and abs(to % columns - at % columns) <= 1 and far + size * cost[to] < reached.get(to, math.inf):
                    reached[to] = far + size * cost[to]
                    heapq.heappush(queue, (reached[to], to))
        table.append([reached[other] for other in cells])
    return table


def shortest(table):
    """The shortest order that visits every point once."""
    length = lambda route: sum(table[a][b] for a, b in zip(route, route[1:]))
    best = None
    for first in range(len(table)):
        route, left = [first], [index for index in range(len(table)) if index != first]
        while left:
            route.append(left.pop(min(range(len(left)), key=lambda index: table[route[-1]][left[index]])))
        better = True
        while better:
            better = False
            for i in range(len(route) - 1):
                for j in range(i + 2, len(route) + 1):
                    turned = route[:i] + route[i:j][::-1] + route[j:]
                    if length(turned) < length(route) - 1e-6:
                        route, better = turned, True
        if best is None or length(route) < length(best):
            best = route
    return best


def picture(west, north, width, layers, marks):
    """Street map with numbered photo points, or one unnumbered point."""
    height, unit = width * 520 / 960, width / 960
    roads, crosswalks, contours = layers
    path = lambda shapes, end="Z": "".join("M" + "L".join(f"{(x - west) / unit:.0f} {(north - y) / unit:.0f}" for x, y in ring) + end for bounds, rings in shapes
                                  if bounds and bounds[0] < west + width and bounds[2] > west and bounds[1] < north and bounds[3] > north - height for ring in rings)
    drawn = ""
    for number, (x, y) in enumerate(marks, 1):
        x, y = (x - west) / unit, (north - y) / unit
        drawn += (f'<path d="M{x:.0f} {y - 34:.0f}l27 34-27 34-27-34z" fill="#fac84d" stroke="#172c31" stroke-width="5"/>' if len(marks) == 1 else
                  f'<circle cx="{x:.0f}" cy="{y:.0f}" r="21" fill="#fac84d" stroke="#172c31" stroke-width="4"/><text x="{x:.0f}" y="{y + 9:.0f}" '
                  f'text-anchor="middle" font-family="Helvetica" font-weight="700" font-size="26" fill="#172c31">{number}</text>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="960" height="520"><rect width="960" height="520" fill="#c9d8c9"/>'
            f'<path d="{path(contours, "")}" fill="none" stroke="#a8b7ae" stroke-width="{min(2, 900 / width):.1f}"/>'
            f'<path d="{path(roads)}" fill="#f6f9f6" stroke="#748176" stroke-width="{min(2, 1800 / width):.1f}"/><path d="{path(crosswalks)}" fill="#a8b7ae"/>{drawn}</svg>')


def overview(points):
    left, right, low, high = min(x for x, _ in points), max(x for x, _ in points), min(y for _, y in points), max(y for _, y in points)
    width = max(right - left, (high - low) * 960 / 520) * 1.2 + 60
    return (left + right - width) / 2, (low + high + width * 520 / 960) / 2, width


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    stops, used, pictures = list(confirmed(folder)), set(), []
    layers = [list(shapes(folder / f"{number}.bin")) for number in (15120688, 15120746, 15120692)]
    for file, name, centre, radius, count in COURSES:
        chosen = choose(stops, centre, radius, count, used)
        table = walks([stop["plane"] for stop in chosen], layers[0])
        order = shortest(table)
        identity = lambda part: str(uuid5(NAMESPACE_URL, f"locationquest/{file}.json/{part}"))
        places = []
        for index, stop in enumerate(chosen[number] for number in order):
            walk = int(round(table[order[index - 1]][order[index]], -1)) if index else 0
            places.append({"name": stop["name"], "kind": "버스정류장", "entrance": stop["number"] + "번 승차장", "record": "bus/" + stop["number"],
                           "latitude": round(stop["at"][0], 6), "longitude": round(stop["at"][1], 6), "address": "경기도 광주시",
                           "walkMeters": walk, "durationSeconds": max(600, 60 * math.ceil(((walk or 500) / WALK + 300) / 60))})
        (PLACES / f"{file}.json").write_text(json.dumps({
            "areaCode": "gyeongan", "program": {"id": identity("program"), "name": name}, "course": {"runId": identity("run"), "version": 1},
            "source": {"provider": "국토교통부·경기도 광주시", "reuseScope": "이용허락범위 제한 없음", "url": "https://www.data.go.kr/data/15067528/fileData.do"},
            "publishReason": "전국 정류장 목록과 광주시 측량 좌표가 8m 안에서 일치. 현장 확인 전", "places": places}, ensure_ascii=False, indent=2) + "\n")
        print(f"{name} {len(places)}곳 {sum(place["walkMeters"] for place in places):.0f}m", [place["walkMeters"] for place in places])
    for path in PLACES.glob("*.json"):  # one map for every course and for every photo point
        area = json.loads(path.read_text())
        points = []
        for place in area["places"]:
            at = place["latitude"], place["longitude"]
            near = min(stops, key=lambda stop: metres(stop["at"], at))
            east = (at[1] - near["at"][1]) * 111_320 * math.cos(math.radians(at[0]))
            x, y = near["plane"][0] + east, near["plane"][1] + (at[0] - near["at"][0]) * 111_000
            points.append((x, y))
            pictures.append([(place.get("osm") or place["record"]).replace("/", "-"), picture(x - 150, y + 81, 300, layers, [(x, y)])])
        pictures.append([path.stem, picture(*overview(points), layers, points)])
    (ROOT / "public/maps").mkdir(exist_ok=True)
    subprocess.run(["node", "--input-type=module", "-e", """
import sharp from 'sharp'; let text = ''; for await (const part of process.stdin) text += part;
for (const [name, svg] of JSON.parse(text)) {
  await sharp(Buffer.from(svg)).webp({ quality: 70 }).toFile('public/maps/' + name + '.webp');
  if (!/^(bus|way|node|relation)-/.test(name)) await sharp(Buffer.from(svg)).resize(340).webp({ quality: 60 }).toFile('public/maps/' + name + '-small.webp');
}
"""], input=json.dumps(pictures), text=True, cwd=ROOT, check=True)
