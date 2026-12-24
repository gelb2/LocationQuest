import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { stopShapes } from './world-real/bus-stops.js';
import { assembleFixtures } from './world-real/street-fixtures.js';
import { rehearseStreet } from './world-real/street-rehearsal.js';

const context = new Proxy({}, { get: (_, key) => key === 'measureText' ? () => ({ width: 1 }) : () => {}, set: () => true });

test('하강 뒤에 짓는 거리 소품의 재질을 로딩에서 모두 한 번 그릴 수 있다', t => {
  const before = globalThis.document;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
  t.after(() => { globalThis.document = before; });
  const detail = new THREE.Texture(), street = rehearseStreet(detail, stopShapes, { kept: true });
  const drawn = [];
  street.group.traverse(object => { if (object.isMesh || object.isLine) drawn.push(object); });
  const names = new Set(drawn.map(({ material }) => material.name || material.type));
  for (const name of ['Bus stops', 'Shelter glass', 'Bus stop names', 'Wall letters', 'Street boxes', 'Street signs', 'Utility poles', 'LineBasicMaterial']) assert.ok(names.has(name), name);
  assert.ok(drawn.every(({ geometry }) => geometry.attributes.position?.count > 0), '빈 도형으로 준비하지 않는다');
  assert.ok(drawn.filter(({ material }) => material.name === 'Bus stop names').some(({ isInstancedMesh }) => !isInstancedMesh));
  assert.equal(street.group.visible, false, '화면에 보이지 않는다');
  const sign = root => root.getObjectByProperty('name', 'Street signs').material.map, tile = new THREE.Group();
  assembleFixtures(tile, { street: { signals: [{ id: 'sign', point: [0, 0], toRoad: [0, 1], role: 'traffic_sign' }] }, structures: { buildings: [] } }, () => 0, () => false);
  assert.notEqual(sign(tile), sign(street.group), '조각을 놓아도 준비용 텍스처는 남는다');
  assert.equal(sign(tile).source, sign(street.group).source, '표지판 그림은 한 번만 올린다');
  assert.ok(sign(tile).onUpdate && sign(tile).version > 0);
  street.dispose();
});
