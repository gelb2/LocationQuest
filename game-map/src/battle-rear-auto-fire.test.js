// 정본: [표적과 건카메라](../../design/BATTLE-CANON.md#표적과-건카메라)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from 'three';
import { targetLock } from './battle/target-lock.js';
import { heldTrigger } from '../../game-mode/src/input/held-trigger.js';

globalThis.location = { search: '?battle&seed=7' };
const { field } = await import('../../game-mode/src/field/hook.js');
delete globalThis.location;
const { late } = await import('../../game-mode/src/late.js');

const data = source => 'data:text/javascript,' + encodeURIComponent(source);
const three = import.meta.resolve('three');
const enemies = [], weaponModules = [], tank = new T.Vector3();
const specs = {
  hmg: { minRange: 8, maxRange: 84, prefer: { light: 2.3, heavy: 1.2, air: 1.35 } },
  cram: { minRange: 8, maxRange: 185, prefer: { air: 3.8, light: 1.1, heavy: .55 } },
};
const { bindEnemyRules } = await import('../../game-mode/src/enemies/rule-ports.js');
test.after(bindEnemyRules({
  state: { enemies, ready: () => field.ready, position: e => e.root.position, visible: e => e.root.visible, playerPosition: () => tank },
  targets: {
    spec: key => specs[key], mode: () => 'both', matches: () => true, sees: e => field.sees(e),
    driven: () => field.driven(), hasStops: () => field.navigation?.stops.length, travelYaw: () => field.travelYaw(),
    heldByOther: (enemy, key, self) => weaponModules.some(({ userData }) => (self ? self !== userData : key !== userData.id) && userData.target === enemy),
  },
}));
const gunStubs = new Map([
  ['../compat/three.js', three],
  ['../effects/spawn.js', data('export const projectiles = [], casings = [], brassCasingMat = {}, spawnSprite = () => {}, spawnShellCasing = () => {}')],
  ['../scene.js', data(`import { Scene } from '${three}'; export const scene = new Scene(), camera = null;`)],
  ['../audio/index.js', data('export const audio = {playCannonBlast() {}, playShellWhoosh() {}, playHatchSound() {}, playMissileLaunch() {}}')],
  ['../tank/hull.js', data(`import { Group } from '${three}';
    export const barrels = [0, 1, 2].map(() => ({grp:new Group(), recoil:0})), muzzleFlashes = [{},{},{}],
      podTubeCells = Array(4).fill({ox:0,oy:0}), rightMissilePod = new Group(), turretYaw = new Group();`)],
]);
const wreckLog = data('export const collapsed = [], retired = []');
const updateStubs = new Map([
  ['../compat/three.js', three],
  ['../audio/index.js', data('export const audio = { playBulletHit() {}, playImpactExplosion() {}, playBulletWhiz() {} }')],
  ['../scene.js', data('export const scene = null')],
  ['../world/terrain.js', data('export const sampleTerrainHeight = () => 0')],
  ['../tank/hull.js', data(`import { Group } from '${three}'; export const tankRoot = new Group();`)],
  ['../world/buildings.js', data(`import { collapsed } from '${wreckLog}';
    export const concreteDebris = [], destructibleBuildings = [], fallingTiers = [], fracturedChunks = [], homes = [], refBuildings = { visible: true },
      buildingGap = () => 1e9, buildingsNear = () => homes, damageBuilding = () => {}, spawnBuildingDebris = () => {}, spawnFloorDust = () => {},
      overBuilding = (b, x, z, pad) => Math.abs(x - b.x) <= b.w * .5 + pad && Math.abs(z - b.z) <= b.d * .5 + pad,
      collapseBuilding = (b, dir, at, mode) => { b.state = 'ruined'; collapsed.push([b.name, mode]); };`)],
  ['./spawn.js', data(`export const flameStreams = [], groundFires = [], igniteGround = () => {}, projectiles = [], releaseCasingAt = () => {}, releaseFireAt = () => {},
    releaseFlameAt = () => {}, releaseSpriteAt = () => {}, shellCasings = [], spawnImpactExplosion = () => {}, spawnSprite = () => {}, sweepSprites = () => {}, vfxParticles = [];`)],
  ['../enemies/wrecks.js', data(`import { retired } from '${wreckLog}'; export const retireHull = w => retired.push(w);`)],
  ['../weapons/guns.js', data('export const fireSalvo = null, matchesTargetMode = () => true')],
  ['../enemies/assets.js', data('export const crushedWrecks = [], enemies = [], enemyGroup = null')],
  ['../enemies/combat.js', data(`export const hits = [], damageEnemy = e => { hits.push(e.id); e.alive = false; }, fireSecondaryWeapons = null, spawnWreckDebris = () => {},
    getEnemyAimPos = (e, out) => { out.copy(e.root.position); out.y += e.aimY; return out; };`)],
]);
// 투사체 배열은 spawn 대역과 같은 것을 본다.
updateStubs.set('../weapons/projectile-pool.js', data(`import { projectiles } from '${updateStubs.get('./spawn.js')}';
  export const releaseProjectileAt = i => projectiles.splice(i, 1);`));
const hook = registerHooks({ resolve(id, context, next) {
  const from = context.parentURL || '';
  const stubs = /\/(?:weapons\/guns|field\/player-start)\.js$/.test(from) ? gunStubs
    : /\/effects\/(collapse|falling-wrecks|flames|particles|shot-flight|shot-hit|update)\.js$/.test(from) ? updateStubs : null;
  if (stubs?.has(id)) return { shortCircuit: true, url: stubs.get(id) };
  return next(id, context);
} });
globalThis.document = { getElementById: id => id === 'btn-fire' || id === 'btn-fire-sec' ? {} : null, body: { hasAttribute: () => false } };
const { pickTargetForTurret } = await import('../../game-mode/src/enemies/combat.js');
await import('../../game-mode/src/field/player-start.js');
const { configureFire } = await import('../../game-mode/src/weapons/fire-port.js');
configureFire({
  ...await import(gunStubs.get('../effects/spawn.js')),
  ...await import(gunStubs.get('../audio/index.js')),
});
const { fireSalvo, fireTurretMissilePod, prepareProjectiles } = await import('../../game-mode/src/weapons/guns.js');
const { updateVFX } = await import('../../game-mode/src/effects/update.js');
const { flyShot } = await import('../../game-mode/src/effects/shot-flight.js');
const { bindWreckEffects } = await import('../../game-mode/src/effects/falling-wrecks.js');
hook.deregister();
delete globalThis.document;
const { projectiles: shots } = await import(gunStubs.get('../effects/spawn.js'));
const { barrels } = await import(gunStubs.get('../tank/hull.js'));
const buildings = await import(updateStubs.get('../world/buildings.js'));
const { enemies: homingList } = await import(updateStubs.get('../enemies/assets.js'));
const { projectiles: flying, spawnImpactExplosion, spawnSprite } = await import(updateStubs.get('./spawn.js'));
const { crushedWrecks } = await import(updateStubs.get('../enemies/assets.js'));
const { hits, spawnWreckDebris } = await import(updateStubs.get('../enemies/combat.js'));
const { sampleTerrainHeight } = await import(updateStubs.get('../world/terrain.js'));
const { collapsed, retired } = await import(wreckLog);

// 0도가 차체 앞(+z)이다.
const at = (id, degrees, range, kind = 'light') => {
  const root = new T.Object3D(), a = degrees * Math.PI / 180;
  root.position.set(Math.sin(a) * range, 0, Math.cos(a) * range);
  return { id, kind, alive: true, aimY: 1, radius: 3.2, root };
};
const REAR = [101, 135, 180, -135, -101];

test('주포는 뒤 180도 어느 각도의 적도 잡고, 앞의 적이 있으면 앞을 먼저 잡는다', () => {
  const origin = { x: 0, y: 0, z: 0 }, ahead = at(9, 30, 120);
  const pick = (list, current) => targetLock().select(list, origin, 0, false, () => true, 'both', current);
  for (const degrees of REAR) for (const range of [20, 59, 100, 145]) {
    const back = at(1, degrees, range);
    assert.equal(pick([back]), back, `${degrees}도 ${range}m`);
    assert.equal(pick([back, ahead]), ahead);
    assert.equal(pick([back, ahead], back), ahead, '앞에 적이 서면 돌아온다');
  }
});

function battle(driven) {
  Object.assign(field, { ready: true, driven: () => driven, sees: () => true, travelYaw: () => 0, navigation: { stops: [1] } });
}
const turret = id => ({ userData: { id, target: null } });
// frame.js 처럼 한 프레임마다 잡은 수를 새로 세며 차례로 고른다.
function assign(main) {
  const claims = new Map();
  if (main) claims.set(main.id, 1);
  for (const mod of weaponModules) mod.userData.target = pickTargetForTurret(mod.userData.id, new T.Vector3(0, 3, 0), mod.userData.target, claims);
  return weaponModules.map(mod => mod.userData.target?.id);
}

test('부포는 목적지로 가는 중에도 뒤쪽 적을 잡고, 안 잡힌 앞의 적을 먼저 잡는다', () => {
  battle(false);
  for (const degrees of REAR) {
    weaponModules.splice(0, weaponModules.length, turret('hmg'));
    enemies.splice(0, enemies.length, at(1, degrees, 40));
    assert.deepEqual(assign(), [1], degrees + '도');
  }
  weaponModules.splice(0, weaponModules.length, turret('hmg'), turret('cram'));
  const back = at(1, 180, 20), side = at(2, 20, 70), ahead = at(3, -40, 75);
  enemies.splice(0, enemies.length, back);
  assert.deepEqual(assign(), [1, 1]);
  enemies.push(side);
  assert.deepEqual(assign(), [2, 1], '앞의 적에게 한 문이 돌아온다');
  enemies.push(ahead);
  assert.deepEqual(assign(), [2, 3], '앞의 둘을 먼저 덮는다');
  assert.deepEqual(assign(), [2, 3]);
  assert.deepEqual(assign(side), [1, 3], '주포가 잡은 적을 겹쳐 겨누기보다 안 잡힌 뒤쪽 적을 덮는다');
  assert.deepEqual(assign(side), [1, 3], '프레임마다 표적이 뒤바뀌지 않는다');
});

test('겹쳐 겨누던 부포는 따라붙은 뒤쪽 적으로 옮긴다', () => {
  battle(false);
  weaponModules.splice(0, weaponModules.length, turret('hmg'), turret('cram'));
  enemies.splice(0, enemies.length, at(1, 0, 40));
  assert.deepEqual(assign(), [1, 1]);
  enemies.push(at(2, 180, 30));
  assert.deepEqual(assign(), [2, 1]);
  assert.deepEqual(assign(), [2, 1]);
});

test('직접 몰 때 부포는 앞뒤 구분 없이 잡은 적을 유지한다', () => {
  battle(true);
  weaponModules.splice(0, weaponModules.length, turret('hmg'));
  enemies.splice(0, enemies.length, at(1, 180, 30));
  assert.deepEqual(assign(), [1]);
  enemies.push(at(2, 0, 20));
  assert.deepEqual(assign(), [1]);
});

test('미사일 포드는 옆과 뒤의 적에게도 유도하고, 정면 63도 안의 적을 먼저 고른다', t => {
  const stock = prepareProjectiles();
  globalThis.document = { body: { hasAttribute: () => false } };
  t.after(() => { stock.dispose(); delete globalThis.document; });
  Object.assign(field, { clock: 0, ready: true, fireShake() {}, muzzle() {}, onShot() {}, sees: () => true, targetLock: { suppressed: () => false } });
  const fire = list => {
    late.enemies = list;
    late.podFireLock = 0;
    late.podMissileGauge = 4;
    shots.length = 0;
    fireTurretMissilePod();
    return shots.at(-1).homingTarget;
  };
  for (const degrees of [70, ...REAR]) {
    const back = at(1, degrees, 40);
    assert.equal(fire([back]), back, degrees + '도');
    const ahead = at(2, 50, 160);
    assert.equal(fire([back, ahead]), ahead);
    assert.equal(fire([ahead, back]), ahead);
  }
  const tank = at(1, 180, 40), jet = at(2, 180, 40, 'air');
  jet.isJet = true;
  assert.equal(fire([tank, jet]), jet, '뒤에서도 기종 우선 순서는 같다');
});

test('앞으로 나간 포드 미사일이 옆과 뒤의 적까지 돌아가 맞는다', () => {
  field.ready = false;
  for (const degrees of [90, 135, 170, 179, 180, -135, -180]) for (const range of [20, 60, 150]) {
    const enemy = at(1, degrees, range);
    enemy.hp = 100;
    const grp = new T.Object3D();
    grp.position.set(0, 4, 0);
    flying.length = 0;
    hits.length = 0;
    flying.push({ kind: 'podMissile', age: 0, maxLife: 6, grp, vel: new T.Vector3(0, .1, 1).normalize().multiplyScalar(62), homingTarget: enemy, targetMode: 'both', grav: 0 });
    homingList.push(enemy);
    for (let i = 0; i < 360 && flying.length; i++) updateVFX(1 / 60);
    homingList.length = 0;
    assert.deepEqual(hits, [1], `${degrees}도 ${range}m`);
  }
  field.ready = true;
});

test('날아가는 포드 미사일은 주포가 사거리나 포 각도로 놓은 적도 따라간다', t => {
  const before = { ready: field.ready, targetLock: field.targetLock };
  t.after(() => { Object.assign(field, before); homingList.length = 0; });
  field.ready = true;
  const origin = { x: 0, y: 0, z: 0 };
  for (const reason of ['range', 'pitch']) {
    const lock = field.targetLock = targetLock(), foe = at(1, 0, 100);
    foe.root.visible = true;
    const select = (current, time) => lock.select([foe], origin, 0, true, () => true, 'both', current,
      { origin, min: 14, max: 148, time, pitchBlocked: reason === 'pitch' });
    assert.equal(select(null, 0), foe);
    if (reason === 'range') foe.root.position.z = 172;
    assert.equal(select(foe, 1), foe);
    assert.equal(select(foe, 5), null);
    assert.equal(lock.suppressed(foe), true);
    homingList.splice(0, homingList.length, foe);
    const shot = homingTarget => {
      const grp = new T.Object3D();
      grp.position.set(0, 4, 0);
      const pr = { kind: 'podMissile', age: .1, grp, vel: new T.Vector3(0, 0, 62), homingTarget, targetMode: 'both', grav: 0 };
      flyShot(pr, 1 / 60);
      return pr.homingTarget;
    };
    assert.equal(shot(foe), foe, reason + ' 유도 유지');
    assert.equal(shot(null), foe, reason + ' 재탐색');
  }
});

// 주포의 반동은 frame.js 처럼 초당 2.1씩 돌아온다.
function salvos(seconds, pressEvery, press = fireSalvo) {
  const stock = prepareProjectiles();
  Object.assign(field, { clock: 0, ready: true, fireShake() {}, muzzle() {}, onShot() {} });
  for (const b of barrels) b.recoil = 0;
  shots.length = 0;
  const times = [];
  for (let frame = 0; frame < seconds * 60; frame++) {
    const before = shots.length;
    field.clock = frame / 60;
    field.queue.drain(field.clock);
    if (frame % pressEvery === 0) press();
    for (let i = before; i < shots.length; i++) times.push(frame);
    for (const b of barrels) b.recoil = Math.max(0, b.recoil - 2.1 / 60);
  }
  stock.dispose();
  return times;
}

test('자동 사격은 스페이스와 같은 일제사격을 매 프레임 불러 같은 시간에 같은 수를 쏜다', () => {
  const auto = salvos(8, 1), held = salvos(8, 2); // 키 반복은 초당 30번
  assert.equal(auto.length, held.length);
  assert.ok(auto.length >= 24, auto.length);
  const frame = readFileSync(new URL('../../game-mode/src/weapons/main-aim.js', import.meta.url), 'utf8');
  assert.match(frame, /mainAligned && \(!fireClock\.ready \|\| firePort\.mainInRange \|\| obstacle\)\) fireSalvo\(\);/);
  assert.doesNotMatch(frame, /mainAutoFireCd|fireMainBarrel/);
});

test('터치로 누르고 있는 주포는 재장전이 끝나는 즉시 쏴 자동 사격과 같은 수를 쏜다', () => {
  const trigger = heldTrigger(fireSalvo);
  trigger.press(1);
  const auto = salvos(8, 1), touched = salvos(8, 1, trigger.step);
  assert.deepEqual(touched, auto);
  const starts = touched.filter((_, i) => i % 3 === 0);
  const gaps = starts.slice(1).map((frame, i) => frame - starts[i]);
  assert.ok(gaps.every(gap => gap >= 55 && gap <= 58), gaps.join()); // 916ms. 760ms 타이머는 91프레임(1,520ms)이었다.
  trigger.lift(1);
  assert.deepEqual(salvos(2, 1, trigger.step), []);
});

test('헬기 잔해도 전투기처럼 건물을 무너뜨리고, 전투기가 닿는 범위는 그대로다', t => {
  t.after(bindWreckEffects({
    spawnSprite, spawnImpactExplosion, spawnWreckDebris,
    buildingsVisible: () => buildings.refBuildings.visible,
    buildingsNear: buildings.buildingsNear,
    overBuilding: buildings.overBuilding,
    collapseBuilding: buildings.collapseBuilding,
    heightAt: sampleTerrainHeight,
    crashed: position => field.squad?.crashed(position),
  }));
  field.ready = false;
  function drop(isJet, x, radius) {
    const home = { name: (isJet ? 'jet' : 'heli') + x, state: 'intact', x: 0, z: 0, w: 10, d: 10, baseY: 0, h: 20 };
    buildings.homes.splice(0, buildings.homes.length, home);
    const root = new T.Object3D();
    root.position.set(x, 30, 0);
    crushedWrecks.splice(0, crushedWrecks.length, { root, isFallingAir: true, isJet, crashed: false, radius, vel: new T.Vector3(), angVel: new T.Vector3(), smokeCd: 1, holdDur: 9, fadeDur: 1, age: 0 });
    for (let i = 0; i < 240 && !crushedWrecks[0].crashed; i++) updateVFX(1 / 60);
    assert.equal(crushedWrecks[0].crashed, true);
    return home.state;
  }
  const heli = 3.2 * 1.1;
  assert.equal(drop(false, 0, heli), 'ruined');
  assert.equal(drop(false, 5 + heli - .1, heli), 'ruined');
  assert.equal(drop(false, 5 + heli + .1, heli), 'intact');
  assert.equal(drop(true, 0, 5.76), 'ruined');
  assert.equal(drop(true, 7.4, 5.76), 'ruined');
  assert.equal(drop(true, 7.6, 5.76), 'intact', '전투기는 피격 반지름과 상관없이 2.5m다');
  assert.deepEqual(collapsed.map(([, mode]) => mode), ['shatter', 'shatter', 'shatter', 'shatter']);
  crushedWrecks.length = 0;
  field.ready = true;
});

test('건물 상층에 닿은 잔해는 지면으로 건너뛰지 않고 그 높이에서부터 이어 떨어진다', t => {
  const impacts = [];
  const bind = collapse => bindWreckEffects({
    spawnSprite, spawnWreckDebris,
    spawnImpactExplosion: at => impacts.push(at.y),
    buildingsVisible: () => true,
    buildingsNear: buildings.buildingsNear,
    overBuilding: buildings.overBuilding,
    collapseBuilding: collapse,
    heightAt: sampleTerrainHeight,
    crashed: () => {},
  });
  field.ready = false;
  // 무너지는 건물, 그리고 다리처럼 닿아도 그대로 남는 건물.
  for (const lasting of [false, true]) {
    let calls = 0;
    const release = bind((b, ...rest) => { calls++; if (!lasting) buildings.collapseBuilding(b, ...rest); });
    t.after(release);
    const home = { name: 'tower' + lasting, state: 'intact', x: 0, z: 0, w: 10, d: 10, baseY: 0, h: 20 };
    buildings.homes.splice(0, buildings.homes.length, home);
    const root = new T.Object3D();
    root.position.set(0, 30, 0);
    const wreck = { root, isFallingAir: true, isJet: false, crashed: false, struck: false, radius: 3.5, vel: new T.Vector3(), angVel: new T.Vector3(), smokeCd: 1, holdDur: 9, fadeDur: 1, age: 0 };
    crushedWrecks.splice(0, crushedWrecks.length, wreck);
    impacts.length = 0;
    for (let i = 0; i < 240 && !calls; i++) updateVFX(1 / 60);
    assert.ok(root.position.y > 15, String(root.position.y));
    assert.equal(wreck.crashed, false);
    assert.equal(impacts.length, 1);
    let last = root.position.y;
    for (let i = 0; i < 240 && !wreck.crashed; i++) {
      updateVFX(1 / 60);
      if (!wreck.crashed) assert.ok(last - root.position.y < 1, `${last} -> ${root.position.y}`);
      last = root.position.y;
    }
    assert.equal(wreck.crashed, true);
    assert.equal(root.position.y, .72);
    assert.equal(calls, 1);
    assert.equal(impacts.length, 2, '닿은 자리와 땅에서 한 번씩 터진다');
    release();
  }
  crushedWrecks.length = 0;
  field.ready = true;
});
