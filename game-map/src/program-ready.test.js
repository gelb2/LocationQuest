import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { lastProgram, programsReady, standIns, withOwnShadow } from './world-real/program-ready.js';
import { stopShapes } from './world-real/bus-stops.js';

test('같은 재질로 먼저 엮은 셰이더까지 모두 끝나야 그린다', async () => {
  const program = (id, after) => { let asked = 0; return { id, isReady: () => ++asked > after }; };
  const renderer = { info: { programs: [program(3, Infinity), program(7, 0)] } };
  const made = lastProgram(renderer);
  assert.equal(made, 7);
  const first = program(8, 2), last = program(9, 0);
  renderer.info.programs.push(first, last);
  let done = false;
  const waiting = programsReady(renderer, made).then(() => { done = true; });
  await Promise.resolve();
  assert.equal(done, false, '마지막 셰이더만 끝난 때 기다린다');
  await waiting;
});

test('지도를 닫으면 셰이더를 더 기다리지 않는다', async () => {
  await programsReady({ info: { programs: [{ id: 1, isReady: () => false }] } }, 0, () => true);
});

test('모형을 만들기 전의 정류장은 실제 모형과 같은 배열로 셰이더를 준비한다', () => {
  const shapes = standIns(stopShapes);
  for (const [name, make] of stopShapes) {
    const mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ name }), 1);
    let built = 0;
    mesh.userData.make = () => { built++; return make(); };
    const shape = shapes.of(mesh), model = make();
    assert.deepEqual(Object.keys(shape.attributes).sort(), [...Object.keys(model.attributes), 'lodDither'].sort(), name);
    for (const key in model.attributes) {
      assert.equal(shape.attributes[key].itemSize, model.attributes[key].itemSize, name + ' ' + key);
      assert.equal(shape.attributes[key].normalized, model.attributes[key].normalized, name + ' ' + key);
      assert.equal(shape.attributes[key].count, 3);
    }
    assert.equal(built, 0, '준비하면서 모형을 만들지 않는다');
    mesh.geometry = model;
    assert.equal(shapes.of(mesh), undefined, '모형이 있으면 그 모형을 쓴다');
  }
  shapes.dispose();
});

test('로딩에서 그림자를 그릴 때마다 물체에 맞는 셰이더를 고르고, 끝나면 원래대로 둔다', () => {
  const mesh = new THREE.Mesh(), depth = new THREE.MeshDepthMaterial(), seen = [], own = (...given) => { seen.push(given[5]); };
  mesh.onBeforeShadow = own;
  const cast = () => mesh.onBeforeShadow(null, mesh, null, null, mesh.geometry, depth, null);
  withOwnShadow(mesh, cast);
  assert.equal(depth.version, 1);
  cast();
  assert.equal(depth.version, 1, '전투에서는 다시 고르지 않는다');
  assert.deepEqual(seen, [depth, depth]);
  assert.throws(() => withOwnShadow(mesh, () => { throw new Error('그리기 실패'); }));
  assert.equal(mesh.onBeforeShadow, own);
});
