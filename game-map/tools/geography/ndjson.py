# 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
"""Build inputs one feature a line (NDJSON), read and written a line at a time, so a build holds one feature, not the whole file.

    ndjson.py <file.json[.gz]> <file.ndjson[.gz]>   turns a FeatureCollection or a list of rows into lines, in the same order"""
import gzip
import json
import sys
from pathlib import Path


def opened(path, mode="rt"):
    path = Path(path)
    if path.suffix == ".gz":
        return gzip.open(path, mode, encoding="utf-8") if "b" not in mode else gzip.open(path, mode)
    return path.open(mode, encoding="utf-8")


def read(path):
    """Every item of an NDJSON file, one at a time. A file that is not NDJSON (the older FeatureCollection) is read whole."""
    path = Path(path)
    if ".ndjson" not in path.name:
        with opened(path) as stream:
            data = json.load(stream)
        yield from data["features"] if isinstance(data, dict) else data
        return
    with opened(path) as stream:
        for line in stream:
            if line.strip():
                yield json.loads(line)


def line(item):
    return json.dumps(item, ensure_ascii=False, separators=(",", ":")) + "\n"


def write(path, items):
    """Writes items a line each. A .gz file carries no time or name, so the same items give the same bytes."""
    path, count = Path(path), 0
    raw = path.open("wb")
    stream = gzip.GzipFile(fileobj=raw, mode="wb", mtime=0, filename="") if path.suffix == ".gz" else raw
    try:
        for item in items:
            stream.write(line(item).encode())
            count += 1
    finally:
        stream.close()
        raw.close()
    return count


if __name__ == "__main__":
    source, target = map(Path, sys.argv[1:3])
    print(target, write(target, read(source)))
