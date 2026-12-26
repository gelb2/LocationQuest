# ends.mjs가 따라갈 OpenStreetMap 찻길을 적는다.
#
#   python ways.py <sources.py 결과.pickle> <쓸 파일.json>
#
# 한 줄은 [번호, 다리인가, layer, 처음 노드, 끝 노드, 좌표(EPSG:5186)]다. 지하차도와 선로는 뺀다.
import json, pickle, sys

CAR = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'busway'}
S = pickle.load(open(sys.argv[1], 'rb'))


def layer(value):
    try: return int(value)
    except (TypeError, ValueError): return 0


out = [[p['id'], int(over), layer(p.get('layer')), *p['nodes'], [[round(x, 2), round(y, 2)] for x, y in g.coords]]
       for rows, over in ((S['osm'], True), (S['roads'], False)) for g, p in rows
       if not p['rail'] and p['kind'] in CAR and p.get('tunnel') in (None, 'no', 'building_passage')]
json.dump(out, open(sys.argv[2], 'w'), separators=(',', ':'))
print('길', len(out), '다리', sum(r[1] for r in out))
