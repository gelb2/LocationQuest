// 정본: [고가도로와 다리](../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { clearDecks, deckThickness, deckUndersides, drivingLines, openRails, footwayRuns } from './mapped/bridge-details.js';
import { bridgeGrade, withBridges } from './mapped/bridge-grade.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { plainPiers, supportSteps } from './world-real/bridge-supports.js';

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

test('옹벽은 길 옆에만 서고, 길이 없는 상판 밑에는 세로 판이 남지 않는다. 긴 상판은 여러 걸음에 나눠 짓는다', () => {
  const build = roadSurfaces => {
    const group = new THREE.Group(), own = { role: 'official_deck_outline', crossesWater: false, deckY: 6, endpoints: undefined };
    const data = { manifest: { id: 'x', bounds: [0, -20, 300, 20], originWgs84: [127, 37.5] }, elevation: { waterY: 0 }, surface: { water: [] }, street: { roadSurfaces }, mobility: { roads: [], bikePaths: [], bridges: [deck('a', box(0, -6, 300, 6), { widthM: 12, ...own })] } };
    let steps = 0;
    for (const _ of supportSteps(group, data, () => 0, [], { bridge: new THREE.MeshBasicMaterial() })) steps++;
    return { steps, panels: (group.getObjectByName('Bridge abutments')?.geometry.attributes.position.count ?? 0) / 6 };
  };
  const none = build([]), beside = build([{ ring: box(100, -20, 110, 0), holes: [] }]);
  assert.equal(none.panels, 0);
  assert.ok(beside.panels > 2 && beside.panels < 20, String(beside.panels));
  assert.ok(none.steps > 8, String(none.steps));
});

test('다리로 이어지는 차도 앞의 난간만 열고, 밑을 지나는 길 위의 난간은 둔다', () => {
  const deck = { ring: [[0, 0], [40, 0], [40, 10], [0, 10], [0, 0]], holes: [], widthM: 10 };
  const run = (start, end) => ({ start, end, posts: [start, [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2], end], normal: [0, 1] });
  const long = run([0, 0], [40, 0]), short = run([40, 0], [40, 10]);
  const lines = drivingLines([
    { role: 'primary', widthM: 6, centerlines: [[[-20, 5], [60, 5]]] },
    { role: 'residential', widthM: 4, centerlines: [[[20, -30], [20, 40]]] },
    { role: 'footway', widthM: 2, centerlines: [[[10, -5], [10, 5]]] },
  ]);
  const rails = openRails(deck, [long, short], lines);
  assert.deepEqual(rails.map(({ start, end }) => [start, end]), [[[0, 0], [40, 0]], [[40, 0], [40, 1.5]], [[40, 8.5], [40, 10]]]);
  const joined = openRails(deck, [long], drivingLines([{ role: 'service', widthM: 4, centerlines: [[[20, -30], [20, 5]]] }]));
  assert.deepEqual(joined.map(({ start, end }) => [start[0], end[0]]), [[0, 17.5], [22.5, 40]]);
  assert.ok(joined.every(({ posts }) => posts.length === 1), '빈 자리의 기둥은 세우지 않는다');
});

test('상판 옆에 같은 높이로 붙는 고가 끝의 난간을 열고, 높이가 다르거나 지나가는 고가 앞에서는 둔다', () => {
  const deck = { ring: [[0, 0], [100, 0], [100, 30], [0, 30], [0, 0]], holes: [], widthM: 30, deckY: 20 };
  const side = { start: [0, 0], end: [100, 0], posts: [], normal: [0, 1] };
  // 폭 10m의 고가가 남쪽(z -60)에서 와서 옆 난간 앞 z 에서 끝난다.
  const strip = (z, y) => ({ p: [[-60, 14], [z, y]].map(([at, level]) => [4500, at * 100, 5500, at * 100, level * 100, 0]) });
  const open = strips => openRails(deck, [side], drivingLines([], strips)).map(({ start, end }) => [start[0], end[0]]);
  assert.deepEqual(open([strip(-.2, 19.95)]), [[0, 45], [55, 100]]);
  assert.deepEqual(open([strip(-.2, 14)]), [[0, 100]]);
  assert.deepEqual(open([strip(-20, 20)]), [[0, 100]]);
  // 끝이 상판에서 3m 안이면 열고, 5m 떨어져 사이가 비었으면 둔다.
  assert.deepEqual(open([strip(-2, 20)]), [[0, 45], [55, 100]]);
  assert.deepEqual(open([strip(-5, 20)]), [[0, 100]]);
  // 상판 안에서 끝나는 고가는 난간을 지나는 폭만 연다.
  assert.deepEqual(open([{ p: [[4000, -2000, 5000, -2000, 2000, 0], [6000, 1000, 7000, 1000, 2000, 0]] }]).map(run => run.map(Math.round)), [[0, 53], [63, 100]]);
});

test('다리 상판을 뚫는 나무는 밑면 높이로 가린다', () => {
  const ring = [[0, 0], [40, 0], [40, 10], [0, 10], [0, 0]], under = deckUndersides([{ ring, holes: [], deckY: 10 }, { ring, holes: [], deckY: 14 }, { ring, holes: [] }]);
  assert.ok(Math.abs(under(20, 5) - (10 - deckThickness)) < 1e-9);
  assert.equal(under(20, 11), undefined);
  assert.equal(deckUndersides([])(0, 0), undefined);
  const rows = [{ x: 20, z: 5, y: 1, height: 9 }, { x: 20, z: 5, y: 1, height: 7 }, { x: 20, z: 12, y: 1, height: 9 }];
  clearDecks(rows, () => undefined, under);
  assert.deepEqual(rows.map(row => [row.z, row.height]), [[5, 7], [12, 9]]);
});

test('한강을 건너는 1,222m 상판도 64m보다 긴 면이 없다. 그리는 끝을 넘은 꼭짓점 하나가 다리를 통째로 지우지 않는다', async () => {
  const { Group, Matrix4, MeshBasicMaterial, Vector3 } = await import('three'), { assembleBridges, longestFace } = await import('./world-real/bridges.js');
  const material = () => new MeshBasicMaterial(), mats = { deck: material(), bridge: material(), span: material(), footway: material(), darkMetal: material() };
  const slanted = [[-480, 610], [-440, 640], [510, -32], [470, -62], [-480, 610]], group = new Group();
  const item = deck('han', slanted, { source: 'bridges', widthM: 44, deckY: 15, crossesWater: true });
  assembleBridges(group, [item], [], mats);
  const edges = new Set(), at = new Vector3(), matrix = new Matrix4(), spot = (x, z) => `${x.toFixed(3)},${z.toFixed(3)}`;
  let area = 0;
  for (const mesh of group.children) {
    if (mesh.material.transparent) continue;
    if (mesh.isInstancedMesh) {
      for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, matrix); assert.ok(at.setFromMatrixColumn(matrix, 0).length() <= longestFace); }
      continue;
    }
    const { array } = mesh.geometry.attributes.position;
    for (let i = 0; i < array.length; i += 9) {
      const [a, b, c] = [0, 3, 6].map(k => [array[i + k], array[i + k + 2]]);
      for (const [p, q] of [[a, b], [b, c], [c, a]]) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) <= longestFace + .01);
      if (mesh.material === mats.deck) { area += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2; for (const p of [a, b, c]) edges.add(spot(...p)); }
    }
  }
  const whole = Math.abs(slanted.slice(1).reduce((sum, [x, z], i) => sum + slanted[i][0] * z - x * slanted[i][1], 0)) / 2;
  assert.ok(Math.abs(area - whole) < whole * 1e-4);
  // 옆면의 아랫변은 모두 상판의 꼭짓점과 같은 자리다. 같은 묶음의 연석은 상판 높이에 있어 뺀다.
  const sides = group.children.find(mesh => mesh.material === mats.span && !mesh.isInstancedMesh).geometry.attributes.position.array;
  for (let i = 0; i < sides.length; i += 3) if (sides[i + 1] < item.deckY - .2) assert.ok(edges.has(spot(sides[i], sides[i + 2])));
});

test('비스듬히 붙는 램프가 덮는 자리에서는 난간과 보도가 함께 비고, 램프가 없으면 그대로다', () => {
  const deck = { ring: [[0, 0], [100, 0], [100, 30], [0, 30], [0, 0]], holes: [], widthM: 30, deckY: 20 };
  const side = { start: [0, 0], end: [100, 0], posts: [], normal: [0, 1] };
  // 남쪽에서 10°로 붙어 z 5까지 들어오는 폭 8m 램프. 끝이 상판 난간을 따라 나란히 덮는다.
  const ramp = y => drivingLines([], [{ p: [[-20, -8], [80, 5]].map(([x, z]) => [x * 100, (z - 4) * 100, x * 100, (z + 4) * 100, y * 100, 0]) }]);
  const rails = openRails(deck, [side], ramp(20));
  assert.ok(rails.reduce((sum, { start, end }) => sum + end[0] - start[0], 0) < 70, JSON.stringify(rails));
  const walks = footwayRuns(deck, side, ramp(20), [0, 1], 2.8);
  assert.ok(walks.some(({ cut }) => cut.some(Boolean)));
  assert.ok(walks.reduce((sum, { start, end }) => sum + end[0] - start[0], 0) < 60, JSON.stringify(walks));
  assert.deepEqual(footwayRuns(deck, side, ramp(14), [0, 1], 2.8), [{ start: [0, 0], end: [100, 0], cut: [false, false] }]);
  assert.deepEqual(openRails(deck, [side], ramp(14)).map(({ start, end }) => [start[0], end[0]]), [[0, 100]]);
});
