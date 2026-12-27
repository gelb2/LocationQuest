import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { flatWhileDrawing, updateShown } from './battle/shown.js';
import { mapPicture } from './world-real/map/picture.js';

function pool() {
  const group = new THREE.Group(), unit = new THREE.Group(), still = new THREE.Mesh();
  group.updateMatrixWorld = updateShown;
  still.matrixAutoUpdate = false; still.matrix.makeTranslation(0, 1, 0);
  unit.add(still); group.add(unit);
  return { group, unit, still };
}

test('숨긴 물체는 훑지 않고 다시 보일 때 아래까지 맞춘다', () => {
  const { group, unit, still } = pool();
  group.updateMatrixWorld();
  assert.equal(still.matrixWorld.elements[13], 1);
  unit.visible = false; group.position.x = 5;
  let walked = 0; const own = still.updateMatrixWorld; still.updateMatrixWorld = function (force) { walked++; own.call(this, force); };
  group.updateMatrixWorld(); group.updateMatrixWorld();
  assert.equal(walked, 0);
  unit.visible = true; unit.position.x = 2; group.updateMatrixWorld();
  assert.equal(walked, 1);
  assert.deepEqual([...still.matrixWorld.elements].slice(12, 14), [7, 1]);
});

test('보이는 물체의 행렬은 three.js 와 같다', () => {
  const a = pool(), b = pool(); delete b.group.updateMatrixWorld;
  for (const { group, unit } of [a, b]) { group.rotation.y = .4; unit.position.set(1, 2, 3); unit.scale.setScalar(2); group.updateMatrixWorld(); }
  assert.deepEqual(a.still.matrixWorld.elements, b.still.matrixWorld.elements);
});

test('그리는 동안만 보이는 물체의 납작한 목록이 된다', () => {
  const root = new THREE.Group(), drawn = flatWhileDrawing(root);
  const near = new THREE.Group(), far = new THREE.Group(), body = new THREE.Mesh(), wheel = new THREE.Mesh(), hidden = new THREE.Mesh(), light = new THREE.PointLight();
  body.add(wheel); near.add(body, hidden, light); far.add(new THREE.Mesh()); far.visible = false; hidden.visible = false;
  root.add(near, far);
  near.position.x = 3;
  drawn.begin();
  assert.deepEqual([...root.children], [body, light]);
  assert.equal(wheel.matrixWorld.elements[12], 3);
  drawn.end();
  assert.deepEqual([...root.children], [near, far]);
  near.visible = false; far.visible = true;
  drawn.begin(); assert.deepEqual([...root.children], [far.children[0]]); drawn.end();
  root.visible = false;
  drawn.begin(); assert.equal(root.children.length, 0); drawn.end();
  root.add(new THREE.Mesh()); assert.equal(root.children.length, 3);
});

test('납작한 목록으로 고른 그릴 물체가 나무 전체를 훑은 것과 같다', () => {
  const root = new THREE.Group(), drawn = flatWhileDrawing(root);
  for (let i = 0; i < 40; i++) {
    const unit = new THREE.Group(), pivot = new THREE.Group();
    unit.visible = i % 3 > 0; pivot.visible = i % 5 > 0;
    const a = new THREE.Mesh(), b = new THREE.Mesh(); a.add(new THREE.Mesh()); b.visible = i % 2 > 0;
    a.layers.set(i % 4); pivot.add(a, b); unit.add(pivot, new THREE.Mesh()); root.add(unit);
  }
  const seen = () => { const list = []; root.traverseVisible(object => { if (object.isMesh) list.push(object.id); }); return list; };
  const all = seen(); drawn.begin(); const flat = seen(); drawn.end();
  assert.deepEqual(flat, all);
});

test('물의 거울과 본 그림은 한 번 맞춘 행렬과 같은 목록으로 그린다', () => {
  const scene = new THREE.Scene(), root = new THREE.Group(), drawn = flatWhileDrawing(root), body = new THREE.Mesh(), unit = new THREE.Group(), quiet = new Proxy({}, { get: () => () => {} });
  let walked = 0;
  const seen = [], render = name => () => { scene.updateMatrixWorld(); seen.push([name, ...root.children]); };
  root.updateMatrixWorld = force => { if (drawn.drawing) return; walked++; updateShown.call(root, force); };
  unit.add(body); unit.position.x = 3; root.add(unit, new THREE.Group()); scene.add(root);
  const world = { scene, film: { render: render('그림'), picture: {} }, update: () => false, beforePicture: render('거울') }, session = { camera: {}, target: {}, drawn, picture() {} };
  const picture = mapPicture({ renderer: {}, world, stage: {}, cameras: {}, flight: {}, gate: { drawn() {} }, mode: () => ({ now: session }), boards: quiet, sample: quiet, places: {}, reduced: false, still: false });
  picture.draw(16, { route: quiet, beacon: quiet }, false);
  assert.deepEqual([walked, body.matrixWorld.elements[12], drawn.drawing], [1, 3, false]);
  assert.deepEqual(seen, [['거울', body], ['그림', body]]);
  world.beforePicture = () => { throw new Error('거울'); };
  assert.throws(() => picture.draw(32, { route: quiet, beacon: quiet }, false), /거울/);
  assert.equal(drawn.drawing, false);
});
