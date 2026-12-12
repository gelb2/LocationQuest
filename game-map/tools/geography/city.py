# 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
"""The city a build works on, from geodata/cities.json. LQ_CITY names it; without it the default city (gwangju).
Every tool that builds tiles, areas or far ground reads the city here, so the same code builds each city into its own folders."""
import json
import os
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[2]
CITIES = json.loads((PROJECT / "geodata/cities.json").read_text())
NAME = os.environ.get("LQ_CITY") or CITIES["default"]
if NAME not in CITIES["cities"]:
    raise SystemExit(f"LQ_CITY={NAME}: not in geodata/cities.json")
CITY = CITIES["cities"][NAME]
# Where the city's map files lie under game-map/public, and its build record and region list in the repository.
PUBLIC = PROJECT / "public" / CITY["path"]
RECORD = PROJECT / CITY["record"]
REGIONS = PROJECT / CITY["regions"]
REGION_FOLDER = REGIONS.parent


def own_building(code):
    """True if a building's parcel number starts with the city's own code, so its record number is unique as it is."""
    return CITY["homeSigungu"] is not None and code == CITY["homeSigungu"]


def in_city(code):
    return any(code.startswith(prefix) for prefix in CITY["sigungu"])


def regions():
    return json.loads(REGIONS.read_text()) if REGIONS.is_file() else []
