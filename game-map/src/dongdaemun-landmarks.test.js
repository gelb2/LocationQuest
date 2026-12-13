// 정본: [동대문 부위별 정본](../../design/landmarks/DONGDAEMUN-CANON.md)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { assembleGangnamBuildings } from './world-real/gangnam-landmarks.js';
import { dongdaemunBuildings } from './world-real/dongdaemun-landmarks.js';

test('every 동대문 building model builds on its outline without throwing', () => {
  const ring = [[0, 0], [30, 0], [30, 40], [0, 40], [0, 0]], annex = [[40, 0], [44, 0], [44, 4], [40, 4], [40, 0]];
  for (const [name, spec] of Object.entries(dongdaemunBuildings)) {
    const shells = spec.sources.slice(0, 2).map((sourceId, i) => ({ id: name + i, sourceId, ring: i ? annex : ring, holes: [], baseY: 10, heightM: i ? 20 : 60, point: i ? [42, 2] : [15, 20] }));
    const plan = { name, kind: '서울공공건물', point: [15, 20], floor: 10, axis: [0, 1], shells };
    const group = new THREE.Group();
    assembleGangnamBuildings(group, [plan], () => 10, () => [2, 20], new THREE.MeshStandardMaterial());
    const count = group.children[0].geometry.attributes.position.count;
    assert.ok(count > 500, name + ' ' + count);
  }
});
