// 정본: [고가도로와 다리](../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import places from './battle/argos-places.json' with { type: 'json' };
import { decodeRoads } from './battle/navigation-data.js';
import { cityGraph, roadOrigin, routeLegs } from './battle/navigation-graph.js';
import { epsg5186 } from './mapped/tile-index.js';
import { deckLine, twinForks } from '../tools/deck-line.mjs';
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

test('양화대교가 선유도를 지나는 자리는 두 방향을 모두 잇고, 홍대에서 신림동 가는 길이 상판 옆 진입로로 나갔다 오지 않는다', () => {
  assert.deepEqual(links.filter(({ from, to }) => [from, to].sort().join() === 'bridges/180,bridges/543').map(({ way }) => way).sort(), [931397913, 931397914]);
  const roads = decodeRoads(gunzipSync(readFileSync(new URL('public/cities/seoul/navigation/roads.bin.gz', base)))), net = cityGraph(roads);
  const [hongdae, sillim] = ['hongdae_daeheung', 'sillim_dong'].map(id => {
    const place = places.find(item => item.id === id), [x, y] = epsg5186(place.coords.lng, place.coords.lat);
    return [x - roads.grid[0], roads.grid[1] - y, place.tier === 'CORE' ? 0 : place.radiusM];
  });
  const from = roadOrigin(net, hongdae.slice(0, 2)), [path] = routeLegs(net, from, [sillim]).paths;
  // 두 다리가 만나는 자리(도시 격자 좌표) 둘레 80m에서 길 밑에는 1m마다 상판이 있다. 진입로의 높이는 14.6m, 두 이음 사이의 빈 틈 밑은 땅이다.
  let walked = 0;
  path.forEach((to, i) => {
    const start = i ? path[i - 1] : from, length = Math.hypot(to[0] - start[0], to[1] - start[1]);
    for (let d = 0; d < length; d++) {
      const [x, z] = [0, 1].map(k => start[k] + (to[k] - start[k]) * d / length);
      if (Math.hypot(x + 18856, z - 1880) > 80) continue;
      walked++;
      assert.ok(levels([west + x, north - z]).some(level => level > 22), `상판이 없는 자리 ${x.toFixed(0)}, ${z.toFixed(0)}`);
    }
  });
  assert.ok(walked > 150 && walked < 180, `80m 둘레를 ${walked}m에 지난다`);
});

test('이음 상판이 닿는 비스듬한 상판 끝에서는 가운데 길이 모서리로 꺾이지 않는다', () => {
  // 폭 30m, 길이 200m인 상판의 두 끝을 45도로 잘랐다. 가운데 선은 z=15다.
  const deck = { ring: [[0, 0], [200, 0], [230, 30], [30, 30], [0, 0]] };
  const joined = deckLine(deck, ([x]) => x < 100), alone = deckLine(deck);
  assert.ok(Math.abs(joined[0][1] - 15) < 8, `이음이 닿는 끝 ${joined[0]}`);
  assert.ok(Math.abs(alone[0][1] - 15) > 10, `이음이 없는 끝은 전과 같다 ${alone[0]}`);
  assert.deepEqual(joined.at(-1), alone.at(-1));
});

test('상판 끝에 이음 둘이 나란히 붙으면 이음마다 상판 안쪽에서 갈라져 들어간다', () => {
  const deck = { ring: [[0, 0], [100, 0], [100, 30], [0, 30], [0, 0]], holes: [], widthM: 30 }, line = [[0, 15, 9], [50, 15, 9], [100, 15, 9]];
  const twin = [[[96, 7, 9], [130, 7, 9]], [[130, 23, 9], [96, 23, 9]]];
  const forks = twinForks([{ deck, line }], twin);
  assert.deepEqual(forks.map(([, tip]) => tip), [[96, 7, 9], [96, 23, 9]]);
  for (const [root] of forks) assert.ok(line.includes(root) && Math.abs(root[0] - 74) < .01 && root[1] === 15);
  assert.deepEqual(twinForks([{ deck, line: [[0, 15, 9], [100, 15, 9]] }], twin.slice(1)), []);
  assert.deepEqual(twinForks([{ deck, line: [[0, 15, 9], [100, 15, 9]] }], twin.map(row => row.map(([x, z]) => [x, z, 14]))), []);
});
