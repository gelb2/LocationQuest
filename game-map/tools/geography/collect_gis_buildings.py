"""Reduce the national GIS건물통합정보 (dt_d010, one province per file) to the buildings of one region, a building a line.

Usage: collect_gis_buildings.py <unpacked AL_D010 folder> <raw folder>/buildings.ndjson.gz --bbox W S E N
Only the rows whose box meets the given box are read from the shapefiles (through their index), whatever the province's size."""
import argparse
from hashlib import file_digest
import mmap
from pathlib import Path
import struct

# Column codes of AL_D010: source shape, parcel, use, structure, approval date, total area, height, names, floors.
KEPT = {"A0": "shape", "A2": "pnu", "A9": "use", "A11": "structure", "A13": "approved", "A14": "totalM2",
        "A16": "heightM", "A24": "name", "A25": "block", "A26": "floors"}
NUMBERS = {"totalM2", "heightM", "floors"}


def mapped(path):
    stream = path.open("rb")
    return stream, mmap.mmap(stream.fileno(), 0, access=mmap.ACCESS_READ)


def records(folder, region):
    west, south, east, north = region
    for index in sorted(folder.glob("*.shx")):
        (shape_file, shapes), (table_file, table) = mapped(index.with_suffix(".shp")), mapped(index.with_suffix(".dbf"))
        _, header, length = struct.unpack("<IHH", table[4:12])
        fields, offset, start = [], 32, 1
        while table[offset] != 13:
            name, width = table[offset:offset + 11].split(b"\0")[0].decode(), table[offset + 16]
            fields.append((name, start, width))
            offset, start = offset + 32, start + width
        offsets = index.read_bytes()[100:]
        for row in range(len(offsets) // 8):
            at = struct.unpack_from(">I", offsets, row * 8)[0] * 2 + 8
            if struct.unpack_from("<I", shapes, at)[0] != 5:
                continue
            x0, y0, x1, y1 = struct.unpack_from("<4d", shapes, at + 4)
            if x0 > east or x1 < west or y0 > north or y1 < south:
                continue
            count, total = struct.unpack_from("<2I", shapes, at + 36)
            parts = [*struct.unpack_from(f"<{count}I", shapes, at + 44), total]
            points = [struct.unpack_from("<2d", shapes, at + 44 + 4 * count + 16 * i) for i in range(total)]
            line = table[header + row * length:header + (row + 1) * length]
            values = {name: line[begin:begin + width].decode("cp949", "replace").replace("\0", "").strip()
                      for name, begin, width in fields if name in KEPT}
            yield [points[a:b] for a, b in zip(parts, parts[1:])], values
        for item in (shapes, table, shape_file, table_file):
            item.close()


def properties(values):
    result = {}
    for code, name in KEPT.items():
        value = values[code]
        if name in NUMBERS:
            try:
                value = round(float(value), 2)
            except ValueError:
                value = 0
            value = int(value) if name == "floors" else value
        if value:
            result[name] = value
    return result


if __name__ == "__main__":
    from pyproj import Transformer
    import ndjson
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, help="unpacked AL_D010 shapefiles")
    parser.add_argument("output", type=Path)
    parser.add_argument("--bbox", nargs=4, type=float, default=(127.2541, 37.4079, 127.2667, 37.4152))
    args = parser.parse_args()
    west, south, east, north = args.bbox
    forward = Transformer.from_crs("EPSG:4326", "EPSG:5186", always_xy=True).transform
    backward = Transformer.from_crs("EPSG:5186", "EPSG:4326", always_xy=True).transform

    def features():
        for rings, values in records(args.folder, (*forward(west, south), *forward(east, north))):
            kept = properties(values)
            polygon = [[[round(value, 8) for value in backward(x, y)] for x, y in ring] for ring in rings]
            yield {"type": "Feature", "id": kept.pop("shape"), "properties": kept, "geometry": {"type": "Polygon", "coordinates": polygon}}

    # A building a line, in the order of the shapefiles, so no more than one building is held at a time.
    count = ndjson.write(args.output, features())
    with args.output.open("rb") as stream:
        print(count, args.output.stat().st_size, file_digest(stream, "sha256").hexdigest())
