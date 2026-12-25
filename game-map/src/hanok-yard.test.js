// 정본: [서울의 집](../../design/GRAPHICS-RENDERING-CANON.md)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { GeometryBatch } from './world-real/geometry.js';
import { aroundYard, courtyardRoof, namsanHouse } from './world-real/namsan-hanok.js';

const close = points => [...points, points[0]];
const item = (ring, holes = []) => ({ id: 'a', roof: 'hanok', ring: close(ring), holes: holes.map(close), baseY: 20, heightM: 6, point: ring[0] });
const cloister = item([[0, 0], [60, 0], [60, 6], [6, 6], [6, 50], [0, 50]]);
const square = item([[0, 0], [40, 0], [40, 40], [0, 40]], [[[6, 6], [6, 34], [34, 34], [34, 6]]]);

/** 위에서 내려다본 자리에 지붕이 있는지. */
function roofOver(building) {
  const batch = new GeometryBatch(), house = namsanHouse(building);
  courtyardRoof(batch, building, house);
  const mesh = batch.mesh(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster();
  return { house, covered(x, z) { ray.set(new THREE.Vector3(x, 80, z), new THREE.Vector3(0, -1, 0)); return ray.intersectObject(mesh).length > 0; } };
}

test('꺾인 행각의 지붕은 남산에서 멀어도 벽을 따라 돌고 마당을 덮지 않는다', () => {
  const { covered } = roofOver(cloister);
  assert.ok(covered(30, 3) && covered(3, 30));
  assert.ok(!covered(30, 30) && !covered(50, 45));
});

test('네 면이 막힌 집은 안마당을 비우고 마당 쪽 벽도 세운다', () => {
  const { house, covered } = roofOver(square);
  assert.equal(house.walls.length, 8);
  assert.ok(covered(20, 3) && covered(37, 20) && !covered(20, 20) && !covered(8, 8));
});

test('네모난 집과 마당이 작은 집은 지금의 기와지붕을 쓴다', () => {
  for (const building of [item([[0, 0], [20, 0], [20, 8], [0, 8]]), item([[0, 0], [14, 0], [14, 5], [5, 5], [5, 12], [0, 12]])]) {
    assert.equal(aroundYard(building), false);
    assert.equal(namsanHouse(building), undefined);
  }
});

test('비스듬한 행각의 용마루가 톱니처럼 오르내리지 않고 지붕에 틈이 없다', () => {
  const turn = .55, spin = ([x, z]) => [x * Math.cos(turn) - z * Math.sin(turn), x * Math.sin(turn) + z * Math.cos(turn)];
  const building = item([[0, 0], [60, 0], [60, 7], [7, 7], [7, 50], [0, 50]].map(spin)), batch = new GeometryBatch();
  courtyardRoof(batch, building, namsanHouse(building));
  const mesh = batch.mesh(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), tops = [];
  for (let x = 8; x < 54; x += .23) {
    const [u, v] = spin([x, 3.5]); ray.set(new THREE.Vector3(u, 80, v), new THREE.Vector3(0, -1, 0));
    const [hit] = ray.intersectObject(mesh); assert.ok(hit, `틈 ${x}`); tops.push(hit.point.y);
  }
  assert.ok(Math.max(...tops) - Math.min(...tops) < .12, `${Math.max(...tops) - Math.min(...tops)}`);
});

test('긴 행각의 지붕도 이웃한 삼각형이 변을 온전히 나눠 갖는다', () => {
  const building = item([[0, 0], [130, 0], [130, 90], [0, 90]], [[[8, 8], [8, 82], [122, 82], [122, 8]]]), edges = new Map();
  const roof = { floor: GeometryBatch.prototype.floor, triangle(...corners) {
    const names = corners.map(point => point.map(value => Math.round(value * 1e4)).join());
    names.forEach((name, i) => { const key = [name, names[(i + 1) % 3]].sort().join('|'), row = edges.get(key) ?? { count: 0, a: [...corners[i]], b: [...corners[(i + 1) % 3]] }; row.count++; edges.set(key, row); });
  } };
  courtyardRoof(roof, building, namsanHouse(building));
  const inside = (x, z) => x > .01 && x < 129.99 && z > .01 && z < 89.99 && !(x > 7.99 && x < 122.01 && z > 7.99 && z < 82.01);
  const torn = [...edges.values()].filter(({ count, a, b }) => count === 1 && inside((a[0] + b[0]) / 2, (a[2] + b[2]) / 2));
  assert.equal(torn.length, 0);
});
