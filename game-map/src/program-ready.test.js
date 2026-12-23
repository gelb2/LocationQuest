import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { lastProgram, programsReady, standIns } from './world-real/program-ready.js';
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
