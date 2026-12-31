// 정본: [맞닿은 물 면](../../design/TERRAIN-DATA-CANON.md#맞닿은-물-면)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, MeshBasicMaterial } from 'three';
import { waterFallSteps } from './mapped/water-falls.js';
import { assembleBankJoin } from './world-real/bank-join.js';
import { makeMappedWater } from './world-real/water.js';
import { drain } from './world-real/steps.js';

globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: (_, key) => key === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {} }), width: 0, height: 0 }) };

const box = (west, north, east, south) => [[west, north], [east, north], [east, south], [west, south], [west, north]];
/** 땅은 10m로 평평하고 왼쪽 물은 9m, 오른쪽 물은 `low` m에 놓인다. 두 물은 x = 0 의 변을 함께 쓴다. */
function meeting(low, water = [
  { id: 'high:0', role: 'surface', level: 9, ring: box(-60, -40, 0, 40), holes: [] },
  { id: 'low:0', role: 'surface', level: low, ring: box(0, -40, 60, 40), holes: [] },
]) {
  const cols = 81;
  return { manifest: { originWgs84: [127, 37.5], bounds: [-480, -480, 480, 480], tile: [0, 0] }, mobility: { bridges: [], roads: [] }, street: { fences: [] }, structures: { buildings: [] },
    elevation: { waterY: 5, cols, rows: cols, pitch: 12, origin: [-480, -480], heights: Array(cols * cols).fill(10) }, surface: { water, riverZone: [] } };
}
/** 물 메시의 꼭짓점을 지도 자리(x, 높이, z)로. */
const corners = data => makeMappedWater(data, { tiled: true, reflection: false, riverLevel: () => 5 }).meshes.flatMap(mesh => {
  const { array } = mesh.geometry.getAttribute('position');
  return Array.from({ length: array.length / 3 }, (_, i) => [array[i * 3], array[i * 3 + 2] + mesh.position.y, -array[i * 3 + 1]]);
});
function banks(data) {
  const group = new Group();
  assembleBankJoin(group, data, () => 10, new MeshBasicMaterial(), new MeshBasicMaterial(), undefined, () => 5, true);
  const { array } = group.children.find(({ name }) => name === 'Wet banks').geometry.getAttribute('position');
  return Array.from({ length: array.length / 3 }, (_, i) => [array[i * 3], array[i * 3 + 1], array[i * 3 + 2]]);
}

test('높은 물이 낮은 물과 맞닿는 변은 낮은 수면 밑까지 막힌다', () => {
  const data = meeting(4.4), falls = drain(waterFallSteps(data, () => 5));
  assert.deepEqual(falls.map(({ item, high, low }) => [item.id, high, low]), [['high:0', [9, 9], [4.4, 4.4]]]);
  const edge = corners(data).filter(([x]) => Math.abs(x) < 1e-6);
  for (const end of [-40, 40]) {
    const at = edge.filter(([, , z]) => Math.abs(z - end) < 1e-6).map(([, y]) => y);
    assert.ok(Math.max(...at) > 8.9 && Math.min(...at) < 4.4, `${end}: ${Math.min(...at)}~${Math.max(...at)}`);
  }
});

test('수면이 같은 두 물 사이에는 아무것도 서지 않는다', () => {
  const data = meeting(9);
  assert.equal(drain(waterFallSteps(data, () => 5)).length, 0);
  assert.ok(corners(data).every(([, y]) => y > 8.9));
});

test('1m 넘는 단에는 낮은 물로 내려가는 둑이 서고, 그보다 낮으면 서지 않는다', () => {
  const inside = ([x, , z]) => Math.abs(z) < 30 && x > -5 && x < 10;
  const slope = banks(meeting(4.4)).filter(inside);
  assert.ok(slope.some(([x, y]) => Math.abs(x) < 1e-6 && y > 9), '둑마루가 높은 물 위로 드러난다');
  assert.ok(slope.some(([x, y]) => x > 3 && y < 4.4), '둑 밑이 낮은 물에 잠긴다');
  assert.equal(banks(meeting(8.4)).filter(inside).length, 0);
});

test('둑이 바깥으로 꺾이는 모서리와 둑이 끝나는 자리에 틈이 없다', () => {
  // 높은 물의 변이 x = 0 에서 비스듬히 꺾인다. 꺾인 점은 (0, 0), 양 끝은 조각 안의 땅과 만난다.
  const bend = [[0, -40], [0, 0], [-30, 30]], west = [[-60, 40], [-60, -40]];
  const faces = banks(meeting(4.4, [
    { id: 'high:0', role: 'surface', level: 9, ring: [...bend, ...west, bend[0]], holes: [] },
    { id: 'low:0', role: 'surface', level: 4.4, ring: [...bend.toReversed(), [60, -40], [60, 30], bend[2]], holes: [] },
  ]));
  const triangles = Array.from({ length: faces.length / 3 }, (_, i) => faces.slice(i * 3, i * 3 + 3));
  const over = (x, z) => triangles.some(([a, b, c]) => {
    const side = ([px, , pz], [qx, , qz]) => (qx - px) * (z - pz) - (qz - pz) * (x - px), turns = [side(a, b), side(b, c), side(c, a)];
    return turns.every(turn => turn > 1e-9) || turns.every(turn => turn < -1e-9);
  });
  for (let degrees = 2; degrees < 45; degrees += 4) { const angle = degrees * Math.PI / 180; assert.ok(over(3 * Math.cos(angle), 3 * Math.sin(angle)), `모서리에서 ${degrees}도 쪽이 뚫려 있다`); }
  // 둑이 끝나는 자리의 옆면은 둑마루에서 밑까지 곧게 막힌다.
  assert.ok(triangles.some(face => face.every(([x, , z]) => x > -1e-6 && Math.abs(z + 40) < 1e-6) && Math.max(...face.map(([, y]) => y)) > 9 && Math.min(...face.map(([, y]) => y)) < 4.4));
  // 물가의 젖은 면이 두 수면의 높이를 가로질러 이어지지 않는다.
  const wet = face => face.filter(([x, y, z]) => Math.abs(y - (4.4 - .19)) < 1e-6 || Math.abs(y - (9 - .19)) < 1e-6).map(([, y]) => y);
  assert.ok(triangles.every(face => { const levels = wet(face); return levels.length < 2 || Math.max(...levels) - Math.min(...levels) < 1; }));
});

test('조각의 변을 따라 7m 안을 지나는 물가에도 둑이 선다', () => {
  const shore = east => banks(meeting(9, [{ id: 'side:0', role: 'surface', level: 9, ring: box(300, -40, east, 40), holes: [] }])).filter(([x, , z]) => x > east && Math.abs(z) < 30);
  assert.ok(shore(478.6).length > 0);
  assert.equal(shore(480).length, 0, '조각이 자른 변은 물가가 아니다');
});

test('높이 없이 오는 중앙 가드레일은 물 위에 서지 않는다', async () => {
  const { Group, MeshBasicMaterial } = await import('three'), { roadEdges } = await import('./world-real/road-edges.js'), { drain } = await import('./world-real/steps.js');
  const box = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const data = { mobility: { roads: [] }, street: { roadSurfaces: [], crosswalks: [], fences: [{ role: 'median', path: Array.from({ length: 21 }, (_, i) => [i * 5 - 50, 0]) }] }, surface: { water: [{ ring: box(-20, -30, 20, 30), holes: [] }] } };
  const group = new Group(), mats = Object.fromEntries(['darkMetal', 'laneYellow', 'kerb'].map(name => [name, new MeshBasicMaterial({ name })]));
  drain(roadEdges(data, () => 3)(group, mats));
  const rails = group.children.filter(({ name }) => name === 'Guard fences');
  assert.deepEqual(rails.map(({ userData: { panel, only } }) => [Boolean(panel), Boolean(only)]), [[true, false], [false, true]]);
  for (const { count, instanceMatrix: { array } } of rails) {
    let west = 0, east = 0;
    // 칸의 두 끝. 난간은 x 를 따라 서 있다.
    for (let i = 0; i < count; i++) for (const x of [array[i * 16 + 12], array[i * 16 + 12] + array[i * 16]]) { assert.ok(Math.abs(x) > 19.8, `물 위 ${x}`); if (x < 0) west++; else east++; }
    assert.ok(west > 0 && east > 0);
  }
});

test('조각 변에서 끝나는 물가는 단면 밑을 벽으로 막아, 이웃 조각의 수면이 달라도 하늘이 비치지 않는다', () => {
  // 물이 동쪽 조각 변(x = 480)까지 가는 조각.
  const data = meeting(9, [{ id: 'high:0', role: 'surface', level: 9, ring: box(420, -40, 480, 40), holes: [] }]);
  const points = banks(data), triangles = Array.from({ length: points.length / 3 }, (_, i) => points.slice(i * 3, i * 3 + 3));
  const seam = triangles.filter(triangle => triangle.every(([x]) => Math.abs(x - 480) < 1));
  for (const z of [-40, 40]) assert.ok(seam.some(triangle => triangle.every(point => Math.abs(point[2] - z) < 1) && triangle.some(point => point[1] < 9 - 3)), `z=${z} 의 단면이 열려 있다`);
});

test('골짜기를 건너는 개울 면은 가운데도 땅을 따라 내려간다', () => {
  const data = meeting(9, [{ id: 'brook:0', role: 'stream', ring: box(-200, -4, 200, 4), holes: [] }]);
  // x = 0 둘레 60m 는 10m 까지 내려간 골짜기, 그 밖은 60m.
  const ground = x => Math.abs(x) < 60 ? 10 : 60;
  data.elevation.heights = Array.from({ length: 81 * 81 }, (_, i) => ground(-480 + i % 81 * 12));
  const points = corners(data).filter(([x]) => Math.abs(x) < 40);
  assert.ok(points.length > 0);
  assert.ok(points.every(([, y]) => y < 10), `${Math.max(...points.map(([, y]) => y))}m`);
});

test('조각 변에서 잘린 강은 이웃 조각의 수면이 낮아도 틈이 없게 커튼을 내린다', () => {
  const data = meeting(9, [{ id: 'river:0', role: 'surface', ring: box(-60, 440, 60, 480), holes: [] }]);
  const edge = corners(data).filter(([, , z]) => Math.abs(z - 480) < .01);
  assert.ok(edge.some(([, y]) => y > 4.9) && edge.some(([, y]) => y < 4), `${edge.map(([, y]) => y)}`);
});
