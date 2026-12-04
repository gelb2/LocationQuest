"""Write what the course cards and place pictures need from the recorded courses."""
import json
import math
from pathlib import Path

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
        maps += [f"  '{place['name']}': '{(place.get('osm') or place['record']).replace('/', '-')}',\n" for place in places]
    head = "// Written by db/places/build_notes.py\n"
    (ROOT / "src/entities/quest/course-notes.ts").write_text(
        head + "import type { Spot } from './distance'\n\n"
        "export const courseNotes: Record<string, { map: string; runId: string; meters: number; cover: string; start: Spot }> = {\n" + "".join(notes) + "}\n")
    (ROOT / "src/entities/quest/place-maps.ts").write_text(head + "export const placeMaps: Record<string, string> = {\n" + "".join(maps) + "}\n")
