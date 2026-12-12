"""Provider adapters. Only approved presentation fields leave the raw sources."""
from gzip import open as gzip_open
from collections import Counter
from zipfile import ZipFile
import xml.etree.ElementTree as ET

from pyproj import CRS
import shapefile
from shapely.geometry import Point, LineString, Polygon, shape
from shapely.ops import polygonize, unary_union
from shapely import make_valid
from shapely.errors import GEOSException

from zipped import zipped_reader


def official_records(path, source, frame, key_field):
    stem = source["layer"]
    with ZipFile(path) as archive:
        crs = CRS.from_wkt(archive.read(stem + ".prj").decode("utf-8-sig"))
        expected_crs = CRS(source["crs"])
        if crs.to_epsg() != expected_crs.to_epsg():
            raise ValueError(f"{stem}: unexpected source CRS")
    reader = zipped_reader(path, stem, encoding="cp949")
    min_x, min_z, max_x, max_z = frame.extent.bounds
    search = (min_x + frame.east, frame.north - max_z, max_x + frame.east, frame.north - min_z)
    candidates = []
    for row in reader.iterShapeRecords(bbox=search):
        if row.shape.shapeType == shapefile.NULL:
            continue
        properties = row.record.as_dict()
        source_id = properties[key_field]
        if source_id in (None, ""):
            raise ValueError(f"{stem}: feature missing source ID")
        geometry = frame.to_local(shape(row.shape.__geo_interface__), expected_crs)
        if geometry.intersects(frame.extent):
            candidates.append((str(source_id), row.record.oid, geometry, properties))
    frequency = Counter(item[0] for item in candidates)
    for source_id, row_id, geometry, properties in candidates:
        identity = source_id if frequency[source_id] == 1 else f"{source_id}.row-{row_id}"
        yield identity, geometry, properties


def osm_tags(element):
    return {tag.attrib["k"]: tag.attrib["v"] for tag in element.findall("tag")}


class OsmRegion:
    def __init__(self, path, frame):
        with gzip_open(path, "rb") as stream:
            root = ET.parse(stream).getroot()
        self.frame = frame
        self.nodes = {node.get("id"): (float(node.get("lon")), float(node.get("lat"))) for node in root.findall("node")}
        self.ways = {way.get("id"): way for way in root.findall("way")}
        self.relations = root.findall("relation")

    def line(self, way):
        nodes = [node.get("ref") for node in way.findall("nd")]
        if len(nodes) < 2 or any(node not in self.nodes for node in nodes):
            return None
        return LineString([self.nodes[node] for node in nodes])

    def area_relation(self, relation):
        lines = {"outer": [], "inner": []}
        for member in relation.findall("member"):
            role = member.get("role") or "outer"
            if member.get("type") != "way" or role not in lines:
                continue
            way = self.ways.get(member.get("ref"))
            line = self.line(way) if way is not None else None
            if line is None:
                return None
            lines[role].append(line)
        try:
            shells = unary_union(list(polygonize(lines["outer"])))
            holes = unary_union(list(polygonize(lines["inner"])))
            return shells.difference(holes)
        except GEOSException:
            # Rings that cross themselves (some of Seoul's) are mended part by part; a relation that still fails is left out.
            try:
                return unary_union([make_valid(part) for part in polygonize(lines["outer"])]).difference(unary_union([make_valid(part) for part in polygonize(lines["inner"])]))
            except GEOSException:
                return None

    def features(self):
        members = set()
        for relation in self.relations:
            tags = osm_tags(relation)
            if tags.get("type") != "multipolygon":
                continue
            if not any(key in tags for key in ("building", "natural", "landuse", "leisure", "water")):
                continue
            geometry = self.area_relation(relation)
            if geometry is None or geometry.is_empty:
                continue
            members.update(member.get("ref") for member in relation.findall("member") if member.get("type") == "way")
            yield from self.local_feature("relation", relation, geometry, tags)
        for source_id, way in self.ways.items():
            tags = osm_tags(way)
            if not tags:
                continue
            line = self.line(way)
            if line is None:
                continue
            if source_id not in members and line.is_closed and len(line.coords) >= 4 and (
                tags.get("area") == "yes" or tags.get("place") == "square" or any(key in tags for key in ("building", "landuse", "leisure", "natural", "amenity"))
            ):
                yield from self.local_feature("way", way, make_valid(Polygon(line)), tags)
            elif tags.get("highway") or tags.get("waterway") or tags.get("barrier") == "city_wall":
                yield from self.local_feature("way", way, line, tags)

    def local_feature(self, kind, element, shape, tags):
        geometry = self.frame.to_local(shape, "EPSG:4326")
        if geometry.intersects(self.frame.extent):
            yield f"osm/{kind}/{element.get('id')}", geometry, tags, int(element.get("version", 0))
