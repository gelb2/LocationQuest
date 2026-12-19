"""청량리 대조표(F/facts)에서 서로 다른 종류의 실제 건물 열두 채를 cheongnyangni.json으로 뽑는다.
   python3 select-cheongnyangni.py   (F = game-map/.terrain-cache/seoul/factory/facts, 환경변수 FACTORY_FACTS_OUT로 바꾼다)"""
import gzip, json, os
F = os.environ.get('FACTORY_FACTS_OUT') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../.terrain-cache/seoul/factory/facts')
picks = [  # (종류, 조각, 건물키)
    ('시장 상가', '-5_-3', 'gis_buildings/11230000257730'),
    ('연립', '-6_-5', 'gis_buildings/11230000146450'),
    ('다세대 필로티', '-6_-4', 'gis_buildings/11230000145990'),
    ('초고층 주상복합', '-4_-3', 'gis_buildings/11230000260640'),
    ('관공서·공공시설', '-4_-3', 'gis_buildings/11230000363680'),
    ('학교', '-7_-4', 'gis_buildings/11230000133280'),
    ('목조 2층 상가', '-7_-3', 'gis_buildings/11230000040350'),
    ('숙박', '-7_-4', 'gis_buildings/11230000252390'),
    ('종교', '-6_-4', 'gis_buildings/11230000252000'),
    ('업무', '-7_-3', 'gis_buildings/11230000037290'),
    ('단독주택', '-7_-4', 'gis_buildings/11230000040640'),
    ('판매', '-7_-3', 'gis_buildings/11230000139360'),
    ('도시한옥', '-7_-3', 'gis_buildings/11230000023670'),
]
use = lambda b, f: (b.get(f) or {}).get('use')
out = {}
for n, (kind, tile, key) in enumerate(picks):
    b = json.load(gzip.open(f'{F}/{tile}.json.gz'))['buildings'][key]
    ring = b['x']['ring'][0]
    # 지도 조각의 가게 자료(x.groundShops): 간판을 달아도 되는(signAllowed) 상호만, 같은 상호는 한 번만 1층 가게로 싣는다.
    shops, seen = [], set()
    for shop in b['x'].get('groundShops') or []:
        if shop.get('signAllowed') and shop['name'] not in seen: seen.add(shop['name']); shops.append([1, shop['name']])
    roof = use(b, 'roof') or 'flat'
    structure = use(b, 'structure') or ''
    out[chr(65 + n)] = {'kind': kind, 'tile': tile, 'item': {
        'id': key, 'source': 'gis_buildings', 'ring': ring, 'holes': [h for h in (b['x'].get('holes') or [[]])[0:1] if h],
        'heightM': use(b, 'height'), 'floors': use(b, 'floors'), 'use': use(b, 'use'), 'structure': structure,
        'year': int((use(b, 'approved') or '0000')[:4]) or None, 'name': use(b, 'name'),
        'roof': 'hanok' if '목' in structure and roof == 'gabled' and use(b, 'floors') == 1 and (b.get('roof') or {}).get('material') == 'tile' else 'pitched' if roof in ('gabled', 'hipped') else 'flat', 'shops': shops}}
json.dump(out, open(os.path.join(os.path.dirname(__file__), 'cheongnyangni.json'), 'w'), ensure_ascii=False, indent=1)
for k, v in out.items(): i = v['item']; print(k, v['kind'], i['id'], i['use'], i['structure'], i['year'], i['floors'], i['heightM'], i['roof'], len(i['ring']) - 1, i['name'])
