import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { driveRoutes } from './mapped/drives.js';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { groundSampler } from './mapped/spatial.js';
import { edgeDistance, withBridges } from './mapped/bridge-grade.js';
import { withRoadPaving } from './mapped/road-paving.js';
import { withViaducts } from './mapped/viaducts.js';
import { roadHeight, wading, wayHeights } from './mapped/road-height.js';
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

test('차는 보행로와 자전거길의 다리를 건너지 않는다', () => {
  // 남북 두 도로 사이의 강을 자전거 다리만 잇는다.
  const road = (id, line) => ({ id, role: 'tertiary', centerlines: [line] }), bridge = role => ({ id: 'deck', role, ring: [[-2, -200], [2, -200], [2, 200], [-2, 200], [-2, -200]], holes: [], endpoints: [[0, -200], [0, 200]] });
  const map = role => ({ manifest: { bounds: [-480, -480, 480, 480] }, mobility: { roads: [road('north', [[0, -480], [0, -200]]), road('south', [[0, 200], [0, 480]])], bridges: [bridge(role)] } });
  for (const role of ['cycleway', 'footway', 'path', 'pedestrian', 'steps', 'track']) assert.deepEqual(driveRoutes(map(role)), [], role);
  assert.equal(driveRoutes(map('tertiary')).length, 2);
});

test('상판에 오르지 못하고 그 밑의 물 위를 지나는 길을 가려낸다', () => {
  const box = (west, north, east, south) => [[west, north], [east, north], [east, south], [west, south], [west, north]];
  const inWater = wading({ surface: { water: [{ ring: box(-20, -90, 20, 90), holes: [] }] }, mobility: { bridges: [{ ring: box(-40, -5, 40, 5), holes: [], deckY: 12 }] } });
  const across = [[-60, 0], [60, 0]];
  assert.equal(Math.round(inWater(across, [6, 6])), 42);
  assert.equal(inWater(across, [12, 12]), 0);
  // 다리가 없는 물가의 길과 물 없는 다리 밑은 세지 않는다.
  assert.equal(inWater([[-60, 40], [60, 40]], [6, 6]), 0);
  assert.equal(inWater([[-30, -60], [-30, 60]], [6, 6]), 0);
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

/** 땅이 서울시 상판보다 10cm 넘게 높은데 차도도 건물도 없는 자리가 100㎡(4m 칸 여섯 개 남짓)를 넘는 상판. */
function unpaved(id, data) {
  const { roadAt } = tileGrounds(data), found = [];
  for (const deck of data.mobility.bridges) {
    if (deck.role !== 'official_deck_outline' || deck.strip !== undefined) continue;
    const xs = deck.ring.map(p => p[0]), zs = deck.ring.map(p => p[1]);
    let area = 0;
    for (let x = Math.max(-478, Math.min(...xs)); x < Math.min(478, Math.max(...xs)); x += 4) for (let z = Math.max(-478, Math.min(...zs)); z < Math.min(478, Math.max(...zs)); z += 4) {
      const p = [x, z];
      if (!containsPoint(deck, p) || edgeDistance(deck, x, z) < 2 || roadAt(x, z) < deck.deckY + .1) continue;
      if (![data.street.roadSurfaces, data.mobility.roads, data.mobility.bikePaths, data.structures.buildings].some(items => items.some(item => containsPoint(item, p)))) area += 16;
    }
    if (area > 100) found.push(`${id} ${deck.name ?? deck.sourceId} ${area}㎡`);
  }
  return found;
}

test('서울의 차 길은 다리 밑에서 상판 높이로 솟지 않는다', () => {
  const root = new URL('../public/cities/seoul/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', root)));
  const decks = JSON.parse(readFileSync(new URL('world-real/bridges.json', import.meta.url)));
  const laid = JSON.parse(readFileSync(new URL('world-real/road-paving.json', import.meta.url)));
  const read = (id, name) => {
    const file = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, root), packed = new URL(file.href + '.gz');
    return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(file));
  };
  const leaps = [], bare = [], waded = [];
  let routes = 0;
  for (const id of Object.keys(index.tiles)) {
    const mobility = read(id, 'mobility');
    if (!mobility.data.bridges.length) continue;
    const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, name === 'mobility' ? mobility : read(id, name)])));
    const strips = new URL(`world-real/viaducts/${id}.json`, import.meta.url);
    if (existsSync(strips)) withViaducts(data, JSON.parse(readFileSync(strips)));
    withBridges(data, decks[id] ?? {});
    withRoadPaving(data, laid[id]);
    bare.push(...unpaved(id, data));
    const surface = roadHeight(data, tileGrounds(data).roadAt), ground = groundSampler(data.elevation), inWater = wading(data);
    for (const points of driveRoutes(data)) {
      const heights = wayHeights(points, surface.levels);
      routes++;
      if (inWater(points, heights) > 5) waded.push(id);
      for (let i = 1; i < points.length; i++) {
        const climb = Math.abs(heights[i] - heights[i - 1]), land = Math.abs(ground(...points[i]) - ground(...points[i - 1])), run = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
        if (climb - land > 2.5 && climb / run > .2) leaps.push(`${id} ${points[i].map(Math.round)} ${climb.toFixed(1)}m`);
      }
    }
  }
  assert.ok(routes > 600, String(routes));
  // 상판이 이어지는 길보다 높아 차가 그 밑으로 지나는 다리는 영동4교와 동일로191길의 다리다. 이 다섯 줄에는 차를 세우지 않는다.
  assert.deepEqual(waded, ['-6_8', '-5_-8', '-5_-8', '-5_-8', '-5_-8']);
  // 땅이 상판을 덮은 자리에서 길이 맨땅으로 끊기지 않는다.
  assert.deepEqual(bare, []);
  // 남은 곳은 상판 끝이 길보다 높은 다리다.
  assert.ok(leaps.length <= 18, `${leaps.length}: ${leaps.join(' | ')}`);
});
