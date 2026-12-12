# 정본: [도시](../../../design/TERRAIN-DATA-CANON.md#도시)
"""Keep a city's tile layers packed: each <layer>-<hash>.json becomes <layer>-<hash>.json.gz where that is smaller, and the plain file goes.

Usage: pack_tiles.py <tiles folder>
The deployment uploads the repository's game-map/public, so a city past the first keeps its layers packed there (Seoul's 84 MB of layers
are about 17 MB packed). The map asks for the packed copy first and checks the unpacked bytes against the list as before.
The packed file carries no time or name, so the same layer packs to the same bytes."""
import gzip
import io
from pathlib import Path
import re
import sys


def pack(folder):
    before = after = 0
    for path in sorted(Path(folder).glob("*/*.json")):
        if not re.fullmatch(r"[a-z]+-[0-9a-f]{12}\.json", path.name):
            continue
        plain = path.read_bytes()
        packed = io.BytesIO()
        with gzip.GzipFile(fileobj=packed, mode="wb", mtime=0, filename="", compresslevel=9) as stream:
            stream.write(plain)
        before += len(plain)
        if len(packed.getvalue()) < len(plain):
            path.with_name(path.name + ".gz").write_bytes(packed.getvalue())
            path.unlink()
            after += len(packed.getvalue())
        else:
            after += len(plain)
    return before, after


def read_layer(path):
    """A layer file, packed or plain."""
    path = Path(path)
    return gzip.decompress(path.read_bytes()) if path.suffix == ".gz" else path.read_bytes()


if __name__ == "__main__":
    print(*pack(sys.argv[1]))
