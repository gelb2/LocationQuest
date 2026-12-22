"""Name and hash (first 12 hex of SHA-256) of every raw file the facts step reads, kept in F/facts/inputs.json."""
import hashlib
import json
import os
from pathlib import Path

from . import paths

FILES = {
    "vworld": [paths.VWORLD / f"{paths.VWORLD_EDITION}.{ext}" for ext in ("shp", "shx", "dbf")],
    "vworld-parcels": [paths.PARCELS / f"{paths.PARCELS.name}.{ext}" for ext in ("shp", "shx", "dbf", "prj")],
    "register-title": [paths.REGISTER_MAIN], "register-basic": [paths.REGISTER_OVERVIEW], "ngii-building": [paths.NGII_BUILDING],
    "osm": [paths.OSM], "shops": [paths.SHOPS], "entrances": [paths.ENTRANCE_WALK, paths.ENTRANCE_CAR],
    "public-facility": [paths.FACILITY, paths.CULTURE, paths.NIGHT, paths.STATIONS, paths.PLANNING, paths.HERITAGE,
                        *sorted(paths.STANDARD.glob("std-15013109.json")), *sorted(paths.STANDARD.glob("std-15017323.json")),
                        *sorted(paths.STANDARD.glob("std-15021141.json"))],
}
PATH = paths.OUT / "inputs.json"


REGISTRY = Path(__file__).resolve().parents[1] / "sources" / "registry.json"


def source_hashes():
    """Check the complete digest, including for files with unchanged names, sizes and timestamps."""
    pinned = {}
    for group in json.loads(REGISTRY.read_text())["groups"]:
        pinned.update(group.get("sha256", {}))
    hashes = {}
    for files in FILES.values():
        for file in files:
            name = file.relative_to(paths.CACHE).as_posix()
            with file.open("rb") as stream:
                actual = hashlib.file_digest(stream, "sha256").hexdigest()
            if pinned.get(name) != actual:
                raise ValueError("원본 판본 불일치 " + name)
            hashes[name] = actual
    return hashes


def snapshot():
    hashes = source_hashes()
    return {group: {f.name: hashes[f.relative_to(paths.CACHE).as_posix()][:12] for f in files}
            for group, files in FILES.items()}


def build(before=None):
    out = snapshot()
    if before is not None and out != before:
        raise ValueError("건물 대조표 자료를 준비하는 동안 원본이 바뀌었습니다.")
    paths.OUT.mkdir(parents=True, exist_ok=True)
    temporary = PATH.with_name(f"{PATH.name}.{os.getpid()}.part")
    try:
        temporary.write_text(json.dumps(out, ensure_ascii=False, sort_keys=True, indent=1))
        os.replace(temporary, PATH)
    finally:
        temporary.unlink(missing_ok=True)
    return out


def load():
    # Replacing the receipt here would label old lookup tables as products of a new source edition.
    expected = snapshot()
    if not PATH.is_file() or json.loads(PATH.read_text()) != expected:
        raise ValueError("대조표의 원본 판본이 바뀌었거나 준비 기록이 없습니다. python -m facts prepare를 실행하세요.")
    return expected


if __name__ == "__main__":
    print(json.dumps(load(), ensure_ascii=False))
