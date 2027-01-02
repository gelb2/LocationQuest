// 정본: [표적과 건카메라](../../design/BATTLE-CANON.md#표적과-건카메라)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera } from 'three';
import { targetLock } from './battle/target-lock.js';
import { lockMark, lockScale, lockStatus, switchKeyScale } from './battle/lock-mark.js';
import { gunDirector, gunPriority, gunTags } from './battle/gun-director.js';
import { SECONDARY_IDS } from '../../game-mode/src/weapons/catalog.js';
import { projectSubject } from './battle/subject.js';
import { ink } from './battle/ink.js';
import { openLockOverlay } from './battle/lock-overlay.js';
import { stencilWidth } from './battle/stencil.js';

const tank = { x: 0, y: 0, z: 0 };
const enemy = (id, x, z, kind = 'heavy') => ({
  id, kind, alive: true, aimY: 0, root: { visible: true, position: { x, y: 0, z } },
});
const allowed = (mode, unit) => mode === 'both' || (mode === 'air') === (unit.kind === 'air');
const choose = (lock, list, current, driven = false, mode = 'both', yaw = 0) =>
  lock.select(list, tank, yaw, driven, allowed, mode, current);
const inBattle = (lock, list, current, time, pitchBlocked = false) =>
  lock.select(list, tank, 0, true, allowed, 'both', current, { origin: tank, min: 14, max: 148, time, pitchBlocked });

test('차체 앞 좌우 100도에서 가까운 표적을 잡고 직접 조종할 때는 뒤도 본다', () => {
  const ahead = enemy(3, 0, 40), behind = enemy(1, 0, -7);
  const nearSide = enemy(2, 20, -3), farSide = enemy(4, 10, -3);
  const list = [ahead, behind, farSide, nearSide];
  assert.equal(choose(targetLock(), list), nearSide);
  assert.equal(choose(targetLock(), list, null, true), behind);
  assert.equal(choose(targetLock(), list, null, false, 'both', Math.PI), behind);
});

test('앞에 쏠 적이 없을 때 거리에 상관없이 뒤쪽 적을 쏘고 앞에 적이 서면 돌아온다', () => {
  const lock = targetLock(), close = enemy(1, 0, -50), far = enemy(2, 0, -70), ahead = enemy(3, 0, 120);
  assert.equal(choose(lock, [far]), far);
  lock.reset();
  assert.equal(choose(lock, [far, close]), close);
  assert.equal(choose(lock, [far, close], close), close);
  assert.equal(choose(lock, [far, close, ahead], close), ahead);
  assert.equal(choose(lock, [far, close, ahead], ahead), ahead);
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
  assert.equal(choose(lock, [ground, air], air), air, '앞의 적을 두고 뒤로 넘어가지 않는다');
  air.alive = false;
  assert.equal(choose(lock, [ground, air], air), ground);
  ground.alive = false;
  assert.equal(choose(lock, [ground, air], ground), null);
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

test('바꿀 적은 사격 방침과 조종 범위를 따르고 실제 전환만 기록한다', () => {
  let switched = 0;
  const lock = targetLock(() => switched++);
  const a = enemy(1, 0, 20), rear = enemy(2, 0, -20), air = enemy(3, 0, 30, 'air');
  const list = [a, rear, air];
  assert.equal(choose(lock, list, a, false, 'ground'), a);
  assert.equal(lock.canSwitch, false);
  lock.next();
  assert.equal(choose(lock, list, a, false, 'ground'), null);
  assert.equal(switched, 0);
  lock.next();
  assert.equal(choose(lock, list, null, false, 'ground'), a);
  assert.equal(switched, 0);
  assert.equal(choose(lock, list, a, true, 'ground'), a);
  assert.equal(lock.canSwitch, true);
  lock.next();
  assert.equal(choose(lock, list, a, true, 'ground'), rear);
  assert.equal(switched, 1);
  a.root.visible = false;
  assert.equal(choose(lock, list, rear, true, 'ground'), rear);
  assert.equal(lock.canSwitch, false);
  assert.equal(choose(lock, list, rear), air);
  assert.equal(switched, 1);
});

test('주포 사거리와 양끝을 적용하고 R은 사거리 안에서만 돈다', () => {
  const lock = targetLock(), close = enemy(1, 0, 13), own = enemy(2, 0, 14), edge = enemy(3, 0, 148), far = enemy(4, 0, 149);
  assert.equal(inBattle(lock, [close, far], null, 0), null);
  const group = [close, own, edge, far];
  assert.equal(inBattle(lock, group, null, 0), own);
  lock.next();
  assert.equal(inBattle(lock, group, own, .1), edge);
  lock.next();
  assert.equal(inBattle(lock, group, edge, .2), own);
});

test('해제 거리 밖에 1.5초가 이어져야 놓고 다시 사거리에 들어오면 잡는다', () => {
  const lock = targetLock(), target = enemy(1, 0, 148);
  assert.equal(inBattle(lock, [target], null, 0), target);
  target.root.position.z = 165;
  assert.equal(inBattle(lock, [target], target, 3), target);
  assert.equal(lock.outOfRange, false);
  target.root.position.z = 172;
  assert.equal(inBattle(lock, [target], target, 4), target);
  assert.equal(lock.outOfRange, true);
  target.root.position.z = 169;
  assert.equal(inBattle(lock, [target], target, 5), target);
  target.root.position.z = 172;
  assert.equal(inBattle(lock, [target], target, 6), target);
  assert.equal(inBattle(lock, [target], target, 7.49), target);
  assert.equal(inBattle(lock, [target], target, 7.5), null);
  assert.equal(lock.outOfRange, false);
  assert.equal(lock.suppressed(target), true);
  target.root.position.z = 148;
  assert.equal(inBattle(lock, [target], null, 8), target);
  assert.equal(lock.suppressed(target), false);
});

test('바깥 표적은 사거리 안의 적으로 바로 갈아탄다', () => {
  const lock = targetLock(), target = enemy(1, 0, 145), other = enemy(2, 0, 150);
  assert.equal(inBattle(lock, [target, other], null, 0), target);
  target.root.position.z = 155;
  other.root.position.z = 140;
  assert.equal(inBattle(lock, [target, other], target, .1), other);
  assert.equal(lock.canSwitch, false);
  assert.equal(lock.suppressed(target), true);
});

test('포 각도 한계가 4초 이어지면 다른 적을 잡고 놓은 적을 3초 뺀다', () => {
  const lock = targetLock(), above = enemy(1, 0, 20, 'air'), other = enemy(2, 0, 30);
  assert.equal(inBattle(lock, [above, other], above, 0, true), above);
  assert.equal(inBattle(lock, [above, other], above, 3, false), above);
  assert.equal(inBattle(lock, [above, other], above, 4, true), above);
  assert.equal(inBattle(lock, [above, other], above, 7.99, true), above);
  assert.equal(inBattle(lock, [above, other], above, 8, true), other);
  assert.equal(lock.suppressed(above), true);
  assert.equal(inBattle(lock, [above], other, 10.99), null);
  assert.equal(inBattle(lock, [above], null, 11), above);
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

test('표식은 화면의 짧은 변을 따라 커지고 배율에 상한과 하한이 있다', () => {
  assert.equal(lockScale(1440, 900), 2);
  assert.equal(lockScale(844, 390), 1.25);
  assert.equal(lockScale(390, 844), 1.25);
  assert.equal(lockScale(1920, 1080), 2.2);
});

test('작은 R까지 창 왼쪽에 놓고 화살표에는 붙이지 않는다', () => {
  const mark = {}, label = 'LOCKED';
  const subject = { left: 100, right: 115, top: 104, bottom: 123, inside: true };
  const feeds = [{ left: 169, right: 238, top: 10, bottom: 102 }];
  lockMark(mark, subject, 250, 320, 1, label, '', feeds);
  assert.equal(mark.switchX, null);
  assert.equal(mark.x, 131);
  lockMark(mark, subject, 250, 320, 1, label, '', feeds, true);
  assert.equal(mark.switchX, mark.x + stencilWidth(label) + 6);
  assert.equal(mark.labelRight, mark.switchX + stencilWidth('R') * switchKeyScale);
  assert.ok(mark.labelRight < feeds[0].left);
  lockMark(mark, { x: 310, y: 50, inside: false }, 250, 320, 1, label, '', feeds, true);
  assert.equal(mark.switchX, null);
});

test('긴 표적 이름까지 창의 왼쪽으로 옮기고 자리가 좁으면 두 창 아래에 둔다', () => {
  const mark = {}, label = 'LOCKED', name = '[RUS] T-90M';
  const subject = { left: 100, right: 115, top: 104, bottom: 123, inside: true };
  const feeds = [{ left: 172, right: 238, top: 10, bottom: 102 }, { left: 172, right: 238, top: 114, bottom: 206 }];
  lockMark(mark, subject, 250, 320, 1, label, name, feeds);
  assert.ok(mark.nameX + stencilWidth(name) < feeds[0].left);
  assert.equal(mark.y, 85);
  for (const box of feeds) box.left = 56;
  lockMark(mark, subject, 250, 320, 1, label, name, feeds);
  assert.ok(mark.y - 8 > feeds[1].bottom);
});

test('화면 밖 화살표는 두 창의 가장자리를 지나 표적을 가리킨다', () => {
  const mark = {}, subject = { x: 310, y: 50, inside: false };
  const feeds = [{ left: 172, right: 238, top: 10, bottom: 102 }, { left: 172, right: 238, top: 114, bottom: 206 }];
  lockMark(mark, subject, 250, 320, 1, 'LOCKED', '', feeds);
  assert.deepEqual([mark.x, mark.y, mark.angle], [159, 50, 0]);
  subject.y = 190;
  lockMark(mark, subject, 250, 320, 1, 'LOCKED', '', feeds);
  assert.deepEqual([mark.x, mark.y, mark.angle], [159, 190, 0]);
  for (const box of feeds) box.left = 20;
  lockMark(mark, subject, 250, 320, 1, 'LOCKED', '', feeds);
  assert.deepEqual([mark.x, mark.y], [238, 219]);
  assert.ok(mark.angle < 0);
});

test('화면 높이의 12%부터 4순위로 내리고 화염방사기는 뺀다', () => {
  const ground = enemy(1, 0, 0), air = enemy(2, 0, 0, 'air');
  assert.equal(gunPriority('main', ground, true, .12), 4);
  assert.equal(gunPriority('pod', air, true, .16), 4);
  assert.equal(gunPriority('cram', air, true, .15), 4);
  assert.equal(gunPriority('hmg', ground, true, .15), 4);
  assert.equal(gunPriority('main', ground, false, 0, false), 4);
  assert.equal(gunPriority('main', ground, true, .119), 1);
  assert.equal(gunPriority('pod', air, false, 0), 1);
  assert.equal(gunPriority('kashtan', air, false, 0), 2);
  assert.equal(gunPriority('cram', ground, false, 0), 4);
  assert.equal(gunPriority('hmg', ground, true, .01), 4);
  assert.equal(gunPriority('agl', ground, false, 0), 3);
  assert.equal(gunPriority('agl', air, false, 0), 4);
  assert.equal(gunPriority('flamer', ground, false, 0), 0);
  assert.equal(gunPriority('flamer', ground, true, .3), 0);
});

test('화염방사기를 뺀 모든 부포가 건카메라 화면(128칸)에 들어가는 이름을 가진다', () => {
  for (const id of SECONDARY_IDS.filter(each => each !== 'flamer')) {
    assert.ok(gunTags[id], id);
    assert.ok(4 + stencilWidth(gunTags[id]) <= 128, id);
  }
  const ground = enemy(1, 0, 0), air = enemy(2, 0, 0, 'air');
  for (const id of ['losat', 'mlrs', 'autocannon30', 'mortar120']) {
    assert.equal(gunPriority(id, ground, false, 0), 3, id);
    assert.equal(gunPriority(id, air, false, 0), 4, id);
    assert.equal(gunPriority(id, ground, false, 0, false), 4, id);
  }
  assert.equal(gunPriority('flak20', air, false, 0), 2);
  assert.equal(gunPriority('flak20', ground, false, 0), 4);
});

test('같은 부포 두 문이 비추는 적을 겨누면 더 급한 순위를 남긴다', () => {
  for (const ranks of [[3, 4], [4, 3]]) {
    const gun = gunDirector(), target = enemy(1, 0, 0);
    gun.begin(0); gun.offer('mlrs', target, 3); gun.finish();
    gun.begin(.1);
    for (const rank of ranks) gun.offer('mlrs', target, rank, false);
    assert.equal(gun.finish().rank, 3);
  }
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
  gun.begin(0); gun.offer('hmg', a, 3);
  assert.equal(gun.finish().phase, 'live');
  gun.begin(.15); gun.offer('hmg', a, 3); gun.offer('agl', b, 3);
  assert.equal(gun.finish().target, a);
  assert.equal(gun.view.phase, 'live');
  gun.begin(.2); gun.offer('cram', air, 2);
  assert.equal(gun.finish().target, air);
  assert.equal(gun.view.rank, 2);
  gun.begin(1); gun.offer('main', b, 1); gun.offer('cram', air, 2);
  assert.equal(gun.finish().target, b);
  gun.begin(2.9); gun.offer('main', b, 1); gun.offer('pod', a, 1);
  assert.equal(gun.finish().target, b);
  gun.begin(3);
  assert.equal(gun.finish().phase, 'lost');
  gun.begin(3.31);
  assert.equal(gun.finish().phase, 'hidden');
});

test('2초가 지나면 이어지던 추적을 새 요청처럼 다시 넣지 않는다', () => {
  const gun = gunDirector(), main = enemy(1, 0, 0), side = enemy(2, 0, 0);
  gun.begin(0); gun.offer('main', main, 1); gun.finish();
  gun.begin(1); gun.offer('main', main, 1, false); gun.offer('agl', side, 3);
  assert.equal(gun.finish().target, main);
  gun.begin(2); gun.offer('main', main, 1, false);
  assert.equal(gun.finish().target, main);
  gun.begin(2.1); gun.offer('main', main, 1, false); gun.offer('agl', side, 3);
  assert.equal(gun.finish().target, side);
  gun.begin(2.2); gun.offer('agl', side, 3, false); gun.offer('main', main, 1, false);
  assert.equal(gun.finish().target, side);
});

test('놓은 표적을 중계하고 있으면 2초가 되기 전에도 새 표적으로 바꾼다', () => {
  const gun = gunDirector(), a = enemy(1, 0, 20), b = enemy(2, 0, 40);
  gun.begin(0); gun.offer('pod', a, 1); gun.finish();
  gun.begin(.1); gun.offer('main', b, 4);
  assert.equal(gun.finish().target, b);
});

test('비추는 적이 바뀌면 0.15초 동안 잡음을 내보내고, 창을 처음 열 때는 바로 비춘다', () => {
  const gun = gunDirector(), a = enemy(1, 0, 0), b = enemy(2, 0, 0);
  const at = (now, target) => { gun.begin(now); if (target) gun.offer('main', target, 1); gun.finish(target); return gun.switching(); };
  assert.equal(at(10, a), false);
  assert.equal(at(11, b), true);
  assert.equal(at(11.14, b), true);
  assert.equal(at(11.16, b), false);
  // 격파 장면을 보여 주다가 다른 적으로 넘어갈 때
  b.alive = false;
  assert.equal(at(12), false);
  assert.equal(gun.view.phase, 'blast');
  assert.equal(at(12.2, a), true);
});

test('4순위는 부포 표적부터 비추고 주포 표적만 남아도 창을 연다', () => {
  const gun = gunDirector(), main = enemy(1, 0, 0), aux = enemy(2, 0, 0, 'air');
  gun.begin(0); gun.offer('main', main, 4, false);
  assert.equal(gun.finish().target, main);
  assert.equal(gun.view.phase, 'live');
  gun.begin(1); gun.offer('main', main, 4, false); gun.offer('cram', aux, 4);
  assert.equal(gun.finish().target, main);
  gun.begin(2); gun.offer('main', main, 4, false); gun.offer('cram', aux, 4, false);
  assert.equal(gun.finish().target, aux);
  gun.begin(4); gun.offer('main', main, 4, false);
  assert.equal(gun.finish().target, main);
});

test('4순위를 비추면 새 발사 없이 이어지던 1~3순위도 바로 받는다', () => {
  for (const [source, rank] of [['pod', 1], ['cram', 2], ['hmg', 3]]) {
    const gun = gunDirector(), main = enemy(1, 0, 0), other = enemy(2, 0, 0);
    gun.begin(0); gun.offer('main', main, 4); gun.finish();
    gun.begin(.1); gun.offer('main', main, 4, false); gun.offer(source, other, rank, false);
    assert.equal(gun.finish().target, other);
    assert.equal(gun.view.rank, rank);
    assert.equal(gun.view.phase, 'live');
    gun.begin(2.11); gun.offer(source, other, rank, false); gun.offer('main', main, 4);
    assert.equal(gun.finish().target, other);
  }
});

test('조준이 사라지면 2초가 지나기 전에도 0.3초 뒤 가리고 조준하면 다시 연다', () => {
  const gun = gunDirector(), target = enemy(1, 0, 0);
  gun.begin(0); gun.offer('main', target, 4); gun.finish();
  gun.begin(.1); assert.equal(gun.finish().phase, 'lost');
  assert.equal(gun.view.aimed, false);
  gun.begin(.399); assert.equal(gun.finish().phase, 'lost');
  gun.begin(.401); assert.equal(gun.finish().phase, 'hidden');
  assert.equal(gun.view.target, null);
  assert.equal(gun.view.rank, 0);
  gun.begin(.5); gun.offer('main', target, 4, false);
  assert.equal(gun.finish().phase, 'live');
  assert.equal(gun.view.aimed, true);
});

test('격파 후 폭발 0.8초와 OFFLINE 2초를 이어서 내보낸다', () => {
  const gun = gunDirector(), a = enemy(1, 0, 0), b = enemy(2, 0, 0);
  gun.begin(0); gun.offer('agl', a, 3); gun.finish();
  a.alive = false;
  gun.begin(.1);
  assert.equal(gun.finish().phase, 'blast');
  gun.begin(.89);
  assert.equal(gun.finish().target, a);
  assert.equal(gun.view.phase, 'blast');
  gun.begin(.91);
  assert.equal(gun.finish().phase, 'offline');
  gun.begin(2.89);
  assert.equal(gun.finish().target, a);
  gun.begin(2.91);
  assert.equal(gun.finish().phase, 'hidden');
  assert.equal(gun.view.target, null);
  assert.equal(gun.view.source, '');
});

test('이미 비추고 있는 적이 있어도 락온한 적을 같은 시각에 바로 비춘다', () => {
  const gun = gunDirector(), a = enemy(1, 0, 0), b = enemy(2, 0, 0);
  gun.begin(0); gun.offer('pod', a, 1);
  assert.equal(gun.finish().target, a);
  gun.begin(0); gun.offer('pod', a, 1); gun.offer('main', b, 4);
  assert.equal(gun.finish(b).target, b);
  assert.equal(gun.view.source, 'main');
  assert.equal(gun.view.phase, 'live');
  b.alive = false;
  gun.begin(.05); gun.offer('pod', a, 1);
  assert.equal(gun.finish().target, a);
  assert.equal(gun.view.phase, 'live');
});

test('표적 글자는 전투 화면을 연 뒤에 붙은 단추를 비킨다', t => {
  const mounted = [], text = [], watched = [];
  let added;
  const element = box => ({ id: '', getBoundingClientRect: () => box });
  const names = ['document', 'ResizeObserver', 'MutationObserver', 'addEventListener', 'removeEventListener', 'innerWidth', 'innerHeight'];
  const before = names.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  t.after(() => { for (const [name, was] of before) if (was) Object.defineProperty(globalThis, name, was); else delete globalThis[name]; });
  Object.assign(globalThis, {
    innerWidth: 1280, innerHeight: 800, addEventListener() {}, removeEventListener() {},
    ResizeObserver: class { observe(each) { watched.push(each); } disconnect() {} },
    MutationObserver: class { constructor(run) { added = run; } observe() {} disconnect() {} },
    document: {
      body: { dataset: {} }, getElementById: () => ({}),
      querySelector: () => ({ classList: { toggle() {} }, setAttribute() {}, toggleAttribute() {} }),
      querySelectorAll: selector => selector.includes('[data-lock-clear]') ? mounted : [],
    },
  });
  for (const name of ['moveTo', 'lineTo']) t.mock.method(ink, name, (x, y) => text.push([x, y]));
  t.mock.method(ink, 'bend', () => {});
  const camera = new PerspectiveCamera(50, 1.6, .1, 100);
  camera.updateMatrixWorld();
  const geometry = new BoxGeometry(2, 2, 2), material = new MeshBasicMaterial();
  const root = new Mesh(geometry, material);
  root.position.z = -10;
  t.after(() => { geometry.dispose(); material.dispose(); });
  const field = { targetLock: { canSwitch: false, outOfRange: false }, mainInRange: true, mainAligned: true, clock: 0 };
  const overlay = openLockOverlay(field, { mainTarget: { alive: true, kind: 'late-button-box', country: 'FRA', name: 'Leclerc', root } }, camera);
  const drawn = () => { text.length = 0; overlay.draw(false); return text.slice(); };
  drawn(); field.clock = 1;
  const free = drawn(), scale = lockScale(1280, 800);
  assert.ok(free.length > 0);
  // 글자가 있던 자리에 단추를 붙인다.
  const xs = free.map(point => point[0]), ys = free.map(point => point[1]);
  const box = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  const button = element({ left: box.left * scale, right: box.right * scale, top: box.top * scale, bottom: box.bottom * scale, width: (box.right - box.left) * scale, height: (box.bottom - box.top) * scale });
  mounted.push(button);
  added();
  assert.ok(watched.includes(button), '크기가 바뀌면 다시 잰다');
  const moved = drawn();
  assert.ok(moved.length > 0);
  assert.deepEqual(moved.filter(([x, y]) => x > box.left && x < box.right && y > box.top && y < box.bottom), []);
  overlay.dispose();
});
