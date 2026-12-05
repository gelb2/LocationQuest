"""Write what the course cards, place pictures and success screens need from the recorded courses."""
import csv
import json
import math
from pathlib import Path
import re

from build_city import CENTRE, HEIGHT, REGIONS, WIDTH, place as on_map, spans

ROOT = Path(__file__).resolve().parents[2]
DATA = "https://www.data.go.kr/data/"
SOURCES = {  # where the stories in stories.csv come from
    "names": ("광주시 읍면동의 유래", "https://www.gjcity.go.kr/portal/contents.do?mId=0101090000"),
    "fort": ("광주시 남한산성 안내", "https://www.gjcity.go.kr/tour/contents.do?mId=0101010100"),
    "rock": ("국가유산청", "https://www.heritage.go.kr/heri/cul/culSelectDetail.do?VdkVgwKey=66,00010000,31"),
    "shrine": ("국가유산청", "https://www.heritage.go.kr/heri/cul/culSelectDetail.do?VdkVgwKey=21,00030000,31"),
    "arsenal": ("국가유산청", "https://www.heritage.go.kr/heri/cul/culSelectDetail.do?VdkVgwKey=21,00050000,31"),
    "building": ("광주시 건축물대장", DATA + "15122760/fileData.do"),
    "gis": ("국토교통부 GIS건물통합정보", "https://www.vworld.kr/dtmk/dtmk_ntads_s002.do?svcCde=NA&dsId=18"),
    "park": ("광주시 공원 자료", DATA + "15120882/fileData.do"),
    "parks": ("전국도시공원 표준데이터", DATA + "15012890/standard.do"),
    "gym": ("광주시 체육시설 자료", DATA + "15120877/fileData.do"),
    "bridge": ("광주시 교량 자료", DATA + "15120675/fileData.do"),
    "bridges": ("전국교량 표준데이터", DATA + "15028196/standard.do"),
    "river": ("광주시 하천 자료", DATA + "15120865/fileData.do"),
    "trees": ("전국가로수길 표준데이터", DATA + "15021145/standard.do"),
    "museum": ("전국박물관미술관 표준데이터", DATA + "15017323/standard.do"),
}


def metres(a, b):
    middle = math.radians((a["latitude"] + b["latitude"]) / 2)
    return math.hypot((a["latitude"] - b["latitude"]) * 111_000, (a["longitude"] - b["longitude"]) * 111_320 * math.cos(middle))


if __name__ == "__main__":
    output = ROOT / "src/entities/quest/place-maps.ts"
    notes, maps = [], {}
    for path in sorted((ROOT / "db/places").glob("*.json"), key=lambda path: path.stem):
        area = json.loads(path.read_text())
        places = area["places"]
        walk = sum(place["walkMeters"] for place in places)
        notes.append(f"  '{area['program']['name']}': {{ map: '{path.stem}', runId: '{area['course']['runId']}', meters: {walk:.0f}, cover: '{places[0]['name']}', "
                     f"start: {{ latitude: {places[0]['latitude']}, longitude: {places[0]['longitude']} }} }},\n")
        middle = {key: sum(place[key] for place in places) / len(places) for key in ("latitude", "longitude")}
        region = min(REGIONS, key=lambda name: metres(middle, dict(zip(("latitude", "longitude"), REGIONS[name]))))
        notes[-1] = notes[-1].replace(" },\n", f", region: '{region}'{', untimed: true' if area['course'].get('timeLimit') is False else ''} }},\n")
        for place in places:
            maps[place["name"]] = f"['{(place.get('osm') or place['record']).replace('/', '-')}', {place['latitude']}, {place['longitude']}]"
    head = "// Written by db/places/build_notes.py\n"
    (ROOT / "src/entities/quest/course-notes.ts").write_text(
        head + "import type { Spot } from './distance'\n\n"
        "export const courseNotes: Record<string, { map: string; runId: string; meters: number; cover: string; start: Spot; region: string; untimed?: true }> = {\n" + "".join(notes) + "}\n\n"
        "export const courseRegions: Record<string, { left: number; top: number }> = {\n"
        + "".join(f"  '{name}': {{ left: {on_map(at)['left']}, top: {on_map(at)['top']} }},\n" for name, at in REGIONS.items()) + "}\n\n"
        "/** The picture of the city map and the latitude and longitude its middle and edges stand for. */\n"
        f"export const cityMap = {{ width: {WIDTH}, height: {HEIGHT}, latitude: {CENTRE[0]}, longitude: {CENTRE[1]}, latitudeSpan: {spans()[0]}, longitudeSpan: {spans()[1]} }}\n")
    stories = list(csv.DictReader((ROOT / "db/places/stories.csv").read_text().splitlines()))
    unknown = [story["name"] for story in stories if story["name"] not in maps]
    if unknown:
        raise SystemExit(f"Stories without a place: {unknown}")
    # Courses come first, in walking order. Places that left their course follow, so that earlier missions keep their picture.
    maps = {**maps, **{name: row for name, row in re.findall(r"^  '(.+)': (\[.+\]),$", output.read_text(), re.M) if name not in maps}}
    output.write_text(head + "/** Map picture and the point in its middle, in walking order. */\nexport const placeMaps: Record<string, [string, number, number]> = {\n"
                      + "".join(f"  '{name}': {row},\n" for name, row in maps.items()) + "}\n")
    used = {story["source"] for story in stories}
    (ROOT / "src/entities/quest/place-stories.ts").write_text(
        head + "const from = {\n" + "".join(f"  {key}: {{ label: '{label}', url: '{url}' }},\n" for key, (label, url) in SOURCES.items() if key in used) + "}\n\n"
        "/** One recorded fact about a place and the public record it comes from. */\n"
        "export const placeStories: Record<string, { text: string; source: { label: string; url: string } }> = {\n"
        + "".join(f"  '{story['name']}': {{ text: '{story['text']}', source: from.{story['source']} }},\n" for story in stories) + "}\n")
