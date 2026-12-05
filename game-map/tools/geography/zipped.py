"""Shapefiles inside zip archives, each read once for the life of a process.

pyshp 3.1 caches several Reader methods with functools.cache, which holds every Reader ever made, and the bytes it reads, until the
process ends. Making a new Reader for each tile kept about 250 MB a tile (the contour file alone 145 MB), so a worker that built
sixty tiles reached 15 GB and more. One Reader per file bounds that to the files themselves."""
import io
from zipfile import ZipFile

import shapefile

readers = {}


def zipped_reader(archive, stem=None, **options):
    """The reader of the shapefile `stem` (else the first one) in `archive`. Readers are kept and shared: do not close them."""
    key = (str(archive), stem)
    if key not in readers:
        with ZipFile(archive) as packed:
            names = {name.lower(): name for name in packed.namelist()}
            stem = stem or next(name for name in packed.namelist() if name.lower().endswith(".shp"))[:-4]
            readers[key] = shapefile.Reader(**options, **{part: io.BytesIO(packed.read(names[f"{stem}.{part}".lower()])) for part in ("shp", "shx", "dbf")})
    return readers[key]
