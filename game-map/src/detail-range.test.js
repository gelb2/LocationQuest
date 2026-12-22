import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { makeDetailRange } from './world-real/detail-range.js';
import { crowd } from './world-real/scenery.js';
import { assembleBusStops } from './world-real/bus-stops.js';
import { PrintSheet } from './world-real/print-sheet.js';

test('착지할 때 쓸 정류장만 준비하고 표시 수와 거리별 버퍼는 첫 갱신에서 이어 쓴다', () => {
  const group = new THREE.Group(), material = new THREE.MeshStandardMaterial({ name: 'Bus stops' });
  const point = x => new THREE.Matrix4().makeTranslation(x, 0, -8);
  let builds = 0, released = 0;
  const build = () => { builds++; return new THREE.BoxGeometry(); };
  crowd(group, build, material, [point(0), point(450)]);
  crowd(group, build, material, [point(500)]);
  const details = makeDetailRange(group, { kept() {} });
  const [near, far] = group.children, empty = near.geometry, dither = empty.attributes.lodDither;
  empty.addEventListener('dispose', () => released++);
  assert.deepEqual([...details.prepareBattle(0, 0)].filter(Boolean), [near]);
  assert.equal(near.count, 0);
  assert.equal(near.geometry.attributes.lodDither, dither);
  assert.equal(near.geometry.attributes.lodDither.count, 2);
  assert.equal(empty.attributes.lodDither, undefined);
  assert.equal(released, 1);
  assert.equal(far.userData.make, build);
  assert.equal(far.geometry.attributes.lodDither.count, 1);
  assert.ok([...details.prepareBattle(0, 0)].every(mesh => !mesh));
  const camera = new THREE.PerspectiveCamera();
  details.update(camera, camera.position, new THREE.Vector3(), 0);
  assert.ok(near.count > 0 && near.count <= near.instanceMatrix.count);
  assert.equal(far.count, 0);
  assert.equal(builds, 1);
});

test('탐색으로 돌아가기 전에 그 시점 둘레에서 보일 소품만 만든다', () => {
  const group = new THREE.Group(), material = new THREE.MeshStandardMaterial({ name: 'Bus stops' });
  const point = x => new THREE.Matrix4().makeTranslation(x, 0, 0), build = () => new THREE.BoxGeometry();
  crowd(group, build, material, [point(300)]);
  crowd(group, build, material, [point(900)]);
  const details = makeDetailRange(group, { kept() {} }), [near, far] = group.children;
  const camera = new THREE.PerspectiveCamera(), tank = new THREE.Vector3(-300, 0, 0);
  details.update(camera, camera.position, tank, 0);
  assert.deepEqual([...details.prepareExplore(0, 0)], [near]);
  assert.equal(near.count, 0, '전투 화면에는 아직 나오지 않는다');
  assert.equal(far.userData.make, build);
  details.update(camera, camera.position);
  assert.equal(near.count, 1);
  assert.deepEqual([near.visible, far.visible], [true, false]);
});

test('사전 준비가 실패하면 빈 형상을 유지하고 다음 시도에서 같은 거리 단계를 만든다', () => {
  const group = new THREE.Group(), material = new THREE.MeshStandardMaterial({ name: 'Bus stops' });
  let attempts = 0;
  const make = () => {
    if (++attempts === 1) throw new Error('정류장 준비 실패');
    return new THREE.BoxGeometry();
  };
  crowd(group, make, material, [new THREE.Matrix4()]);
  const details = makeDetailRange(group, { kept() {} });
  const [mesh] = group.children, empty = mesh.geometry;
  assert.throws(() => [...details.prepareBattle(0, 0)], /정류장 준비 실패/);
  assert.equal(mesh.userData.make, make);
  assert.equal(mesh.geometry, empty);
  assert.deepEqual([...details.prepareBattle(0, 0)], [mesh]);
  assert.equal(attempts, 2);
});

test('정류장 묶음마다 인스턴스 수에 맞춰 거리 단계 버퍼를 잡는다', () => {
  const group = new THREE.Group(), material = new THREE.MeshStandardMaterial({ name: 'Bus stops' });
  const build = () => new THREE.BoxGeometry();
  const matrix = new THREE.Matrix4();
  crowd(group, build, material, Array(13).fill(matrix));
  crowd(group, build, material, [matrix]);

  makeDetailRange(group, { kept() {} });

  const [large, small] = group.children;
  assert.equal(large.geometry.attributes.lodDither.count, large.instanceMatrix.count);
  assert.equal(small.geometry.attributes.lodDither.count, small.instanceMatrix.count);
});

test('신길동 정류장 기둥 41개 중 24칸을 그릴 때 보도 18개의 버퍼를 쓰지 않는다', () => {
  // -19_5에서 기둥의 그리기 수가 16에서 24로 늘 때 작았던 마지막 묶음은 지붕 없는 정류장의 보도였다.
  const all = new THREE.Group(), group = new THREE.Group();
  const solid = new THREE.MeshStandardMaterial({ name: 'Bus stops' });
  const stops = Array.from({ length: 41 }, (_, i) => ({
    point: [i < 16 ? 110 + i : i === 16 ? 330 : 650 + i, 0],
    toRoad: [0, 1], roofed: i < 23, paved: true, seed: i,
  }));
  const area = [0, 0, 32, 32];
  assembleBusStops(all, stops, () => 0, {
    solid, clear: solid, unlit: solid, prints: solid, tactile: { dots: area, bars: area },
    sheet: { height: 32, quads: PrintSheet.prototype.quads },
    pictures: { shared: {}, plates: stops.map(() => area), bands: stops.map(() => area) },
  });
  const poles = all.children.find(mesh => mesh.count === 41 && mesh.userData.range?.[0] > 0);
  const sidewalk = all.children.findLast(mesh => mesh.count === 18);
  group.add(poles, sidewalk);
  const details = makeDetailRange(group, { kept() {} });
  const camera = new THREE.PerspectiveCamera(), tank = new THREE.Vector3();
  for (let i = 0; i < 4; i++) details.update(camera, camera.position, tank, i / 60);
  assert.equal(poles.count, 16);
  assert.equal(poles.geometry.index.count, 264);
  tank.x = 52;
  for (let i = 4; i < 24; i++) details.update(camera, camera.position, tank, i / 60);
  assert.equal(poles.count, 24);
  const coverage = poles.geometry.attributes.lodDither;
  assert.ok(coverage.array.byteLength >= poles.count * Float32Array.BYTES_PER_ELEMENT);
  assert.equal(coverage.count, poles.instanceMatrix.count);
  assert.equal(sidewalk.geometry.attributes.lodDither.count, 18);
  assert.notEqual(coverage, sidewalk.geometry.attributes.lodDither);
});
