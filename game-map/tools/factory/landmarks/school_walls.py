"""학교 명소의 외벽이 치장벽돌인지 교육부 "학교 건물 외벽 현황"(공공데이터포털 15039123, 치장벽돌 건물 18,360동)으로 정한다.
python school_walls.py <구역> <캐시의 seoul 폴더> → factory/landmarks/school-walls.json {건물키: "brick" | "plain"}
동은 건축면적과 층수로 맞춘다. 학교가 목록에 없으면 벽돌이 아니고, 학교는 있는데 맞는 동이 없으면 적지 않는다."""
import csv, gzip, json, re, sys
from pathlib import Path
zone, seoul = sys.argv[1], Path(sys.argv[2]); F = seoul / 'factory'
text = (seoul / 'public-data/school-walls-15039123/school-walls.csv').read_bytes()
try: text = text.decode('utf-8-sig')
except UnicodeDecodeError: text = text.decode('cp949')
rows = [r for r in csv.DictReader(text.splitlines()) if r['시도교육청'] == '서울']
def core(s):
    s = re.sub(r'\(.*?\)|운동장$|어린이놀이터$|놀이터$|\s', '', re.sub(r'^서울(?!시립)', '', s)).replace('국민학교', '초등학교').replace('홍능', '홍릉').replace('태능', '태릉')
    return s
names = {}
for r in rows: names.setdefault(core(r['학교명']), []).append(r)
index, tiles, out, told = json.load(open(F / 'run/tiles' / zone / 'public/tiles/index.json')), {}, {}, {}
for t, v in index['tiles'].items():
    for b in json.load(gzip.open(F / 'run/tiles' / zone / 'public/tiles' / t / f"structures-{v['layers']['structures'][0][:12]}.json.gz"))['data']['buildings']: tiles.setdefault(b.get('sourceId') or b['id'], b)
def area(r): return abs(sum(r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1] for i in range(len(r)))) / 2
for p in (F / 'landmarks/models' / zone).glob('*.json'):
    m = json.loads(p.read_text()); b = tiles[m['building']]; named = next((n for n in (m['name'], b.get('name') or '') if re.search(r'[가-힣]{2,}(초등|중|고등|국민)학교', n)), None)
    if not named: continue
    found = names.get(core(named))
    if not found: out[m['building']] = 'plain'; told[m['name']] = '벽돌 아님'; continue
    a = area(b['ring']); best = min(found, key=lambda r: abs(float(r['건축면적(제곱미터)'] or 0) - a) + 200 * abs(float(r['지상층수'] or 0) - b['floors']))
    close = abs(float(best['건축면적(제곱미터)'] or 0) - a) < max(250, a * .35)
    told[m['name']] = f"{'벽돌' if close else '맞는 동 없음'} {best['건물명']} {best['건축연도']}년 {best['지상층수']}층 {best['건축면적(제곱미터)']}㎡ / 지도 {b['floors']}층 {a:.0f}㎡"
    if close: out[m['building']] = 'brick'
(F / 'landmarks/school-walls.json').write_text(json.dumps(out)); print(json.dumps(told, ensure_ascii=False, indent=0)); print('벽돌', list(out.values()).count('brick'), '벽돌 아님', list(out.values()).count('plain'))
