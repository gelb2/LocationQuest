import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { keepThin, orderThin } from './world-real/thin-parts.js';
import { GeometryBatch } from './world-real/geometry.js';
import { makeFacadeProps } from './world-real/facade-props.js';
import { makeRoofProps } from './world-real/roof-props.js';
import { paintLine, paintPiece } from './world-real/roads.js';
import { assembleStreetObjects } from './world-real/street-objects.js';

const paint = { userData: { thin: true } };
const shader = () => ({ uniforms: {}, vertexShader: 'void main() {\n#include <begin_vertex>\n}', fragmentShader: 'void main() {\n#include <opaque_fragment>\n}' });

test('가는 것의 재질은 불투명한 순서에서 뒤의 색과 섞고, 다른 불투명한 것보다 뒤에 그린다', () => {
  for (const kind of ['boxes', 'strips']) {
    const material = keepThin(new THREE.MeshStandardMaterial(), kind), made = shader();
    material.onBeforeCompile(made);
    assert.equal(material.transparent, false);
    assert.equal(material.depthWrite, true);
    assert.deepEqual([material.blending, material.blendSrc, material.blendDst], [THREE.CustomBlending, THREE.SrcAlphaFactor, THREE.OneMinusSrcAlphaFactor]);
    assert.match(made.vertexShader, kind === 'boxes' ? /attribute vec3 thinCore, thinReach/ : /attribute vec4 across/);
    assert.match(made.vertexShader, /thinCover = 1\. \//);
    assert.match(made.fragmentShader, /gl_FragColor\.a = thinCover/);
    assert.doesNotMatch(made.fragmentShader, /discard/);
    assert.equal(orderThin(new THREE.Mesh(new THREE.BufferGeometry(), material)).renderOrder, 1);
  }
  assert.equal(orderThin(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial())).renderOrder, 0);
});

test('벽과 옥상의 물건은 덩어리마다 가운데와 크기를 적어 한 화소까지 넓힐 수 있다', () => {
  for (const props of [makeFacadeProps(), makeRoofProps()]) for (const { name, geometry: { attributes: { position, thinCore, thinReach } } } of props.group.children) {
    assert.equal(thinCore?.count, position.count, name);
    for (let i = 0; i < position.count; i++) for (const axis of ['getX', 'getY', 'getZ']) {
      assert.ok(Math.abs(position[axis](i) - thinCore[axis](i)) <= thinReach[axis](i) + 1e-5, `${name} ${i}`);
    }
  }
});

test('칠한 줄의 꼭짓점은 가운데의 바깥쪽과 줄의 폭을 안다', () => {
  const batch = new GeometryBatch({ paint }), line = [[0, 0], [30, 40], [30, 90]];
  paintLine(batch, line, () => 0, .15);
  paintPiece(batch, [[0, 0], [1, 0], [1, 1]], () => 0);
  const { position, across } = batch.mesh(new THREE.MeshBasicMaterial()).geometry.attributes;
  assert.equal(across.count, position.count);
  for (let i = 0; i < position.count - 3; i++) {
    const out = [across.getX(i), across.getZ(i)], width = across.getW(i), moved = [position.getX(i) - out[0] * width / 2, position.getZ(i) - out[1] * width / 2];
    assert.ok(Math.abs(width - .15) < .005);
    assert.ok(Math.abs(Math.hypot(...out) - 1) < .02);
    // 바깥쪽으로 폭의 반을 되돌리면 줄의 가운데에 놓인다.
    const [x, z] = moved, near = Math.min(Math.abs(x * .8 - z * .6), Math.abs(x - 30));
    assert.ok(near < .005, `${i}: ${near}`);
  }
  for (let i = position.count - 3; i < position.count; i++) assert.deepEqual([across.getX(i), across.getZ(i)], [0, 0]);
});

test('손가락 기기가 아닌 칠에는 넓힐 값을 싣지 않는다', () => {
  const batch = new GeometryBatch({ paint: new THREE.MeshBasicMaterial() });
  paintLine(batch, [[0, 0], [10, 0]], () => 0, .15);
  assert.equal(batch.mesh(new THREE.MeshBasicMaterial()).geometry.attributes.across, undefined);
});

test('횡단보도의 줄무늬는 좁은 쪽으로 넓힌다', () => {
  const group = new THREE.Group(), thin = () => keepThin(new THREE.MeshStandardMaterial(), 'strips'), mats = { laneWhite: thin(), laneYellow: thin() };
  const street = { crosswalks: [{ center: [0, 0], axis: [1, 0], lengthM: 8, widthM: 4 }], humps: [] };
  try { assembleStreetObjects(group, { street, structures: { buildings: [] } }, () => 0, mats, [], () => false); } catch { /* 칠 뒤의 시설물은 이 시험에 없다. */ }
  const { across, position } = group.children.find(mesh => mesh.material === mats.laneWhite).geometry.attributes;
  assert.equal(across.count, position.count);
  for (let i = 0; i < across.count; i++) { assert.equal(Math.abs(across.getX(i)), 1); assert.equal(across.getZ(i), 0); assert.ok(Math.abs(across.getW(i) - .46) < .005); }
});
