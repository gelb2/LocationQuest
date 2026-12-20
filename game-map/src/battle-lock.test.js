import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera } from 'three';
import { targetLock } from './battle/target-lock.js';
import { lockMark, lockStatus } from './battle/lock-mark.js';
import { gunDirector, gunPriority } from './battle/gun-director.js';
import { projectSubject } from './battle/subject.js';

const tank = { x: 0, y: 0, z: 0 };
const enemy = (id, x, z, kind = 'heavy') => ({
  id, kind, alive: true, aimY: 0, root: { visible: true, position: { x, y: 0, z } },
});
const allowed = (mode, unit) => mode === 'both' || (mode === 'air') === (unit.kind === 'air');
const choose = (lock, list, current, driven = false, mode = 'both', yaw = 0) =>
  lock.select(list, tank, yaw, driven, allowed, mode, current);

test('차체 앞 좌우 100도에서 가까운 표적을 잡고 직접 조종할 때는 뒤도 본다', () => {
  const ahead = enemy(3, 0, 40), behind = enemy(1, 0, -7);
  const nearSide = enemy(2, 20, -3), farSide = enemy(4, 10, -3);
  const list = [ahead, behind, farSide, nearSide];
  assert.equal(choose(targetLock(), list), nearSide);
  assert.equal(choose(targetLock(), list, null, true), behind);
  assert.equal(choose(targetLock(), list, null, false, 'both', Math.PI), behind);
});

test('가림과 더 가까운 적에 관계없이 표적을 유지하고 유효 조건을 잃으면 다시 고른다', () => {
  const lock = targetLock(), ground = enemy(1, 0, 200), air = enemy(2, 0, 20, 'air');
  ground.screenVisible = false; ground.occluded = true;
  assert.equal(choose(lock, [ground, air], ground), ground);
  assert.equal(choose(lock, [ground, air], ground, false, 'air'), air);
  assert.equal(choose(lock, [air], ground), air);
  ground.root.visible = false;
  assert.equal(choose(lock, [ground, air], ground), air);
  ground.root.visible = true; ground.root.position.z = -200;
  assert.equal(choose(lock, [ground, air], ground), air);
  air.alive = false;
  assert.equal(choose(lock, [ground, air], air), null);
});

test('거리가 같으면 ID 순서로 넘기고 마지막에서 처음으로 돌아온다', () => {
  const lock = targetLock(), a = enemy(1, 0, 20), b = enemy(2, 0, 20), c = enemy(3, 0, 40);
  const list = [c, b, a];
  assert.equal(choose(lock, list), a);
  lock.next(); assert.equal(choose(lock, list, a), b);
  lock.next(); assert.equal(choose(lock, list, b), c);
  lock.next(); assert.equal(choose(lock, list, c), a);
});

test('다른 후보가 없으면 놓고 새 후보가 들어오거나 버튼을 다시 눌렀을 때 고른다', () => {
  const lock = targetLock(), a = enemy(1, 0, 20), b = enemy(2, 0, 40);
  lock.next(); assert.equal(choose(lock, [a], a), null);
  assert.equal(choose(lock, [a]), null);
  lock.next(); assert.equal(choose(lock, [a]), a);
  lock.next(); assert.equal(choose(lock, [a], a), null);
  assert.equal(choose(lock, [a, b]), b);
  b.alive = false;
  assert.equal(choose(lock, [a, b], b), a);
});

test('표식의 상태와 간격, 선의 끝, 흰 글자 구간을 계산한다', () => {
  assert.equal(lockStatus(false, true), 'OUT OF RANGE');
  assert.equal(lockStatus(true, false), 'TRACK');
  assert.equal(lockStatus(true, true), 'LOCKED');
  const subject = { left: 130, right: 166, top: 170, bottom: 192, inside: true };
  const mark = {};
  assert.equal(lockMark(mark, subject, 500, 330, 0, 'LOCKED'), mark);
  assert.deepEqual([mark.left, mark.right, mark.anchorX, mark.elbowX, mark.endX, mark.flash],
    [114, 182, 182, 182, 182, false]);
  lockMark(mark, subject, 500, 330, .075, 'LOCKED');
  assert.equal(mark.left, 120);
  lockMark(mark, subject, 500, 330, .15, 'LOCKED');
  assert.deepEqual([mark.left, mark.right, mark.x, mark.elbowX, mark.endX, mark.flash],
    [126, 170, 182, 182, 216, true]);
  lockMark(mark, subject, 218, 330, .24, 'LOCKED', '[KR] HT-03');
  assert.deepEqual([mark.anchorX, mark.elbowX, mark.x, mark.flash], [126, 114, 80, false]);
  lockMark(mark, { x: -30, y: 70, inside: false }, 218, 330, 1, 'TRACK');
  assert.deepEqual([mark.arrow, mark.x, mark.y, Math.abs(mark.angle)], [true, 12, 70, Math.PI]);
});

test('중계 순위는 무장과 표적 종류를 따르고 크게 보이는 적은 주포도 뺀다', () => {
  const ground = enemy(1, 0, 0), air = enemy(2, 0, 0, 'air');
  assert.equal(gunPriority('main', ground, true, .12), 0);
  assert.equal(gunPriority('main', ground, true, .119), 1);
  assert.equal(gunPriority('pod', air, false, 0), 1);
  assert.equal(gunPriority('kashtan', air, false, 0), 2);
  assert.equal(gunPriority('cram', ground, false, 0), 0);
  assert.equal(gunPriority('hmg', ground, true, .01), 0);
  assert.equal(gunPriority('agl', ground, false, 0), 3);
  assert.equal(gunPriority('agl', air, false, 0), 0);
  assert.equal(gunPriority('flamer', ground, false, 0), 0);
});

test('적 모형의 투영 높이를 화면에서 재고 카메라 뒤의 적을 구분한다', () => {
  const camera = new PerspectiveCamera(90, 1, .5, 100);
  camera.updateMatrixWorld();
  const geometry = new BoxGeometry(2, 2, 2), material = new MeshBasicMaterial();
  const unit = { root: new Mesh(geometry, material), kind: 'test-box' };
  const project = projectSubject();
  unit.root.position.z = -10;
  const view = project(unit, camera, 600, 600);
  assert.equal(view.inside, true);
  assert.ok(Math.abs(view.share - 1 / 9) < 1e-8);
  unit.root.position.z = 10;
  project(unit, camera, 600, 600);
  assert.equal(view.inside, false);
  assert.ok(view.x > 600);
  geometry.dispose(); material.dispose();
});

test('중계는 2초 동안 같은 순위를 버리고 높은 순위부터 받는다', () => {
  const gun = gunDirector(), a = enemy(1, 0, 0), b = enemy(2, 0, 0), air = enemy(3, 0, 0, 'air');
  gun.begin(0); gun.offer('hmg', a, false, 0);
  assert.equal(gun.finish().phase, 'noise');
  gun.begin(.15); gun.offer('agl', b, false, 0);
  assert.equal(gun.finish().target, a);
  assert.equal(gun.view.phase, 'live');
  gun.begin(.2); gun.offer('cram', air, false, 0);
  assert.equal(gun.finish().target, air);
  assert.equal(gun.view.rank, 2);
  gun.begin(1); gun.offer('main', b, false, 0); gun.offer('cram', air, false, 0);
  assert.equal(gun.finish().target, b);
  gun.begin(2.9); gun.offer('pod', a, false, 0);
  assert.equal(gun.finish().target, b);
  gun.begin(3);
  assert.equal(gun.finish().phase, 'lost');
  gun.begin(3.31);
  assert.equal(gun.finish().phase, 'hidden');
});

test('2초가 지나면 이어지던 추적을 새 요청처럼 다시 넣지 않는다', () => {
  const gun = gunDirector(), main = enemy(1, 0, 0), side = enemy(2, 0, 0);
  gun.begin(0); gun.offer('main', main, false, 0); gun.finish();
  gun.begin(1); gun.offer('main', main, false, 0, false); gun.offer('agl', side, false, 0);
  assert.equal(gun.finish().target, main);
  gun.begin(2); gun.offer('main', main, false, 0, false);
  assert.equal(gun.finish().target, main);
  gun.begin(2.1); gun.offer('main', main, false, 0, false); gun.offer('agl', side, false, 0);
  assert.equal(gun.finish().target, side);
  gun.begin(2.2); gun.offer('main', main, false, 0, false);
  assert.equal(gun.finish().target, side);
});

test('격파 후 폭발 0.8초와 OFFLINE 2초를 이어서 내보낸다', () => {
  const gun = gunDirector(), a = enemy(1, 0, 0), b = enemy(2, 0, 0);
  gun.begin(0); gun.offer('agl', a, false, 0); gun.finish();
  a.alive = false;
  gun.begin(.1); gun.offer('pod', b, false, 0);
  assert.equal(gun.finish().phase, 'blast');
  gun.begin(.89); gun.offer('pod', b, false, 0);
  assert.equal(gun.finish().target, a);
  assert.equal(gun.view.phase, 'blast');
  gun.begin(.91); gun.offer('pod', b, false, 0);
  assert.equal(gun.finish().phase, 'offline');
  gun.begin(2.89); gun.offer('pod', b, false, 0);
  assert.equal(gun.finish().target, a);
  gun.begin(2.91); gun.offer('pod', b, false, 0);
  assert.equal(gun.finish().target, b);
  assert.equal(gun.view.phase, 'noise');
});
