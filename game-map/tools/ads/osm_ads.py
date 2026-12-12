# 정본: [지상 광고판 자리](../../../SKY-ADS-CANON.md#지상-광고판-자리)
# OpenStreetMap 추출본에서 광고물(advertising=billboard·screen·column·poster_box)을 뽑는다. ground-sites.mjs가 읽는다.
# .terrain-cache/venv/bin/python tools/ads/osm_ads.py .terrain-cache/seoul/osm/seoul-261211.osm.pbf tools/ads/seoul-osm-ads.json
import json, sys
import osmium

KINDS = {'billboard', 'screen', 'column', 'poster_box'}
found = []


class Ads(osmium.SimpleHandler):
    def node(self, n):
        kind = n.tags.get('advertising')
        if kind in KINDS:
            found.append({'id': f'osm/node/{n.id}', 'kind': kind, 'lon': round(n.location.lon, 7), 'lat': round(n.location.lat, 7),
                          'tags': {k: v for k, v in n.tags if k in ('support', 'lit', 'animated', 'direction', 'height', 'name', 'operator')}})

    def way(self, w):
        kind = w.tags.get('advertising')
        if kind in KINDS:
            points = [(nd.lon, nd.lat) for nd in w.nodes if nd.location.valid()]
            if points:
                found.append({'id': f'osm/way/{w.id}', 'kind': kind, 'lon': round(sum(p[0] for p in points) / len(points), 7),
                              'lat': round(sum(p[1] for p in points) / len(points), 7),
                              'tags': {k: v for k, v in w.tags if k in ('support', 'lit', 'animated', 'direction', 'height', 'name', 'operator')}})


Ads().apply_file(sys.argv[1], locations=True)
found.sort(key=lambda item: item['id'])
json.dump({'source': sys.argv[1].split('/')[-1], 'features': found}, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
print(len(found), 'features')
