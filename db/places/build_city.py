"""Draw the city map behind the course list. Usage: python3 db/places/build_city.py <folder with 15120688.bin and 15120692.bin>"""
import json
import math
from pathlib import Path
import subprocess
import sys

from build_walks import ROOT, shapes, to_degrees

WIDTH, HEIGHT, CENTRE, METRES = 960, 860, (37.4145, 127.2535), 20_500
REGIONS = {"시내": (37.420, 127.251), "태전·오포": (37.380, 127.230), "초월": (37.398, 127.298), "곤지암": (37.351, 127.341), "신현": (37.363, 127.160), "남한산성": (37.479, 127.182)}


def place(at):
    """Percent from the left and the top of the map. A north-up approximation within 50 m over the city."""
    unit = METRES / WIDTH
    return {"left": round(50 + (at[1] - CENTRE[1]) * 111_320 * math.cos(math.radians(CENTRE[0])) / unit / WIDTH * 100, 1),
            "top": round(50 - (at[0] - CENTRE[0]) * 111_000 / unit / HEIGHT * 100, 1)}


def plane(latitude, longitude):
    east, north = 200_000, 600_000
    for _ in range(8):
        found = to_degrees(east, north)
        east += (longitude - found[1]) * 111_320 * math.cos(math.radians(latitude))
        north += (latitude - found[0]) * 111_000
    return east, north


def drawn(records, smallest, skip, end):
    east, north = plane(*CENTRE)
    unit, west, top = METRES / WIDTH, east - METRES / 2, north + METRES * HEIGHT / WIDTH / 2
    text = ""
    for bounds, rings in records:
        if not bounds or max(bounds[2] - bounds[0], bounds[3] - bounds[1]) < smallest or bounds[0] > west + METRES or bounds[2] < west or bounds[1] > top or bounds[3] < top - HEIGHT * unit:
            continue
        for ring in rings:
            text += "M" + "L".join(f"{(x - west) / unit:.1f} {(top - y) / unit:.1f}" for x, y in ring[::skip] + ring[-1:]) + end
    return text


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    hills, roads = drawn(shapes(folder / "15120692.bin"), 250, 8, ""), drawn(shapes(folder / "15120688.bin"), 90, 1, "Z")
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{WIDTH}" height="{HEIGHT}"><rect width="{WIDTH}" height="{HEIGHT}" fill="#c9d8c9"/>'
           f'<path d="{hills}" fill="none" stroke="#afc0b2"/><path d="{roads}" fill="#f6f9f6" stroke="#f6f9f6" stroke-width="1.6"/></svg>')
    subprocess.run(["node", "--input-type=module", "-e", """
import sharp from 'sharp'; let text = ''; for await (const part of process.stdin) text += part;
await sharp(Buffer.from(JSON.parse(text)), { unlimited: true }).resize(760).webp({ quality: 60 }).toFile('public/maps/city.webp');
"""], input=json.dumps(svg), text=True, cwd=ROOT, check=True)
