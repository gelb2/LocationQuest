"""Zones: the 40 zones of the landmark ledger (seoul/places/<zone>-manifest.json) and the rest zones that hold every other tile of Seoul,
so `run --all` covers the whole city (design chapter 20, item 9)."""
import json
import re
import subprocess
from pathlib import Path

import jsonio
from paths import CACHE, CONFIG, F, GAME_MAP, HERE, RUN, python

PLACES = CACHE / "seoul" / "places"


def parse(tile):
    east, south = tile.split("_")
    return int(east), int(south)


def manifest_zones():
    zones = {}
    for path in sorted(PLACES.glob("*-manifest.json")):
        zone = json.loads(path.read_text())["zone"]
        east, south = zone["tiles_east"], zone["tiles_south"]
        zones[zone["name"]] = [f"{e}_{s}" for e in range(east[0], east[1] + 1) for s in range(south[0], south[1] + 1)]
    return zones


def rest_zones(listed):
    """Tiles that touch Seoul's boundary and lie in no listed zone, in blocks of 5 × 5 tiles named rest-<block east>_<block south>."""
    taken = {tile for tiles in listed.values() for tile in tiles}
    cache = RUN / "zones" / "seoul-tiles.json"
    if not cache.is_file():
        admin = CACHE / "seoul" / "admin" / "HangJeongDong_ver20261001.geojson"
        out = subprocess.run([python(), str(HERE / "seoul_tiles.py"), str(admin)], capture_output=True, text=True, check=True, env={"PYTHONWARNINGS": "ignore", "PATH": "/usr/bin:/bin"}).stdout
        cache.parent.mkdir(parents=True, exist_ok=True)
        cache.write_text(out)
    seoul = json.loads(cache.read_text())
    blocks = {}
    for tile in seoul:
        if tile in taken:
            continue
        east, south = parse(tile)
        blocks.setdefault(f"rest-{east // 5}_{south // 5}", []).append(tile)
    return {name: sorted(tiles, key=parse) for name, tiles in sorted(blocks.items())}


def all_zones(with_rest=True):
    listed = manifest_zones()
    if not with_rest or not listed:
        return listed
    try:
        return listed | rest_zones(listed)
    except (subprocess.CalledProcessError, OSError):
        return listed


def order(zones):
    first = [name for name in CONFIG["zoneOrder"] if name in zones]
    rest = sorted(name for name in zones if name not in first and not name.startswith("rest-"))
    return first + rest + sorted(name for name in zones if name.startswith("rest-"))


def map_zones():
    """지도에 있는 조각을 구역에 하나씩 나눈 표(geodata/cities/seoul/zone-tiles.json). 구역의 5×5칸 표끼리는 겹치거나 사이가 비어서, 지도에 이미 있는 조각은 이 표를 따른다."""
    path = GAME_MAP / "geodata" / "cities" / "seoul" / "zone-tiles.json"
    return json.loads(path.read_text()) if path.is_file() else {}


def tiles_of(zone):
    if zone in map_zones():
        return map_zones()[zone]
    zones = all_zones(with_rest=zone.startswith("rest-"))
    if zone not in zones:
        raise SystemExit(f"구역 {zone}이 없다. 있는 구역: " + ", ".join(order(manifest_zones())))
    return zones[zone]


def landmarks_of(zone):
    path = PLACES / f"{zone}-landmarks.json"
    return json.loads(path.read_text())["landmarks"] if path.is_file() else []


def next_zone_without_tiles(have):
    """The first zone in order whose tiles are all missing from `have` (a set of tile ids)."""
    zones = manifest_zones()
    for name in order(zones):
        if not any(tile in have for tile in zones[name]):
            return name
    return None
