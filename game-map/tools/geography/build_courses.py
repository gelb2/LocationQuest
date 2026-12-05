"""Link each recorded place to its picture and tell the website which places the maps cover. Courses come from db/places/build_walks.py."""
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[3]
PICTURES = ROOT / "public/places"
QUEST = ROOT / "src/entities/quest"
HEAD = "// Written by game-map/tools/geography/build_courses.py\n"

if __name__ == "__main__":
    regions = json.loads((ROOT / "game-map/geodata/regions.json").read_text())
    rows = "".join(f"  {{ id: '{region['id']}', title: '{region['title']}', bounds: {region['bbox']} }},\n" for region in regions)
    (QUEST / "map-regions.ts").write_text(
        HEAD + "/** West, south, east and north of every region of the game map. */\n"
        f"export const mapRegions: {{ id: string; title: string; bounds: [number, number, number, number] }}[] = [\n{rows}]\n")
    output = QUEST / "place-stills.ts"
    current = {place["name"]: re.sub(r"[^A-Za-z0-9_]", "-", place.get("osm") or place["record"])
               for path in sorted((ROOT / "db/places").glob("*.json")) for place in json.loads(path.read_text())["places"]}
    # Missions received under an earlier name keep their picture. A place that left its course is shown on its street map.
    mapped, kept = set(re.findall(r"^  '(.+)': \[", (QUEST / "place-maps.ts").read_text(), re.M)), set(current.values())
    files = {name: file for name, file in re.findall(r"^  '(.+)': '(.+)',$", output.read_text(), re.M) if name not in mapped or file in kept} | current
    missing = sorted(name for name, file in files.items() if not (PICTURES / f"{file}.webp").is_file())
    if missing:
        raise SystemExit(f"Render these places first: {missing}")
    rows = "".join(f"  '{name}': '{file}',\n" for name, file in files.items())
    output.write_text(f"{HEAD}export const placeStills: Record<string, string> = {{\n{rows}}}\n")
    print(len(files), "places")
    print("Not used:", *sorted(path.name for path in PICTURES.glob("*.webp") if path.stem not in {*files.values(), "gyeongan"}))
