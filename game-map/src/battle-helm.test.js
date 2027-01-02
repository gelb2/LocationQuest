// 정본: [스스로 싸우는 탱크](../../design/BATTLE-CANON.md#스스로-싸우는-탱크)
// 미사일 포드의 자동 발사와 직접 조종 잠금. 조종·표적·발사는 게임의 실제 함수를 부른다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { loadGame } from './battle-game.fixture.mjs';

const { game, mode, done, closeEnemySession } = await loadGame('?battle&seed=7&debug');
test.after(closeEnemySession);
const { fireTurretMissilePod, prepareProjectiles, turretModes } = await mode('weapons/guns.js');
const { prepareBattleEffects, projectiles } = await mode('effects/spawn.js');
const { POD } = await mode('weapons/catalog.js');
const { flyShot } = await mode('effects/shot-flight.js');
const { makePilot } = await import('./battle/tally.js');
const { navigationPilot } = await import('./battle/navigation-pilot.js');
const { targetLock } = await import('./battle/target-lock.js');
done();
const { field, late } = game;
prepareBattleEffects();
prepareProjectiles();

function battle(t, { sees = () => true } = {}) {
  const kept = { ...field }, before = { ...turretModes }, steps = [];
  Object.assign(field, { ready: true, clock: 10, tick: 1, sees, obstacle: null, readingArchive: false, advanceWave() {}, assignAttackers() {}, targetLock: { suppressed: () => false }, onShot() {},
    records: { getItem: () => null, confirm() {} },
    navigation: { stops: [], paths: [], step: (...given) => steps.push(given), resume() {} } });
  makePilot(() => .5);
  field.pilot = () => ({ throttle: 1, steer: 0 });
  projectiles.length = late.enemies.length = 0;
  late.podMissileGauge = 4; late.podFireLock = 0; late.mainTarget = null;
  t.after(() => { Object.assign(field, kept, { ready: false }); Object.assign(turretModes, before); projectiles.length = late.enemies.length = 0; late.mainTarget = null; });
  const enemy = (kind, x, z) => { const root = new T.Object3D(); root.position.set(x, 0, z); const e = { id: late.enemies.length + 1, kind, alive: true, aimY: 1.5, root }; late.enemies.push(e); return e; };
  const run = seconds => { for (let i = 0; i < seconds * 30; i++) { field.clock += 1 / 30; late.podFireLock = 0; late.podMissileGauge = Math.min(POD.gauge, late.podMissileGauge + POD.rechargePerSecond / 30); field.helm(1 / 30, 0, 0, false); } };
  return { enemy, run, steps, fired: () => projectiles.filter(shot => shot.kind === 'podMissile') };
}

test('포드는 가득 찬 네 발을 이어 쏘고, 다 쓰면 가득 찰 때까지 기다렸다가 다시 네 발을 쏜다', t => {
  const { enemy, run, fired } = battle(t);
  late.mainTarget = enemy('heavy', 0, 60);
  const shots = [];
  let last = 0;
  for (let i = 0; i < 40 * 30; i++) {
    run(1 / 30);
    if (fired().length > last) { last = fired().length; shots.push([field.clock, late.podMissileGauge]); }
  }
  assert.ok(fired().every(shot => shot.homingTarget === late.mainTarget));
  // 40초에 11.1초짜리 차례가 네 번. 충전만큼 쏘므로 평균은 1초에 0.36발이다.
  assert.equal(shots.length, 16);
  for (let round = 0; round < 4; round++) {
    const four = shots.slice(round * 4, round * 4 + 4);
    assert.deepEqual(four.map(([, gauge]) => Math.floor(gauge)), [3, 2, 1, 0]);
    assert.ok(four[0][1] > 2.99, '첫 발은 게이지가 가득 찬 뒤에 나간다');
    assert.ok(four[3][0] - four[0][0] < 1.8, '네 발이 1.8초 안에 나간다');
    if (round) assert.ok(Math.abs(four[0][0] - shots[round * 4 - 4][0] - POD.gauge / POD.rechargePerSecond) < .3, '차례마다 11.1초');
  }
});

test('연사 간격은 네 발로 게이지를 다 쓸 만큼 짧다', () => {
  assert.ok(POD.gauge * POD.rechargePerSecond * POD.burstGapS < 1);
});

test('이어 쏘다 적을 놓치면 남은 발로 다음 적에게 이어 쏜다', t => {
  let seen = true;
  const { enemy, run, fired } = battle(t, { sees: () => seen });
  late.mainTarget = enemy('heavy', 0, 60);
  run(.8);
  assert.equal(fired().length, 2);
  seen = false;
  run(1);
  seen = true;
  run(.3);
  assert.equal(fired().length, 3);
});

for (const [name, prepare] of [
  ['건물에 가린 적뿐이면', t => battle(t, { sees: () => false })],
  ['교전 규칙이 공중인데 땅의 적뿐이면', t => { const made = battle(t); turretModes.pod = 'air'; return made; }],
]) for (const held of [true, false]) test(`${name} 주포 표적이 ${held ? '있어도' : '없어도'} 스스로 쏘지 않고 탄을 아낀다`, t => {
  const { enemy, run, fired } = prepare(t);
  const foe = enemy('heavy', 0, 60);
  if (held) late.mainTarget = foe;
  run(8);
  assert.equal(fired().length, 0);
  assert.equal(late.podMissileGauge, 4);
});

test('주포 표적이 없어도 포드는 0.3초 안에 제 표적에게 쏜다', t => {
  const { enemy, run, fired } = battle(t);
  const foe = enemy('heavy', 0, 60);
  run(.3);
  assert.deepEqual(fired().map(shot => shot.homingTarget), [foe]);
});

for (const held of [true, false]) test(`주포는 지상, 포드는 공중이면 주포 표적이 ${held ? '있을' : '없을'} 때도 포드는 헬기를 쏜다`, t => {
  const { enemy, run, fired } = battle(t);
  turretModes.main = 'ground'; turretModes.pod = 'air';
  const foe = enemy('heavy', 0, 30), heli = enemy('air', 0, 100);
  if (held) late.mainTarget = foe;
  run(2);
  assert.equal(fired().length, 4);
  assert.ok(fired().every(shot => shot.homingTarget === heli));
});

for (const [name, kind, range, isJet, shoots] of [
  ['지상 160m', 'heavy', 160, false, true], ['지상 170m', 'heavy', 170, false, false],
  ['전투기 220m', 'air', 220, true, true], ['전투기 230m', 'air', 230, true, false],
]) test(`주포 표적이 없을 때 ${name}에는 ${shoots ? '쏜다' : '쏘지 않는다'}`, t => {
  const { enemy, run, fired } = battle(t);
  enemy(kind, 0, range).isJet = isJet;
  run(.3);
  assert.equal(fired().length, shoots ? 1 : 0);
});

test('건물이 앞을 막으면 주포 표적이 없어도 쏘지 않는다', t => {
  const { enemy, run, fired } = battle(t);
  // 앞을 막은 건물은 갈 곳이 있을 때 길 안내가 적는다. 직접 조종으로 두어 길 계산 없이 막힌 상태를 유지한다.
  field.navigation.stops = [[0, 100]];
  field.lockDrive(true);
  run(1 / 30); // 조종이 바뀌는 첫 걸음은 막힌 건물을 지운다
  enemy('heavy', 0, 60);
  field.obstacle = { state: 'intact' };
  run(8);
  assert.equal(fired().length, 0);
  assert.equal(late.podMissileGauge, 4);
});

test('주포가 사거리 때문에 놓은 적도 포드 사거리 안이면 쏜다', t => {
  const { enemy, run, fired } = battle(t);
  const lock = field.targetLock = targetLock(), foe = enemy('heavy', 0, 172);
  foe.root.visible = true;
  const origin = { x: 0, y: 0, z: 0 };
  const main = (current, time) => lock.select(late.enemies, origin, 0, true, () => true, 'both', current, { origin, min: 14, max: 148, time });
  foe.root.position.z = 148;
  assert.equal(main(null, 0), foe);
  foe.root.position.z = 172;
  assert.equal(main(foe, 1), foe);
  assert.equal(main(foe, 2.5), null);
  foe.root.position.z = 155;
  assert.equal(lock.suppressed(foe), true);
  run(.3);
  assert.deepEqual(fired().map(shot => shot.homingTarget), [foe]);
  assert.equal(lock.suppressed(foe), true, '포드는 주포의 해제 상태를 바꾸지 않는다');
});

test('주포가 포 각도 때문에 놓은 헬기도 포드는 골라 쏘고 미사일이 따라간다', t => {
  const { enemy, run, fired } = battle(t);
  const lock = field.targetLock = targetLock(), heli = enemy('air', 0, 50);
  heli.root.position.y = 40;
  heli.root.visible = true;
  const origin = { x: 0, y: 0, z: 0 };
  const main = (current, time) => lock.select(late.enemies, origin, 0, true, () => true, 'both', current, { origin, min: 14, max: 148, time, pitchBlocked: true });
  assert.equal(main(null, 0), heli);
  assert.equal(main(heli, 0), heli);
  assert.equal(main(heli, 4), null);
  assert.equal(lock.suppressed(heli), true);
  run(.3);
  assert.deepEqual(fired().map(shot => shot.homingTarget), [heli]);
  const [shot] = fired();
  shot.age = .1;
  flyShot(shot, 1 / 60);
  assert.equal(shot.homingTarget, heli);
  assert.equal(lock.suppressed(heli), true, '포드는 주포의 해제 상태를 바꾸지 않는다');
});

test('쏠 수 있는 적이 나타나면 0.3초 안에 쏜다', t => {
  let seen = false;
  const { enemy, run, fired } = battle(t, { sees: () => seen });
  late.mainTarget = enemy('heavy', 0, 60);
  run(8);
  seen = true;
  run(.3);
  assert.equal(fired().length, 1);
});

test('단추로 쏘는 것은 표적이 없어도 나간다', t => {
  const { fired } = battle(t);
  assert.equal(fireTurretMissilePod({ type: 'click' }), true);
  assert.deepEqual(fired().map(shot => shot.homingTarget ?? null), [null]);
});

test('직접을 고르고 열람 기록을 열면 전차가 멈춰 있고, 닫으면 다시 직접 몬다', t => {
  const { steps } = battle(t);
  field.lockDrive(true);
  assert.deepEqual({ ...field.helm(1 / 30, 1, .5, true) }, { throttle: 1, steer: .5 });
  field.readingArchive = true;
  field.clock += 10;
  // 열기 전에 누르고 있던 키는 열람 중에 전차를 밀지 않는다.
  assert.deepEqual({ ...field.helm(1 / 30, 1, .5, true) }, { throttle: 0, steer: 0 });
  assert.equal(field.driven(), true);
  assert.equal(steps.at(-1)[0], false, '길 안내가 전차를 몬다');
  field.readingArchive = false;
  assert.deepEqual({ ...field.helm(1 / 30, 1, 0, true) }, { throttle: 1, steer: 0 });
});

test('자동을 고르고 열람 기록을 열면 전차가 계속 간다', t => {
  battle(t);
  field.readingArchive = true;
  assert.deepEqual({ ...field.helm(1 / 30, 0, 0, false) }, { throttle: 1, steer: 0 });
  assert.equal(field.driven(), false);
});

test('스캔하려고 멈추면 앞서 막던 건물을 잊고 적을 겨눈다', t => {
  battle(t);
  const wall = { state: 'intact', baseY: 0, h: 20 }, path = [[0, 100]];
  Object.assign(field, { ready2: () => true, cellOf: () => [wall], gap: () => 0, water: () => 0, shore: -9, clearRun: () => 24, reached: () => null });
  Object.assign(field.navigation, { paths: [path], cursor: 0, holding: false, glide: 0, planning: false, bans: [], grid: [0, 0], replan() {} });
  const pilot = navigationPilot();
  pilot.drive();
  assert.equal(field.obstacle, wall);
  field.navigation.holding = true;
  assert.deepEqual({ ...pilot.drive() }, { throttle: 0, steer: 0 });
  assert.equal(field.obstacle, null);
  field.navigation.holding = false;
  field.clock += 1;
  pilot.drive();
  assert.equal(field.obstacle, wall);
});
