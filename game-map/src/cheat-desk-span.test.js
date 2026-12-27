import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { thin } from './cheat/gate/desk-span.js';
import { openLeanActs } from './cheat/gate/lean-acts.js';
import { switchOf } from './cheat/parts/kinds.js';
import { chooseSpans, desk, farRoofs, narrowest, packGroupSteps, spanPixels } from './world-real/part-spans.js';
import { drain } from './world-real/steps.js';

function opened() {
  const acts = new Set(), counts = {}, lean = openLeanActs({ renderer: { render() {} }, acts, count: (name, n = 1) => { counts[name] = (counts[name] ?? 0) + n; }, root: () => new THREE.Group() });
  return { lean, counts, turn(...names) { acts.clear(); for (const name of names) acts.add(name); lean.changed(); } };
}
function eye(z) {
  const camera = new THREE.PerspectiveCamera(44, 1.6, .5, 9500);
  camera.position.set(0, 5, z); camera.lookAt(0, 5, 0); camera.updateMatrixWorld();
  return camera;
}
const above = new THREE.OrthographicCamera(-100, 100, 100, -100, 1, 500);
above.position.set(0, 200, 0); above.lookAt(0, 0, 0); above.updateMatrixWorld();
/** 넓은 벽과 5cm 살 스무 개. */
function wall(name) {
  const group = new THREE.Group(), shapes = [new THREE.BoxGeometry(20, 10, 12).translate(0, 5, 0)];
  for (let i = 0; i < 20; i++) shapes.push(new THREE.BoxGeometry(.05, 4, .05).translate(i - 10, 5, 6.1));
  const mesh = new THREE.Mesh(mergeGeometries(shapes.map(shape => shape.toNonIndexed())), new THREE.MeshStandardMaterial());
  mesh.name = name;
  mesh.userData.house = 'a';
  group.add(mesh); drain(packGroupSteps(group));
  return group.children[0];
}
const starts = new Int32Array(256), counts = new Int32Array(256);
const sent = (mesh, camera, handheld) => { const { spans } = mesh.geometry.userData; chooseSpans(spans, mesh.matrixWorld, camera, 1080, starts, counts, undefined, 0, undefined, narrowest(camera, handheld)); return spans.total / 3; };

test('게임의 데스크톱은 아무것도 빼지 않고, 켜면 화면에서 1화소보다 좁은 면만 뺀다', () => {
  const { turn, counts: told } = opened(), mesh = wall('Parts model a'), whole = 21 * 12;
  assert.deepEqual([desk.pixels, sent(mesh, eye(40), false), sent(mesh, eye(600), false)], [0, whole, whole]);
  turn('deskSpan');
  assert.equal(sent(mesh, eye(40), false), whole, '5cm 살이 1화소보다 넓은 거리');
  assert.equal(sent(mesh, eye(600), false), 12);
  assert.equal(sent(mesh, above, false), whole, '그림자 지도는 그대로');
  assert.equal(told.deskSpan, 2);
  assert.equal(narrowest(eye(600), true), spanPixels, '터치 기기의 규칙은 그대로');
  assert.equal(told.deskSpan, 2);
  turn();
  assert.deepEqual([desk.pixels, sent(mesh, eye(600), false), told.deskSpan], [0, whole, 2]);
  desk.pixels = 0;
});
test('먼 기와지붕은 가까운 것과 성근 것 가운데 하나만 보낸다', () => {
  const { turn, lean } = opened(), near = wall('Tiled roofs'), far = wall(farRoofs), pair = z => [near, far].map(mesh => sent(mesh, eye(z), false) > 0);
  assert.deepEqual([pair(60), pair(900)], [[true, false], [true, false]]);
  turn('deskSpan');
  assert.deepEqual([pair(60), pair(900)], [[true, false], [false, true]]);
  lean.close();
  assert.deepEqual([pair(900), thin, switchOf('desk.span').acts], [[true, false], 1, ['deskSpan']]);
});
