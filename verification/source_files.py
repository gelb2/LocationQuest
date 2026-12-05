"""Small shapefile ZIPs like the ones data.go.kr serves, for the source pipeline test. SOURCE-PIPELINE-CANON.md#받는-자료"""
import io
import struct
import zipfile

PRJ = ('PROJCS["Korea_2000_Korea_Central_Belt_2010",GEOGCS["GCS_Korea_2000",DATUM["D_Korea_2000",SPHEROID["GRS_1980",6378137.0,'
       '298.257222101]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],'
       'PARAMETER["False_Easting",200000.0],PARAMETER["False_Northing",600000.0],PARAMETER["Central_Meridian",127.0],'
       'PARAMETER["Scale_Factor",1.0],PARAMETER["Latitude_Of_Origin",38.0],UNIT["Meter",1.0]]')


def shapefile_zip(layer, fields, records):
    """`records` holds (values, shape): a shape is (x, y) for a point or a list of rings of (x, y) for a polygon, in plane metres."""
    polygon = any(not isinstance(shape[0], (int, float)) for _, shape in records)
    bodies = []
    for _, shape in records:
        if polygon:
            points = [point for ring in shape for point in ring]
            xs, ys = [x for x, _ in points], [y for _, y in points]
            starts, at = [], 0
            for ring in shape:
                starts.append(at)
                at += len(ring)
            bodies.append(struct.pack("<i4d2i", 5, min(xs), min(ys), max(xs), max(ys), len(shape), len(points))
                          + struct.pack(f"<{len(starts)}i", *starts) + b"".join(struct.pack("<2d", x, y) for x, y in points))
        else:
            bodies.append(struct.pack("<i2d", 1, *shape))
    content = b"".join(struct.pack(">2i", number + 1, len(body) // 2) + body for number, body in enumerate(bodies))
    header = struct.pack(">7i", 9994, 0, 0, 0, 0, 0, (100 + len(content)) // 2) + struct.pack("<2i8d", 1000, 5 if polygon else 1, *[0.0] * 8)
    widths = {name: width for name, width in fields}
    size = 1 + sum(widths.values())
    dbf = struct.pack("<B3BIHH20x", 3, 126, 12, 5, len(records), 32 + 32 * len(fields) + 1, size)
    for name, width in fields:
        dbf += name.encode().ljust(11, b"\0") + b"C" + b"\0" * 4 + bytes([width, 0]) + b"\0" * 14
    dbf += b"\r"
    for values, _ in records:
        dbf += b" " + b"".join(str(values.get(name, "")).encode("cp949")[:width].ljust(width, b" ") for name, width in fields)
    dbf += b"\x1a"
    archive = io.BytesIO()
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as out:
        out.writestr(layer + ".shp", header + content)
        out.writestr(layer + ".dbf", dbf)
        out.writestr(layer + ".prj", PRJ)
    return archive.getvalue()


def plane(latitude, longitude):
    """Korea 2000 central belt metres of a point, by the course builder's conversion."""
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "db/places"))
    from build_walks import to_plane
    return to_plane((latitude, longitude))
