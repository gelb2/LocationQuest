// 정본: [표적과 건카메라](../../design/BATTLE-CANON.md#표적과-건카메라)
// 부포의 발사 기록을 문마다 따로 두는지, 새 부포가 중계되는지 본다. 고르는 코드(watch.js, gun-director.js)는 게임의 것이다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera } from 'three';
import { gunDirector } from './battle/gun-director.js';

const instead = {
  '/field/hook.js': 'export const field = gunStage.field;',
  '/src/late.js': 'export const late = {};',
  '/effects/spawn.js': 'export const projectiles = [];',
  '/enemies/assets.js': 'export const FCS_SPECS = { losat: { cd: 6 }, mlrs: { cd: .85 }, autocannon30: { cd: .24 }, mortar120: { cd: 4.5 }, hmg: { cd: .1 } };',
  '/tank/modules.js': 'export const weaponModules = gunStage.modules;',
  '/src/landscape.js': 'export const screenWidth = () => 1280, screenHeight = () => 720;',
};
registerHooks({ load(url, context, next) {
  const end = Object.keys(instead).find(each => url.endsWith(each));
  return end ? { format: 'module', source: instead[end], shortCircuit: true } : next(url, context);
} });
const stage = globalThis.gunStage = { field: {}, modules: [] };
const { gunWatch } = await import('./battle/gun-camera/watch.js');
const { projectiles } = await import('../../game-mode/src/effects/spawn.js');
const { late } = await import('../../game-mode/src/late.js');

const camera = new PerspectiveCamera(50, 16 / 9, .5, 900);
camera.updateMatrixWorld(true);
// 화면 밖(옆 300m)의 적이다.
function enemy(id, x = 300, kind = 'heavy') {
  const root = new Group();
  root.add(new Mesh(new BoxGeometry(3, 3, 3), new MeshBasicMaterial()));
  root.position.set(x, 0, 40);
  return { id, kind, alive: true, root };
}
const fit = (id, target) => {
  const userData = { id, target, filmed: { shotAt: null, until: 0, fresh: false, target: null, rank: 0 } };
  stage.modules.push({ userData });
  return userData;
};
function open() {
  const { field } = stage;
  Object.assign(field, { clock: 0, tick: 0, targetLock: { suppressed: () => false }, mainAligned: false, mainInRange: true });
  const director = gunDirector(), watch = gunWatch(director, camera, { asked() {} });
  return {
    field,
    frame(after = 1 / 60) { field.clock += after; field.tick += Math.max(1, Math.round(after * 60)); return watch.choose(field.clock); },
  };
}

for (const [id, rank, kind] of [['losat', 3], ['mlrs', 3], ['autocannon30', 3], ['mortar120', 3], ['flak20', 2, 'air']]) {
  test(`${id} 한 문의 교전을 ${rank}순위로 중계한다`, () => {
    stage.modules.length = 0;
    const at = enemy(1, 300, kind), gun = fit(id, at), { field, frame } = open();
    field.gunShot(gun, at);
    const view = frame();
    assert.deepEqual([view.phase, view.source, view.rank, view.target, view.aimed], ['live', id, rank, at, true]);
  });
}

test('같은 부포 두 문이 같은 때 쏘면 발사 기록을 따로 두고, 다른 문의 적은 2초 뒤에 받는다', () => {
  stage.modules.length = 0;
  const one = enemy(1, 300), two = enemy(2, -300), a = fit('mlrs', one), b = fit('mlrs', two), { field, frame } = open();
  field.gunShot(a, one);
  field.gunShot(b, two);
  assert.deepEqual([a.filmed.shotAt, b.filmed.shotAt, a.filmed.fresh, b.filmed.fresh], [one, two, true, true]);
  assert.equal(frame().target, one);
  assert.deepEqual([a.filmed.target, b.filmed.target, a.filmed.rank, b.filmed.rank], [one, two, 3, 3]);
  for (let passed = 0; passed < 1.9; passed += .5) {
    field.gunShot(a, one);
    field.gunShot(b, two);
    assert.equal(frame(.45).target, one);
  }
  field.gunShot(b, two);
  assert.equal(frame(.3).target, two);
});

test('한 적을 두 문이 겨누면 쏘고 있는 문의 순위를 남긴다', () => {
  stage.modules.length = 0;
  const one = enemy(1, 300), two = enemy(2, -300), a = fit('hmg', one), b = fit('hmg', one), { field, frame } = open();
  field.gunShot(a, one);
  assert.equal(frame().rank, 3);
  b.target = one;
  field.gunShot(a, one);
  assert.equal(frame().rank, 3);
  fit('mlrs', two);
  field.gunShot(a, one);
  assert.equal(frame().target, one);
});

test('다른 공중 표적을 겨눈 카쉬탄 두 문은 번갈아 비추지 않는다', () => {
  stage.modules.length = 0;
  const one = enemy(1, 300, 'air'), two = enemy(2, -300, 'air');
  fit('kashtan', one);
  fit('kashtan', two);
  const { frame } = open();
  for (let i = 0; i < 360; i++) assert.equal(frame().target, one);
});

test('카메라를 다시 열면 앞 기록을 지우고, 화염방사기는 비추지 않는다', () => {
  stage.modules.length = 0;
  const at = enemy(1), gun = fit('losat', at);
  fit('flamer', at);
  const first = open();
  first.field.gunShot(gun, at);
  first.frame();
  open();
  assert.deepEqual(gun.filmed, { shotAt: null, until: 0, fresh: false, target: null, rank: 0 });
  stage.modules.length = 0;
  const flame = fit('flamer', at), { field, frame } = open();
  field.gunShot(flame, at);
  assert.equal(frame().phase, 'hidden');
  assert.equal(flame.filmed.shotAt, null);
});

test('주포가 놓은 적은 포드 표적일 때만 비춘다', t => {
  stage.modules.length = 0;
  t.after(() => { projectiles.length = 0; late.mainTarget = undefined; });
  const main = enemy(1, 300), pod = enemy(2, -300), { field, frame } = open();
  field.targetLock = { suppressed: () => true };
  late.mainTarget = main;
  assert.equal(frame().phase, 'hidden');
  projectiles.push({ kind: 'podMissile', homingTarget: pod });
  const view = frame();
  assert.deepEqual([view.phase, view.source, view.target], ['live', 'pod', pod]);
});
