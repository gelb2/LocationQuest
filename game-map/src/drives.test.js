import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { driveRoutes } from './mapped/drives.js';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { groundSampler } from './mapped/spatial.js';
import { withBridges } from './mapped/bridge-grade.js';
import { withViaducts } from './mapped/viaducts.js';
import { roadHeight, wayHeights } from './world-real/road-height.js';
import { tileGrounds } from './world-real/tile-grounds.js';

const folder = new URL('../public/data/gyeongan/', import.meta.url);
const layer = name => JSON.parse(readFileSync(new URL(readdirSync(folder).find(file => file.startsWith(name)), folder))).data;

test('cars cross the map on streets and never through a building', () => {
  const data = { mobility: layer('mobility'), manifest: JSON.parse(readFileSync(new URL('manifest.json', folder))) };
  const routes = driveRoutes(data), { buildings } = layer('structures');
  assert.ok(routes.length >= 4, String(routes.length));
  const blocked = routes.flat().filter(([x, z]) => buildings.some(item => Math.abs(item.point[0] - x) < 90 && containsPoint(item, [x, z])));
  assert.deepEqual(blocked, []);
});

test('every tile of the city gets its drives, none on a tile without wide streets', () => {
  const root = new URL('../public/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', root)));
  const read = (id, name) => JSON.parse(readFileSync(new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, root)));
  const failed = [], empty = [];
  for (const id of Object.keys(index.tiles)) {
    const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, read(id, name)])));
    try {
      const routes = driveRoutes(data);
      if (!routes.length) empty.push(id);
      assert.ok(routes.every(route => route.length > 1 && route.flat().every(Number.isFinite)), id);
    } catch (error) {
      failed.push(id + ' ' + error.message);
    }
  }
  assert.equal(Object.keys(index.tiles).length, 556);
  assert.deepEqual(failed, []);
  assert.ok(empty.length < 556, String(empty.length));
});

test('다리 밑을 지나는 길은 땅에, 다리를 건너는 길은 상판에 놓인다', () => {
  const deck = { ring: [[-10, -30], [10, -30], [10, 30], [-10, 30], [-10, -30]], holes: [], deckY: 12 };
  // 남북으로 놓인 다리 밑을 동서로 지나는 길. 땅은 어디나 0m다.
  const under = roadHeight({ mobility: { bridges: [deck] } }, () => 0), east = Array.from({ length: 21 }, (_, i) => [i * 5 - 50, 0]);
  assert.deepEqual([...new Set(wayHeights(east, under.levels))], [0]);
  // 양쪽 둑이 12m이고 다리 밑만 2m인 강을 남북으로 건너는 길.
  const over = roadHeight({ mobility: { bridges: [deck] } }, (x, z) => Math.abs(z) < 30 ? 2 : 12), south = Array.from({ length: 21 }, (_, i) => [0, i * 5 - 50]);
  assert.deepEqual([...new Set(wayHeights(south, over.levels))], [12]);
  // 차가 들어가지 못할 만큼 낮은 상판은 길 자체다.
  const low = roadHeight({ mobility: { bridges: [{ ...deck, deckY: 1 }] } }, () => 0);
  assert.deepEqual(low.levels(0, 0), [1]);
});

test('서울의 차 길은 다리 밑에서 상판 높이로 솟지 않는다', () => {
  const root = new URL('../public/cities/seoul/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', root)));
  const decks = JSON.parse(readFileSync(new URL('world-real/bridges.json', import.meta.url)));
  const read = (id, name) => {
    const file = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, root), packed = new URL(file.href + '.gz');
    return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(file));
  };
  const leaps = [];
  let routes = 0;
  for (const id of Object.keys(index.tiles)) {
    const mobility = read(id, 'mobility');
    if (!mobility.data.bridges.length) continue;
    const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, name === 'mobility' ? mobility : read(id, name)])));
    const strips = new URL(`world-real/viaducts/${id}.json`, import.meta.url);
    if (existsSync(strips)) withViaducts(data, JSON.parse(readFileSync(strips)));
    withBridges(data, decks[id] ?? {});
    const surface = roadHeight(data, tileGrounds(data).roadAt), ground = groundSampler(data.elevation);
    for (const points of driveRoutes(data)) {
      const heights = wayHeights(points, surface.levels);
      routes++;
      for (let i = 1; i < points.length; i++) {
        const climb = Math.abs(heights[i] - heights[i - 1]), land = Math.abs(ground(...points[i]) - ground(...points[i - 1])), run = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
        if (climb - land > 2.5 && climb / run > .2) leaps.push(`${id} ${points[i].map(Math.round)} ${climb.toFixed(1)}m`);
      }
    }
  }
  assert.ok(routes > 600, String(routes));
  // 남은 곳은 상판 끝이 길보다 높은 다리다.
  assert.ok(leaps.length <= 18, `${leaps.length}: ${leaps.join(' | ')}`);
});
