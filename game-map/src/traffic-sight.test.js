// 정본: design/RENDERING-STRATEGY-CANON.md#묶음과-단계
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { trafficSteps, truckName } from './world-real/traffic.js';
import { drain } from './world-real/steps.js';

const pen = new Proxy({}, { get: (_, name) => name === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true });

test('달리는 차는 화면에 드는 것만 앞에서부터 담고, 트럭의 자리는 모두 남긴다', t => {
  const before = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  t.after(() => { globalThis.document = before; });
  const road = (id, z) => ({ id, role: 'secondary', centerlines: [[[-470, z], [0, z], [470, z]]] });
  const data = { manifest: { bounds: [-480, -480, 480, 480] }, surface: { water: [] }, mobility: { roads: [road('a', -100), road('b', 100)], bridges: [] } }, group = new THREE.Group();
  const traffic = drain(trafficSteps(group, data, Object.assign(() => 0, { levels: () => [0] }))), bodies = group.children.filter(mesh => mesh.instanceColor), at = new THREE.Vector3(), place = new THREE.Matrix4(), tone = new THREE.Color();
  assert.ok(bodies.length >= 3);
  const list = () => bodies.flatMap((mesh, kind) => Array.from({ length: mesh.count }, (_, i) => { mesh.getMatrixAt(i, place); mesh.getColorAt(i, tone); return { kind, at: at.setFromMatrixPosition(place).toArray().map(v => v.toFixed(3)).join(), tone: tone.getHexString() }; }));
  traffic.update(3);
  const all = list(), camera = new THREE.PerspectiveCamera(50, 2, .2, 2000), total = group.children[0].count;
  assert.equal(all.length, total);
  assert.ok(total >= 16);
  camera.position.set(0, 10, 0);
  camera.lookAt(100, 5, 0);
  traffic.update(3, camera);
  const seen = list();
  assert.ok(seen.length > 0 && seen.length < all.length * .6, seen.length + '/' + all.length);
  assert.equal(group.children[0].count, seen.length, '바닥 그늘도 같은 차만 담는다');
  const known = new Map(all.map(car => [car.at, car]));
  for (const car of seen) assert.deepEqual(car, known.get(car.at), '자리가 바뀌어도 모형과 색은 그 차의 것이다');
  camera.updateMatrixWorld(true);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), names = new Set(seen.map(car => car.at));
  for (const car of all) if (frustum.intersectsSphere(new THREE.Sphere(new THREE.Vector3(...car.at.split(',').map(Number)), 3))) assert.ok(names.has(car.at), car.at);
  const trucks = bodies.find(mesh => mesh.name === truckName), { places } = trucks.userData;
  assert.ok(places.length / 16 >= trucks.count);
  for (let i = 0; i < places.length; i += 16) assert.ok(known.has([places[i + 12], places[i + 13], places[i + 14]].map(v => v.toFixed(3)).join()));
  traffic.update(3);
  assert.equal(list().length, all.length);
});
