// 정본: [고가도로와 다리](../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { linkStrips } from '../tools/geography/deck-links.mjs';
import { areaIndex } from './mapped/area-index.js';
import { withBridges } from './mapped/bridge-grade.js';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { sections, withViaducts } from './mapped/viaducts.js';

const base = new URL('../', import.meta.url), tiles = new URL('public/cities/seoul/tiles/', base);
const json = path => JSON.parse(readFileSync(new URL(path, base)));
const index = JSON.parse(readFileSync(new URL('index.json', tiles))), { size, west, north } = index.grid;
const settled = json('src/world-real/bridges.json'), links = json('tools/geography/deck-links.json');
const read = (id, name) => {
  const path = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, tiles), packed = new URL(path.href + '.gz');
  return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(path));
};
const loaded = new Map();
/** 조각의 상판과 고가를 도시 좌표의 면으로 만든다. */
function surfaces(id) {
  if (loaded.has(id)) return loaded.get(id);
  const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, read(id, name)])));
  const made = new URL(`src/world-real/viaducts/${id}.json`, base);
  if (existsSync(made)) withViaducts(data, JSON.parse(readFileSync(made)));
  withBridges(data, { ...settled[id], roads: undefined });
  const [east, south] = id.split('_').map(Number), x0 = west + (east + .5) * size, y0 = north - (south + .5) * size, out = ([x, z]) => [x0 + x, y0 - z], found = [];
  for (const deck of data.mobility.bridges) found.push({ ring: deck.ring.map(out), holes: deck.holes.map(hole => hole.map(out)), at: () => deck.deckY });
  for (const strip of data.viaducts?.strips ?? []) sections(strip).forEach((b, i, rows) => {
    if (!i) return;
    const a = rows[i - 1], mid = ({ l, r }) => out([(l[0] + r[0]) / 2, (l[1] + r[1]) / 2]), from = mid(a), to = mid(b), dx = to[0] - from[0], dy = to[1] - from[1];
    found.push({ link: String(strip.id).startsWith('link/'), ring: [a.l, b.l, b.r, a.r, a.l].map(out), holes: [], at: (x, y) => a.y + (b.y - a.y) * Math.max(0, Math.min(1, ((x - from[0]) * dx + (y - from[1]) * dy) / (dx * dx + dy * dy || 1))) });
  });
  loaded.set(id, found);
  return found;
}
/** 점 위의 상판 높이들. 상판은 가운데가 든 조각에 적혀 있어 둘레 조각도 함께 본다. */
function levels([x, y], keep = () => true) {
  const column = Math.floor((x - west) / size), row = Math.floor((north - y) / size);
  return [-1, 0, 1].flatMap(i => [-1, 0, 1].map(k => `${column + i}_${row + k}`)).filter(id => index.tiles[id]).flatMap(id => surfaces(id).filter(keep).flatMap(deck => areaIndex([deck])(x, y) ? [deck.at(x, y)] : []));
}

test('조각별 목록의 이음은 지금 목록에서 만든 것과 같다', () => {
  const made = linkStrips(index.grid);
  assert.ok(links.length > 0);
  assert.deepEqual(Object.fromEntries(Object.entries(settled).flatMap(([id, row]) => row.links ? [[id, row.links]] : [])), made);
});

test('이음은 양 끝이 있던 상판의 높이에 닿고, 그 사이를 턱 없이 잇는다', () => {
  for (const { way, to, y, path } of links) {
    assert.ok(levels(path[0], deck => !deck.link).some(level => Math.abs(level - y[0]) < .4), `${way}: 시작 ${y[0]}`);
    if (to) assert.ok(levels(path.at(-1), deck => !deck.link).some(level => Math.abs(level - y[1]) < .4), `${way}: 끝 ${y[1]}`);
    let level = y[0];
    for (const point of path) {
      const next = levels(point).toSorted((a, b) => Math.abs(a - level) - Math.abs(b - level))[0];
      assert.ok(next !== undefined && Math.abs(next - level) < 1.2, `${way}: ${point} ${level} → ${next}`);
      level = next;
    }
  }
});

test('이음에는 난간을 세우지 않는다', () => {
  for (const strip of Object.values(linkStrips(index.grid)).flat()) for (const row of sections(strip)) assert.deepEqual([row.left, row.right], [1, 1], strip.id);
});
