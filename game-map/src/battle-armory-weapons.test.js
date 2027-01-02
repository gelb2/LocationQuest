// 정본: [무장고](../../design/BATTLE-CANON.md#무장고)
// 수치를 무기 목록(catalog.js)으로 옮기기 전의 전투 결과를 그대로 박아 둔다. 발사 속도·포구 위치·중력·수명·직격·살상반경·건물 피해가 달라지면 실패한다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from 'three';

globalThis.location = { search: '?battle' };
const { late } = await import('../../game-mode/src/late.js');
await import('../../game-mode/src/field/hook.js');
delete globalThis.location;
const data = source => 'data:text/javascript,' + encodeURIComponent(source);
const three = import.meta.resolve('three');
const log = data('export const fired = [], shot = [], hurt = [], built = [], burst = []');
const { fired, shot, hurt, built, burst } = await import(log);

const combat = new Map([
  ['../compat/three.js', three],
  ['../audio/index.js', data('export const audio = { playAGLShot() {}, playHmgShot() {}, playCramFire() {}, playKashtanFire() {}, playMissileLaunch() {}, playFlameBurst() {} }')],
  ['../scene.js', data('export const scene = null')],
  ['../world/terrain.js', data('export const sampleTerrainHeight = () => 0')],
  ['../tank/hull.js', data(`import { Group } from '${three}'; export const tankRoot = new Group();`)],
  ['../tank/modules.js', data('export const weaponModules = []')],
  ['../weapons/guns.js', data(`import { fired } from '${log}'; export const matchesTargetMode = () => true, turretModes = {};
    export const spawnProjectile = o => fired.push([o.kind, +o.vel.length().toFixed(3), ...o.pos.toArray().map(v => +v.toFixed(3))]);`)],
  ['../world/buildings.js', data('export const debris = []')],
  ['../effects/spawn.js', data(`import { fired } from '${log}'; import { Vector3 } from '${three}';
    export const brassCasingMat = null, steelCasingMat = null, spawnImpactExplosion = null, spawnShellCasing = () => {}, spawnSprite = () => {};
    const stream = { from: new Vector3(), pos: new Vector3(), vel: new Vector3(), emitVel: new Vector3() };
    export const takeFlame = () => stream;
    export const flameStreams = { push: s => fired.push(['flame', +s.vel.length().toFixed(3), ...s.pos.toArray().map(v => +v.toFixed(3)), +s.life.toFixed(3)]) };`)],
]);
const guns = new Map([
  ['../compat/three.js', three],
  ['./projectile-pool.js', data(`import { shot } from '${log}'; export const projectileCapacity = { podMissile: 8 };
    export const createProjectilePool = () => ({ fire: (kind, pos, vel, fromEnemy, owner, grav, maxLife) => shot.push([kind, grav, maxLife]), inventory: null, dispose() {} });`)],
  ['../audio/index.js', data('export const audio = {}')],
  ['../scene.js', data(`import { Scene } from '${three}'; export const scene = new Scene(), camera = null;`)],
  ['../tank/hull.js', data('export const barrels = [], muzzleFlashes = [], podTubeCells = [], rightMissilePod = null, turretYaw = null')],
  ['../effects/spawn.js', data('export const projectiles = [], brassCasingMat = {}, spawnSprite = () => {}, spawnShellCasing = () => {}')],
]);
const update = new Map([
  ['../compat/three.js', three],
  ['../audio/index.js', data('export const audio = { playBulletHit() {}, playImpactExplosion() {}, playBulletWhiz() {}, playArmorRicochet() {}, lib: {} }')],
  ['../scene.js', data('export const scene = null')],
  ['../world/terrain.js', data('export const sampleTerrainHeight = () => -100')],
  ['../tank/hull.js', data(`import { Group } from '${three}'; export const tankRoot = new Group();`)],
  ['../world/buildings.js', data(`import { built } from '${log}';
    export const concreteDebris = [], destructibleBuildings = [], fallingTiers = [], fracturedChunks = [], homes = [], refBuildings = { visible: true },
      buildingGap = () => 0, buildingsNear = () => homes, damageBuilding = (b, d) => built.push(d), spawnBuildingDebris = () => {}, spawnFloorDust = () => {},
      overBuilding = () => true, collapseBuilding = () => {};`)],
  ['./spawn.js', data(`import { burst } from '${log}'; export const flameStreams = [], groundFires = [], igniteGround = () => {}, projectiles = [], releaseCasingAt = () => {}, releaseFireAt = i => groundFires.splice(i, 1),
    releaseFlameAt = i => flameStreams.splice(i, 1), releaseSpriteAt = () => {}, shellCasings = [], spawnImpactExplosion = (p, s) => burst.push(s), spawnSprite = () => {}, sweepSprites = () => {}, vfxParticles = [];`)],
  ['../enemies/wrecks.js', data('export const retireHull = () => {}')],
  ['../weapons/guns.js', data('export const fireSalvo = null, matchesTargetMode = () => true')],
  ['../weapons/projectile-pool.js', data('export const releaseProjectileAt = (list, i) => list.splice(i, 1)')],
  ['../enemies/assets.js', data('export const crushedWrecks = [], enemies = [], enemyGroup = null')],
  ['../enemies/combat.js', data(`import { hurt } from '${log}'; export const damageEnemy = (e, d) => hurt.push([e.id, d]), fireSecondaryWeapons = null, spawnWreckDebris = () => {},
    getEnemyAimPos = (e, out) => out.copy(e.root.position);`)],
]);
const hook = registerHooks({ resolve(id, context, next) {
  const from = context.parentURL ?? '';
  const stubs = from.endsWith('/field/secondary.js') ? combat : /\/(?:weapons\/guns|field\/player-start)\.js$/.test(from) ? guns : /\/effects\/(collapse|falling-wrecks|flames|particles|shot-flight|shot-hit|update)\.js$/.test(from) ? update : undefined;
  return stubs?.has(id) ? { shortCircuit: true, url: stubs.get(id) } : next(id, context);
} });
test.after(() => hook.deregister());
globalThis.document ??= { getElementById: () => ({ classList: { add() {}, remove() {} }, style: {} }), querySelectorAll: () => [] };

// 무기 목록으로 옮기기 전(develop 7b9ba7ec9)의 코드에서 뽑은 값이다. 화염의 속도는 사거리 40.8m의 값이다.
const EXPECTED_FIRE = {"agl":[["grenade",36.761,0,0.7,1.55]],"hmg":[["tracer",96.003,0.22,0.45,2.65]],"cram":[["tracer",162.001,0,0.79,2.05]],"kashtan":[["tracer",142.001,-0.64,0.45,1.72],["tracer",142.001,0.64,0.45,1.72],["missile",86,1.02,0.8,0.5]],"flamer":[["flame",101.5,0,0.6,2.15,0.69]]};
const EXPECTED_FLIGHT = [["main",-11.5,2.85],["podMissile",0,4.8],["grenade",-18,2.4],["enemyShell",-9.8,2.85],["missile",2.5,2.1],["enemyRocket",-1.8,2.1],["tracer",-2.5,1.1],["enemyTracer",-2.5,1.1]];
const EXPECTED_HITS = {"main":{"direct":{"hurt":[["a",95]],"built":[],"burst":[1]},"jet":{"hurt":[["j",95]],"built":[],"burst":[1]},"splash":{"hurt":[["a",95],["in",65]],"built":[],"burst":[1]},"wall":{"hurt":[],"built":[155,95],"burst":[1]}},"podMissile":{"direct":{"hurt":[["a",68]],"built":[],"burst":[0.78]},"jet":{"hurt":[["j",80]],"built":[],"burst":[0.78]},"splash":{"hurt":[["a",68],["in",42]],"built":[],"burst":[0.78]},"wall":{"hurt":[],"built":[95],"burst":[0.78]}},"missile":{"direct":{"hurt":[["a",18]],"built":[],"burst":[0.55]},"jet":{"hurt":[["j",42]],"built":[],"burst":[0.55]},"splash":{"hurt":[["a",18],["in",6]],"built":[],"burst":[0.55]},"wall":{"hurt":[],"built":[20],"burst":[0.55]}},"grenade":{"direct":{"hurt":[["a",6]],"built":[],"burst":[0.42]},"jet":{"hurt":[["j",6]],"built":[],"burst":[0.42]},"splash":{"hurt":[["a",6],["in",4]],"built":[],"burst":[0.42]},"wall":{"hurt":[],"built":[12],"burst":[0.42]}},"tracer":{"direct":{"hurt":[["a",1.5]],"built":[],"burst":[]},"jet":{"hurt":[["j",4.5]],"built":[],"burst":[]},"splash":{"hurt":[["a",1.5]],"built":[],"burst":[]},"wall":{"hurt":[],"built":[2],"burst":[]}}};
const EXPECTED_FLAME = {"light":[["light",3.2]],"heavy":[["heavy",1.8]],"air":[["air",2]],"wall":[4.5],"ground":[["light",2.4],["heavy",1.1]]};

test('부포가 쏘는 탄의 종류·속도·포구 위치가 그대로다', async t => {
  const { fireSingleSecondary } = await import('../../game-mode/src/field/secondary.js');
  t.mock.method(Math, 'random', () => .5);
  const seen = {};
  for (const id of ['agl', 'hmg', 'cram', 'kashtan', 'flamer']) {
    fired.length = 0;
    const mod = new T.Object3D(), head = new T.Object3D();
    mod.add(head); mod.userData = { id, head };
    fireSingleSecondary(mod, new T.Vector3(0, .55, 60), id === 'kashtan', null);
    seen[id] = structuredClone(fired);
  }
  assert.deepEqual(seen, EXPECTED_FIRE);
});

test('탄 종류마다 중력과 수명이 그대로다', async t => {
  await import('../../game-mode/src/field/player-start.js');
  const { configureFire, firePort } = await import('../../game-mode/src/weapons/fire-port.js');
  const previousFire = firePort;
  t.after(() => configureFire(previousFire));
  configureFire({
    ...await import(guns.get('../effects/spawn.js')),
    ...await import(guns.get('../audio/index.js')),
  });
  const api = await import('../../game-mode/src/weapons/guns.js');
  const pool = api.prepareProjectiles();
  for (const kind of ['main', 'podMissile', 'grenade', 'enemyShell', 'missile', 'enemyRocket', 'tracer', 'enemyTracer'])
    api.spawnProjectile({ pos: new T.Vector3(), vel: new T.Vector3(1, 0, 0), kind });
  pool.dispose();
  assert.deepEqual(shot, EXPECTED_FLIGHT);
  assert.deepEqual([api.POD_MAX_GAUGE, api.POD_RECHARGE_RATE, api.turretModes], [4, .36, { main: 'both', pod: 'both', turret_front: 'both', turret_left: 'ground', turret_rear: 'both', hull_left: 'ground', hull_right: 'both' }]);
});

test('직격 피해·살상반경·건물 피해가 그대로다', async () => {
  const { updateVFX } = await import('../../game-mode/src/effects/update.js');
  const { projectiles } = await import(update.get('./spawn.js'));
  const { enemies } = await import(update.get('../enemies/assets.js'));
  const { homes } = await import(update.get('../world/buildings.js'));
  const unit = (id, x, kind = 'light', isJet = false) => { const root = new T.Object3D(); root.position.set(x, 10, 0); return { id, kind, isJet, radius: 1, aimY: 0, alive: true, root }; };
  const run = (kind, set) => {
    const grp = new T.Object3D(); grp.position.set(0, 10, 0);
    projectiles.length = 0; enemies.length = 0; homes.length = 0; hurt.length = built.length = burst.length = 0;
    set();
    projectiles.push({ kind, grp, vel: new T.Vector3(.001, 0, 0), age: 0, maxLife: 9, grav: 0, fromEnemy: false, homingTarget: null, targetMode: 'both', prevTargetDist: null, speed: 0, nearest: Infinity, whizzed: false });
    updateVFX(1e-6);
    return { hurt: structuredClone(hurt), built: [...built], burst: [...burst] };
  };
  const seen = {};
  for (const kind of ['main', 'podMissile', 'missile', 'grenade', 'tracer']) {
    // 직격한 적 하나와, 반경 안팎 0.05m 에 선 적 둘.
    const reach = { main: 8.5, podMissile: 6.5, missile: 5, grenade: 4.2, tracer: 3 }[kind];
    seen[kind] = {
      direct: run(kind, () => enemies.push(unit('a', 0))),
      jet: run(kind, () => enemies.push(unit('j', 0, 'air', true))),
      splash: run(kind, () => enemies.push(unit('a', 0), unit('in', reach - .05), unit('out', reach + .05))),
      wall: run(kind, () => homes.push({ state: 'intact', x: 0, z: 0, baseY: 0, h: 20, w: 4, d: 4 }, ...kind === 'main' ? [{ state: 'intact', x: 9, z: 0, baseY: 0, h: 9, w: 4, d: 4 }] : [])),
    };
  }
  assert.deepEqual(seen, EXPECTED_HITS);
});

test('화염의 직격·바닥 불 피해와 건물 피해가 그대로다', async () => {
  const { updateVFX } = await import('../../game-mode/src/effects/update.js');
  const { flameStreams, groundFires } = await import(update.get('./spawn.js'));
  const { enemies } = await import(update.get('../enemies/assets.js'));
  const { homes } = await import(update.get('../world/buildings.js'));
  const unit = (id, x, kind) => { const root = new T.Object3D(); root.position.set(x, 10, 0); return { id, kind, radius: 1, alive: true, root }; };
  const stream = () => ({ from: new T.Vector3(0, 10, 0), pos: new T.Vector3(0, 10, 0), vel: new T.Vector3(), emitPos: new T.Vector3(), emitVel: new T.Vector3(), offset: new T.Vector3(), age: 0, life: 9, emitAcc: 0 });
  const seen = {};
  for (const kind of ['light', 'heavy', 'air']) {
    enemies.length = homes.length = hurt.length = 0;
    enemies.push(unit(kind, 0, kind)); flameStreams.push(stream());
    updateVFX(1e-6);
    seen[kind] = structuredClone(hurt);
  }
  enemies.length = homes.length = hurt.length = built.length = 0;
  homes.push({ state: 'intact', x: 0, z: 0, baseY: 0, h: 20, w: 4, d: 4 }); flameStreams.push(stream());
  updateVFX(1e-6);
  seen.wall = [...built];
  homes.length = 0;
  enemies.push(unit('light', 3.15, 'light'), unit('heavy', 0, 'heavy'), unit('out', 3.25, 'light'), unit('air', 0, 'air'));
  groundFires.push({ x: 0, y: 10, z: 0, life: 9, acc: 0, dmgAcc: .25, emitPos: new T.Vector3(), emitVel: new T.Vector3() });
  updateVFX(1e-6);
  seen.ground = structuredClone(hurt);
  groundFires.length = 0;
  assert.deepEqual(seen, EXPECTED_FLAME);
});

test('수명이 끝난 탄은 시한신관만 터진다', async t => {
  const { updateVFX } = await import('../../game-mode/src/effects/update.js');
  const { HITS } = await import('../../game-mode/src/weapons/catalog.js');
  const { projectiles } = await import(update.get('./spawn.js'));
  const { enemies } = await import(update.get('../enemies/assets.js'));
  const { homes } = await import(update.get('../world/buildings.js'));
  const kept = late.airburst, fused = [];
  late.airburst = kind => { fused.push(kind); return true; };
  t.after(() => { late.airburst = kept; projectiles.length = enemies.length = homes.length = 0; });
  // 적은 닿는 거리 밖, 둘레 피해 안에 선다. 건물은 탄 밑에 있어 둘레 피해만 받을 수 있다.
  const expire = (kind, x = 4, fromEnemy = false) => {
    projectiles.length = enemies.length = homes.length = hurt.length = built.length = burst.length = fused.length = 0;
    const root = new T.Object3D(), grp = new T.Object3D();
    root.position.set(x, 10, 0); grp.position.set(0, 10, 0);
    enemies.push({ id: 'a', kind: 'light', radius: 1, aimY: 0, alive: true, root });
    homes.push({ state: 'intact', x: 0, z: 0, baseY: 0, h: 2, w: 4, d: 4 });
    projectiles.push({ kind, grp, vel: new T.Vector3(.001, 0, 0), age: 9, maxLife: 9, grav: 0, fromEnemy, homingTarget: null, targetMode: 'both', prevTargetDist: null, speed: 0, nearest: Infinity, whizzed: false });
    updateVFX(1e-6);
    assert.equal(projectiles.length, 0, `${kind} 반납`);
  };
  for (const [kind, fromEnemy] of [['main'], ['podMissile'], ['missile'], ['grenade'], ['losat'], ['autocannon30'], ['mortar120'], ['tracer'], ['locaasDart'], ['harop'], ['enemyShell', true], ['enemyRocket', true], ['enemyTracer', true]]) {
    expire(kind, 4, fromEnemy);
    assert.deepEqual({ hurt, built, burst, fused }, { hurt: [], built: [], burst: [], fused: [] }, kind);
  }
  for (const kind of ['flak20', 'mlrs']) {
    expire(kind);
    assert.deepEqual(fused, [kind]);
    assert.deepEqual(hurt, [['a', HITS[kind].splash]], kind);
  }
  assert.ok(built.length, '6연장 로켓의 건물 둘레 피해');
  expire('main', 0);
  assert.deepEqual([hurt, burst], [[['a', 95]], [1]]);
});
