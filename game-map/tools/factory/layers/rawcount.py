"""Mean items of each raw file per tile (by the item's representative point) over the tiles with >= 300 buildings in the base tiles."""
import glob, gzip, json, sys, math
from collections import Counter
from common import RAW, read_raw, tile_ids, BASE_TILES, WEST, NORTH, SIZE
urban=set()
for t in tile_ids():
    f=glob.glob(f"{BASE_TILES}/{t}/structures-*.json.gz")[0]
    if len(json.load(gzip.open(f,'rt'))['data']['buildings'])>=300: urban.add(t)
names=sys.argv[1:] or sorted(p.name.split('.')[0] for p in RAW.glob('*.ndjson.gz'))
print(len(urban),'urban of',len(tile_ids()))
for n in names:
    c=Counter(); L=Counter(); total=0
    for _,g,p in read_raw(n):
        pt=g.representative_point()
        t=f"{math.floor((pt.x-WEST)/SIZE)}_{math.floor((NORTH-pt.y)/SIZE)}"
        c[t]+=1; L[t]+=g.length if g.geom_type!='Point' else 0
    print(f"{n:24s} total {sum(c.values()):7d}  per-urban-tile {sum(c[t] for t in urban)/len(urban):8.1f}  len m {sum(L[t] for t in urban)/len(urban):8.1f}")
