"""Provider adapters. Only approved presentation fields leave the raw sources."""
from gzip import open as gzip_open
from collections import Counter
from zipfile import ZipFile
import sys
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


WIDE_SHORE = 400  # 버린 물 관계의 물가가 조각에 이만큼(m) 들면 넓은 물이다


def osm_tags(element):
    return {tag.attrib["k"]: tag.attrib["v"] for tag in element.findall("tag")}


class OsmRegion:
    """OSM 추출 파일 하나. `patched`는 빠져도 되는 넓은 물 관계의 번호와, 그 물을 뒤에 고치는 도구의 이름이다."""
    def __init__(self, path, frame, patched=None):
        self.path, self.patched, self.dropped = path, patched or {}, []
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
        lines, missing = {"outer": [], "inner": []}, 0
        for member in relation.findall("member"):
            role = member.get("role") or "outer"
            if member.get("type") != "way" or role not in lines:
                continue
            way = self.ways.get(member.get("ref"))
            line = self.line(way) if way is not None else None
            if line is None:
                missing += 1
            else:
                lines[role].append(line)
        if missing:
            self.drop(relation, missing, [*lines["outer"], *lines["inner"]])
            return None
        try:
            shells = unary_union(list(polygonize(lines["outer"])))
            holes = unary_union(list(polygonize(lines["inner"])))
            return shells.difference(holes)
        except GEOSException:
            # Rings that cross themselves (some of Seoul's) are mended part by part; a relation that still fails is left out.
            try:
                return unary_union([make_valid(part) for part in polygonize(lines["outer"])]).difference(unary_union([make_valid(part) for part in polygonize(lines["inner"])]))
            except GEOSException:
                self.drop(relation, 0, [])
                return None

    def drop(self, relation, missing, held):
        """면을 이룰 수 없는 관계를 버렸다고 알린다. 넓은 물을 버리면 다른 자료의 윤곽이 물이 되어 둔치와 섬을 덮으므로 만들기를 멈춘다."""
        identity, tags = relation.get("id"), osm_tags(relation)
        shore = sum(self.frame.to_local(line, "EPSG:4326").intersection(self.frame.extent).length for line in held)
        kind = tags.get("natural") or tags.get("landuse") or tags.get("leisure") or ("building" if "building" in tags else "water")
        self.dropped.append((identity, tags.get("name"), kind, missing))
        said = f"{self.path}: 버린 관계 {identity} {tags.get('name', '이름 없음')} ({kind}), 빠진 선 {missing}개, 조각에 든 선 {shore:.0f}m"
        if (tags.get("natural") == "water" or "water" in tags) and shore >= WIDE_SHORE and identity not in self.patched:
            raise ValueError(said + ". 넓은 물이라 멈춘다. 관계의 선을 모두 담거나, 뒤에 고치는 도구를 geodata/cities.json의 patchedWater에 적는다")
        print(said, file=sys.stderr)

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
