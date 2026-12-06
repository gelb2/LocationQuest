"""Write walking courses from the places in landmarks.csv and the bus stops that two public records place within 8 m of each other.

Usage: python3 db/places/build_walks.py [folder]
The folder, by default game-map/.terrain-cache/public-data/world2 of the main checkout and listed in sources.csv, holds data.go.kr files named by number: 15067528 (national stop list, current names and sign numbers),
15120724 (city survey points), 15120688 (road surface and pavement), 15121070 (cycle paths) and 15120746 (crosswalks), and walkways.json, the OpenStreetMap
ways with a highway tag around the later courses in Overpass "out geom" form. build_boards.mjs draws the maps afterwards.
Each place after the first gets `path`, the walk to it as latitude and longitude. Its rules are in QUEST-COURSE-CANON.md#코스-파일의-걷는-길.
"""
import csv
import heapq
import json
import math
from pathlib import Path
import re
import struct
import sys
from zipfile import ZipFile

from build_notes import SOURCES

ROOT = Path(__file__).resolve().parents[2]
PLACES = ROOT / "db/places"
WALK = 1.05  # metres a second with crossings
CELL, OFF_ROAD = 5, 5  # metres, and how much longer a metre away from any road counts
UNFIT = re.compile("초교|중교|고교|학교|초등|중학|고등|여고|초중|[가-힣]중·|[가-힣]초·|유치원|어린이|경찰|지구대|파출소|치안|미정차|가상|임시|경유|부대|차고지|회차|장례")
OSM = {"provider": "OpenStreetMap 기여자", "reuseScope": "ODbL 1.0"}
# The record each place comes from. The provider stays that of the course, because it and the record number name a registered place.
LISTED = {"park": SOURCES["park"][1], "bridge": SOURCES["bridge"][1], "building": SOURCES["gis"][1]}
RECORDED = {"building/4161010300101010088": SOURCES["gym"][1], "heritage/2663100010000": SOURCES["rock"][1]}
WAYS = ("footway", "path", "cycleway", "pedestrian", "steps", "track", "living_street")  # OpenStreetMap ways a walker may take
MAJOR = ("trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link")
VERGE = 30  # what a metre on the carriageway of a major road with nothing to walk on beside it costs
ACROSS = 60  # what a metre across a major road away from a recorded crosswalk costs, so a walk crosses there
CARRIAGE = 1.2  # a metre on a carriageway, so a walk keeps to the pavement or a footway beside it
BEND = 3  # metres a drawn walk may stray from the 5 m cells it was measured on, enough to smooth their steps
COURSES = [  # file, centre, radius in metres, number of bus stops, and for the later courses that footways and cycle paths count
    ("gyeongan-stops", (37.4115, 127.2575), 620, 5),
    ("walk-songjeong", (37.4165, 127.2575), 700, 4),
    ("walk-taejeon", (37.3931, 127.2321), 700, 4),
    ("walk-taejeon-south", (37.3789, 127.2309), 800, 3),
    ("walk-opo", (37.3670, 127.2285), 900, 4),
    ("walk-sinhyeon", (37.3625, 127.1615), 800, 4),
    ("walk-chowol", (37.3907, 127.2906), 800, 4),
    ("walk-gonjiam", (37.3492, 127.3444), 800, 4),
    ("walk-jiwol", (37.4185, 127.2929), 900, 4),
    ("walk-mokhyeon", (37.4288, 127.2389), 900, 4),
    ("walk-toechon", (37.4715, 127.3070), 700, 3, "paths"),
    ("walk-paldang", (37.5020, 127.3100), 900, 2, "paths"),
    ("walk-docheok", (37.2995, 127.3310), 800, 2, "paths"),
    ("walk-tanbeol", (37.4185, 127.2470), 800, 3, "paths"),
    ("walk-ssangnyeong", (37.4080, 127.2670), 900, 3, "paths"),
    ("walk-neungpyeong", (37.3475, 127.1780), 800, 4, "paths"),
    ("walk-yangbeol", (37.3945, 127.2510), 800, 4, "paths"),
    ("walk-yangbeol-ri", (37.3760, 127.2490), 900, 3, "paths"),
    ("walk-jungdae", (37.4040, 127.2120), 1000, 4, "paths"),
    ("walk-dojagi", (37.3540, 127.3300), 800, 2, "paths"),
    ("walk-chowol-station", (37.3765, 127.3035), 800, 3, "paths"),
    ("walk-jeongji", (37.4520, 127.3070), 900, 3, "paths"),
    ("walk-maesan", (37.3545, 127.2510), 900, 3, "paths"),
    ("walk-gosan", (37.3680, 127.2190), 1000, 4, "paths"),
    ("walk-sangnim", (37.3060, 127.3210), 900, 3, "paths"),
    ("walk-gonjiamcheon", (37.3475, 127.3480), 800, 3, "paths"),
    ("walk-seoha", (37.4300, 127.3130), 1100, 3, "paths"),
    ("walk-eommi", (37.4680, 127.2420), 900, 4, "paths"),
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


def to_plane(at):
    east, north = 225_000, 530_000
    for _ in range(4):
        latitude, longitude = to_degrees(east, north)
        east, north = east + (at[1] - longitude) * 88_400, north + (at[0] - latitude) * 111_000
    return east, north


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
            yield {"name": name + " 정류장", "kind": "버스정류장", "entrance": number + "번 승차장", "at": point, "record": "bus/" + number}


def landmarks(course):
    """Places confirmed by the records named in the last column. Coordinates from OpenStreetMap carry its source."""
    with open(PLACES / "landmarks.csv", newline="") as rows:
        for row in csv.DictReader(rows):
            if row["course"] == course:
                record = row["record"]
                mapped = {"osm": record, "source": OSM} if record.startswith(("way/", "node/", "relation/")) \
                    else {"record": record, "source": {"url": RECORDED.get(record) or LISTED[record.split("/")[0]]}}
                yield {"name": row["name"], "kind": row["kind"], "entrance": row["entrance"], "at": (float(row["latitude"]), float(row["longitude"])), **mapped}


def choose(stops, chosen, kept, centre, radius, count, used):
    """Adds bus stops to the other places. Stops already on the course come first, so that participants keep them."""
    count += len(chosen)
    for stop in sorted(stops, key=lambda stop: (stop["record"] not in kept, metres(stop["at"], centre))):
        if len(chosen) < count and stop["name"] not in used and metres(stop["at"], centre) <= radius \
                and all(metres(stop["at"], other["at"]) >= (170 if other["kind"] == stop["kind"] else 110) for other in chosen):
            chosen.append(stop)
            used.add(stop["name"])
    return chosen


def fill(mark, rings, west, north, columns, rows):
    """Marks the cells whose centre lies inside the rings."""
    xs, ys = [x for ring in rings for x, _ in ring], [y for ring in rings for _, y in ring]
    if not xs or max(xs) < west or min(xs) > west + columns * CELL or min(ys) > north or max(ys) < north - rows * CELL:
        return
    for row in range(max(0, int((north - max(ys)) / CELL)), min(rows, int((north - min(ys)) / CELL) + 1)):
        y = north - (row + 0.5) * CELL
        cuts = sorted(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]) for ring in rings for a, b in zip(ring, ring[1:]) if (a[1] > y) != (b[1] > y))
        for start, end in zip(cuts[::2], cuts[1::2]):
            for column in range(max(0, int((start - west) / CELL)), min(columns, int((end - west) / CELL) + 1)):
                mark(row * columns + column)


def trace(line, west, north, columns, rows, reach=0.0):
    """Cells within `reach` metres of a line given in plane metres."""
    found = set()
    for (ax, ay), (bx, by) in zip(line, line[1:]):
        for step in range(int(math.hypot(bx - ax, by - ay) / 2) + 1):
            share = step * 2 / (math.hypot(bx - ax, by - ay) or 1)
            x, y = ax + (bx - ax) * min(1, share), ay + (by - ay) * min(1, share)
            column, row = int((x - west) / CELL), int((north - y) / CELL)
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    c, r = column + dx, row + dy
                    if 0 <= c < columns and 0 <= r < rows and (dx == dy == 0 or math.hypot(west + (c + 0.5) * CELL - x, north - (r + 0.5) * CELL - y) <= reach):
                        found.add(r * columns + c)
    return found


def grid(points, roads, paths=None):
    """The cost of walking a metre in each 5 m cell. With `paths`, footways and cycle paths count as road, the carriageway of a
    major road without a pavement, footway or cycle path beside it costs VERGE, and its carriageway and middle cost ACROSS away from
    a recorded crosswalk or a footbridge or underpass, so a walk crosses a major road only there."""
    west, north = min(x for x, _ in points) - 400, max(y for _, y in points) + 400
    columns, rows = (int((max(x for x, _ in points) + 400 - west) / CELL), int((north - min(y for _, y in points) + 400) / CELL))
    cost = [OFF_ROAD] * (columns * rows)
    pavement, carriage = set(), set()
    for (bounds, rings), kind in roads:
        if bounds and not (bounds[2] < west or bounds[0] > west + columns * CELL or bounds[1] > north or bounds[3] < north - rows * CELL):
            fill(lambda cell: cost.__setitem__(cell, 1), rings, west, north, columns, rows)
            if paths:
                fill((pavement if kind == "AE002" else carriage).add, rings, west, north, columns, rows)
    sidewalk = set(pavement)
    danger = set()
    if paths:
        for rings in paths["surfaces"]:
            fill(pavement.add, rings, west, north, columns, rows)
        for line in paths["ways"]:
            pavement |= trace(line, west, north, columns, rows)
        for cell in carriage - pavement:
            cost[cell] = CARRIAGE
        for cell in pavement:
            cost[cell] = 1
        beside = {cell + dx + dy * columns for cell in pavement for dx in (-1, 0, 1) for dy in (-1, 0, 1)}
        crossing = set()
        for rings in paths["crosswalks"]:
            fill(crossing.add, rings, west, north, columns, rows)
        crossing = {cell + dx + dy * columns for cell in crossing for dx in (-1, 0, 1) for dy in (-1, 0, 1)}
        band, middle = set(), set()
        for line in paths["major"]:
            band |= trace(line, west, north, columns, rows, 7)
        for line in paths["level"]:
            middle |= trace(line, west, north, columns, rows, CELL * 0.75)
        for line in paths["overpasses"]:
            crossing |= trace(line, west, north, columns, rows, CELL * 0.75)
        for cell in ((band & carriage) - pavement | middle - sidewalk) - crossing:
            cost[cell] = ACROSS
        danger = band - beside
        for cell in danger:
            cost[cell] = max(cost[cell], VERGE)
    cells = [int((north - y) / CELL) * columns + int((x - west) / CELL) for x, y in points]
    return cost, columns, cells, danger


def search(cost, columns, start, targets):
    """Dijkstra from one cell until every target is reached. Returns the costs and the cell each was reached from.
    A diagonal step may not slip between two cells that cost ACROSS, so a walk cannot cut through a major road's middle."""
    steps = [(dx, dy * columns, CELL * math.hypot(dx, dy)) for dx in (-1, 0, 1) for dy in (-1, 0, 1) if dx or dy]
    reached, came, queue, left = {start: 0}, {}, [(0, start)], set(targets)
    while left:
        far, at = heapq.heappop(queue)
        if far > reached[at]:
            continue
        left.discard(at)
        for dx, dy, size in steps:
            to = at + dx + dy
            if not (0 <= to < len(cost) and abs(to % columns - at % columns) <= 1):
                continue
            if dx and dy and min(cost[at + dx], cost[at + dy]) >= ACROSS:
                continue
            if far + size * cost[to] < reached.get(to, math.inf):
                reached[to] = far + size * cost[to]
                came[to] = at
                heapq.heappush(queue, (reached[to], to))
    return reached, came


def walks(points, roads, paths=None):
    """Walking metres between every two points along the recorded road surface."""
    cost, columns, cells, _ = grid(points, roads, paths)
    return [[search(cost, columns, cell, cells)[0][other] for other in cells] for cell in cells]


def legs(points, roads, paths, order):
    """Metres of each walk in the given order, a metre off any road or path counted as 1.5, the metres on a major road's verge,
    and the line walked from one photo point to the next in latitude and longitude."""
    cost, columns, cells, danger = grid(points, roads, paths)
    west, north = min(x for x, _ in points) - 400, max(y for _, y in points) + 400
    for a, b in zip(order, order[1:]):
        _, came = search(cost, columns, cells[a], [cells[b]])
        walked, verge, at, line = 0.0, 0.0, cells[b], [points[b]]
        while at != cells[a]:
            size = CELL * math.hypot(at % columns - came[at] % columns, at // columns - came[at] // columns)
            walked += size * (1.5 if cost[at] == OFF_ROAD else 1)
            verge += size if at in danger else 0
            at = came[at]
            line.append((west + (at % columns + 0.5) * CELL, north - (at // columns + 0.5) * CELL))
        line[-1] = points[a]
        yield walked, verge, [[round(value, 6) for value in to_degrees(*point)] for point in simplified(line[::-1])]


def simplified(line):
    """Douglas-Peucker: the fewest points that stay within BEND metres of the line."""
    if len(line) < 3:
        return line
    (ax, ay), (bx, by) = line[0], line[-1]
    size = math.hypot(bx - ax, by - ay) or 1
    far, index = max((abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / size, i) for i, (x, y) in enumerate(line[1:-1], 1))
    return simplified(line[:index + 1])[:-1] + simplified(line[index:]) if far > BEND else [line[0], line[-1]]


def shortest(table, start=None):
    """The shortest order that visits every point once, from any point or from the given one."""
    length = lambda route: sum(table[a][b] for a, b in zip(route, route[1:]))
    best = None
    for first in range(len(table)) if start is None else [start]:
        route, left = [first], [index for index in range(len(table)) if index != first]
        while left:
            route.append(left.pop(min(range(len(left)), key=lambda index: table[route[-1]][left[index]])))
        better = True
        while better:
            better = False
            for i in range(start is not None, len(route) - 1):
                for j in range(i + 2, len(route) + 1):
                    turned = route[:i] + route[i:j][::-1] + route[j:]
                    if length(turned) < length(route) - 1e-6:
                        route, better = turned, True
        if best is None or length(route) < length(best):
            best = route
    return best


def in_order(places, roads, start=None, paths=None, kept=(), strict=False):
    """The places in walking order with the metres, the time and the drawn walk to each. A course already published with the same
    places keeps the order of `kept`, its place names, so measuring the walks again does not reorder it. `strict` stops on a verge walk."""
    points = [to_plane(place["at"]) for place in places]
    table = walks(points, roads, paths)
    names = [place["name"] for place in places]
    order = [names.index(name) for name in kept] if sorted(kept) == sorted(names) else shortest(table, start)
    measured = [(0, 0, None), *legs(points, roads, paths, order)]
    verges = [round(verge) for _, verge, _ in measured[1:]]
    if strict and max(verges) > 40:
        raise SystemExit(f"{places[order[0]]['name']}에서 시작하는 코스가 큰길 갓길을 {max(verges)}m 지납니다: {verges}")
    for step, index in enumerate(order):
        place = places[index]
        walk = int(round(measured[step][0], -1)) if step else 0
        yield {**{key: place[key] for key in ("name", "kind", "entrance", "osm", "record", "source") if key in place},
               "latitude": round(place["at"][0], 6), "longitude": round(place["at"][1], 6), "address": place.get("address", "경기도 광주시"),
               "walkMeters": walk, "durationSeconds": max(600, 60 * math.ceil(((walk or 500) / WALK + 300) / 60)),
               **({"path": measured[step][2]} if step else {})}


def write(file, course, places):
    course["places"] = list(places)
    text = json.dumps(course, ensure_ascii=False, indent=2)
    # One point of a drawn walk per line.
    text = re.sub(r"\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]", r"[\1, \2]", text)
    (PLACES / f"{file}.json").write_text(text + "\n")
    signs = sum(place["kind"] == "버스정류장" for place in course["places"])
    print(f"{course['program']['name']} {len(course['places'])}곳, 정류장 {signs}곳, {sum(place['walkMeters'] for place in course['places'])}m")


def kinds(path):
    """The feature code of every record in the shapefile's table, in order."""
    data = member(path, ".dbf")
    count, head, size = struct.unpack("<IHH", data[4:12])
    fields, at = [], 32
    while data[at] != 0x0D:
        fields.append((data[at:at + 11].split(b"\0")[0].decode(), data[at + 16]))
        at += 32
    offset = 1 + sum(length for name, length in fields[:[name for name, _ in fields].index("FTR_CDE")])
    return [data[head + n * size + offset:head + n * size + offset + 5].decode() for n in range(count)]


def walkways(folder):
    """Footways, cycle paths and major roads from OpenStreetMap, and the city's cycle paths, in plane metres."""
    ways = json.loads((folder / "walkways.json").read_text())["elements"]
    line = lambda way: [to_plane((point["lat"], point["lon"])) for point in way["geometry"]]
    return {"ways": [line(way) for way in ways if way["tags"]["highway"] in WAYS],
            "major": [line(way) for way in ways if way["tags"]["highway"] in MAJOR],
            "level": [line(way) for way in ways if way["tags"]["highway"] in MAJOR and not {"bridge", "tunnel"} & set(way["tags"])],
            "overpasses": [line(way) for way in ways if way["tags"]["highway"] in WAYS and {"bridge", "tunnel"} & set(way["tags"])],
            "surfaces": [rings for bounds, rings in shapes(folder / "15121070.bin") if bounds],
            "crosswalks": [rings for bounds, rings in shapes(folder / "15120746.bin") if bounds]}


if __name__ == "__main__":
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "game-map/.terrain-cache/public-data/world2"
    stops, used = list(confirmed(folder)), set()
    roads = list(zip(shapes(folder / "15120688.bin"), kinds(folder / "15120688.bin")))
    paths = walkways(folder)
    # Every course crosses major roads on crosswalks. Footways and cycle paths count only for the later courses.
    roadside = {**paths, "ways": [], "surfaces": []}
    for file, centre, radius, count, *walkable in COURSES:
        course = json.loads((PLACES / f"{file}.json").read_text())
        chosen = choose(stops, list(landmarks(file)), {place.get("record") for place in course["places"]}, centre, radius, count, used)
        write(file, course, in_order(chosen, roads, paths=paths if walkable else roadside, kept=[place["name"] for place in course["places"]], strict=bool(walkable)))
    # The first course keeps its places and its start at the bus terminal.
    course = json.loads((PLACES / "gyeongan.json").read_text())
    write("gyeongan", course, places=in_order([{**place, "at": (place["latitude"], place["longitude"])} for place in course["places"]], roads, 0, roadside,
                                       kept=[place["name"] for place in course["places"]]))
