// 정본: [지도 전투](../../design/BATTLE-CANON.md)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from 'three';

// Vite의 지도 연결과 같은 장면·재질을 쓴다. 입력, 오디오, 전투 상대만 격리한다.
const assets = `export const crushedWrecks = [], enemies = [], enemyGroup = null,
  CRUSHER_LEVEL = 0, FCS_SPECS = {}, applyScorchedWreckMaterials = null, detachAndFlingTurret = null,
  wreckMatHeavy = null, wreckMatLight = null, wreckScrapGeo = null`;
const stubs = new Map([
  ['../audio/index.js', 'export const audio = { playCasingDrop() {}, playFlameBurst() {}, playImpactExplosion() {} }'],
  ['../world/terrain.js', 'export const floor = { y: 0, asked: 0 }; export const sampleTerrainHeight = () => { floor.asked++; return floor.y; }'],
  ['../tank/hull.js', 'export const tankRoot = {}'],
  ['../tank/steering.js', 'export const steeringPolicy = {}'],
  ['../enemies/wrecks.js', 'export const knockOut = null, retireHull = null'],
  ['../tank/modules.js', 'export const weaponModules = []'],
  ['../weapons/guns.js', 'export const fireSalvo = null, matchesTargetMode = null, turretModes = {}, spawnProjectile = null'],
  ['../enemies/assets.js', assets], ['./assets.js', assets],
  ['./meshes.js', 'export const addEnemyInstance = null'],
  ['./jets.js', 'export const freeFallBombs = [], clearOrdnance = () => {}, spawnFighterJetSortie = null'],
  ['../world/buildings.js', `export const concreteDebris = [], destructibleBuildings = [], fallingTiers = [], fracturedChunks = [], debris = [],
    buildingGap = null, buildingsNear = () => [refBuildings.target], collapseBuilding = null, overBuilding = () => true,
    damageBuilding = (b, amount, p, v) => b.hits.push([amount, p.toArray(), v.toArray()]),
    refBuildings = {visible: false}, spawnBuildingDebris = null, spawnFloorDust = null`],
]);
const labScene = 'data:text/javascript,' + encodeURIComponent(`import { Scene } from '${import.meta.resolve('three')}'; export const scene = new Scene()`);
async function load(lab = false) {
  globalThis.location = { search: '?battle&seed=42' };
  const ctx = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}, beginPath() {}, arc() {}, fill() {} };
  globalThis.document = { createElement: () => ({ getContext: () => ctx }), getElementById: () => ({}) };
  const hook = registerHooks({ resolve(id, context, next) {
    if (context.parentURL?.includes('/game-mode/src/effects/') || context.parentURL?.includes('/game-mode/src/enemies/') || /\/field\/(secondary|enemy-impact)\.js$/.test(context.parentURL ?? '')) {
      if (lab && id === '../scene.js') return { shortCircuit: true, url: labScene };
      if (lab && id === '../late.js') return { shortCircuit: true, url: 'data:text/javascript,export const late = {}' };
      if (lab && (id === './spawn.js' || id.startsWith('./') && context.parentURL.includes('/effects/'))) return { shortCircuit: true, url: new URL(id + '?lab', context.parentURL).href };
      if (stubs.has(id)) return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(stubs.get(id)) };
      if (id === '../scene.js') return next(new URL('./battle/scene.js', import.meta.url).href, context);
      if (id === '../compat/three.js') return next(new URL('./render/three.js', import.meta.url).href, context);
    }
    return next(id, context);
  } });
  try {
    if (lab) return await Promise.all([import(labScene), import('../../game-mode/src/effects/spawn.js?lab'), import('../../game-mode/src/effects/update.js?lab')]);
    return await Promise.all([
      import('./battle/scene.js'), import('../../game-mode/src/effects/spawn.js'), import('../../game-mode/src/effects/update.js'),
      import('../../game-mode/src/field/secondary.js'), import('../../game-mode/src/field/enemy-impact.js'),
    ]);
  } finally {
    hook.deregister();
    delete globalThis.document;
    delete globalThis.location;
  }
}
const [{ scene, batches, sprites, camera }, fx, { updateVFX }, { fireSingleSecondary }, { enemyImpact }] = await load();
const { field } = await import('../../game-mode/src/field/hook.js');
const { bindEnemyRules } = await import('../../game-mode/src/enemies/rule-ports.js');
test.after(bindEnemyRules({
  state: { position: e => e.root.position, onDamage: fraction => field.onDamage?.(fraction) },
  impact: enemyImpact,
}));
const stub = id => import('data:text/javascript,' + encodeURIComponent(stubs.get(id)));
const { enemies } = await stub('./assets.js'), { refBuildings } = await stub('../world/buildings.js');
const { vfxParticles, shellCasings, brassCasingMat, steelCasingMat, casingGeo, effectPoolCounts } = fx;
for (const mat of [brassCasingMat, steelCasingMat]) for (const cast of [false, true]) batches.reserve(casingGeo, mat, 256, cast);
const pos = new T.Vector3(1, 2, -6), vel = new T.Vector3(2, 3, 4);
const stock = 260 + 360; // 보통 입자와 6연장 로켓의 입자
const puff = { pos, vel, color: 0x472416, life: 1, size0: 2, size1: 4 };
const shot = { pos, vel, radius: .04, length: .22 };
function open(t, apart = false) {
  scene.batching = !apart;
  const close = fx.prepareBattleEffects(sprites, apart);
  t.after(close);
  return close;
}

test('첫 사용 전에 준비하고, 지연·바람·색 전환이 끝난 자리의 상태와 외형을 함께 재사용한다', t => {
  open(t);
  assert.deepEqual(effectPoolCounts().sprites, { size: 260, capacity: 260, free: 260, active: 0, peak: 0, acquire: 0, release: 0, overflow: 0 });
  const wind = new T.Vector3(4, 0, 1);
  const cloud = { ...puff, wind, colorEnd: 0x742237, useCloud: true, additive: true, peakSize: 5, delay: .2, rotVel: 4 };
  fx.spawnSprite(cloud);
  const [p] = vfxParticles, { sp, colorStart, colorEnd, wind: drift, vel: speed } = p;
  assert.notEqual(p.vel, vel);
  assert.notEqual(sp.position, pos);
  assert.equal(sp.vel, speed);
  assert.notEqual(wind, drift);
  assert.equal(colorEnd.r, 0x74 / 255);
  assert.equal(sp.material.map, fx.cloudTex);
  assert.equal(sp.material.blending, T.AdditiveBlending);
  updateVFX(.1);
  assert.equal(sp.visible, false);
  assert.equal(p.age, 0);
  updateVFX(.1);
  sprites.sync(camera);
  assert.equal(sprites.count, 1);
  assert.equal(sp.visible, true);
  assert.deepEqual(vel.toArray(), [2, 3, 4]);
  assert.deepEqual(pos.toArray(), [1, 2, -6]);
  updateVFX(1);
  assert.equal(sp.material.map, null);
  assert.equal(sp.vel, undefined);
  assert.equal(sprites.count, 0);
  fx.spawnSprite(puff);
  assert.equal(vfxParticles[0], p);
  assert.equal(p.sp, sp);
  assert.equal(p.vel, speed);
  assert.deepEqual(p.vel, vel);
  assert.equal(sp.material.rotation, 0);
  assert.equal(sp.material.map, fx.softTex);
  assert.equal(sp.material.blending, T.NormalBlending);
  assert.equal(sp.material.opacity, .78);
  assert.equal(sp.material.color.r, 0x47 / 255);
  assert.deepEqual([p.age, p.delay, p.rotVel, p.peakSize, p.wind, p.colorStart, p.colorEnd], [0, 0, 0, null, null, null, null]);
  updateVFX(1);
  fx.spawnSprite(cloud);
  assert.equal(p.colorStart, colorStart);
  assert.equal(p.colorEnd, colorEnd);
  assert.equal(p.wind, drift);
});

test('261번째는 가장 오래된 한 자리만 교체하고 그리기와 만료 뒤에 전부 돌려준다', t => {
  open(t);
  const add = t.mock.method(scene, 'add'), remove = t.mock.method(scene, 'remove');
  const register = t.mock.method(sprites, 'add'), detach = t.mock.method(sprites, 'remove');
  for (let i = 0; i < 260; i++) fx.spawnSprite(puff);
  const [oldest, second] = vfxParticles;
  fx.spawnSprite({ ...puff, size0: 6 });
  assert.equal(vfxParticles.at(-1), oldest);
  assert.equal(vfxParticles[0], second);
  assert.equal(new Set(vfxParticles).size, 260);
  assert.equal(effectPoolCounts().sprites.free, 0);
  sprites.sync(camera);
  assert.equal(sprites.count, 260);
  assert.equal(sprites.mesh.geometry.attributes.place.getW(259), 6);
  updateVFX(2);
  assert.deepEqual(effectPoolCounts().sprites, { size: 260, capacity: 260, free: 260, active: 0, peak: 260, acquire: 261, release: 261, overflow: 1 });
  assert.equal(add.mock.callCount() + remove.mock.callCount(), 0);
  assert.equal(register.mock.callCount() + detach.mock.callCount(), 0);
  assert.equal(sprites.mesh.visible, false);
});

test('스프라이트 등록과 정렬 공간을 재사용하고 다른 전투의 칸을 남겨 둔다', t => {
  const register = t.mock.method(sprites, 'add'), detach = t.mock.method(sprites, 'remove');
  // 공용 장면은 탄피를 뺄 때도 먼저 스프라이트인지 묻는다. 실제 반납한 것만 센다.
  const returned = () => detach.mock.calls.filter(call => call.result === true).length;
  const close = open(t);
  assert.equal(register.mock.callCount(), stock);
  const { place } = sprites.mesh.geometry.attributes;
  const sizes = () => Array.from({ length: sprites.count }, (_, i) => place.getW(i));
  for (const [size0, z] of [[1, -4], [2, -9], [3, -6], [4, -9], [5, 7]]) {
    fx.spawnSprite({ ...puff, pos: new T.Vector3(0, 0, z), size0 });
  }
  sprites.sync(camera);
  assert.deepEqual(sizes(), [2, 4, 3, 1]);
  const range = place.updateRanges[0], first = vfxParticles[1];
  fx.releaseSpriteAt(1);
  fx.spawnSprite({ ...puff, pos: new T.Vector3(0, 0, -9), size0: 6 });
  assert.equal(vfxParticles.at(-1), first);
  sprites.sync(camera);
  assert.deepEqual(sizes(), [4, 6, 3, 1]);
  assert.equal(place.updateRanges[0], range);
  assert.equal(register.mock.callCount(), stock);
  assert.equal(detach.mock.callCount(), 0);
  const finish = open(t);
  fx.spawnSprite({ ...puff, size0: 8 });
  close();
  assert.equal(returned(), stock);
  sprites.sync(camera);
  assert.deepEqual(sizes(), [8]);
  assert.equal(range.count, 4);
  finish();
  assert.equal(returned(), 2 * stock);
  assert.equal(sprites.count, 0);
});

function seeded(run) {
  const random = Math.random;
  let seed = 47;
  try {
    Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    return run();
  } finally { Math.random = random; }
}

test('탄피의 재질·그림자와 이전 난수 순서를 지키고 반납 중에도 묶음 등록을 유지한다', t => {
  const close = open(t);
  const expected = seeded(() => {
    const m = new T.Mesh(casingGeo, brassCasingMat);
    m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    return [m.rotation.toArray(), [(Math.random() - .5) * 18, (Math.random() - .5) * 14, (Math.random() - .5) * 18], Math.random(), Math.random() * 2 * Math.PI, Math.random()];
  });
  assert.deepEqual(seeded(() => {
    fx.spawnShellCasing(shot);
    fx.spawnSprite({ ...puff, useCloud: true });
    const [c] = shellCasings, { sp } = vfxParticles[0];
    return [c.mesh.rotation.toArray(), c.angVel.toArray(), sp.seed, sp.material.rotation, Math.random()];
  }), expected);
  fx.spawnShellCasing({ ...shot, isHeavy: true });
  fx.spawnShellCasing({ ...shot, mat: steelCasingMat });
  const [c, heavy, steel] = shellCasings, { mesh, vel: speed, angVel } = c;
  assert.equal(mesh.geometry, casingGeo);
  assert.equal(heavy.mesh.castShadow, true);
  assert.equal(steel.mesh.material, steelCasingMat);
  assert.equal(steel.mesh.castShadow, false);
  batches.sync();
  assert.equal(batches.meshes().filter(m => m.visible && m.geometry === casingGeo).length, 3);
  updateVFX(.5);
  assert.equal(c.bounced, true);
  assert.equal(c.mesh.position.y, shot.radius + .02);
  updateVFX(4);
  assert.deepEqual(shellCasings, [heavy]);
  assert.equal(batches.has(mesh), true);
  assert.equal(mesh.visible, false);
  batches.sync();
  assert.equal(batches.meshes().filter(m => m.visible && m.geometry === casingGeo).length, 1);
  fx.spawnShellCasing(shot);
  assert.equal(shellCasings.at(-1), c);
  assert.equal(c.mesh, mesh);
  assert.equal(c.angVel, angVel);
  assert.equal(c.vel, speed);
  assert.deepEqual(c.vel, vel);
  assert.deepEqual(c.mesh.position, pos);
  assert.equal(c.bounced, false);
  assert.equal(c.age, 0);
  assert.equal(c.mesh.visible, true);
  close();
  assert.equal(batches.has(mesh), false);
  assert.equal(batches.has(heavy.mesh), false);
  assert.equal(effectPoolCounts(), undefined);
});

test('257번째 탄피는 같은 재질·그림자의 첫 자리만 교체한다. 묶음·외형을 늘리지 않는다', t => {
  open(t);
  const initial = effectPoolCounts().casings;
  const add = t.mock.method(scene, 'add'), remove = t.mock.method(scene, 'remove');
  const meshes = batches.meshes();
  assert.equal(initial.capacity, 1024);
  for (const mat of [brassCasingMat, steelCasingMat]) for (const isHeavy of [false, true]) {
    const style = { ...shot, mat, isHeavy };
    const offset = shellCasings.length;
    for (let i = 0; i < 256; i++) fx.spawnShellCasing(style);
    const first = shellCasings[offset], second = shellCasings[offset + 1];
    fx.spawnShellCasing(style);
    assert.equal(shellCasings[offset], second);
    assert.equal(shellCasings.at(-1), first);
  }
  assert.deepEqual(effectPoolCounts().casings, { size: 1024, capacity: 1024, free: 0, active: 1024, peak: 1024, acquire: 1028, release: 4, overflow: 4 });
  batches.sync();
  assert.deepEqual(batches.meshes().filter(m => m.visible && m.geometry === casingGeo).map(m => m.count), [256, 256, 256, 256]);
  assert.ok(batches.meshes().every((m, i) => meshes[i] === m));
  updateVFX(6);
  assert.deepEqual(effectPoolCounts().casings, { ...initial, peak: 1024, acquire: 1028, release: 1028, overflow: 4 });
  assert.equal(add.mock.callCount() + remove.mock.callCount(), 0);
});

test('씨앗을 지정하지 않은 발사는 탄피당 여섯 번만 뽑고, 중간 자리만 회수해 재사용한다', t => {
  open(t);
  field.seeded = false;
  t.after(() => { field.seeded = true; });
  const random = t.mock.method(Math, 'random');
  fx.spawnShellCasing(shot);
  fx.spawnShellCasing(shot);
  fx.spawnShellCasing(shot);
  assert.equal(random.mock.callCount(), 18);
  const [first, middle, last] = shellCasings;
  middle.age = middle.life - .1;
  updateVFX(.2);
  assert.equal(shellCasings.length, 2);
  assert.equal(shellCasings[0], first);
  assert.equal(shellCasings[1], last);
  fx.spawnShellCasing(shot);
  assert.equal(shellCasings.at(-1), middle);
});

test('멈춘 탄피는 바닥을 0.5초마다 한 번만 다시 보고, 얹힌 상판이 무너지면 떨어진다', async t => {
  open(t);
  const { stepCasings } = await import('../../game-mode/src/effects/particles.js');
  const { floor } = await stub('../world/terrain.js'), { ready } = field;
  field.ready = true;
  t.after(() => { field.ready = ready; floor.y = 0; });
  floor.y = 5;
  fx.spawnShellCasing({ pos: new T.Vector3(0, 5.2, 0), vel: new T.Vector3(), radius: .14, length: .86, mat: brassCasingMat, isHeavy: true });
  const [c] = shellCasings;
  for (let i = 0; i < 60; i++) stepCasings(1 / 60);
  assert.ok(c.rest > 0, '1초 안에 멈춘다');
  floor.asked = 0;
  for (let i = 0; i < 60; i++) stepCasings(1 / 60);
  assert.ok(floor.asked <= 3, `1초에 ${floor.asked}번 물었다`);
  floor.y = 0;
  for (let i = 0; i < 90; i++) stepCasings(1 / 60);
  assert.ok(c.mesh.position.y < 1, `상판이 없어진 뒤 높이 ${c.mesh.position.y}`);
});

test('등록 도중 실패하면 준비한 탄피만 빼고 기존 전투를 유지한다', t => {
  open(t);
  fx.spawnShellCasing(shot);
  const [c] = shellCasings, prior = effectPoolCounts(), added = [], add = scene.add;
  t.mock.method(scene, 'add', function (mesh) {
    added.push(mesh);
    add.call(this, mesh);
    if (added.length === 4) throw new Error('중단');
  });
  assert.throws(() => fx.prepareBattleEffects(sprites), /중단/);
  assert.equal(added.length, 4);
  assert.ok(added.every(m => !batches.has(m)));
  assert.ok(batches.has(c.mesh));
  assert.deepEqual(effectPoolCounts(), prior);
});

test('이전 전투의 종료가 새 parts 장면의 빛·탄피를 지우지 않는다', t => {
  const old = open(t), unshare = sprites.share({ cloud: {}, sun: {}, day: {} }, {});
  fx.spawnSprite(puff);
  fx.spawnShellCasing(shot);
  const first = shellCasings[0].mesh;
  const close = open(t, true), cloud = {}, noise = {}, finish = sprites.share({ cloud, sun: {}, day: {} }, noise);
  fx.spawnSprite(puff);
  fx.spawnShellCasing(shot);
  old(); unshare();
  assert.equal(batches.has(first), false);
  assert.equal(effectPoolCounts().casings.active, 1);
  assert.equal(vfxParticles.length, 1);
  assert.equal(shellCasings.length, 1);
  assert.equal(shellCasings[0].mesh.parent, scene);
  assert.ok(vfxParticles[0].sp instanceof T.Sprite);
  assert.equal(sprites.mesh.material.uniforms.cloud, cloud);
  assert.equal(sprites.mesh.material.uniforms.noise.value, noise);
  const material = vfxParticles[0].sp.material, dispose = t.mock.method(material, 'dispose');
  updateVFX(5);
  assert.equal(dispose.mock.callCount(), 0);
  fx.spawnSprite(puff);
  assert.equal(vfxParticles[0].sp.material, material);
  close(); finish();
  assert.equal(sprites.mesh.material.uniforms.cloud.value, null);
  assert.equal(sprites.mesh.material.uniforms.noise.value, null);
  assert.equal(shellCasings.length + vfxParticles.length, 0);
  assert.equal(dispose.mock.callCount(), 1);
});

test('시험실 개별 외형도 로딩 때 등록한 뒤 발사·회수 중에 장면을 바꾸지 않는다', async t => {
  const [{ scene: lab }, effects, { updateVFX: advance }] = await load(true);
  const close = effects.prepareBattleEffects(null, true);
  t.after(close);
  const add = t.mock.method(lab, 'add'), remove = t.mock.method(lab, 'remove');
  assert.equal(lab.children.length, stock + 1024);
  assert.ok(lab.children.every(o => !o.visible));
  effects.spawnSprite(puff);
  effects.spawnShellCasing(shot);
  const [{ sp }] = effects.vfxParticles, [{ mesh }] = effects.shellCasings;
  assert.ok(sp.isSprite && mesh.isMesh && sp.visible && mesh.visible);
  advance(5);
  assert.ok(!sp.visible && !mesh.visible);
  effects.spawnSprite(puff);
  effects.spawnShellCasing(shot);
  assert.equal(effects.vfxParticles[0].sp, sp);
  assert.equal(effects.shellCasings[0].mesh, mesh);
  assert.equal(add.mock.callCount() + remove.mock.callCount(), 0);
  close();
  assert.equal(lab.children.length, 0);
});

// 고정 풀 전환 직전의 위치·색·수명·속도·피해를 같은 난수열로 비교한다.
function appearance(p) {
  const { sp, vel, age, life, size0, size1, drag, grav, opacity, rotVel, peakSize, peakT, delay } = p;
  return [sp.position.toArray(), sp.scale.toArray(), sp.visible, sp.seed, sp.material.color.toArray(),
    sp.material.blending, sp.material.rotation, sp.material.opacity, vel.toArray(),
    age, life, size0, size1, drag, grav, opacity, rotVel, peakSize, peakT, delay];
}
function trackRandom(t) {
  let state = 17;
  return t.mock.method(Math, 'random', () => (state = state * 16807 % 2147483647) / 2147483647);
}

test('화염 5회의 비행·적과 외벽 충돌·점화·중첩·피해와 만료를 그대로 유지한다', t => {
  open(t);
  const { flameStreams, groundFires } = fx;
  const mod = new T.Group(), head = new T.Group();
  mod.add(head); mod.userData = { id: 'flamer', head };
  const enemy = { kind: 'light', alive: true, radius: 2, hp: 100, maxHp: 100, fill: { scale: {}, position: {} },
    barW: 1, aimY: .6, root: new T.Group(), fillMat: { color: new T.Color() } };
  const wall = { state: 'intact', baseY: 0, h: 6, hits: [] };
  enemy.root.position.set(0, 0, 3.5);
  let shots = 0;
  Object.assign(field, { ready: true, separate: [], onShot: () => shots++ });
  t.after(() => { enemies.length = 0; refBuildings.visible = field.ready = false; delete field.onShot; delete field.separate; });
  const random = trackRandom(t), hash = createHash('sha256');
  function step(dt) {
    updateVFX(dt);
    hash.update(JSON.stringify([
      flameStreams.map(f => [f.pos.toArray(), f.vel.toArray(), f.age, f.life, f.emitAcc]),
      groundFires.map(f => [f.x, f.y, f.z, f.life, f.acc, f.dmgAcc]),
      vfxParticles.map(appearance), enemy.hp, wall.hits, random.mock.callCount(), shots,
    ]));
  }
  fireSingleSecondary(mod, null);
  step(.03); step(.08); step(.46); step(.35);
  enemies.push(enemy);
  fireSingleSecondary(mod, null); step(.03);
  fireSingleSecondary(mod, null); step(.03);
  step(.26); enemies.length = 0;
  refBuildings.visible = true; refBuildings.target = wall;
  mod.position.x = 12;
  fireSingleSecondary(mod, new T.Vector3(12, .42, 24)); step(.03);
  refBuildings.visible = false;
  mod.position.x = 24;
  fireSingleSecondary(mod, new T.Vector3(24, -11, 20)); step(.09);
  for (let i = 0; i < 24; i++) step(.2);
  assert.equal(random.mock.callCount(), 781);
  assert.equal(shots, 5);
  assert.equal(enemy.hp.toFixed(1), '91.2');
  assert.equal(wall.hits[0][0], 4.5);
  assert.equal(hash.digest('hex'), '2dbb245f7070be218afd803e9ad826858c2b5b11f47b981b949cc4f8ec1f9d5a');
  const counts = effectPoolCounts();
  for (const [pool, count] of [[counts.sprites, 75], [counts.flameStreams, 5], [counts.groundFires, 4]]) {
    assert.deepEqual([pool.acquire, pool.release, pool.active], [count, count, 0]);
  }
});

test('화염과 지면 불이 넘치면 각각 첫 자리만 재사용하고 종료 때 모두 뺀다', t => {
  const close = open(t);
  const { flameStreams, groundFires } = fx, mod = new T.Group(), head = new T.Group();
  mod.add(head); mod.userData = { id: 'flamer', head };
  for (let i = 0; i < 64; i++) fireSingleSecondary(mod, null);
  for (let i = 0; i < 16; i++) fx.igniteGround(i * 4, .5, 8);
  const [first, next] = flameStreams, [fire, second] = groundFires;
  updateVFX(.01);
  fireSingleSecondary(mod, null);
  fx.igniteGround(64, .5, 8);
  assert.equal(flameStreams[0], next);
  assert.equal(flameStreams.at(-1), first);
  assert.equal(groundFires[0], second);
  assert.equal(groundFires.at(-1), fire);
  assert.deepEqual([first.age, first.emitAcc, fire.acc, fire.dmgAcc], [0, 0, 0, 0]);
  assert.equal(effectPoolCounts().flameStreams.overflow, 1);
  assert.equal(effectPoolCounts().groundFires.overflow, 1);
  close();
  assert.equal(flameStreams.length + groundFires.length + vfxParticles.length, 0);
});

test('폭발 다섯 크기의 난수·궤적을 유지하고 위치·속도 칸을 매번 반납한다', t => {
  open(t);
  const random = trackRandom(t), hash = createHash('sha256');
  const clone = t.mock.method(T.Vector3.prototype, 'clone');
  for (const scale of [.42, .78, 1, 1.4, 2.6]) {
    fx.spawnImpactExplosion(pos, scale);
    for (const dt of [0, .15, .31, .87, 6.5]) {
      if (dt) updateVFX(dt);
      hash.update(JSON.stringify(vfxParticles.map(appearance)));
      assert.deepEqual(pos.toArray(), [1, 2, -6]);
    }
  }
  assert.equal(random.mock.callCount(), 1520);
  assert.equal(clone.mock.callCount(), 0);
  assert.equal(hash.digest('hex'), '77b374b1c02c95a296a64baf22aa0659e2c75d425a833ea15b064de5e947ab7a');
  assert.deepEqual(effectPoolCounts().impact, { size: 1, capacity: 1, free: 1, active: 0, peak: 1, acquire: 5, release: 5, overflow: 0 });
});
