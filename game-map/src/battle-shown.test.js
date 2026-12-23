import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { updateShown } from './battle/shown.js';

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
