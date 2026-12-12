"""Cut a box out of an OSM PBF with complete ways (pyosmium, no osmium-tool).

정본: [서울 원천](../../../../SOURCE-PIPELINE-CANON.md#서울-원천) · 기록: [서울 원천 수집](../../../../records/SEOUL-SOURCES-20261212.md)

Kept: nodes in the box; ways with at least one node in the box, with all their nodes; multipolygon relations
(not boundary) with a member way kept, with all member ways and their nodes; other relations touching kept objects,
without completing their members.
Usage: cut_osm.py <in.pbf> <out.pbf> <west> <south> <east> <north>"""
import sys
import osmium

src, dst = sys.argv[1], sys.argv[2]
w, s, e, n = map(float, sys.argv[3:7])


def inside(loc):
    return loc.valid() and w <= loc.lon <= e and s <= loc.lat <= n


ids = osmium.IdTracker()
kept_ways = set()
for o in osmium.FileProcessor(src).with_locations():
    if o.is_node():
        if inside(o.location):
            ids.add_node(o.id)
    elif o.is_way():
        if any(inside(nd.location) for nd in o.nodes):
            ids.add_way(o.id)
            kept_ways.add(o.id)
    elif o.is_relation():
        ways = [m.ref for m in o.members if m.type == 'w']
        touches = any(r in kept_ways for r in ways) or any(m.type == 'n' and m.ref in ids.node_ids() for m in o.members)
        if not touches:
            continue
        ids.add_relation(o.id)
        if o.tags.get('type') == 'multipolygon' and 'boundary' not in o.tags:
            for r in ways:
                ids.add_way(r)
ids.complete_backward_references(src, relation_depth=0)
with osmium.SimpleWriter(dst, overwrite=True) as writer:
    for o in osmium.FileProcessor(src).with_filter(ids.id_filter()):
        writer.add(o)
print('nodes', len(ids.node_ids()), 'ways', len(ids.way_ids()), 'relations', len(ids.relation_ids()))
