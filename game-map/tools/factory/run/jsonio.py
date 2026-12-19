"""The file rules of the design's chapter 1.0: UTF-8, fixed key order, no line breaks, gzip without time or name, hash of the unpacked bytes."""
import gzip
import hashlib
import io
import json
import os
from pathlib import Path


def dumps(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()


def pack(raw):
    out = io.BytesIO()
    with gzip.GzipFile(fileobj=out, mode="wb", mtime=0, filename="", compresslevel=9) as stream:
        stream.write(raw)
    return out.getvalue()


def hash12(raw):
    return hashlib.sha256(raw).hexdigest()[:12]


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def write(path, value):
    """Writes JSON, packed when the name ends in .gz, through a temporary file so a stopped run never leaves half a file. Returns the 12-character hash."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = dumps(value)
    data = pack(raw) if path.suffix == ".gz" else raw
    temp = path.with_name(path.name + f".{os.getpid()}.part")
    temp.write_bytes(data)
    os.replace(temp, path)
    return hash12(raw)


def read(path):
    data = Path(path).read_bytes()
    return json.loads(gzip.decompress(data) if str(path).endswith(".gz") else data)


def file_hash(path):
    """12-character hash of a file's unpacked content, or None when it is missing."""
    path = Path(path)
    if not path.is_file():
        return None
    data = path.read_bytes()
    return hash12(gzip.decompress(data) if path.suffix == ".gz" else data)


def append_line(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "a", encoding="utf-8") as stream:
        stream.write(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n")


def read_lines(path):
    path = Path(path)
    if not path.is_file():
        return []
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
