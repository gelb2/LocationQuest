// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 화염방사기는 발사를 시작하는 거리와 직격 피해가 들어가는 거리가 같다. 실제 발사와 불줄기 갱신 함수를 부른다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from 'three';
import { WEAPON_CATALOG } from '../../game-mode/src/weapons/catalog.js';

globalThis.location = { search: '?battle' };
await import('../../game-mode/src/field/hook.js');
delete globalThis.location;
const data = source => 'data:text/javascript,' + encodeURIComponent(source);
const three = import.meta.resolve('three');
const log = data('export const hurt = [], flameStreams = []');
const { hurt, flameStreams } = await import(log);
const spawn = data(`import { flameStreams } from '${log}'; import { Vector3 } from '${three}';
  export { flameStreams };
  export const groundFires = [], igniteGround = () => {}, projectiles = [], shellCasings = [], vfxParticles = [],
    releaseCasingAt = () => {}, releaseFireAt = () => {}, releaseFlameAt = i => flameStreams.splice(i, 1), releaseSpriteAt = () => {},
    spawnImpactExplosion = () => {}, spawnShellCasing = () => {}, spawnSprite = () => {}, brassCasingMat = null, steelCasingMat = null,
    takeFlame = () => ({ from: new Vector3(), pos: new Vector3(), vel: new Vector3(), emitPos: new Vector3(), emitVel: new Vector3(), offset: new Vector3(), age: 0, emitAcc: 0 });`);
const assets = data('export const enemies = [], CRUSHER_LEVEL = 0, FCS_SPECS = {}, applyScorchedWreckMaterials = null, crushedWrecks = [], detachAndFlingTurret = null, enemyGroup = null, wreckMatHeavy = null, wreckMatLight = null, wreckScrapGeo = null');
const { enemies } = await import(assets);
const common = [
  ['../compat/three.js', three],
  ['../scene.js', data('export const scene = null')],
  ['../world/terrain.js', data('export const sampleTerrainHeight = () => 0')],
  ['../tank/hull.js', data(`import { Group } from '${three}'; export const tankRoot = new Group();`)],
];
const combat = new Map([...common,
  ['../audio/index.js', data('export const audio = { playFlameBurst() {} }')],
  ['../tank/modules.js', data('export const weaponModules = []')],
  ['../weapons/guns.js', data('export const matchesTargetMode = () => true, weaponTargetModes = {}, spawnProjectile = () => {}')],
  ['../world/buildings.js', data('export const debris = []')],
  ['../effects/spawn.js', spawn],
  ['./assets.js', assets],
  ['./meshes.js', data('export const addEnemyInstance = null')],
  ['./wrecks.js', data('export const knockOut = null, retireHull = null')],
  ['./jets.js', data('export const clearOrdnance = null, spawnFighterJetSortie = null')],
]);
const update = new Map([...common,
  ['../audio/index.js', data('export const audio = {}')],
  ['../world/buildings.js', data('export const concreteDebris = [], destructibleBuildings = [], fallingTiers = [], fracturedChunks = [], refBuildings = { visible: false }, buildingGap = () => 0, buildingsNear = () => [], damageBuilding = () => {}, spawnBuildingDebris = () => {}, spawnFloorDust = () => {}, overBuilding = () => false, collapseBuilding = () => {}')],
  ['./spawn.js', spawn],
  ['../enemies/wrecks.js', data('export const retireHull = () => {}')],
  ['../weapons/guns.js', data('export const fireSalvo = null, matchesTargetMode = () => true')],
  ['../weapons/projectile-pool.js', data('export const releaseProjectileAt = () => {}')],
  ['../enemies/assets.js', assets],
  ['../enemies/combat.js', data(`import { hurt } from '${log}'; export const damageEnemy = (e, d) => hurt.push(d), fireSecondaryWeapons = null, spawnWreckDebris = () => {}, getEnemyAimPos = (e, out) => out.set(e.root.position.x, e.root.position.y + e.aimY, e.root.position.z);`)],
]);
registerHooks({ resolve(id, context, next) {
  const from = context.parentURL ?? '';
  const stubs = from.endsWith('/enemies/combat.js') ? combat : /\/effects\/(collapse|falling-wrecks|flames|particles|shot-flight|shot-hit|update)\.js$/.test(from) ? update : undefined;
  return stubs?.has(id) ? { shortCircuit: true, url: stubs.get(id) } : next(id, context);
} });
globalThis.document ??= { getElementById: () => ({ classList: { add() {}, remove() {} }, style: {} }), querySelectorAll: () => [] };
const { fireSingleSecondary } = await import('../../game-mode/src/enemies/combat.js');
const { updateVFX } = await import('../../game-mode/src/effects/update.js');

const range = WEAPON_CATALOG.flamer.maxRangeM;
// 자리의 높이(m): 차체 스폰슨, 포탑 상판, 포탑 후방.
const slots = [3.85, 6.55, 6.83];
// 기종의 맞는 반지름, 겨누는 높이, 뜬 높이.
const units = { light: [2.7, 1.45, 0], heavy: [3.5, 1.75, 0], air: [3.52, .22, 17] };

function flamer(height) {
  const mod = new T.Object3D(), head = new T.Object3D();
  mod.position.y = height; head.position.y = .16; mod.add(head); mod.userData = { id: 'flamer', head };
  mod.updateMatrixWorld(true);
  return mod;
}
/** 화력관제가 재는 점에서 `distance` 떨어진 적. */
function enemy(kind, height, distance) {
  const [radius, aimY, y] = units[kind], root = new T.Object3D();
  root.position.set(0, y, Math.sqrt(distance ** 2 - (height + .75 - y) ** 2));
  return { kind, radius, aimY, alive: true, root };
}
function shoot(mod, target, engaged = null) {
  fireSingleSecondary(mod, new T.Vector3(0, target.root.position.y + target.aimY, target.root.position.z), false, engaged);
}
/** `flee`: 쏜 뒤 표적이 똑바로 달아나는 속도(m/s). */
function damaged(height, kind, distance, step, flee = 0) {
  const target = enemy(kind, height, distance);
  enemies.length = hurt.length = flameStreams.length = 0;
  enemies.push(target);
  shoot(flamer(height), target, flee ? target : null);
  while (flameStreams.length) { target.root.position.z += flee * step; updateVFX(step); }
  return hurt.length > 0;
}

test('사거리는 34m에서 20% 늘린 40.8m다', () => assert.equal(range, +(34 * 1.2).toFixed(1)));

test('사거리 안의 표적은 자리·기종·프레임 속도와 흩어짐이 달라도 불줄기에 맞는다', t => {
  let random = 0;
  t.mock.method(Math, 'random', () => random);
  const missed = [];
  for (const step of [1 / 120, 1 / 60, 1 / 30, .05]) for (random of [0, .5, .999]) for (const height of slots) for (const kind in units) {
    for (const distance of [14, 25, 34, 38, range - .05]) if (!damaged(height, kind, distance, step)) missed.push([step, random, height, kind, distance]);
  }
  assert.deepEqual(missed, []);
});

test('사거리 밖의 표적은 불줄기가 직격 피해를 주지 않는다', t => {
  let random = 0;
  t.mock.method(Math, 'random', () => random);
  const hit = [];
  for (const step of [1 / 60, .05]) for (random of [0, .5, .999]) for (const height of slots) for (const kind in units) {
    for (const distance of [range + .05, range + 2, range + 5]) if (damaged(height, kind, distance, step)) hit.push([step, random, height, kind, distance]);
  }
  assert.deepEqual(hit, []);
});

test('쏜 표적이 불줄기가 나는 동안 달아나 사거리 선을 넘어도 흩어진 세 줄기 가운데 둘 이상이 맞는다', t => {
  let random = 0;
  t.mock.method(Math, 'random', () => random);
  const missed = [];
  for (const step of [1 / 120, 1 / 60, 1 / 30]) for (const height of slots) for (const kind of ['light', 'heavy']) {
    for (const flee of [4, 7]) for (const distance of [38, 39.5, range - .05]) {
      let hits = 0;
      for (random of [0, .5, .999]) if (damaged(height, kind, distance, step, flee)) hits++;
      if (hits < 2) missed.push([step, height, kind, flee, distance, hits]);
    }
  }
  assert.deepEqual(missed, []);
});

test('다섯 문이 함께 쏴도 살아 있는 불줄기는 풀 64개를 넘지 않는다', t => {
  t.mock.method(Math, 'random', () => .5);
  const cd = WEAPON_CATALOG.flamer.fireIntervalS;
  for (const kind of ['light', 'air']) for (const fps of [30, 60, 90, 120, 144]) {
    const guns = [3.85, 3.85, 6.55, 6.55, 6.83].map(height => ({ mod: flamer(height), target: enemy(kind, height, range - .05), wait: 0 }));
    enemies.length = flameStreams.length = 0; // 맞지 않고 끝까지 나는 가장 긴 경우
    let most = 0;
    for (let frame = 0; frame < fps * 3; frame++) {
      for (const gun of guns) { gun.wait = Math.max(0, gun.wait - 1 / fps); if (gun.wait <= 0) { shoot(gun.mod, gun.target); gun.wait = cd; } }
      most = Math.max(most, flameStreams.length);
      updateVFX(1 / fps);
    }
    assert.ok(most <= 64, `${kind} ${fps}fps ${most}`);
  }
});
