"""Write mission courses for the named public places in the city's street records."""
import gzip
import json
import math
from pathlib import Path
import re
from uuid import NAMESPACE_URL, uuid5

ROOT = Path(__file__).resolve().parents[3]
ARCHIVE = ROOT / "game-map/geodata/source/gyeongan-street-202605.geojson.gz"
FIRST = ROOT / "db/places/gyeongan.json"
WALK = 1.05  # metres a second, with crossings
DETOUR = 1.35
# Only point records: an area has no recorded entrance, so its center can lie outside the 15 m approval radius.
COURSES = {
    "stop": {"file": "gyeongan-stops.json", "name": "경안동 정류장 걷기", "dataset": "15120724", "kind": "버스정류장", "entrance": "승차장"},
}


def metres(a, b):
    middle = math.radians((a["latitude"] + b["latitude"]) / 2)
    return math.hypot((a["latitude"] - b["latitude"]) * 111_000, (a["longitude"] - b["longitude"]) * 111_320 * math.cos(middle))


def title(name):
    name = re.sub(r"\s+", " ", name.replace("_", "·").replace(",", "·")).strip()
    return None if "TAXI" in name.upper() else f"{name} 정류장"


def candidates(kind, taken):
    with gzip.open(ARCHIVE, "rt", encoding="utf-8") as stream:
        features = json.load(stream)["features"]
    places, names = [], set()
    for item in features:
        properties = item["properties"]
        name = properties["kind"] == kind and properties.get("name") and title(properties["name"])
        if not name or name in names:
            continue
        longitude, latitude = item["geometry"]["coordinates"]
        place = {"name": name, "latitude": round(latitude, 6), "longitude": round(longitude, 6), "record": item["id"]}
        if 37.4080 < latitude < 37.4151 and 127.2543 < longitude < 127.2665 and all(metres(place, other) > 35 for other in [*taken, *places]):
            places.append(place)
            names.add(name)
    return places


def walk(places):
    """Visits the nearest unvisited place next, starting from the southernmost one."""
    left = sorted(places, key=lambda place: (place["latitude"], place["longitude"]))
    route = [left.pop(0)]
    while left:
        following = min(left, key=lambda place: metres(route[-1], place))
        left.remove(following)
        route.append(following)
    for index, place in enumerate(route):
        distance = metres(route[index - 1], place) if index else 500
        place["durationSeconds"] = max(600, 60 * math.ceil((distance * DETOUR / WALK + 300) / 60))
    return route


if __name__ == "__main__":
    taken = json.loads(FIRST.read_text())["places"]
    for kind, course in COURSES.items():
        places = [{"name": place["name"], "kind": course["kind"], "entrance": course["entrance"], "record": place["record"],
                   "latitude": place["latitude"], "longitude": place["longitude"], "address": "경기도 광주시 경안동 일대",
                   "durationSeconds": place["durationSeconds"]} for place in walk(candidates(kind, taken))]
        taken += places
        identity = lambda part: str(uuid5(NAMESPACE_URL, f"locationquest/{course['file']}/{part}"))
        (ROOT / "db/places" / course["file"]).write_text(json.dumps({
            "areaCode": "gyeongan", "program": {"id": identity("program"), "name": course["name"]},
            "course": {"runId": identity("run"), "version": 1},
            "source": {"provider": "경기도 광주시", "reuseScope": "이용허락범위 제한 없음",
                       "url": f"https://www.data.go.kr/data/{course['dataset']}/fileData.do"},
            "publishReason": "광주시 공간정보 좌표로 등록. 현장 확인 전", "places": places,
        }, ensure_ascii=False, indent=2) + "\n")
        print(course["name"], len(places), [place["name"] for place in places])
    rows = [place for path in sorted((ROOT / "db/places").glob("*.json")) for place in json.loads(path.read_text())["places"]]
    files = "".join(f"  '{place['name']}': '{re.sub(r'[^A-Za-z0-9_]', '-', place.get('osm') or place['record'])}',\n" for place in rows)
    (ROOT / "src/entities/quest/place-stills.ts").write_text(
        f"// Written by game-map/tools/geography/build_courses.py\nexport const placeStills: Record<string, string> = {{\n{files}}}\n")
