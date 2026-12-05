"""Write walk-grid.ts, the 5 m walking grid of the whole city that course drafts measure walks on. SOURCE-PIPELINE-CANON.md#코스-초안

Usage: python3 src/features/manage-sources/build_walk_grid.py [folder]
The folder is the one build_walks.py reads (15120688 road surface, 15121070 cycle paths, walkways.json). The cells are marked by the
same functions and rules as the courses that count footways (build_walks.grid with paths), over the city box instead of one course.
"""
import base64
import gzip
import hashlib
from pathlib import Path
import struct
import sys

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "db/places"))
import build_walks as walks  # noqa: E402

BOX = ((37.29, 127.12), (37.53, 127.48))  # the city box of the source rules
# Cell classes and the cost of a metre in each: 0 off any road (5), 1 road, footway or cycle path (1), 2 a major road's carriageway
# with nothing to walk on beside it (VERGE), 3 a major road's carriageway or middle away from a crossing (ACROSS).
CLASSES = {walks.OFF_ROAD: 0, 1: 1, walks.VERGE: 2, walks.ACROSS: 3}
FILES = ("15120688.bin", "15121070.bin", "15120746.bin", "walkways.json")


def build(folder):
    """The cells of walks.grid with footways and cycle paths, over the city box."""
    corners = [walks.to_plane((latitude, longitude)) for latitude in (BOX[0][0], BOX[1][0]) for longitude in (BOX[0][1], BOX[1][1])]
    west, north = int(min(x for x, _ in corners) // 5 * 5), int(max(y for _, y in corners) // 5 * 5 + 5)
    columns, rows = int((max(x for x, _ in corners) - west) / 5) + 1, int((north - min(y for _, y in corners)) / 5) + 1
    size = columns * rows
    marks = {name: bytearray(size) for name in ("road", "pavement", "carriage", "sidewalk", "crosswalk", "crossing", "band", "middle")}
    mark = lambda name: lambda cell: marks[name].__setitem__(cell, 1)
    area = lambda rings, name: walks.fill(mark(name), rings, west, north, columns, rows)
    line = lambda points, name, reach=0.0: [marks[name].__setitem__(cell, 1) for cell in walks.trace(points, west, north, columns, rows, reach)]

    def grow(source, target):
        for cell in (index for index, value in enumerate(source) if value):
            for step in (-columns - 1, -columns, -columns + 1, -1, 0, 1, columns - 1, columns, columns + 1):
                if 0 <= cell + step < size:
                    target[cell + step] = 1

    for (bounds, rings), kind in zip(walks.shapes(folder / "15120688.bin"), walks.kinds(folder / "15120688.bin")):
        if bounds:
            area(rings, "road")
            area(rings, "pavement" if kind == "AE002" else "carriage")
    marks["sidewalk"][:] = marks["pavement"]
    paths = walks.walkways(folder)
    for rings in paths["surfaces"]:
        area(rings, "pavement")
    for points in paths["ways"]:
        line(points, "pavement")
    beside = bytearray(size)
    grow(marks["pavement"], beside)
    for rings in paths["crosswalks"]:
        area(rings, "crosswalk")
    grow(marks["crosswalk"], marks["crossing"])
    for points in paths["major"]:
        line(points, "band", 7)
    for points in paths["level"]:
        line(points, "middle", walks.CELL * 0.75)
    for points in paths["overpasses"]:
        line(points, "crossing", walks.CELL * 0.75)
    road, pavement, carriage, sidewalk, crossing, band, middle = (marks[name] for name in
                                                                  ("road", "pavement", "carriage", "sidewalk", "crossing", "band", "middle"))
    kinds = bytearray(size)
    for cell in range(size):
        cost = 1 if road[cell] or pavement[cell] else walks.OFF_ROAD
        if (band[cell] and carriage[cell] and not pavement[cell] or middle[cell] and not sidewalk[cell]) and not crossing[cell]:
            cost = walks.ACROSS
        if band[cell] and not beside[cell]:
            cost = max(cost, walks.VERGE)
        kinds[cell] = CLASSES[cost]
    data, offsets = bytearray(), []
    for row in range(rows):
        offsets.append(len(data))
        cells, column = kinds[row * columns:(row + 1) * columns], 0
        while column < columns:
            end = column
            while end < columns and cells[end] == cells[column]:
                end += 1
            run = (end - column) << 3 | cells[column]
            while run >= 128:
                data.append(run & 127 | 128)
                run >>= 7
            data.append(run)
            column = end
    offsets.append(len(data))
    packed = gzip.compress(struct.pack(f"<{len(offsets)}I", *offsets) + bytes(data), 9, mtime=0)
    return west, north, columns, rows, packed


if __name__ == "__main__":
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "game-map/.terrain-cache/public-data/world2"
    west, north, columns, rows, packed = build(folder)
    hashes = {name: hashlib.sha256((folder / name).read_bytes()).hexdigest() for name in FILES}
    text = base64.b64encode(packed).decode()
    lines = "\n".join(f"  '{text[at:at + 120]}'," for at in range(0, len(text), 120))
    (ROOT / "src/features/manage-sources/walk-grid.ts").write_text(
        "// Generated by build_walk_grid.py. Do not edit. 정본: [코스 초안](../../../SOURCE-PIPELINE-CANON.md#코스-초안)\n"
        + "".join(f"// {name} SHA-256 {digest}\n" for name, digest in hashes.items())
        + f"export const walkGrid = {{ west: {west}, north: {north}, columns: {columns}, rows: {rows}, cell: 5, data: [\n{lines}\n].join('') }}\n")
    print(f"{columns}×{rows} cells, {len(packed)} bytes packed")
