"""Collect every source of the map regions listed in geodata/regions.json and write their catalogs.

Usage: collect_region.py <raw folder> <region>...
The folder holds data.go.kr files named by number, the national shop list (15083033) as rows of this city in shops.ndjson,
and the buildings collect_gis_buildings.py cut from the province file in buildings.ndjson.gz, both a row a line (ndjson.py).
The older whole-file buildings.json.gz and shops.json are read when the line files are not there."""
import argparse
import gzip
from hashlib import sha256
import io
import json
from pathlib import Path
import urllib.request
import xml.etree.ElementTree as ET

import ndjson
from collect_register import tenants
from collect_street import collect as street
from collect_contours import contour_lines, forward
from collect_cover import cover, rivers
from projection import widened
from shapely.geometry import box, shape
from shapely.ops import transform

REACH = 800  # metres drawn around a region in the same way as inside it. The fog covers what lies beyond.
NEAR = 330  # street fixtures and shop signs only show within this of a camera that stays over the region

GEODATA = Path(__file__).resolve().parents[2] / "geodata"
SHARED = ("river_zone", "bridges", "bike_paths", "street_trees", "elevation")
KEPT_TAGS = {"highway", "lanes", "building", "building:levels", "height", "natural", "water", "waterway", "landuse", "leisure", "barrier", "historic",
             "bridge", "tunnel", "layer", "surface", "area", "amenity", "railway", "type", "roof:shape", "tourism"}
HOMES = ("단독주택", "공동주택")
CITY = "41610"  # Gwangju in the parcel numbers
# Streets the first region has too few of to matter.
MORE_ROADS = {"trunk": 17, "trunk_link": 7, "primary_link": 7, "secondary_link": 6, "tertiary_link": 6, "track": 3}


def mapped(bbox):
    """The OpenStreetMap extract without its contributors, contacts and addresses."""
    west, south, east, north = bbox
    address = f"https://api.openstreetmap.org/api/0.6/map?bbox={west - .0004:.4f},{south - .0004:.4f},{east + .0004:.4f},{north + .0004:.4f}"
    request = urllib.request.Request(address, headers={"User-Agent": "map build"})
    with urllib.request.urlopen(request, timeout=120) as response:
        source = ET.parse(response).getroot()
    root, used = ET.Element("osm", license=source.get("license"), attribution=source.get("attribution")), set()
    for element in [*source.findall("way"), *source.findall("relation")]:
        tags = {tag.get("k"): tag.get("v") for tag in element.findall("tag")}
        item = ET.SubElement(root, element.tag, id=element.get("id"), version=element.get("version"))
        item.extend(child for child in element if child.tag != "tag")
        # Only a public building keeps its name, so no home can be told by it.
        public = "building" not in tags or tags["building"] in ("public", "civic", "hospital", "school", "train_station") or tags.keys() & {"amenity", "tourism", "historic", "leisure", "railway"}
        for key in sorted(tags.keys() & (KEPT_TAGS | ({"name"} if public else set()))):
            ET.SubElement(item, "tag", k=key, v=tags[key])
        used.update(node.get("ref") for node in element.findall("nd"))
    for node in source.findall("node"):
        if node.get("id") in used:
            ET.SubElement(root, "node", id=node.get("id"), lat=node.get("lat"), lon=node.get("lon"))
    return address, ET.tostring(root, encoding="utf-8")


def raw_input(raw, name):
    """The line file of buildings or shops in the raw folder, else the older whole file."""
    return next(path for path in (raw / f"{name}.ndjson.gz", raw / f"{name}.ndjson", raw / f"{name}.json.gz", raw / f"{name}.json") if path.is_file())


def buildings(path, bbox):
    west, south, east, north = bbox
    seen = {}
    for item in ndjson.read(path):
        points = item["geometry"]["coordinates"][0]
        if min(x for x, _ in points) < east and max(x for x, _ in points) > west and min(y for _, y in points) < north and max(y for _, y in points) > south:
            # Record numbers repeat outside the city. A building of a neighbouring city carries its city code and how often its number came before.
            city = item["properties"].get("pnu", CITY)[:5]
            if city == CITY:
                yield item
                continue
            key = f"{city}{int(item['id']):08d}"
            seen[key] = seen.get(key, -1) + 1
            yield {**item, "id": f"{key}{seen[key]}"}


def collect(raw, region):
    bbox, wide, near = region["bbox"], widened(region["bbox"], REACH), widened(region["bbox"], NEAR)
    center = ((bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2)
    x, y = forward(*center)
    inner = transform(forward, box(*wide))
    reach = max(abs(value) for value in (inner.bounds[0] - x, inner.bounds[2] - x, inner.bounds[1] - y, inner.bounds[3] - y)) + 40
    # A building keeps its name unless it is a home.
    inside = [{**item, "properties": {key: value for key, value in item["properties"].items() if key != "block" and (key != "name" or item["properties"].get("use") not in HOMES)}}
              for item in buildings(raw_input(raw, "buildings"), wide) if shape(item["geometry"]).intersects(box(*wide))]
    homes = {item["properties"].get("pnu") for item in inside if item["properties"].get("use") in HOMES}
    homes -= {item["properties"].get("pnu") for item in inside if item["properties"].get("use") not in HOMES}
    address, osm = mapped(wide)
    return address, {
        "osm": osm,
        "gis_buildings": inside,
        "building_register": tenants(ndjson.read(raw_input(raw, "shops")), near, homes),
        "street_objects": street(raw, wide, fixtures=False) + street(raw, near, ground=False),
        "contours": contour_lines(raw / "15120692.bin", wide),
        "streams": list(rivers(raw / "15120865.bin", inner.buffer(40), 7)),
        "land_cover": [cover((x, y), reach, 1)],
    }


DESCRIBED = {
    "osm": {"publisher": "OpenStreetMap 기여자", "license": "ODbL-1.0", "catalog": "https://www.openstreetmap.org/copyright"},
    "streams": {"publisher": "경기도 광주시", "edition": "2025-11-25", "license": "이용허락범위 제한 없음", "catalog": "https://www.data.go.kr/data/15120865/fileData.do"},
}


def write(region, address, found, day):
    first = json.loads((GEODATA / "gyeongan.json").read_text())["sources"]
    own = GEODATA / f"{region['id']}.json"
    before = json.loads(own.read_text()) if own.is_file() else {"sources": {}}
    # The surveyed edge of Gwangju-daero belongs to the riverside alone.
    sources = {key: first[key] for key in SHARED} | {key: value for key, value in before["sources"].items() if key == "road_edges"}
    for key, data in found.items():
        name = f"{region['id']}-{key.replace('_', '-')}.{'osm' if key == 'osm' else 'geojson'}.gz"
        packed = io.BytesIO()
        with gzip.GzipFile(fileobj=packed, mode="wb", mtime=0, filename="") as stream:
            stream.write(data if key == "osm" else json.dumps({"type": "FeatureCollection", "features": data}, ensure_ascii=False, separators=(",", ":")).encode())
        (GEODATA / "source" / name).write_bytes(packed.getvalue())
        sources[key] = {**first.get(key, {}), **DESCRIBED.get(key, {}), "file": name, "archive": f"source/{name}", "format": "osm-xml" if key == "osm" else "geojson",
                        "crs": "EPSG:4326", "sha256": sha256(packed.getvalue()).hexdigest()}
    sources["osm"] |= {"download": address, "edition": f"{day} KST snapshot"}
    west, south, east, north = region["bbox"]
    catalog = {
        "id": region["id"], "bbox": region["bbox"], "origin": before.get("origin", [round((west + east) / 2, 4), round((south + north) / 2, 4)]),
        "projection": "EPSG:5186", "reachM": REACH, "elevationPitch": 12, "elevationMargin": 12, "roadWidths": MORE_ROADS,
        "featured": [{"id": ref.replace("/", "-"), "title": title, "ref": ref, "kind": "landmark"} for ref, title in region["featured"].items()]
        if "featured" in region else before["featured"],
        "sources": sources,
    }
    (GEODATA / f"{region['id']}.json").write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n")
    print(region["id"], {key: round((GEODATA / source["archive"]).stat().st_size / 1000) for key, source in sources.items() if "archive" in source}, "kB")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("raw", type=Path)
    parser.add_argument("regions", nargs="+")
    parser.add_argument("--day", required=True, help="date of the OpenStreetMap extract")
    args = parser.parse_args()
    for region in json.loads((GEODATA / "regions.json").read_text()):
        if region["id"] in args.regions:
            write(region, *collect(args.raw, region), args.day)
