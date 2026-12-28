// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { tileSight } from './world-real/tile-sight.js';

const looking = (from, to) => { const camera = new THREE.PerspectiveCamera(50, 1, 1, 5000); camera.position.set(...from); camera.lookAt(...to); camera.updateMatrixWorld(); return camera; };
const north = { offset: [0, -600] }, south = { offset: [0, 600] };

test('눈을 두지 않으면 가까운 조각이 없고, 두었다가 치우면 다시 없다', () => {
  const sight = tileSight(200, false);
  assert.equal(sight.standing(), false);
  assert.equal(sight.closeEnough(north), false);
  sight.stand(new THREE.Vector3(0, 50, -300));
  assert.equal(sight.standing(), true);
  assert.equal(sight.away(north), 100);
  assert.equal(sight.closeEnough(north), true);
  assert.equal(sight.closeEnough(south), false);
  assert.equal(sight.pieceNear(north, [-10, -10, 10, 10]), true);
  sight.stand();
  assert.equal(sight.standing(), false);
  assert.equal(sight.closeEnough(north), false);
});

test('카메라가 멈춘 지 0.4초가 지나야 보이는 조각으로 답한다. 전투에서는 기다리지 않는다', () => {
  const sight = tileSight(200, false), now = performance.now;
  let at = 1000;
  performance.now = () => at;
  try {
    assert.equal(sight.inView(south), true, '카메라를 보기 전에는 모두 보인다');
    sight.watch(looking([0, 50, 0], [0, 50, -100]));
    assert.equal(sight.inView(north), false);
    assert.equal(sight.inView(north, undefined, true), true);
    sight.fight(true);
    assert.equal(sight.inView(north), true);
    sight.fight(false);
    at += 400;
    assert.equal(sight.inView(north), true);
    assert.equal(sight.inView(south), false);
  } finally { performance.now = now; }
});

test('모드를 떠나면 눈과 시야, 전투의 답이 남지 않고, 같은 카메라로 돌아와도 처음부터 잰다', () => {
  const sight = tileSight(200, true), now = performance.now, camera = looking([0, 50, -300], [0, 50, -900]);
  let at = 1000;
  performance.now = () => at;
  try {
    sight.look(camera);
    assert.deepEqual([sight.fighting(), sight.closeEnough(north), sight.inView(south)], [true, true, false]);
    sight.leave();
    assert.deepEqual([sight.fighting(), sight.standing(), sight.closeEnough(north), sight.inView(south)], [false, false, false, true], '앞 시야로 거르지 않는다');
    at += 1000;
    sight.look(camera);
    assert.deepEqual([sight.closeEnough(north), sight.inView(north), sight.inView(north, undefined, true), sight.inView(south, undefined, true)], [true, false, true, false], '화면 밖은 새 시야로 다시 거른다');
    at += 400;
    assert.equal(sight.inView(north), true);
  } finally { performance.now = now; }
});

test('전투 카메라로 보는 동안만 눈과 시야를 바꾸고, 일이 실패해도 되돌린다', () => {
  const sight = tileSight(200, false);
  sight.stand(new THREE.Vector3(0, 50, 300));
  sight.watch(looking([0, 50, 300], [0, 50, 900]));
  const ahead = sight.through(looking([0, 50, -300], [0, 50, -900]));
  const answers = () => [sight.fighting(), sight.closeEnough(north), sight.closeEnough(south), sight.inView(north, undefined, true), sight.inView(south, undefined, true)];
  const before = [false, false, true, false, true];
  assert.deepEqual(answers(), before);
  assert.deepEqual(ahead(answers), [true, true, false, true, false]);
  assert.deepEqual(answers(), before);
  assert.throws(() => ahead(() => { throw new Error('끊김'); }), /끊김/);
  assert.deepEqual(answers(), before);
});
