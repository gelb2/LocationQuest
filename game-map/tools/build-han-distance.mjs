// 정본: [먼 땅](../../design/TERRAIN-DATA-CANON.md#먼-땅)
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import sharp from 'sharp';
import { tileOf } from '../src/mapped/tile-index.js';
import { tileManifest } from '../src/mapped/load-tiles.js';
import { containsPoint } from '../src/mapped/polygon-coverage.js';
import { deckKey } from '../src/mapped/bridge-grade.js';
import { settleWideWater, wideLevels } from '../src/mapped/water-level.js';

const root = new URL('../public/cities/seoul/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('tiles/index.json', root)));
const { size } = index.grid, half = size / 2, segments = 12, pixel = 6;
const han = 'streams/water/434';
// 가까운 조각과 같은 상판을 같은 높이로 그린다(tools/geography/bridge-decks.mjs).
const settled = JSON.parse(readFileSync(new URL('../src/world-real/bridges.json', import.meta.url)));
// 둔치를 물 면에서 뺀 뒤로 강이 남지 않은 조각이 있다. 먼 화면에는 상판을 세우는 자료가 이것뿐이라, 상판이 이미 적힌 조각은 그대로 모은다.
const listed = new Set(JSON.parse(readFileSync(new URL('far/han.json', root))).bridges.map(([col, row]) => `${col}_${row}`));
const water = [], bridges = new Map(), paths = [];
const bank = [Infinity, Infinity, -Infinity, -Infinity];
function layer(id, name) {
  const hash = index.tiles[id].layers[name][0].slice(0, 12);
  const file = new URL(`tiles/${id}/${name}-${hash}.json`, root), gzip = new URL(file.href + '.gz');
  return JSON.parse(existsSync(file) ? readFileSync(file) : gunzipSync(readFileSync(gzip))).data;
}
/** 조각 안의 한강 물 면과 수위를 모은다. */
function addRiver(id) {
  const surface = layer(id, 'surface');
  const outlines = surface.water.filter(item => item.sourceId === han);
  if (!outlines.length) return false;
  const data = settleWideWater({ manifest: tileManifest(index, id), surface, elevation: layer(id, 'elevation') });
  const [col, row] = tileOf(id), [mx, mz] = data.manifest.anchor;
  const channel = surface.water.filter(item => item.sourceId === han || (item.source === 'cover' && outlines.some(outline =>
    containsPoint(item, outline.point) || containsPoint(outline, item.point))));
  if (!channel.length) return false;
  const level = wideLevels(data), height = [];
  for (let z = 0; z <= segments; z++) for (let x = 0; x <= segments; x++) {
    const point = [x * size / segments - half, z * size / segments - half];
    const item = channel.find(item => containsPoint(item, point)) ?? channel[0];
    height.push(Math.round(level(item)(...point) * 10));
  }
  water.push([col, row, height]);
  for (const item of channel) {
    const rings = [item.ring, ...item.holes];
    for (const ring of rings) for (const [x, z] of ring) {
      bank[0] = Math.min(bank[0], mx + x); bank[1] = Math.min(bank[1], mz + z);
      bank[2] = Math.max(bank[2], mx + x); bank[3] = Math.max(bank[3], mz + z);
    }
    paths.push(rings.map(ring => 'M' + ring.map(([x, z]) => `${(mx + x).toFixed(1)},${(mz + z).toFixed(1)}`).join('L') + 'Z').join(' '));
  }
  return true;
}
for (const id of Object.keys(index.tiles)) {
  if (!addRiver(id) && !listed.has(id)) continue;
  const [col, row] = tileOf(id);
  const { drop = [], level: levels = {} } = settled[id] ?? {};
  for (const bridge of layer(id, 'mobility').bridges) {
    if (drop.includes(deckKey(bridge))) continue;
    if (!bridge.crossesWater || bridge.stones || bridge.widthM < 5 || !bridge.ring || !Number.isFinite(bridge.deckY)) continue;
    if (!bridge.ring.some(([x, z]) => Math.abs(x) <= half && Math.abs(z) <= half)) continue;
    const piece = [col, row, levels[deckKey(bridge)] ?? bridge.deckY, [bridge.ring, ...bridge.holes]];
    bridges.set(JSON.stringify(piece), piece);
  }
}
const [left, top] = bank.slice(0, 2).map(value => Math.floor(value / pixel) * pixel - pixel);
const width = Math.ceil((bank[2] - left) / pixel) + 1, height = Math.ceil((bank[3] - top) / pixel) + 1;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${left} ${top} ${width * pixel} ${height * pixel}">`
  + paths.map(path => `<path d="${path}" fill="white" fill-rule="evenodd"/>`).join('') + '</svg>';
await sharp(Buffer.from(svg)).flatten({ background: '#000' }).webp({ lossless: true }).toFile(new URL('far/han.webp', root).pathname);
writeFileSync(new URL('far/han.json', root), JSON.stringify({ bounds: [left, top, width * pixel, height * pixel], segments, water, bridges: [...bridges.values()] }) + '\n');
