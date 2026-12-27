// 정본: [광고를 걸지 않는 건물](../../../SKY-ADS-CANON.md#광고를-걸지-않는-건물)
// 종교 건물과 국가유산의 건물 번호, 문화재지정구역의 도형을 뽑아 자리 도구와 시험이 읽는 파일로 쓴다.
// 자료: 건물 대조표(이름·용도), 명소 목록(국가유산청 목록과 이은 건물 번호), 문화재지정구역(OA-21138), OpenStreetMap 건물 태그. 모두 제작기 캐시에 있다(tools/factory/shape/paths.mjs).
// node game-map/tools/ads/no-ads.mjs   → game-map/tools/ads/seoul-no-ads.json
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { containsPoint } from '../../src/mapped/polygon-coverage.js';
import { epsg5186 } from '../../src/mapped/tile-index.js';
import { faithOf } from '../factory/landmarks/faith.mjs';
import { FACTS, LANDMARKS } from '../factory/shape/paths.mjs';
import { sceneOf } from './real-shapes.mjs';

const here = dirname(fileURLToPath(import.meta.url)), cityRoot = resolve(here, '../../public/cities/seoul');
const index = JSON.parse(readFileSync(join(cityRoot, 'tiles/index.json'), 'utf8')), { west, north, size } = index.grid;
const shard = (name, tile) => { const file = join(FACTS, 'work/shards', name, tile + '.ndjson'); return existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line)) : []; };
/** 이 종류의 국가유산만 건물로 센다. 그림, 책, 불상 같은 유물은 그것을 간직한 건물을 유산으로 만들지 않는다. */
const built = /유적건조물|등록문화유산/u;
const details = readFileSync(join(dirname(LANDMARKS), 'khs-detail.jsonl'), 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line));
const kindOf = new Map(details.map(({ cpno, detail }) => [cpno, detail.gcodeName]));
const listed = JSON.parse(readFileSync(join(dirname(LANDMARKS), 'khs-seoul-list.json'), 'utf8')).items.filter(item => built.test(kindOf.get(item.ccbaCpno) ?? '') || /국가등록|시도등록|사적|기념물/u.test(item.ccmaName));
const heritageKeys = new Set(), numbers = new Set(listed.map(item => item.ccbaCpno));
const idOf = key => /^(way|relation|node)\//u.test(key) ? 'osm/' + key : key;
for (const item of JSON.parse(readFileSync(LANDMARKS, 'utf8')).items) if (item.listedFrom.some(from => numbers.has(/ccbaCpno=(\d+)/u.exec(from)?.[1]))) for (const key of item.keys) heritageKeys.add(idOf(key));
const points = listed.filter(item => Number(item.latitude) > 30).map(item => epsg5186(Number(item.longitude), Number(item.latitude)));

const faith = new Set(), heritage = new Set(), zones = new Map();
const within = (parts, point) => parts.some(([ring, holes]) => containsPoint({ ring, holes: holes ?? [] }, point));
for (const tile of Object.keys(index.tiles)) {
  const [east, south] = tile.split('_').map(Number), middle = [west + size * (east + .5), north - size * (south + .5)], mapped = ([x, z]) => [middle[0] + x, middle[1] - z];
  const file = join(FACTS, tile + '.json.gz'), facts = existsSync(file) ? JSON.parse(gunzipSync(readFileSync(file)).toString('utf8')).buildings : {};
  const tags = new Map(shard('osm-buildings', tile).map(({ id, t }) => [id, t])), designated = shard('areas', tile).filter(area => area.src.startsWith('문화재'));
  for (const { id, p } of designated) if (!zones.has(id)) zones.set(id, p);
  const near = points.filter(([e, n]) => Math.abs(e - middle[0]) < size && Math.abs(n - middle[1]) < size);
  for (const item of sceneOf(cityRoot, index, { tiles: {} }, tile).structures.buildings) {
    const known = facts[item.sourceId], tag = tags.get(item.sourceId.replace(/:\d+$/u, '')) ?? {}, use = known?.use?.use ?? item.use ?? '', names = [known?.name?.use, known?.id?.dong, tag.name].filter(Boolean).flatMap(name => name.split(','));
    if (/종교/u.test(use) || names.some(name => faithOf(name, use)) || /^(church|cathedral|chapel|temple|mosque|shrine|synagogue|monastery|religious)$/u.test(tag.building ?? '') || tag.amenity === 'place_of_worship') faith.add(item.sourceId);
    const outline = item.ring?.map(mapped), centre = mapped(item.point);
    if (heritageKeys.has(item.sourceId) || tag.historic || tag.heritage || designated.some(({ p }) => within(p, centre)) || outline && near.some(point => containsPoint({ ring: outline, holes: [] }, point))) heritage.add(item.sourceId);
  }
}
const round = value => Math.round(value * 10) / 10;
const out = { schemaVersion: 1, city: 'seoul', faith: [...faith].sort(), heritage: [...heritage].sort(), zones: [...zones].sort(([a], [b]) => a - b).map(([, parts]) => parts.map(([ring, holes]) => [ring.map(point => point.map(round)), ...(holes ?? []).map(hole => hole.map(point => point.map(round)))])) };
const target = join(here, 'seoul-no-ads.json');
writeFileSync(target, JSON.stringify(out) + '\n');
console.log(JSON.stringify({ target, bytes: readFileSync(target).length, faith: faith.size, heritage: heritage.size, zones: zones.size, listed: listed.length, linked: heritageKeys.size }));
