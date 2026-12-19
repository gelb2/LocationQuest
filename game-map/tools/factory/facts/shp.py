"""A small shapefile/dBase reader over bytes or memory maps. Reads only the fields it is asked for.

Why not pyshp: Seoul's building file has 695,789 rows with 1,815-byte dBase lines; this reads the lines and the
geometry straight from the buffers, so a whole-city pass takes a minute and does not hold the rows."""
import io
import mmap
import struct
from pathlib import Path
from zipfile import ZipFile

import numpy as np


class Shapefile:
    def __init__(self, shp, shx, dbf, encoding="cp949"):
        self.shp, self.shx, self.dbf, self.encoding = shp, shx, dbf, encoding
        self.count = (len(shx) - 100) // 8
        header_end, self.line = struct.unpack("<HH", dbf[8:12])
        self.header_end = header_end
        self.fields, offset = {}, 1
        at = 32
        while dbf[at] != 13:
            name = dbf[at:at + 11].split(b"\0")[0].decode("ascii", "replace")
            width = dbf[at + 16]
            self.fields[name] = (offset, width)
            offset += width
            at += 32
        self.rows = struct.unpack("<I", dbf[4:8])[0]

    def __len__(self):
        return self.count

    def shape(self, index):
        """(shape type, bbox or None, [Nx2 float arrays, one per part])."""
        start = struct.unpack_from(">I", self.shx, 100 + index * 8)[0] * 2 + 8
        kind = struct.unpack_from("<I", self.shp, start)[0]
        if kind == 0:
            return 0, None, []
        if kind in (1, 11, 21):
            x, y = struct.unpack_from("<2d", self.shp, start + 4)
            return kind, (x, y, x, y), [np.array([[x, y]])]
        bbox = struct.unpack_from("<4d", self.shp, start + 4)
        parts, total = struct.unpack_from("<2I", self.shp, start + 36)
        firsts = list(struct.unpack_from(f"<{parts}I", self.shp, start + 44)) + [total]
        points = np.frombuffer(self.shp, dtype="<f8", count=2 * total, offset=start + 44 + 4 * parts).reshape(-1, 2)
        return kind, bbox, [points[a:b] for a, b in zip(firsts, firsts[1:])]

    def bbox(self, index):
        start = struct.unpack_from(">I", self.shx, 100 + index * 8)[0] * 2 + 8
        kind = struct.unpack_from("<I", self.shp, start)[0]
        if kind == 0:
            return kind, None
        if kind in (1, 11, 21):
            x, y = struct.unpack_from("<2d", self.shp, start + 4)
            return kind, (x, y, x, y)
        return kind, struct.unpack_from("<4d", self.shp, start + 4)

    def record(self, index, names):
        begin = self.header_end + index * self.line
        row = self.dbf[begin:begin + self.line]
        out = {}
        for name in names:
            offset, width = self.fields[name]
            out[name] = row[offset:offset + width].replace(b"\0", b"").decode(self.encoding, "replace").strip()
        return out


def open_folder(folder, stem=None, encoding="cp949"):
    """A shapefile from a folder; the buffers are memory maps, kept alive by the object."""
    folder = Path(folder)
    shx = next(folder.glob(f"{stem or ''}*.shx"))
    opened, maps = [], []
    for suffix in (".shp", ".shx", ".dbf"):
        stream = shx.with_suffix(suffix).open("rb")
        opened.append(stream)
        maps.append(mmap.mmap(stream.fileno(), 0, access=mmap.ACCESS_READ))
    shape = Shapefile(*maps, encoding=encoding)
    shape._keep = opened
    return shape


def open_zip(archive, member_part=None, encoding="cp949", inner=None):
    """A shapefile inside a ZIP, read into memory. `member_part` picks the .shp whose name holds it."""
    with ZipFile(archive) as zf:
        names = zf.namelist()
        shp = next(n for n in names if n.lower().endswith(".shp") and (member_part is None or member_part in n))
        stem = shp[:-4]
        pick = lambda ext: next(n for n in names if n.startswith(stem + ".") and n.lower().endswith(ext))
        return Shapefile(zf.read(pick(".shp")), zf.read(pick(".shx")), zf.read(pick(".dbf")), encoding), zf.read(pick(".prj")).decode("utf-8", "replace") if any(n.lower() == (stem + ".prj").lower() for n in names) else ""


def signed_area(ring):
    x, y = ring[:, 0], ring[:, 1]
    return float((x * np.roll(y, -1) - np.roll(x, -1) * y).sum() / 2)
