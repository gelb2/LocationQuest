"""Extract geometry only from an OSM 0.6 snapshot of the Gyeongan stream."""
import hashlib
import json
from pathlib import Path
import sys
from xml.etree.ElementTree import fromstring

root = Path(__file__).resolve().parents[1]
data = Path(sys.argv[1]).read_bytes()
osm = fromstring(data)
nodes = {node.attrib["id"]: [float(node.attrib["lat"]), float(node.attrib["lon"])]
         for node in osm.findall("node")}
way = osm.find("./way[@id='160461741']")
coordinates = [nodes[ref.attrib["ref"]] for ref in way.findall("nd")]
visible = [point for point in coordinates if 37.4068 <= point[0] <= 37.4136]
assert len(visible) >= 8
result = {
    "source": "https://api.openstreetmap.org/api/0.6/map?bbox=127.2545,37.4068,127.2695,37.4153",
    "license": "https://www.openstreetmap.org/copyright",
    "snapshotSha256": hashlib.sha256(data).hexdigest(),
    "wayId": int(way.attrib["id"]),
    "geo": visible,
    "fieldValidation": False,
}
(root / "src" / "river-source.json").write_text(json.dumps(result, indent=2) + "\n")
