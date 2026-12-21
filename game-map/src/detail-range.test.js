import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { makeDetailRange } from './world-real/detail-range.js';
import { crowd } from './world-real/scenery.js';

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
