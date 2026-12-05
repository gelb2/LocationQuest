"""Readers for the public records the course files are made from. Standard library only.

The files lie in one folder under the names listed in sources.csv. The default is the main checkout's
game-map/.terrain-cache/public-data/world2. Points are (latitude, longitude).
"""
import csv
import gzip
import json
import math
from pathlib import Path
import struct
import xml.etree.ElementTree as ET

from build_walks import ROOT, member, shapes, to_degrees

PLACES = ROOT / "db/places"
FOLDER = ROOT / "game-map/.terrain-cache/public-data/world2"


def folder(argv, at=1):
    return Path(argv[at]) if len(argv) > at else FOLDER


def text(path):
    data = path.read_bytes()
    for encoding in ("utf-8-sig", "cp949"):
        try:
            return data.decode(encoding)
        except UnicodeDecodeError:
            continue


def rows(path):
    return list(csv.reader(text(path).splitlines()))


def table(path):
    """The rows of a zipped shapefile's table, in order."""
    data = member(path, ".dbf")
    count, head, size = struct.unpack("<IHH", data[4:12])
    fields, at = [], 32
    while data[at] != 0x0D:
        fields.append((data[at:at + 11].split(b"\0")[0].decode(), data[at + 16]))
        at += 32
    for n in range(count):
        at, row = head + n * size + 1, {}
        for name, width in fields:
            row[name] = data[at:at + width].decode("cp949", "replace").strip()
            at += width
        yield row


def layer(path):
    """(row, rings) of every record of a zipped shapefile in EPSG:5186. A point is one ring of one point."""
    for row, (bounds, rings) in zip(table(path), shapes(path)):
        if bounds:
            yield row, [[to_degrees(*point) for point in ring] for ring in rings] or [[to_degrees(*bounds[:2])]]


def plane(point, origin):
    return (point[1] - origin[1]) * 111_320 * math.cos(math.radians(origin[0])), (point[0] - origin[0]) * 111_000


def inside(point, ring):
    found = False
    for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
        if (b > point[1]) != (d > point[1]) and point[0] < (c - a) * (point[1] - b) / (d - b) + a:
            found = not found
    return found


def gap(point, rings):
    """Metres from the point to the rings: 0 inside a closed ring, else to the nearest edge or point."""
    if any(len(ring) > 3 and ring[0] == ring[-1] and inside(point, ring) for ring in rings):
        return 0.0
    best = math.inf
    for ring in rings:
        for a, b in zip(ring, ring[1:] or ring):
            (ax, ay), (bx, by) = plane(a, point), plane(b, point)
            length = (bx - ax) ** 2 + (by - ay) ** 2
            share = 0 if not length else max(0, min(1, -(ax * (bx - ax) + ay * (by - ay)) / length))
            best = min(best, math.hypot(ax + share * (bx - ax), ay + share * (by - ay)))
    return best


def osm(folder):
    """Every tagged feature of the OpenStreetMap extracts in folder/osm, keyed like `way/123`."""
    found = {}
    for path in sorted((folder / "osm").glob("*.osm")):
        root = ET.parse(path).getroot()
        nodes = {node.get("id"): (float(node.get("lat")), float(node.get("lon"))) for node in root.iter("node")}
        ways = {way.get("id"): [nodes[nd.get("ref")] for nd in way.iter("nd") if nd.get("ref") in nodes] for way in root.iter("way")}
        tags = lambda element: {tag.get("k"): tag.get("v") for tag in element.iter("tag")}
        for node in root.iter("node"):
            found.setdefault("node/" + node.get("id"), (tags(node), [[nodes[node.get("id")]]]))
        for way in root.iter("way"):
            found.setdefault("way/" + way.get("id"), (tags(way), [ways[way.get("id")]]))
        for relation in root.iter("relation"):
            outer = [ways[m.get("ref")] for m in relation.iter("member") if m.get("type") == "way" and m.get("role") in ("outer", "") and m.get("ref") in ways]
            if len(outer) >= len(found.get("relation/" + relation.get("id"), ({}, []))[1]):  # an area extract holds part of a relation
                found["relation/" + relation.get("id")] = (tags(relation), outer)
    return found


def buildings(folder):
    """국토교통부 building outlines by parcel number (PNU), and a lookup of (properties, outline) around a point."""
    by_lot, cells = {}, {}
    for feature in json.load(gzip.open(folder / "buildings.json.gz"))["features"]:
        geometry, properties = feature["geometry"], feature["properties"]
        polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
        for polygon in polygons:
            ring = [(lat, lon) for lon, lat in polygon[0]]
            by_lot.setdefault(properties.get("pnu"), []).append(ring)
            cells.setdefault((round(ring[0][0] * 500), round(ring[0][1] * 500)), []).append((properties, ring))
    near = lambda point: [item for dy in (-1, 0, 1) for dx in (-1, 0, 1) for item in cells.get((round(point[0] * 500) + dy, round(point[1] * 500) + dx), [])]
    return by_lot, near


def register(folder):
    """The building register rows of a parcel: (name, use, approval date)."""
    codes = {}
    for code, _, town, village in (line.split(",") for line in member(folder / "15122657.bin", "코드.csv").decode("cp949").splitlines()[1:]):
        codes.setdefault(code, town if town == village else f"{town} {village}")
    lots = {}
    for row in rows(folder / "15122660.bin")[1:]:
        if len(row) >= 6:
            lots.setdefault((row[2].strip(), int(row[3] or 0), int(row[4] or 0)), []).append((row[0], row[5].strip()))
    detail = {}
    for row in rows(folder / "15122760.bin")[1:]:
        detail.setdefault(row[0], []).append((row[6], row[12]))
    def of(pnu):
        found = lots.get((codes.get(pnu[:10], ""), int(pnu[11:15]), int(pnu[15:19])), []) if pnu[10] == "1" else []
        return [(name, use, approved) for number, name in found for use, approved in detail.get(number, [("", "")])]
    return of
