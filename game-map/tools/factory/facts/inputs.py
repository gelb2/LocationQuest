"""Name and hash (first 12 hex of SHA-256) of every raw file the facts step reads, kept in F/facts/inputs.json."""
import hashlib
import json

from . import paths

FILES = {
    "vworld": [paths.VWORLD / f"{paths.VWORLD_EDITION}.{ext}" for ext in ("shp", "shx", "dbf")],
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
    PATH.write_text(json.dumps(out, ensure_ascii=False, sort_keys=True, indent=1))
    return out


def load():
    return json.loads(PATH.read_text()) if PATH.exists() else build()
