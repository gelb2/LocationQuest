"""Link each recorded place to its picture and tell the website which places the maps cover. Courses come from db/places/build_walks.py."""
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[3]
PICTURES = ROOT / "public/places"
QUEST = ROOT / "src/entities/quest"
HEAD = "// Written by game-map/tools/geography/build_courses.py\n"

def picture_name(record):
    """As capture.mjs names a picture: other characters as '-', and a record with non-ASCII letters gets 10 hex digits of its SHA-1."""
    name = re.sub(r"[^A-Za-z0-9_]", "-", record)
    return name + ("-" + hashlib.sha1(record.encode()).hexdigest()[:10] if re.search(r"[^\x00-\x7f]", record) else "")


if __name__ == "__main__":
    regions = json.loads((ROOT / "game-map/geodata/regions.json").read_text())
    rows = "".join(f"  {{ id: '{region['id']}', title: '{region['title']}', bounds: {region['bbox']} }},\n" for region in regions)
    (QUEST / "map-regions.ts").write_text(
        HEAD + "/** West, south, east and north of every region of the game map. */\n"
        f"export const mapRegions: {{ id: string; title: string; bounds: [number, number, number, number] }}[] = [\n{rows}]\n")
    output = QUEST / "place-stills.ts"
    # Gwangju's lists sit in db/places, each other city's in db/places/<city>/; a city's picture is named '<city>-<record>' (capture.mjs stills).
    lists = [(path, "") for path in sorted((ROOT / "db/places").glob("*.json"))] + [(path, path.parent.name + "-") for path in sorted((ROOT / "db/places").glob("*/*.json"))]
    picture = lambda place, prefix: prefix + picture_name(place.get("osm") or place["record"])
    current = {place["name"]: picture(place, prefix) for path, prefix in lists for place in json.loads(path.read_text())["places"]}
    # Every list against the pictures on disk, so a list whose places have no picture shows by itself.
    cover = {str(path.relative_to(ROOT / "db/places")): [place["name"] for place in json.loads(path.read_text())["places"] if not (PICTURES / f"{picture(place, prefix)}.webp").is_file()] for path, prefix in lists}
    (ROOT / "game-map/geodata/place-pictures.json").write_text(json.dumps({name: {"places": len(json.loads((ROOT / "db/places" / name).read_text())["places"]), "missing": len(left), "first": left[:20]} for name, left in cover.items()}, ensure_ascii=False, indent=1) + "\n")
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
