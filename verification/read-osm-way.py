"""Return the outline and name of an OSM way absent from the render layers."""
import gzip
import json
import sys
from xml.etree import ElementTree


with gzip.open(sys.argv[1]) as compressed:
    osm = ElementTree.parse(compressed).getroot()
way = osm.find(f"./way[@id='{int(sys.argv[2])}']")
if way is None:
    raise ValueError("원본에서 장소를 찾을 수 없습니다.")
nodes = {node.attrib["id"]: (float(node.attrib["lon"]), float(node.attrib["lat"]))
         for node in osm.findall("node")}
name = way.find("./tag[@k='name']").attrib["v"]
print(json.dumps({"name": name, "ring": [nodes[node.attrib["ref"]] for node in way.findall("nd")]}))
