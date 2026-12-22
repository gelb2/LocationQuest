// 정본: [지도 전투](../../game-mode/README.md#지도-전투)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { clip, piece, soup, stockPieces } from './battle/cut.js';
import { findPath, idm, randomOf, rightSide, rules } from './battle/driving.js';
import { packNetwork, roadNetwork } from './battle/road-net.js';
import { crumple, wayOf, ways } from './battle/flat-car.js';
import { holdOf, holdOfBuilding, smallVolume } from './battle/hold.js';
import { assembleBuildings } from './world-real/buildings.js';
import { GeometryBatch, ownership } from './world-real/geometry.js';

const item = (id, x) => ({ id, ring: [[x, 0], [x, 8], [x + 10, 8], [x + 10, 0], [x, 0]], holes: [], heightM: 9, floors: 3, baseY: 30, roof: 'flat', point: [x + 5, 4] });
const mats = { roof: { key: 'roof' }, roofTile: { key: 'tile' }, facades: Array.from({ length: 12 }, (_, i) => ({ key: i })) };
const build = items => { const group = { meshes: [], add(mesh) { this.meshes.push(mesh); } }; assembleBuildings(group, items, mats); return group.meshes; };
const areaOf = ({ position, count }) => { let sum = 0; const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3()); for (let i = 0; i < count; i += 3) { a.fromArray(position, i * 3); b.fromArray(position, i * 3 + 3); c.fromArray(position, i * 3 + 6); sum += b.sub(a).cross(c.sub(a)).length() / 2; } return sum; };

test('전투를 켠 지도만 건물마다 버텍스 구간을 남긴다', () => {
  for (const mesh of build([item('a', 0), item('b', 20)])) assert.equal(mesh.geometry.userData.owners, undefined);
  ownership.on = true;
  try {
    for (const mesh of build([item('a', 0), item('b', 20)])) {
      const { owners } = mesh.geometry.userData, at = mesh.geometry.attributes.position;
      assert.ok(owners.length);
      for (const [id, start, count] of owners) for (let i = start; i < start + count; i++) assert.ok(id === 'a' ? at.getX(i) < 15 : at.getX(i) > 15, `${id} 의 구간에 다른 건물의 버텍스가 있다`);
    }
  } finally { ownership.on = false; ownership.id = undefined; }
});

test('주인이 없는 것은 구간을 남기지 않는다', () => {
  ownership.on = true;
  try {
    const batch = new GeometryBatch();
    batch.triangle([0, 0, 0], [1, 0, 0], [0, 0, 1]);
    ownership.id = 'bridge';
    batch.triangle([0, 1, 0], [1, 1, 0], [0, 1, 1]);
    assert.deepEqual(batch.mesh({}).geometry.userData.owners, [['bridge', 3, 3]]);
  } finally { ownership.on = false; ownership.id = undefined; }
});

test('층에서 자른 벽은 넓이와 창의 높이가 그대로다', () => {
  const wall = build([item('a', 0)]).find(mesh => typeof mesh.material.key === 'number'), whole = soup(wall), low = clip(whole, [[0, -1, 0, -33]]), high = clip(whole, [[0, 1, 0, 33]]);
  assert.ok(Math.abs(areaOf(whole) - areaOf(low) - areaOf(high)) < 1e-2);
  // 무늬 좌표는 높이를 따라간다: 층 하나는 무늬의 1/3 이다.
  for (const part of [low, high]) for (let i = 0; i < part.count; i++) assert.ok(Math.abs(part.uv[i * 2 + 1] - (part.position[i * 3 + 1] - 30) / 9) < 1e-4);
});

test('조각은 자기 원점을 기준으로 선다', () => {
  stockPieces();
  const wall = build([item('a', 100)]).find(mesh => typeof mesh.material.key === 'number'), mesh = piece(soup(wall), wall.material, [105, 30, 4]);
  assert.ok(mesh.geometry.boundingBox.min.x >= -5.01 && mesh.geometry.boundingBox.max.x <= 5.01);
});

test('작은 건물은 닿자마자 깨지고, 클수록 오래 밀어야 한다', () => {
  assert.equal(holdOf(smallVolume / 10 - 1, 10), 0);
  const times = [900, 2000, 5000, 10_000, 30_000, 78_000].map(volume => holdOf(volume / 10, 10));
  assert.deepEqual(times.map(time => +time.toFixed(1)), [1, 1.4, 2.2, 3, 4.8, 7.4]);
  assert.equal(holdOf(2580, 52), 9);
  // 가운데가 빈 건물은 빈 만큼 가볍다.
  const ring = [[0, 0], [0, 40], [40, 40], [40, 0], [0, 0]], hole = [[10, 10], [30, 10], [30, 30], [10, 30], [10, 10]];
  assert.ok(holdOfBuilding({ ring, holes: [hole], heightM: 12 }) < holdOfBuilding({ ring, heightM: 12 }));
});

test('앞차가 서 있으면 부딪히지 않고 그 뒤에 선다', () => {
  let gap = 60, v = 9;
  for (let i = 0; i < 900; i++) { v = Math.max(0, v + idm(v, 9, gap, v) * rules.step); gap -= v * rules.step; assert.ok(gap > 0); }
  assert.ok(v < .1 && gap > 1.5 && gap < 5, `속도 ${v}, 간격 ${gap}`);
  // 앞이 비어 있으면 원하는 속도까지 붙는다.
  v = 0;
  for (let i = 0; i < 900; i++) v += idm(v, 9, Infinity, 0) * rules.step;
  assert.ok(Math.abs(v - 9) < .2);
});

test('우회로는 막힌 곳을 지나지 않고, 길이 없으면 없다고 한다', () => {
  // 네모난 길 하나: 0-1-2-3-0. 1-2 사이를 막으면 반대로 돈다.
  const nodes = [[0, 0], [100, 0], [100, 100], [0, 100]], links = [0, 1, 100, 1, 2, 100, 2, 3, 100, 3, 0, 100];
  const entry = (x, z) => ({ a: x < 50 ? 0 : 1, b: x < 50 ? 3 : 2, gap: 0, on: [x < 50 ? 0 : 100, z] });
  const net = { ...roadNetwork(packNetwork({ nodes, links })), entry };
  const open = findPath(net, [100, 20], [100, 90], []), round = findPath(net, [100, 20], [100, 90], [[100, 55, 10]]);
  const metres = path => path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0);
  assert.ok(metres(open) < 130);
  assert.equal(metres(round), 20 + 100 + 100 + 100 + 10);
  assert.equal(findPath(net, [100, 20], [100, 90], [[100, 55, 10], [50, 0, 10]]), undefined);
  // 오른쪽 차로: 동쪽(+x)으로 가면 남쪽(+z)으로 1.8m.
  assert.ok(rightSide([[0, 0], [40, 0]]).every(([, z]) => Math.abs(z - 1.8) < 1e-9));
});

test('차의 난수는 차 이름과 씨앗에서만 나온다', () => {
  const draw = (name, seed) => { const random = randomOf(name, seed); return Array.from({ length: 5 }, random); };
  assert.deepEqual(draw('13_17:4', 7), draw('13_17:4', 7));
  assert.notDeepEqual(draw('13_17:4', 7), draw('13_17:5', 7));
  assert.notDeepEqual(draw('13_17:4', 7), draw('13_17:4', 8));
});

test('밟힌 차는 납작하고 판이 이어져 있으며, 밟은 방향에 맞는 모양을 고른다', async () => {
  const { carModel } = await import('./world-real/car-model.js');
  for (const kind of ['sedan', 'suv', 'van', 'truck']) {
    const whole = carModel(kind); whole.computeBoundingBox();
    for (const way of ways) {
      const flat = crumple(carModel(kind), way, { seed: 3 }); flat.computeBoundingBox();
      const { min, max } = flat.boundingBox;
      assert.ok(max.y < whole.boundingBox.max.y * .58, `${kind} 높이 ${max.y}`);
      assert.ok(min.y >= 0 && max.x - min.x < 7.5 && max.z - min.z < 5, `${kind} 둘레`);
      assert.ok(flat.attributes.position.count < 15_000, `${kind} 버텍스 ${flat.attributes.position.count}`);
      assert.ok(flat.attributes.position.array.every(Number.isFinite) && flat.attributes.normal.array.every(Number.isFinite));
    }
  }
  const east = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  assert.equal(wayOf(Math.PI / 2, east), 0);
  assert.equal(wayOf(0, east), 1);
  assert.equal(wayOf(Math.PI / 4, east), 2);
  assert.equal(wayOf(0, east, true), 0);
});
