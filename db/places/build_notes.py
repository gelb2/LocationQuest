"""Write the length and first photo point of every recorded course for the course cards."""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DETOUR = 1.35


def metres(a, b):
    middle = math.radians((a["latitude"] + b["latitude"]) / 2)
    return math.hypot((a["latitude"] - b["latitude"]) * 111_000, (a["longitude"] - b["longitude"]) * 111_320 * math.cos(middle))


if __name__ == "__main__":
    lines = []
    for path in sorted((ROOT / "db/places").glob("*.json"), key=lambda path: path.stem):
        area = json.loads(path.read_text())
        places = area["places"]
        walk = round(DETOUR * sum(metres(*pair) for pair in zip(places, places[1:])), -1)
        lines.append(f"  '{area['course']['runId']}': {{ meters: {walk:.0f}, cover: '{places[0]['name']}', "
                     f"start: {{ latitude: {places[0]['latitude']}, longitude: {places[0]['longitude']} }} }},\n")
    (ROOT / "src/entities/quest/course-notes.ts").write_text(
        "// Written by db/places/build_notes.py\nimport type { Spot } from './distance'\n\n"
        "export const courseNotes: Record<string, { meters: number; cover: string; start: Spot }> = {\n" + "".join(lines) + "}\n")
