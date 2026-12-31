// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 정밀공습의 기체: 화면 밖에서 빠지고, 멀면 그림판으로 서고, 준비 그림이 끝나면 숨는다.
import './battle/flight-profile.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import './battle-unit-stock.fixture.mjs';

const { openPrecisionDraw } = await import('./battle/precision-draw.js');

test('화면 밖의 기체는 빼고, 그림판이 준비된 뒤 작게 보이는 기체는 그림판으로 놓는다', t => {
  const draw = openPrecisionDraw({ clock: () => 1 }), { root, mounts, fire } = draw.craft(), put = [], cards = { put: (...args) => put.push(args) };
  t.after(draw.dispose);
  draw.craft();
  assert.ok(mounts.gun && mounts.leftPod && mounts.rightPod);
  assert.equal(draw.shots.length, 1);
  root.traverse(object => assert.equal(object.frustumCulled, true));
  const camera = new T.PerspectiveCamera(44, 1, .5, 9500);
  camera.updateMatrixWorld();
  draw.arrange(cards, camera);
  assert.equal(put.length, 0, '숨은 기체를 놓았다');
  root.visible = true; root.position.set(0, 0, 60);
  draw.arrange(cards, camera);
  assert.equal(root.unseen, true, '카메라 뒤의 기체를 그린다');
  root.position.set(0, 0, -60); fire(true);
  draw.arrange(cards, camera);
  assert.deepEqual([root.unseen, put.length], [false, 0]);
  draw.take([7]);
  draw.arrange(cards, camera);
  assert.equal(put.length, 1);
  assert.equal(put[0][0], 7);
  assert.equal(put[0][1].elements[14], -60);
});

test('준비 그림에서는 모든 기체를 세우고 끝나면 숨긴다', t => {
  const draw = openPrecisionDraw({ clock: () => 0 }), roots = [draw.craft(), draw.craft()].map(({ root }) => root);
  t.after(draw.dispose);
  draw.warm(true, new T.Vector3(1, 2, 3));
  assert.ok(roots.every(root => root.visible && root.position.y === 2));
  assert.ok(roots[1].getObjectByName('AS-03 body fade').visible, '단계를 바꾸는 재질도 엮어야 한다');
  draw.warm(false);
  assert.ok(roots.every(root => !root.visible));
  assert.equal(roots[1].getObjectByName('AS-03 body fade').visible, false);
});
