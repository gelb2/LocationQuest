// 정본: [광주 지도 전투](../../game-mode/README.md#광주-지도-전투)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { clip, piece, soup } from './battle/cut.js';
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
