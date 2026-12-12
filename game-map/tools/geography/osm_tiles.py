# 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
"""Cut the OpenStreetMap extract of each tile from a country extract (Geofabrik .osm.pbf), instead of asking the editing API.

Usage: [LQ_CITY=seoul] osm_tiles.py <country .osm.pbf> <raw folder> --only -13_-1,-12_0 [--day 2026-12-11]
Writes <raw folder>/osm/<tile>.osm.gz and .url as build_tiles.py --fetch does, with the same contents a `map?bbox=` call gives
after collect_region.mapped: the ways with a node in the tile's box (GROW + FETCH metres around it), every node of those ways,
the relations that hold one of them, and only the tags the map keeps. The country file is read twice, the second time only for the
nodes of those ways that lie outside the boxes; nothing but the boxes' features is held."""
import argparse
import gzip
import io
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

import osmium

from collect_region import KEPT_TAGS
from tiles import tile_id, wgs_bounds

GROW, FETCH, PAD = 160, 40, .0004  # as build_tiles.py and collect_region.mapped
LICENSE = "http://opendatacommons.org/licenses/odbl/1-0/"
ATTRIBUTION = "http://www.openstreetmap.org/copyright"


def public(tags):
    """As collect_region.mapped: only a public building keeps its name, so no home can be told by it."""
    return "building" not in tags or tags["building"] in ("public", "civic", "hospital", "school", "train_station") \
        or tags.keys() & {"amenity", "tourism", "historic", "leisure", "railway"}


# Past what the API extracts keep: the style a building is built in, so a palace hall gets its tiled roof (Seoul's 광화문).
MORE_TAGS = {"building:architecture", "place"}


def kept(tags):
    return {key: tags[key] for key in sorted(tags.keys() & (KEPT_TAGS | MORE_TAGS | ({"name"} if public(tags) else set())))}


def cut(pbf, boxes):
    """Nodes, ways and relations of the country file that the boxes need."""
    west, south = min(b[0] for b in boxes.values()), min(b[1] for b in boxes.values())
    east, north = max(b[2] for b in boxes.values()), max(b[3] for b in boxes.values())
    nodes, ways, relations = {}, {}, {}
    for item in osmium.FileProcessor(str(pbf), osmium.osm.NODE | osmium.osm.WAY | osmium.osm.RELATION):
        if item.is_node():
            if item.location.valid() and west <= item.location.lon <= east and south <= item.location.lat <= north:
                nodes[item.id] = (item.location.lat, item.location.lon)
        elif item.is_way():
            refs = [node.ref for node in item.nodes]
            if any(ref in nodes for ref in refs):
                ways[item.id] = (item.version, refs, {tag.k: tag.v for tag in item.tags})
        else:
            members = [(member.type, member.ref, member.role) for member in item.members]
            if any((kind == "w" and ref in ways) or (kind == "n" and ref in nodes) for kind, ref, _ in members):
                relations[item.id] = (item.version, members, {tag.k: tag.v for tag in item.tags})
    # The nodes of the boxes' ways that lie outside every box, read in a second pass over nodes alone.
    wanted = {ref for _, refs, _ in ways.values() for ref in refs} - nodes.keys()
    if wanted:
        for item in osmium.FileProcessor(str(pbf), osmium.osm.NODE):
            if item.id in wanted and item.location.valid():
                nodes[item.id] = (item.location.lat, item.location.lon)
    return nodes, ways, relations


def extract(box, nodes, ways, relations):
    """What the editing API's map call gives for one box, as collect_region.mapped keeps it."""
    west, south, east, north = box[0] - PAD, box[1] - PAD, box[2] + PAD, box[3] + PAD
    inside = lambda ref: ref in nodes and west <= nodes[ref][1] <= east and south <= nodes[ref][0] <= north
    held = {way for way, (_, refs, _) in ways.items() if any(inside(ref) for ref in refs)}
    root, used = ET.Element("osm", license=LICENSE, attribution=ATTRIBUTION), set()
    for way in sorted(held):
        version, refs, tags = ways[way]
        item = ET.SubElement(root, "way", id=str(way), version=str(version))
        for ref in refs:
            ET.SubElement(item, "nd", ref=str(ref))
        for key, value in kept(tags).items():
            ET.SubElement(item, "tag", k=key, v=value)
        used.update(refs)
    names = {"n": "node", "w": "way", "r": "relation"}
    for relation in sorted(relations):
        version, members, tags = relations[relation]
        if not any((kind == "w" and ref in held) or (kind == "n" and inside(ref)) for kind, ref, _ in members):
            continue
        item = ET.SubElement(root, "relation", id=str(relation), version=str(version))
        for kind, ref, role in members:
            ET.SubElement(item, "member", type=names[kind], ref=str(ref), role=role)
        for key, value in kept(tags).items():
            ET.SubElement(item, "tag", k=key, v=value)
    for ref in sorted(used):
        if ref in nodes:
            lat, lon = nodes[ref]
            ET.SubElement(root, "node", id=str(ref), lat=f"{lat:.7f}", lon=f"{lon:.7f}")
    return ET.tostring(root, encoding="utf-8"), len(used)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("pbf", type=Path)
    parser.add_argument("raw", type=Path)
    parser.add_argument("--only", required=True, help="tile ids, comma separated")
    parser.add_argument("--day", required=True, help="the day of the country extract")
    args = parser.parse_args()
    tiles = [tuple(map(int, identity.split("_"))) for identity in args.only.split(",")]
    boxes = {tile: wgs_bounds(*tile, GROW + FETCH) for tile in tiles}
    nodes, ways, relations = cut(args.pbf, boxes)
    print(len(nodes), "nodes", len(ways), "ways", len(relations), "relations", file=sys.stderr)
    (args.raw / "osm").mkdir(parents=True, exist_ok=True)
    for tile, box in boxes.items():
        data, count = extract(box, nodes, ways, relations)
        packed = io.BytesIO()
        with gzip.GzipFile(fileobj=packed, mode="wb", mtime=0, filename="") as stream:
            stream.write(data)
        (args.raw / "osm" / f"{tile_id(*tile)}.osm.gz").write_bytes(packed.getvalue())
        (args.raw / "osm" / f"{tile_id(*tile)}.url").write_text(f"geofabrik:{args.pbf.name}#bbox={','.join(f'{v:.6f}' for v in box)}\n{args.day}\n")
        print(tile_id(*tile), count, "nodes", len(packed.getvalue()), "bytes", file=sys.stderr)


if __name__ == "__main__":
    main()
