// 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
// 서울 호수의 수면을 하나씩 정한다: node game-map/tools/geography/lake-levels.mjs
// 조각의 강 수면(`level`)은 조각 가운데 값을 섞은 것이라 호수에서는 기울고, 물가 땅보다 높기도 하다. 이어진 호수 하나에 물가 선의 낮은 쪽 5% 높이에서 20cm 내린 높이 하나를 준다. 둑에 담긴 못은 물가 밖이 더 낮으므로 밖의 땅으로 재지 않는다.
// 둘레에 흐르는 강이 없는 조각의 `level` 은 그 조각 못의 높이라 이웃 강의 수면에 섞지 않게 목록에 `blend: false` 를 적는다(tile-index.js).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { containsPoint } from '../../src/mapped/polygon-coverage.js';
import { groundSampler } from '../../src/mapped/spatial.js';

const root = new URL('../../', import.meta.url), tiles = new URL('public/cities/seoul/tiles/', root);
const index = JSON.parse(readFileSync(new URL('index.json', tiles))), half = index.grid.size / 2, size = index.grid.size;
const layer = (id, name) => {
  const url = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json.gz`, tiles);
  return JSON.parse(existsSync(url) ? gunzipSync(readFileSync(url)) : readFileSync(new URL(url.href.slice(0, -3)))).data;
};
// 물이 흘러 높이가 하나일 수 없는 것: 이름이 천으로 끝나거나 여러 조각을 지나는 물줄기.
const flowing = new Set(['osm/way/482597165', 'osm/way/331758350', 'osm/relation/9721964', 'osm/relation/9721965']);
const areaOf = ring => Math.abs(ring.slice(1).reduce((sum, b, i) => sum + ring[i][0] * b[1] - b[0] * ring[i][1], 0)) / 2;
const isLake = water => water.role === 'surface' ? !/천$/.test(water.name ?? '') && !flowing.has(water.sourceId) : /ngii-pond/.test(water.id) && areaOf(water.ring) >= 1000;
const near = value => Math.abs(Math.abs(value) - half) < 7;

// 조각의 수면을 잴 때 읽은 둘레의 폭(build_tiles.py GROW).
const grown = half + 160;

const lakes = [], rivers = new Set();
for (const id of Object.keys(index.tiles)) {
  const waters = layer(id, 'surface').water, water = waters.filter(isLake), [east, south] = id.split('_').map(Number), off = [east * size, south * size];
  // 조각의 수면을 쓰는 강(isLake 가 아닌 surface)이 닿는 조각.
  for (const { ring } of waters.filter(item => item.role === 'surface' && !isLake(item))) for (let i = 1; i < ring.length; i++) {
    const [a, b] = [ring[i - 1], ring[i]], count = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 20) || 1;
    for (let k = 0; k <= count; k++) {
      const x = a[0] + (b[0] - a[0]) * k / count, z = a[1] + (b[1] - a[1]) * k / count;
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (Math.abs(x - dx * size) <= grown && Math.abs(z - dz * size) <= grown) rivers.add(`${east + dx}_${south + dz}`);
    }
  }
  if (!water.length) continue;
  const ground = groundSampler(layer(id, 'elevation'));
  for (const item of water) {
    const shore = [], cuts = [], ring = item.ring;
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1], b = ring[i], long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const axis = [0, 1].find(k => near(a[k]) && near(b[k]) && Math.abs(a[k] - b[k]) < 7);
      if (axis !== undefined) { if (long > 2) cuts.push({ axis, at: off[axis] + Math.sign(a[axis]) * half, from: off[1 - axis] + Math.min(a[1 - axis], b[1 - axis]), to: off[1 - axis] + Math.max(a[1 - axis], b[1 - axis]) }); continue; }
      for (let along = 0; along < long; along += 6) shore.push(ground(a[0] + (b[0] - a[0]) * along / long, a[1] + (b[1] - a[1]) * along / long));
    }
    lakes.push({ id, item: item.id, water: item, osm: item.role === 'surface', shore, cuts, whole: undefined });
  }
}
// 조각 변에서 맞닿았거나 두 자료가 같은 자리에 그린 물을 한 호수로 묶는다.
const touches = (a, b) => a.id === b.id ? containsPoint(a.water, b.water.point) || containsPoint(b.water, a.water.point) : a.cuts.some(p => b.cuts.some(q => p.axis === q.axis && p.at === q.at && Math.min(p.to, q.to) - Math.max(p.from, q.from) > 1));
const levels = {};
let count = 0;
for (const lake of lakes) {
  if (lake.whole) continue;
  const whole = [lake];
  lake.whole = whole;
  for (const part of whole) for (const other of lakes) if (!other.whole && touches(part, other)) { other.whole = whole; whole.push(other); }
  const shore = whole.flatMap(part => part.shore).sort((a, b) => a - b);
  // 한 조각에 든 물길 자료의 연못은 이미 제 물가에서 높이를 얻는다(wideLevels).
  if (!shore.length || !whole.some(part => part.osm) && whole.length < 2) continue;
  const level = Math.round((shore[Math.floor(shore.length * .05)] - .2) * 100) / 100;
  for (const part of whole) (levels[part.id] ??= {})[part.item] = level;
  count++;
}
const sorted = Object.fromEntries(Object.entries(levels).sort(([a], [b]) => a < b ? -1 : 1));
writeFileSync(new URL('src/mapped/lake-levels.json', root), JSON.stringify(sorted, null, 1) + '\n');
let apart = 0;
for (const [id, tile] of Object.entries(index.tiles)) {
  delete tile.blend;
  if (tile.level !== null && !rivers.has(id)) { tile.blend = false; apart++; }
}
index.revision = createHash('sha256').update(JSON.stringify(index.tiles) + '\n').digest('hex');
writeFileSync(new URL('index.json', tiles), JSON.stringify(index));
console.log(`호수 ${count}개, 조각 ${Object.keys(levels).length}개. 수면을 강에 섞지 않는 조각 ${apart}개`);
