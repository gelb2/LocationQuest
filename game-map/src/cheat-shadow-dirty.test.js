import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { composing, unitShadows } from './battle/shadow.js';
import { openLeanActs } from './cheat/gate/lean-acts.js';
import { switchOf } from './cheat/parts/kinds.js';
import { castLayer, castManyLayer, unitLayer } from './shared/unit-layers.js';

/** 진짜 그림자 코드(battle/shadow.js)를 돌린다. 그림자 지도를 아직 만들지 않은 해라서, 얹으려 할 때마다 `map` 을 한 번 읽고 끝난다. 그 수를 센다. */
function stage() {
  const units = new THREE.Group(), acts = new Set(), counts = {}, uniforms = new Map(), sun = new THREE.DirectionalLight();
  let laid = 0;
  const camera = new THREE.OrthographicCamera(-50, 50, 50, -50, 1, 400);
  camera.position.set(0, 200, 0); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  Object.defineProperty(sun, 'shadow', { value: { camera, get map() { laid++; return null; } } });
  const renderer = { shadowMap: { needsUpdate: false, render() { this.needsUpdate = false; } }, properties: { get: material => ({ uniforms: uniforms.get(material) }) } };
  const shadows = unitShadows(renderer, sun, units);
  const lean = openLeanActs({ renderer, acts, count: (name, n = 1) => { counts[name] = (counts[name] ?? 0) + n; }, root: () => units });
  const turn = (...names) => { acts.clear(); for (const name of names) acts.add(name); lean.changed(); };
  /** 전투 한 걸음과 그림 한 장. 그림자를 얹었으면 1이다. */
  const frame = (moved = true) => { const before = laid; units.updateMatrixWorld(); if (moved) shadows.moved(); renderer.shadowMap.render([sun], units, { userData: {} }); return laid - before; };
  const add = (object, layer = castLayer) => { object.layers.set(unitLayer); object.layers.enable(layer); units.add(object); return object; };
  return { units, sun, renderer, shadows, lean, turn, frame, add, counts, uniforms, camera };
}
const box = () => new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial());
const frames = (n, frame) => Array.from({ length: n }, () => frame()).reduce((sum, one) => sum + one, 0);

test('게임은 움직임이 없어도 걸음마다 얹고, 걸음이 없으면 얹지 않는다. 자리는 비어 있다', () => {
  const { frame, add, renderer } = stage();
  add(box());
  assert.equal(composing.spare, undefined);
  assert.equal(frames(5, frame), 5);
  assert.equal(frame(false), 0);
  renderer.shadowMap.needsUpdate = true;
  assert.equal(frame(false), 1);
});
test('켜면 처음 한 번만 얹고, 3cm 넘게 움직인 장에만 다시 얹는다', () => {
  const { frame, add, turn, counts } = stage(), tank = add(box());
  turn('shadowDirty');
  assert.deepEqual([frames(5, frame), counts.shadowDirty], [1, 4]);
  tank.position.x = .02; assert.equal(frame(), 0, '떨림');
  tank.position.x = .04; assert.equal(frame(), 1, '조금씩 밀려나도 얹은 자리에서 잰다');
  assert.equal(frame(), 0);
  tank.rotation.y = .01; assert.equal(frame(), 1);
  tank.visible = false; assert.equal(frame(), 1);
  tank.visible = true; assert.equal(frame(), 1);
  tank.geometry.attributes.position.needsUpdate = true; assert.equal(frame(), 1);
  tank.geometry.setDrawRange(0, 6); assert.equal(frame(), 1);
  assert.equal(frame(), 0);
});
test('그림자 지도 밖에서 움직이는 것은 세지 않고, 들어오면 얹는다', () => {
  const { frame, add, turn } = stage(), foe = add(box());
  foe.position.x = 80; turn('shadowDirty'); frame();
  foe.position.x = 70; assert.equal(frame(), 0);
  foe.position.x = 51; assert.equal(frame(), 1, '모서리가 걸친다');
  foe.position.x = 90; assert.equal(frame(), 1, '빠져나간 그림자를 지운다');
  assert.equal(frame(), 0);
});
test('묶음은 인스턴스마다 자리를 견주고, 같은 값을 다시 올린 것은 움직임이 아니다', () => {
  const { frame, add, turn } = stage(), many = add(new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 4), castManyLayer), at = new THREE.Matrix4();
  for (let i = 0; i < 4; i++) many.setMatrixAt(i, at.makeTranslation(i * 30, 0, 0));
  turn('shadowDirty'); frame();
  many.instanceMatrix.needsUpdate = true; assert.equal(frame(), 0);
  many.setMatrixAt(3, at.makeTranslation(99, 0, 0)); assert.equal(frame(), 0, '지도 밖');
  many.setMatrixAt(1, at.makeTranslation(31, 0, 0)); assert.equal(frame(), 1);
  many.count = 1; assert.equal(frame(), 1);
  assert.equal(frame(), 0);
});
test('서 있는 그림자를 새로 그렸거나 새로 멈춘 것이 있으면 언제나 얹는다', () => {
  const { frame, add, turn, renderer, shadows, camera, sun, counts } = stage(), wreck = add(box());
  turn('shadowDirty'); frame(); frame();
  renderer.shadowMap.needsUpdate = true; assert.equal(frame(), 1);
  sun.userData.recast = true; assert.equal(frame(), 1);
  assert.equal(frame(), 0);
  shadows.rest(wreck); assert.equal(frame(), 1);
  camera.position.x = 1; camera.updateMatrixWorld(); assert.equal(frame(), 1, '해의 카메라가 옮겨 갔다');
  assert.equal(counts.shadowDirty, 2);
});
test('제 셰이더로 자세를 읽는 것은 표를 견주고, 표를 볼 수 없으면 언제나 얹는다', () => {
  const { frame, add, turn, uniforms } = stage(), escort = add(box()), poses = new THREE.DataTexture(new Float32Array(16), 4, 1, THREE.RGBAFormat, THREE.FloatType);
  escort.material.allowOverride = false;
  turn('shadowDirty');
  assert.equal(frames(3, frame), 3);
  uniforms.set(escort.material, { poses: { value: poses }, opacity: { value: 1 } });
  frame();
  poses.needsUpdate = true; assert.equal(frame(), 0);
  poses.image.data[5] = .5; assert.equal(frame(), 1);
});
test('끄면 자리를 비우고 걸음마다 다시 얹는다', () => {
  const { frame, add, turn, lean, counts } = stage();
  add(box()); turn('shadowDirty'); frames(3, frame); turn();
  assert.equal(composing.spare, undefined);
  assert.deepEqual([frames(3, frame), counts.shadowDirty], [3, 2]);
  turn('shadowDirty'); frame(); lean.close();
  assert.equal(composing.spare, undefined);
  assert.deepEqual(switchOf('shadow.dirty').acts, ['shadowDirty']);
});
