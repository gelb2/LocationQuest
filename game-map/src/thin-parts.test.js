import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { keepThin, orderThin } from './world-real/thin-parts.js';
import { GeometryBatch } from './world-real/geometry.js';
import { makeFacadeProps } from './world-real/facade-props.js';
import { makeRoofProps } from './world-real/roof-props.js';
import { paintLine, paintPiece } from './world-real/roads.js';
import { buildingDetailSteps } from './world-real/building-details.js';
import { drain } from './world-real/steps.js';
import { squareSteps } from './world-real/detail-range/squares.js';
import { steps } from './world-real/part-spans.js';
import { assembleStreetObjects } from './world-real/street-objects.js';

const paint = { userData: { thin: true } };
const shader = () => ({ uniforms: {}, vertexShader: 'void main() {\n#include <begin_vertex>\n}', fragmentShader: 'void main() {\n#include <opaque_fragment>\n}' });

test('가는 것의 재질은 불투명한 순서에서 뒤의 색과 섞고, 다른 불투명한 것보다 뒤에 그린다', () => {
  for (const kind of ['boxes', 'strips', 'ledges']) {
    const material = keepThin(new THREE.MeshStandardMaterial(), kind), made = shader();
    material.onBeforeCompile(made);
    assert.equal(material.transparent, false);
    assert.equal(material.depthWrite, true);
    assert.deepEqual([material.blending, material.blendSrc, material.blendDst], [THREE.CustomBlending, THREE.SrcAlphaFactor, THREE.OneMinusSrcAlphaFactor]);
    assert.match(made.vertexShader, { boxes: /attribute vec3 thinCore, thinReach/, strips: /attribute vec4 across/, ledges: /color\.a \* 255/ }[kind]);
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

const square = { id: 'building-1', ring: [[0, 0], [20, 0], [20, 30], [0, 30], [0, 0]], holes: [], point: [10, 15], baseY: 0, heightM: 25, levels: 7, shops: [] };
const trimsOf = (thin, item = square) => {
  const group = new THREE.Group();
  drain(buildingDetailSteps(group, { structures: { buildings: [item] } }, new Set(), () => true, false, undefined, thin));
  return group.children.find(mesh => mesh.name === 'Building trims');
};

test('난간의 갓돌은 네 번째 색 바이트에 넓힐 쪽을 담고, 그 쪽으로 옮긴 꼭짓점은 단면 가운데에서 멀어진다', () => {
  const { geometry: { attributes: { position, color } }, material, renderOrder } = trimsOf(true);
  assert.equal(material.userData.thin, true);
  assert.equal(renderOrder, 1);
  let marked = 0;
  for (let i = 0; i < position.count; i++) {
    const code = Math.round(color.getW(i) * 255), y = position.getY(i);
    const top = Math.abs(y - 25.9) < 1e-4, foot = Math.abs(y - 25.84) < 1e-4;
    // 난간벽의 윗면은 갓돌의 밑면과 높이가 같다. 표시가 없는 것은 윗면으로만 가린다.
    if (code > 253) { assert.ok(!top, `${i}: 갓돌에 표시가 없다`); continue; }
    marked++;
    assert.ok(top || foot, `${i}: 갓돌이 아닌데 표시가 있다`);
    assert.equal(code % 4, top ? 1 : 0);
    const angle = Math.floor(code / 4) * 2 * Math.PI / 63, way = [Math.cos(angle), Math.sin(angle)], x = position.getX(i), z = position.getZ(i);
    // 벽마다 갓돌은 벽선 안쪽 0.2m 에서 바깥쪽 0.1m 까지 놓인다. 옮긴 쪽으로 0.15m 되돌리면 단면의 가운데(안쪽 0.05m)다.
    const [cx, cz] = [x - way[0] * .15, z - way[1] * .15], near = Math.min(Math.abs(cx - .05), Math.abs(cx - 19.95), Math.abs(cz - .05), Math.abs(cz - 29.95));
    assert.ok(near < .01, `${i}: ${near}`);
  }
  assert.ok(marked >= 4 * 6 * 4, `표시 ${marked}`);
});

test('기운 지붕의 처마 테두리는 갓돌보다 굵은 치수로 넓힌다', () => {
  const { geometry: { attributes: { position, color } } } = trimsOf(true, { ...square, settings: { roof: { shape: 'gable' } } });
  let marked = 0;
  for (let i = 0; i < position.count; i++) {
    const code = Math.round(color.getW(i) * 255);
    if (code > 253) continue;
    marked++;
    assert.equal(code % 4, Math.abs(position.getY(i) - 25.06) < 1e-4 ? 3 : 2);
    const angle = Math.floor(code / 4) * 2 * Math.PI / 63, cx = position.getX(i) - Math.cos(angle) * .24, cz = position.getZ(i) - Math.sin(angle) * .24;
    assert.ok(Math.min(Math.abs(cx + .14), Math.abs(cx - 20.14), Math.abs(cz + .14), Math.abs(cz - 30.14)) < .02, `${i}`);
  }
  assert.ok(marked >= 4 * 6 * 4, `표시 ${marked}`);
});

test('넓혀 그리는 갓돌과 처마 테두리는 가장 먼 단계에도 모두 남고, 표시가 없는 좁은 띠는 빠진다', () => {
  for (const item of [square, { ...square, settings: { roof: { shape: 'gable' } } }]) {
    const whole = trimsOf(true, item), { color } = whole.geometry.attributes, marked = v => color.getW(v) * 255 < 253.5;
    let ledges = 0;
    for (let v = 0; v < color.count; v += 3) if (marked(v)) ledges++;
    const [{ geometry }] = drain(squareSteps(whole, true)), { spans } = geometry.userData;
    let sent = 0, last = 0;
    for (let i = 0; i < spans.count; i++) for (let at = spans.start[i], end = at + spans.sizes[i * steps + steps - 1]; at < end; at += 3) { last++; if (marked(geometry.index.array[at])) sent++; }
    assert.ok(ledges > 20);
    assert.equal(sent, ledges);
    // 기운 지붕의 장식은 처마 테두리뿐이다.
    if (item === square) assert.ok(last < color.count / 3, '좁은 띠까지 모두 남았다');
  }
});

test('데스크톱의 건물 장식은 넓히지 않고 네 번째 색 바이트도 그대로다', () => {
  const { geometry: { attributes: { color } }, material } = trimsOf(false);
  assert.equal(material.userData.thin, undefined);
  for (let i = 0; i < color.count; i++) assert.equal(color.getW(i), 1);
});
