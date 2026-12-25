// 정본: [스스로 싸우는 탱크](../../design/BATTLE-CANON.md#스스로-싸우는-탱크)
// 미사일 포드의 자동 발사와 직접 조종 잠금. 조종·표적·발사는 게임의 실제 함수를 부른다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { loadGame } from './battle-game.fixture.mjs';

const { game, mode, done } = await loadGame('?battle&seed=7&debug');
const { fireTurretMissilePod, prepareProjectiles, weaponTargetModes } = await mode('weapons/guns.js');
const { prepareBattleEffects, projectiles } = await mode('effects/spawn.js');
const { makePilot } = await import('./battle/tally.js');
const { navigationPilot } = await import('./battle/navigation-pilot.js');
done();
const { field, late } = game;
prepareBattleEffects();
prepareProjectiles();

function battle(t, { sees = () => true } = {}) {
  const kept = { ...field }, before = { ...weaponTargetModes }, steps = [];
  Object.assign(field, { ready: true, clock: 10, tick: 1, sees, obstacle: null, readingArchive: false, advanceWave() {}, assignAttackers() {}, targetLock: { suppressed: () => false }, onShot() {},
    records: { getItem: () => null, confirm() {} },
    navigation: { stops: [], paths: [], step: (...given) => steps.push(given), resume() {} } });
  makePilot(() => .5);
  field.pilot = () => ({ throttle: 1, steer: 0 });
  projectiles.length = late.enemies.length = 0;
  late.podMissileGauge = 4; late.podFireLock = 0; late.mainTarget = null;
  t.after(() => { Object.assign(field, kept, { ready: false }); Object.assign(weaponTargetModes, before); projectiles.length = late.enemies.length = 0; late.mainTarget = null; });
  const enemy = (kind, x, z) => { const root = new T.Object3D(); root.position.set(x, 0, z); const e = { id: late.enemies.length + 1, kind, alive: true, aimY: 1.5, root }; late.enemies.push(e); return e; };
  const run = seconds => { for (let i = 0; i < seconds * 30; i++) { field.clock += 1 / 30; late.podFireLock = 0; field.helm(1 / 30, 0, 0, false); } };
  return { enemy, run, steps, fired: () => projectiles.filter(shot => shot.kind === 'podMissile') };
}

test('포드는 쏠 수 있는 적이 있으면 2.8초마다 스스로 쏜다', t => {
  const { enemy, run, fired } = battle(t);
  late.mainTarget = enemy('heavy', 0, 60);
  run(8);
  assert.equal(fired().length, 3);
  assert.ok(fired().every(shot => shot.homingTarget === late.mainTarget));
});

for (const [name, prepare] of [
  ['건물에 가린 적뿐이면', t => battle(t, { sees: () => false })],
  ['교전 규칙이 공중인데 땅의 적뿐이면', t => { const made = battle(t); weaponTargetModes.pod = 'air'; return made; }],
]) test(name + ' 스스로 쏘지 않고 탄을 아낀다', t => {
  const { enemy, run, fired } = prepare(t);
  late.mainTarget = enemy('heavy', 0, 60);
  run(8);
  assert.equal(fired().length, 0);
  assert.equal(late.podMissileGauge, 4);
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
