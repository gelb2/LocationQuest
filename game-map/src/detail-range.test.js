import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { makeDetailRange } from './world-real/detail-range.js';
import { crowd } from './world-real/scenery.js';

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
