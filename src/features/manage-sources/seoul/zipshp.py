"""Open shapefiles inside a ZIP (nested ZIPs too) with pyshp. Names are decoded from cp949 when not flagged UTF-8.

정본: [서울 원천](../../../../SOURCE-PIPELINE-CANON.md#서울-원천) · 기록: [서울 원천 수집](../../../../records/SEOUL-SOURCES-20261212.md)
"""

import io, zipfile
import shapefile


def _name(info):
    n = info.filename
    if not info.flag_bits & 0x800:
        try:
            n = n.encode('cp437').decode('cp949')
        except UnicodeError:
            pass
    return n


def readers(path, encoding='cp949', shapes_only=False):
    def walk(zf):
        names = {_name(i): i for i in zf.infolist()}
        for n, i in names.items():
            if n.lower().endswith('.zip'):
                yield from walk(zipfile.ZipFile(io.BytesIO(zf.read(i))))
            if n.lower().endswith('.shp'):
                stem = n[:-4]
                part = lambda ext: io.BytesIO(zf.read(names[stem + ext])) if stem + ext in names else None
                yield n, shapefile.Reader(shp=part('.shp'), shx=part('.shx'), dbf=None if shapes_only else part('.dbf'), encoding=encoding)
    yield from walk(zipfile.ZipFile(path))
