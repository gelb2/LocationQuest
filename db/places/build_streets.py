"""Cut the city's road surfaces into the map that reporters move under the pin. Usage: python3 db/places/build_streets.py [folder with 15120688.bin, as in build_walks.py]"""
from collections import defaultdict
import json
import math
from pathlib import Path
import sys

from build_walks import PLACES, ROOT, shapes, to_degrees

LATITUDE, LONGITUDE = 0.01, 0.0125  # degrees in a tile, about 1.1 km both ways. street-map.tsx uses the same numbers.
SIZE = 1000


def spot(latitude, longitude):
    return longitude / LONGITUDE * SIZE, -latitude / LATITUDE * SIZE


def line(points):
    """Relative whole units, without points that do not move the line."""
    kept = [points[0]]
    for before, (x, y), after in zip(points, points[1:], points[2:]):
        (px, py), (ax, ay) = kept[-1], after
        length = math.hypot(ax - px, ay - py)
        off = abs((ax - px) * (py - y) - (px - x) * (ay - py)) / length if length else math.hypot(x - px, y - py)
        if off > 0.8:
            kept.append((x, y))
    if len(kept) < 3:
        return None
    whole = [(round(x), round(y)) for x, y in kept]
    return whole[0], "M{0} {1}l" + " ".join(f"{bx - ax} {by - ay}" for (ax, ay), (bx, by) in zip(whole, whole[1:])).replace(" -", "-") + "z"


if __name__ == "__main__":
    tiles = defaultdict(list)
    for bounds, rings in shapes((Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "game-map/.terrain-cache/public-data/world2") / "15120688.bin"):
        for ring in rings if bounds else []:
            drawn = line([spot(*to_degrees(x, y)) for x, y in ring[:-1]])
            if not drawn:
                continue
            (x, y), text = drawn
            points = [spot(*to_degrees(*corner)) for corner in ((bounds[0], bounds[1]), (bounds[2], bounds[3]))]
            for column in range(math.floor(points[0][0] / SIZE), math.floor(points[1][0] / SIZE) + 1):
                for row in range(math.floor(points[1][1] / SIZE), math.floor(points[0][1] / SIZE) + 1):
                    tiles[column, row].append(text.format(x - column * SIZE, y - row * SIZE))
    names = {}
    for path in PLACES.glob("*.json"):
        for place in json.loads(path.read_text())["places"]:
            x, y = spot(place["latitude"], place["longitude"])
            names[place["name"]] = x, y
    folder = ROOT / "public/maps/streets"
    folder.mkdir(exist_ok=True)
    for old in folder.glob("*.svg"):
        old.unlink()
    for (column, row), roads in tiles.items():
        labels = "".join(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="7"/><text x="{x + 22:.0f}" y="{y + 8:.0f}">{name.removesuffix(" 정류장")}</text>'
                         for name, (x, y) in ((name, (x - column * SIZE, y - row * SIZE)) for name, (x, y) in names.items())
                         if -420 < x < SIZE + 10 and -30 < y < SIZE + 30)
        (folder / f"{column}_{-row}.svg").write_text(
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {SIZE} {SIZE}"><path fill="#f6f9f6" stroke="#748176" d="{"".join(roads)}"/>'
            + (f'<g fill="#172c31" font-family="sans-serif" font-size="24" font-weight="700">{labels}</g>' if labels else "") + "</svg>\n")
    sizes = [path.stat().st_size for path in folder.glob("*.svg")]
    print(len(sizes), "tiles", sum(sizes) // 1000, "kB, largest", max(sizes) // 1000, "kB")
