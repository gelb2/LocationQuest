"""Write what the course cards and place pictures need from the recorded courses."""
import json
import math
from pathlib import Path

from build_city import REGIONS, place as on_map

ROOT = Path(__file__).resolve().parents[2]
DETOUR = 1.35


def metres(a, b):
    middle = math.radians((a["latitude"] + b["latitude"]) / 2)
    return math.hypot((a["latitude"] - b["latitude"]) * 111_000, (a["longitude"] - b["longitude"]) * 111_320 * math.cos(middle))


if __name__ == "__main__":
    notes, maps = [], []
    for path in sorted((ROOT / "db/places").glob("*.json"), key=lambda path: path.stem):
        area = json.loads(path.read_text())
        places = area["places"]
        walk = sum(b.get("walkMeters") or round(DETOUR * metres(a, b), -1) for a, b in zip(places, places[1:]))
        notes.append(f"  '{area['program']['name']}': {{ map: '{path.stem}', runId: '{area['course']['runId']}', meters: {walk:.0f}, cover: '{places[0]['name']}', "
                     f"start: {{ latitude: {places[0]['latitude']}, longitude: {places[0]['longitude']} }} }},\n")
        middle = {key: sum(place[key] for place in places) / len(places) for key in ("latitude", "longitude")}
        region = min(REGIONS, key=lambda name: metres(middle, dict(zip(("latitude", "longitude"), REGIONS[name]))))
        notes[-1] = notes[-1].replace(" },\n", f", region: '{region}' }},\n")
        maps += [f"  '{place['name']}': ['{(place.get('osm') or place['record']).replace('/', '-')}', {place['latitude']}, {place['longitude']}],\n" for place in places]
    head = "// Written by db/places/build_notes.py\n"
    (ROOT / "src/entities/quest/course-notes.ts").write_text(
        head + "import type { Spot } from './distance'\n\n"
        "export const courseNotes: Record<string, { map: string; runId: string; meters: number; cover: string; start: Spot; region: string }> = {\n" + "".join(notes) + "}\n\n"
        "export const courseRegions: Record<string, { left: number; top: number }> = {\n"
        + "".join(f"  '{name}': {{ left: {on_map(at)['left']}, top: {on_map(at)['top']} }},\n" for name, at in REGIONS.items()) + "}\n")
    (ROOT / "src/entities/quest/place-maps.ts").write_text(head + "/** Map picture and the point in its middle. */\nexport const placeMaps: Record<string, [string, number, number]> = {\n" + "".join(maps) + "}\n")
