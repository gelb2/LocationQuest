"""Link each recorded place to its picture from the 3D map. Courses themselves come from db/places/build_walks.py."""
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[3]
PICTURES = ROOT / "public/places"
OUTPUT = ROOT / "src/entities/quest/place-stills.ts"

if __name__ == "__main__":
    west, south, east, north = json.loads((ROOT / "game-map/geodata/gyeongan.json").read_text())["bbox"]
    # Missions received under an earlier stop name keep their picture.
    files = dict(re.findall(r"^  '(.+)': '(.+)',$", OUTPUT.read_text(), re.M))
    for path in sorted((ROOT / "db/places").glob("*.json")):
        for place in json.loads(path.read_text())["places"]:
            if west < place["longitude"] < east and south < place["latitude"] < north:
                files[place["name"]] = re.sub(r"[^A-Za-z0-9_]", "-", place.get("osm") or place["record"])
    missing = sorted(name for name, file in files.items() if not (PICTURES / f"{file}.webp").is_file())
    if missing:
        raise SystemExit(f"Render these places first: {missing}")
    rows = "".join(f"  '{name}': '{file}',\n" for name, file in files.items())
    OUTPUT.write_text(f"// Written by game-map/tools/geography/build_courses.py\nexport const placeStills: Record<string, string> = {{\n{rows}}}\n")
    print(len(files), "places")
