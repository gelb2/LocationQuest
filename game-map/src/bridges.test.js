// 정본: [고가도로와 다리](../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { bridgeGrade, withBridges } from './mapped/bridge-grade.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { plainPiers } from './world-real/bridge-supports.js';

const box = (west, north, east, south) => [[west, north], [east, north], [east, south], [west, south], [west, north]];
const deck = (sourceId, ring, more) => ({ id: `d-${sourceId}`, sourceId, role: 'official_deck_outline', ring, holes: [], widthM: 10, deckY: 20, ...more });
const scene = (bridges, ramps, roadSurfaces = []) => withBridges({ mobility: { bridges, roads: [], bikePaths: [] }, street: { roadSurfaces }, surface: { water: [] } }, { ramps });
const flat = () => 10;

test('겹친 상판을 빼고 조각마다 다른 높이를 맞춘다. 자료 번호가 없는 상판은 자기 id 로만 찾는다', () => {
  const bare = id => ({ ...deck(undefined, box(0, 0, 9, 9)), id });
  const data = withBridges({ mobility: { bridges: [deck('a', box(0, 0, 9, 9)), deck('b', box(0, 0, 9, 9)), bare('x'), bare('y')] }, edge: { bridges: [deck('a', box(0, 0, 9, 9))] } },
    { drop: ['a', 'x'], level: { b: 14 } });
  assert.deepEqual(data.mobility.bridges.map(({ id, deckY }) => [id, deckY]), [['d-b', 14], ['y', 20]]);
  assert.deepEqual(data.edge.bridges, []);
  assert.deepEqual(data.ramps, []);
});

test('진입로는 상판 높이에서 시작해 원래 길까지 내려가고 옆과 두 끝 너머로 번지지 않는다', () => {
  const { over } = bridgeGrade(scene([], [[400, 0, 0, 1600, 10000, 0, 1000]])), at = over(flat);
  assert.ok(Math.abs(at(0, 0) - 16) < .01);
  assert.ok(Math.abs(at(50, 0) - 13) < .01);
  assert.equal(at(50, 3), at(50, -3));
  assert.ok(at(50, 5) > 10 && at(50, 5) < 13);
  assert.equal(at(50, 12), 10);
  assert.equal(at(-4, 0), 10);
  assert.equal(at(104, 0), 10);
});

test('상판보다 훨씬 낮은 길은 다리 밑 높이를 지키고, 높이가 비슷한 길만 상판에 맞춘다', () => {
  const road = { ring: box(-60, -4, 60, 4), holes: [] }, low = bridgeGrade(scene([deck('a', box(0, -5, 40, 5))], [], [road])).over(flat);
  assert.ok(Math.abs(low(-3, 0) - 10) < .01, '10m 낮은 길');
  const near = bridgeGrade(scene([deck('a', box(0, -5, 40, 5), { deckY: 11 })], [], [road])).over(flat);
  assert.ok(near(-3, 0) > 10.8, '1m 낮은 길');
});

test('구운 진입로는 이웃 조각에 같은 값으로 적혀 경계에서 끊기지 않는다', () => {
  const tiles = JSON.parse(readFileSync(new URL('./world-real/bridges.json', import.meta.url))), size = 96000, half = size / 2;
  let shared = 0;
  for (const [id, { ramps = [] }] of Object.entries(tiles)) {
    const [east, south] = id.split('_').map(Number), seen = new Set();
    for (const [wide, ...path] of ramps) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let crosses = false;
      for (let i = 0; i < path.length; i += 3) if (path[i] * dx + path[i + 1] * dz > half) crosses = true;
      if (!crosses) continue;
      const next = tiles[`${east + dx}_${south + dz}`]?.ramps ?? [], moved = path.map((v, i) => i % 3 === 0 ? v - dx * size : i % 3 === 1 ? v - dz * size : v);
      const key = `${dx},${dz}`; seen.add(key); shared++;
      assert.ok(next.some(([w, ...other]) => w === wide && other.length === moved.length && other.every((v, i) => Math.abs(v - moved[i]) <= 1)), `${id} → ${key}`);
    }
  }
  assert.ok(shared > 0);
});

test('교각은 상판 안에 서고 차도와 보행로를 비킨다. 낮거나 짧은 상판에는 세우지 않는다', () => {
  const long = deck('a', box(0, -6, 110, 6), { widthM: 12 }), lane = (x, z) => x > 40 && x < 48;
  const rows = plainPiers(long, () => 8, lane);
  assert.ok(rows.length >= 3);
  for (const point of rows.flat()) assert.ok(containsPoint(long, point) && !lane(...point));
  assert.ok(rows.every(row => row.length >= 2 && !row.slim));
  assert.deepEqual(plainPiers(long, () => 8, () => true), []);
  assert.deepEqual(plainPiers(long, () => .5, () => false), []);
  assert.deepEqual(plainPiers(deck('b', box(0, -2, 20, 2), { widthM: 4 }), () => 8, () => false), []);
  const slim = plainPiers(deck('c', box(0, -2, 80, 2), { widthM: 4 }), () => 8, () => false);
  assert.ok(slim.length && slim.every(row => row.length === 1 && row.slim));
});
