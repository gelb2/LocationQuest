"""Name and hash (first 12 hex of SHA-256) of every raw file the facts step reads, kept in F/facts/inputs.json."""
import hashlib
import json
import os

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


def digest(path):
    h = hashlib.sha256()
    with open(path, "rb") as stream:
        for block in iter(lambda: stream.read(1 << 24), b""):
            h.update(block)
    return h.hexdigest()[:12]


def build():
    out = {}
    for name, files in FILES.items():
        out[name] = {f.name: digest(f) for f in files}
    paths.OUT.mkdir(parents=True, exist_ok=True)
    temporary = PATH.with_name(f"{PATH.name}.{os.getpid()}.part")
    try:
        temporary.write_text(json.dumps(out, ensure_ascii=False, sort_keys=True, indent=1))
        os.replace(temporary, PATH)
    finally:
        temporary.unlink(missing_ok=True)
    return out


def load():
    if PATH.exists():
        recorded = json.loads(PATH.read_text())
        if all(set(recorded.get(key, {})) == {path.name for path in files} for key, files in FILES.items()):
            return recorded
    return build()
