// 정본: [호위전차](../../design/BATTLE-CANON.md#호위전차)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { loadGame } from './battle-game.fixture.mjs';

// 화면과 소리만 대신한다. 프레임, 적의 조준과 발사, 탄, 폭탄, 잔해, 땅, 길, 건물 밀기는 게임의 코드 그대로다.
const { game, mode, done, closeEnemySession } = await loadGame();
test.after(closeEnemySession);
const { audio } = await mode('audio/index.js'), { foeOf } = await mode('escort/foe.js');
const { stationUnit } = await mode('enemies/station.js');
await import('./battle/march-links.js');
const { createEscort, escortRules, escortSeats } = await mode('escort/squad.js');
const { cannon } = await mode('escort/fire.js');
const { idleEscortTank } = await mode('escort/mesh.js');
const { planFighterJetSortie } = await mode('enemies/jets.js');
const { motion } = await mode('tank/state-port.js');
const { MAIN_SALVO } = await mode('weapons/catalog.js');
const { place, unplace, wireGround } = await import('./battle/ground.js');
const { wireCrumble } = await import('./battle/crumble.js');
const { wireRoads } = await import('./battle/roads.js');
const { wireEnemyTargets } = await import('./battle/enemy-target.js');
const { wireTally } = await import('./battle/tally.js');
const { guns, rockUnit, wireRecoil } = await import('./battle/recoil.js');
const { battleStorage } = await import('./shared/storage.js');
const { createFord, fordDepth, fordHeight, fordHold, fordLean, fordPace, fordSpeed, trackSeats } = await import('./battle/ford.js');
const { hanRiver } = await import('./mapped/water-level.js');
const { packNetwork } = await import('./battle/road-net.js');
const { roadDeck, roadSpawns } = await import('./battle/road-spawn.js');
const { linksUnder } = await import('./battle/deck-under.js');
const { deckReach, supportedHeight } = await import('./battle/bridge-route.js');
done();
const { field, late, tankRoot, enemies, projectiles, steeringPolicy, camera } = game;
const dt = 1 / 60, seats = ['agl', 'kashtan', 'cram', 'hmg'];

/** 호위전차의 모양 대신 같은 자리에 이음매만 둔 부품. */
function shape(weapon) {
  const root = new T.Group(), chassis = new T.Group(), turretYaw = new T.Group(), gunPitch = new T.Group(), barrelGrp = new T.Group(), mgBase = new T.Group(), auxMgHead = new T.Group(), mgBarrelGrp = new T.Group(), mount = new T.Group();
  turretYaw.position.set(0, 1.78, .22); gunPitch.position.set(0, .84, 1.88); barrelGrp.position.z = .25;
  mgBase.position.set(-.88, 1.56, -.26); auxMgHead.position.y = .16; mount.position.set(.7, 1.5, -1.4); mount.scale.setScalar(.78);
  const slotMod = game.createWeaponModule(weapon);
  slotMod.position.set(0, 0, 0); slotMod.rotation.set(0, 0, 0);
  root.add(chassis.add(turretYaw.add(gunPitch.add(barrelGrp), mgBase.add(auxMgHead.add(mgBarrelGrp)), mount.add(slotMod))));
  return { root, chassis, turretYaw, gunPitch, barrelGrp, auxMgHead, mgBarrelGrp, slotMod, recoil: 0, mgRecoil: 0, flashLife: 0, hatchTimer: 0 };
}
const shapes = seats.map(shape);

const quiet = () => {};
// 땅은 높이 0 이고 수면은 그보다 `level` 낮다. 작은 강은 둑의 높이(waterLevel 의 wall)가 정한다.
const level = 2.1, flat = { waterY: -50, heights: [0, 0, 0, 0], cols: 2, rows: 2, origin: [-480, -480], pitch: 960 };
/** 동서로 흐르는 강. 한강과 작은 강은 자료 번호가 다르다. */
const stream = (from, to, han) => ({ ring: [[-470, from], [470, from], [470, to], [-470, to], [-470, from]], holes: [], role: 'surface', sourceId: han ? hanRiver : 'brook' });
let shots = [], released;
game.prepareProjectiles(); game.prepareBattleEffects(null, true); game.prepareOrdnance();
const native = Math.random;
function battle(t, { drop = true, seed = 7, river } = {}) {
  // 탄이 흩어지는 것까지 늘 같게 해 우연히 실패하지 않게 한다.
  Math.random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  t.after(() => { Math.random = native; });
  released?.();
  const roads = { onmessage: null, postMessage({ id }) {
    if (!id) return;
    const nodes = [[0, 0], [0, 300], [0, -300], [300, 0], [-300, 0]], links = [0, 1, 300, 0, 2, 300, 0, 3, 300, 0, 4, 300];
    const road = packNetwork({ nodes, links, spawns: roadSpawns(nodes, links) });
    this.onmessage({ data: { id, out: { heavy: road, light: road, civil: road } } });
  } };
  const tile = { id: 0, houses: [], offset: [0, 0], roadAt: () => 0, water: () => -level, river: river ? true : undefined, riverLevel: () => -level, buildingAt: () => undefined, data: { manifest: { bounds: [0, 0, 0, 0], originWgs84: [127, 37] }, mobility: { roads: [], bridges: [] }, surface: { water: river ? [river] : [] }, elevation: flat } };
  const world = { ground: () => 0, frame: { size: 960, half: 480, at: () => 0 } };
  field.queue.clear();
  Object.assign(field, { ready: true, id: 'map', seed: 7, seeded: false, clock: 1, tick: 1, tiles: new Map([[0, tile]]), separate: [], records: battleStorage({ getItem: () => null, setItem() { field.writes++; }, removeItem() { field.writes++; } }), writes: 0, ford: createFord(),
    blame: undefined, spoofing: undefined, shooter: undefined, squad: undefined, obstacle: undefined, networks: undefined, roadsTurn: 0, targetLock: { suppressed: () => false, select: () => null, reset() {} }, navigation: { stops: [], paths: [], step() {} },
    driven: () => true, travelYaw: () => 0, tankSpeed: () => fordPace(field.ford), helm: () => ({ throttle: 0, steer: 0 }), deckReach: (p, deckY, free) => deckReach(field, p, deckY, free), limitTank: quiet, placeCamera: quiet, kick: () => ({ side: 0, up: 0 }), fordLean: (pitch, roll, dt) => fordLean(field, field.ford, trackSeats, tankRoot.position, tankRoot.rotation.y, pitch, roll, dt), fordHeight: (land, dt) => fordHeight(field, field.ford, tankRoot.position, land, dt), fordSupport: (pitch, roll) => fordHold(field, field.ford, trackSeats, tankRoot.position, tankRoot.rotation.y, pitch, roll), tankFalls: () => false, supportedHeight,
    shade: quiet, puff: quiet, grain: quiet, crack: quiet, shock: quiet, blast: quiet, spit: quiet, muzzle: quiet, strike: quiet, knock: quiet, fireShake: quiet, rockUnit, part: quiet, setLean: quiet, turned: b => [b.x, b.z], gunShot: () => { field.filmed++; }, filmed: 0, beforeDamage: quiet, beforeCollapse(b) { b.state = 'ruined'; field.onCollapse(b); return true; }, outward: () => undefined, wreckDust: quiet, floorDust: quiet, ram: quiet });
  tankRoot.position.set(0, 0, 0); tankRoot.rotation.set(0, 0, 0); tankRoot.userData = {};
  steeringPolicy.reset(); late.steeringPolicy = steeringPolicy;
  Object.assign(late, { enemyFireEnabled: true, mainAutoAim: false, camShake: 0, hullRock: 0, enemies, takeUnit(kind, spec) {
    // three 는 물체를 만들 때마다 난수로 번호를 붙인다. 모형의 부품 수가 바뀌어도 탄이 흩어지는 차례가 밀리지 않게 한다.
    const seeded = Math.random;
    Math.random = native;
    try {
      const made = kind === 'jet' ? game.buildFighterJetMesh(0, spec) : game.createEnemyMesh(kind, 0, spec);
      stationUnit(made, game.enemyGroup);
      return made;
    } finally { Math.random = seeded; }
  } });
  // 우리 전차의 포는 쉬게 두고 호위전차와 적의 사격만 본다.
  for (const mod of game.weaponModules) mod.userData.slot = null;
  document.getElementById = () => ({});
  wireGround(world); wireCrumble();
  field.chip = field.crash = quiet;
  field.collapsed = [];
  wireTally(world);
  field.onCollapse = b => { field.collapsed.push(b); };
  field.hurtTank = [];
  field.argos = new Proxy({ hit: kind => field.hurtTank.push(kind) }, { get: (own, key) => own[key] ?? quiet });
  wireRoads(world, roads);
  field.refreshRoads();
  field.sees = e => {
    const eye = new T.Vector3(tankRoot.position.x, tankRoot.position.y + 5.2, tankRoot.position.z), way = game.getEnemyAimPos(e, new T.Vector3()).add({ x: 0, y: 1.1, z: 0 }).sub(eye), reach = way.length();
    return e.isJet || field.march(eye, way.divideScalar(reach), reach - 1.5, 2, 1) === Infinity;
  };
  const rules = [(kind, country, by) => field.squad?.target(kind, country, by)];
  wireEnemyTargets(field, rules);
  camera.position.set(0, 20, -34); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  const drops = [];
  let ready = true;
  const escort = field.squad = createEscort({ shapes, tank: tankRoot, enemies, policy: steeringPolicy, launch(list) { if (!ready) return false; drops.push([...list]); if (drop) for (const i of list) land(i); return true; } });
  const at = new T.Vector3();
  function land(i, x = escortSeats[i].x * 17, z = escortSeats[i].z * 17) { queue.push(() => escort.onReady(i, at.set(x, 0, z), 0)); }
  const queue = [];
  const deploy = () => { const sent = escort.deployEscort(); for (const each of queue.splice(0)) each(); return sent; };
  shots = [];
  const onShot = field.onShot;
  field.onShot = (kind, enemy, owner) => { shots.push({ kind, enemy, owner }); onShot(kind, enemy, owner); };
  released = () => { released = undefined; escort.clear(); for (const b of placed.splice(0)) unplace(b); for (const e of enemies.splice(0)) e.root.removeFromParent(); while (projectiles.length) game.releaseProjectileAt(projectiles, projectiles.length - 1); field.queue.clear(); game.clearOrdnance(); };
  t.after(() => released?.());
  return { escort, deploy, drops, land, rules, hold(on) { ready = !on; } };
}
const placed = [];
function building(x, z, w, d, h) {
  const ring = [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2], [x - w / 2, z - d / 2]];
  const b = { x, z, w, d, h, ring, holes: [], box: [x - w / 2, z - d / 2, x + w / 2, z + d / 2], baseY: 0, state: 'intact', hp: 1000, maxHp: 1000, ruinH: 1, pushed: 0, shake: 0, targetLean: 0, lean: 0, cos: 1, sin: 0, item: { ring, holes: [], heightM: h }, tile: 0, craters: [], cracks: [] };
  placed.push(b); place(b);
  return b;
}
let seq = 1;
function enemy(kind, x, z, { y = 0, still = true } = {}) {
  late.enemySeq = seq++;
  if (kind === 'jet') return game.spawnFighterJetSortie(0);
  return game.addEnemyInstance({ kind, x, y, z, stationary: still, orbitDist: 0, anchorX: x, anchorZ: z });
}
/** 게임의 한 걸음(battle/index.js 의 step)과 같은 차례다. */
function run(seconds, each) {
  for (let i = 0, n = Math.round(seconds / dt); i < n; i++) {
    field.tick++; field.clock += dt;
    field.queue.drain(field.clock);
    if (enemies.length) field.assignAttackers();
    game.update(field.clock * 1000, dt);
    field.squad?.step(dt);
    if (each?.() === false) return;
  }
}
const alone = (field, i) => { for (const unit of field.squad.units) if (unit.index !== i && unit.live) unit.root.position.set(400 + unit.index * 12, 0, 400); };
const pinned = unit => { unit.way = 'wait'; unit.thinkAt = Infinity; };
const disarm = unit => { unit.pickAt = Infinity; for (const gun of unit.guns) gun.target = null; };

test('물가에서 차체가 기울어도 우리 주포는 평평할 때와 같은 표적을 겨누고 쏜다', t => {
  const fires = (roll, side) => {
    battle(t);
    const foe = enemy('heavy', 70 * side, 0);
    Object.assign(field, { fordLean: () => ({ pitch: 0, roll }), targetLock: { suppressed: () => false, reset() {}, select() { field.mainInRange = true; return foe; } } });
    late.mainAutoAim = true;
    run(9, () => { foe.hp = foe.maxHp; });
    const good = [field.mainPitchBlocked, field.mainAligned];
    late.mainAutoAim = false; released?.();
    return good;
  };
  for (const side of [1, -1]) {
    assert.deepEqual(fires(0, side), [false, true], '평평할 때');
    for (const roll of [.08, .3]) assert.deepEqual(fires(roll, side), [false, true], `${roll} 기울고 표적이 ${side > 0 ? '들린' : '내려간'} 쪽에 있을 때`);
  }
});

test('적 전차 포탄 30발에 부서지고, 로켓은 20, 기관포탄은 2를 깎는다', t => {
  const { escort, deploy } = battle(t);
  assert.deepEqual(escortRules.harm, { enemyShell: 58, enemyRocket: 20, enemyTracer: 2 });
  deploy();
  const [unit] = escort.units;
  assert.deepEqual([unit.hp, unit.maxHp], [1740, 1740]);
  escort.struck(unit, 'enemyRocket'); assert.equal(unit.hp, 1720);
  escort.struck(unit, 'enemyTracer'); assert.equal(unit.hp, 1718);
  deploy();
  for (let i = 1; i <= 30; i++) { assert.ok(unit.live, i + '발째'); escort.struck(unit, 'enemyShell'); }
  assert.deepEqual([unit.live, unit.hp, unit.state], [false, 0, 'wreck']);
  assert.equal(field.stats.escort.lost, 1);
});

test('네 대가 북·서·동·남에 서고, 다시 부르면 남은 기체를 채우고 모자란 수만 내려보낸다', t => {
  const { escort, deploy, drops, hold } = battle(t);
  assert.deepEqual(escortSeats.map(seat => seat.weapon), seats);
  assert.deepEqual(escortSeats.map(({ x, z }) => [x, z]), [[0, -1], [-1, 0], [1, 0], [0, 1]]);
  assert.equal(deploy(), true);
  assert.deepEqual(drops, [[0, 1, 2, 3]]);
  field.clock += 20;
  escort.struck(escort.units[1], 'enemyShell');
  deploy();
  assert.equal(drops.length, 1, '네 대가 살아 있으면 내려보내지 않는다');
  assert.deepEqual(escort.units.map(u => [u.live, u.hp]), Array(4).fill([true, 1740]));
  for (const i of [0, 3]) for (let n = 0; n < 30; n++) escort.struck(escort.units[i], 'enemyShell');
  field.clock += 10; escort.struck(escort.units[1], 'enemyShell');
  hold(true);
  const before = escort.units.map(u => [u.state, u.hp]);
  assert.equal(escort.deployEscort(), false, '강하를 시작하지 못하면 쓰지 않은 것이다');
  assert.deepEqual(escort.units.map(u => [u.live, u.hp]), before.map(([state, hp]) => [state !== 'wreck', hp]));
  hold(false);
  assert.equal(deploy(), true);
  assert.deepEqual(drops.at(-1), [0, 3]);
  assert.deepEqual(escort.units.map(u => [u.live, u.hp]), Array(4).fill([true, 1740]));
  assert.equal(escort.units.length, 4);
  assert.deepEqual([field.stats.escort.sent, field.stats.escort.lost], [6, 2]);
});

test('강하 중인 기체는 적이 고르지 않고, 겹쳐 불러도 두 번 내려보내지 않는다', t => {
  const { escort, drops } = battle(t, { drop: false });
  escort.deployEscort();
  const foe = enemy('heavy', 0, -40);
  run(1);
  assert.equal(foe.foe, undefined);
  assert.equal(escort.deployEscort(), false, '모두 내려오는 중이면 게이지를 쓰지 않는다');
  assert.equal(drops.length, 1);
});

test('시간이 지나도 떠나지 않고 부서질 때까지 함께 싸운다', t => {
  const { escort, deploy } = battle(t);
  late.enemyFireEnabled = false;
  deploy();
  const foe = enemy('heavy', 0, 70);
  foe.hp = foe.maxHp = 1e9;
  run(200, () => { tankRoot.position.z += 7 * dt; foe.root.position.set(0, 0, tankRoot.position.z + 70); });
  shots.length = 0;
  run(10, () => { tankRoot.position.z += 7 * dt; foe.root.position.set(0, 0, tankRoot.position.z + 70); });
  for (const unit of escort.units) {
    assert.ok(unit.live && unit.state === 'fight' && unit.root.visible);
    assert.ok(shots.some(s => s.owner === unit && s.kind === 'main'));
    assert.ok(Math.hypot(unit.root.position.x - tankRoot.position.x, unit.root.position.z - tankRoot.position.z) < 45);
  }
  while (escort.units[0].live) escort.struck(escort.units[0], 'enemyShell');
  assert.deepEqual(escort.units.map(u => u.live), [false, true, true, true]);
});

test('쏠 때 포신이 물러나고 차체가 우리 전차와 같은 식으로 뒤로 흔들렸다 돌아온다', t => {
  const { escort, deploy } = battle(t);
  late.enemyFireEnabled = false;
  deploy();
  const [unit] = escort.units, { chassis, turretYaw } = unit.shape;
  run(2);
  const { fireShake, quake, kick } = field;
  t.after(() => Object.assign(field, { fireShake, quake, kick }));
  wireRecoil({
    motion, steeringPolicy,
    installFireShake: run => { field.fireShake = run; },
    installRockUnit: run => { field.rockUnit = run; },
    installQuake: run => { field.quake = run; },
    installKick: run => { field.kick = run; },
    offset: out => field.argos?.offset(out),
  });
  // 우리 전차의 가운데 포와 호위전차가 같은 순간에 쏜다. 둘 다 서 있고 포탑은 같은 곳을 본다.
  unit.hullRock = unit.rollAng = unit.rollVel = late.hullRock = 0;
  steeringPolicy.reset(); game.turretYaw.rotation.y = turretYaw.rotation.y;
  field.fireShake(1); field.rockUnit(unit);
  assert.equal(unit.hullRock, guns[1].rock);
  let most = 0;
  run(1.5, () => {
    game.turretYaw.rotation.y = turretYaw.rotation.y;
    most = Math.min(most, chassis.rotation.x);
  });
  assert.ok(most < -.03, String(most)); assert.ok(Math.abs(chassis.rotation.x) < .002);
  assert.ok(Math.abs(unit.hullRock - late.hullRock) < 1e-9 && Math.abs(unit.rollAng - steeringPolicy.rollAng) < 1e-9);
  // 포신은 우리 전차와 같은 빠르기로 같은 거리(m)를 물러났다 돌아온다.
  const part = () => ({ rotation: { x: 0, y: 0 }, position: { z: 0 }, material: { opacity: 0 } });
  const tank = { recoil: 1, mgRecoil: 0, flashLife: 0, hatchTimer: 0, hatchAng: 0, radarRig: part(), halo: part(), barrelGrp: part(), ejHatchPivot: part() };
  for (let i = 1; i <= 40; i++) {
    idleEscortTank(tank, dt, 1);
    assert.ok(Math.abs(.25 - tank.barrelGrp.position.z - Math.max(0, 1 - i * dt * MAIN_SALVO.recoilPerSecond) * MAIN_SALVO.recoilM) < 1e-9);
  }
  assert.equal(tank.recoil, 0);
});

const gapOf = unit => Math.hypot(unit.root.position.x - tankRoot.position.x, unit.root.position.z - tankRoot.position.z);
const inRiver = (unit, from, to) => unit.root.position.z > from && unit.root.position.z < to;
/** 우리 전차를 북에서 남으로 몬다. 물에서는 도하 속도로 간다. */
const cross = (to, each) => () => { if (tankRoot.position.z < to) tankRoot.position.z += 7 * field.tankSpeed() * dt; return each?.(); };
/** 폭 14m 다리 한 칸. 상판의 높이는 `y` 다. */
function deck(x, from, to, y) {
  const b = building(x, (from + to) / 2, 14, to - from, 1);
  return Object.assign(b, { isDeck: true, deckY: y, depth: 1, baseY: y - 1 });
}
for (const han of [false, true]) {
  const name = han ? '한강' : '작은 강';
  test(name + '에서 우리 전차가 물로 건너면 네 대가 함께 건너고, 물에서도 쏘고, 둑으로 올라온다', t => {
    const { escort, deploy } = battle(t, { river: stream(60, 160, han) });
    late.enemyFireEnabled = false;
    deploy();
    const foe = enemy('heavy', 30, 240); foe.hp = foe.maxHp = 1e9;
    const swam = new Set(), depths = [], speeds = [], { units } = escort;
    let fired = 0, held = 0;
    run(75, cross(205, () => {
      for (const u of units) {
        assert.ok(u.root.position.y > -8, '강바닥 아래로 꺼짐');
        if (!inRiver(u, 70, 150)) continue;
        swam.add(u.index);
        if (u.ford.phase === 1) { depths.push(u.ford.surface - u.root.position.y); speeds.push(u.speed); }
      }
    }));
    held = units.filter(u => gapOf(u) < 32).length;
    fired = shots.filter(s => s.owner?.escort && s.owner !== undefined).length;
    assert.equal(swam.size, 4, '물로 건넌 수');
    assert.equal(held, 4, units.map(u => [u.way, u.root.position.x.toFixed(), u.root.position.z.toFixed()]).join(' / '));
    assert.ok(units.every(u => u.live && !u.ford.phase && Math.abs(u.root.position.y) < .3), '둑 위에 섬');
    for (const each of depths) assert.ok(Math.abs(each - fordDepth) < .2, '우리 전차와 같은 깊이 ' + each);
    assert.ok(Math.max(...speeds) <= steeringPolicy.maxFwd * fordSpeed * 1.5 + .01);
    assert.ok(fired > 0);
  });
  test(name + ' 한가운데에 멈추면 물에서 둘레에 모여 퍼졌다 모이며 쏜다', t => {
    const { escort, deploy } = battle(t, { river: stream(60, 260, han) }), { units } = escort;
    late.enemyFireEnabled = false;
    deploy();
    const foe = enemy('heavy', 40, 200, { y: 0 }); foe.hp = foe.maxHp = 1e9;
    run(45, cross(150));
    shots.length = 0;
    const near = units.map(() => Infinity), far = units.map(() => 0);
    run(30, () => { units.forEach((u, i) => { near[i] = Math.min(near[i], gapOf(u)); far[i] = Math.max(far[i], gapOf(u)); }); });
    assert.ok(units.every(u => u.ford.phase === 1), units.map(u => u.ford.phase).join());
    assert.ok(units.every((u, i) => near[i] > 9 && far[i] < 34 && far[i] - near[i] > 2), JSON.stringify([near, far]));
    assert.ok(shots.some(s => s.owner?.escort));
    for (const u of units) for (const o of units) if (o !== u) assert.ok(u.root.position.distanceTo(o.root.position) > 6);
  });
  test(name + '의 다리가 성하면 다리로 건너고, 건넌 뒤 끊기면 남은 기체가 물로 건넌다', t => {
    const { escort, deploy } = battle(t, { river: stream(60, 160, han) }), { units } = escort;
    late.enemyFireEnabled = false;
    // 상판은 땅과 같은 높이다. 도로망의 남쪽 길도 이 다리로 지난다.
    const spans = [deck(0, 52, 110, 0), deck(0, 110, 168, 0)];
    deploy();
    let wet = 0;
    const back = units[0];
    run(60, cross(215, () => {
      if (back.root.position.z > 20) back.root.position.set(0, 0, 20);
      for (const u of units) if (u.ford.phase) wet++;
    }));
    assert.equal(wet, 0, '다리가 성한데 물에 듦');
    assert.ok(units.slice(1).every(u => u.root.position.z > 160), units.map(u => u.root.position.z.toFixed()).join());
    for (const b of spans) b.state = 'ruined';
    let swam = false;
    run(60, () => { swam ||= back.ford.phase === 1; });
    assert.ok(swam, '물로 건너지 않음');
    assert.ok(gapOf(back) < 32 && !back.ford.phase, JSON.stringify([back.way, back.root.position, tankRoot.position]));
  });
}
test('높은 다리가 끊기면 상판 끝에서 물로 내려가 건너고, 다리 밑에 갇히지 않는다', t => {
  const { escort, deploy } = battle(t, { river: stream(60, 160, true) }), { units } = escort;
  late.enemyFireEnabled = false;
  // 양쪽 땅에서 비탈로 올라 물 위 9m 를 지나는 다리.
  const rise = z => Math.min(9, Math.max(0, Math.min((z - 10) / 5, (250 - z) / 5))), spans = [];
  for (let z = 10; z < 250; z += 20) { const b = deck(0, z, z + 20, 9); b.topAt = (x, at) => rise(at); b.baseY = -1; b.h = 10; spans.push(b); }
  deploy();
  const last = units[3];
  tankRoot.position.y = 0;
  run(50, cross(300, () => { if (last.root.position.z > 75) { last.root.position.z = 75; } }));
  assert.ok(last.root.position.y > 8, '상판 위 ' + last.root.position.y);
  for (const b of spans.slice(4, 6)) b.state = 'ruined';
  let least = Infinity;
  run(70, () => { if (inRiver(last, 60, 160)) least = Math.min(least, last.root.position.y); });
  assert.ok(least < -2, '물로 내려감 ' + least);
  assert.ok(gapOf(last) < 32 && Math.abs(last.root.position.y) < .5, JSON.stringify([last.way, last.root.position]));
  // 성한 다리 위에 우리 전차가 있고 자신은 그 밑 물에 있으면, 지나온 길로 나와 다리에 오른다.
  for (const b of spans) b.state = 'intact';
});
test('성한 다리 위에 우리 전차가 서 있으면 밑의 물에 있던 기체가 둑으로 나와 다리에 오른다', t => {
  const { escort, deploy } = battle(t, { river: stream(60, 260, true) }), { units } = escort;
  late.enemyFireEnabled = false;
  const rise = z => Math.min(9, Math.max(0, (z - 10) / 5));
  for (let z = 10; z < 330; z += 20) { const b = deck(0, z, z + 20, 9); b.topAt = (x, at) => rise(at); b.baseY = -1; b.h = 10; }
  deploy();
  run(25, cross(125));
  const [unit] = units;
  unit.root.position.set(0, -3, 110); unit.thinkAt = 0;
  run(60);
  assert.ok(!unit.ford.phase && unit.root.position.y > 8 && gapOf(unit) < 45, JSON.stringify([unit.way, unit.root.position]));
});

test('끊긴 고가에 남은 기체는 화면 밖에서 우리 전차가 지나온 길로 옮겨 다시 싸운다', t => {
  const { escort, deploy } = battle(t);
  late.enemyFireEnabled = false;
  deploy();
  const [unit] = escort.units;
  for (const each of escort.units) if (each !== unit) escort.struck(each, 'enemyShell'), each.root.position.set(tankRoot.position.x, 0, -20);
  const look = () => { const p = tankRoot.position; camera.position.set(p.x, 40, p.z - 50); camera.lookAt(p); camera.updateMatrixWorld(); camera.updateProjectionMatrix(); };
  // 양 끝이 끊긴 상판 하나에 서 있다.
  deck(-60, -10, 30, 12);
  unit.root.position.set(-60, 12, 10);
  let least = Infinity;
  run(60, () => {
    if (tankRoot.position.z < 330) tankRoot.position.z += 9 * dt;
    look();
    const p = unit.root.position;
    if (p.y < 6 && least === Infinity) { least = gapOf(unit); assert.ok(field.unseen(p, 6), '화면 안에서 옮김'); }
  });
  assert.ok(least >= 29 && least <= 160, String(least));
  assert.ok(gapOf(unit) < 45);
});

/** 우리 전차를 상판 위에 세운다. 게임처럼 차체의 높이도 함께 맞춰야 첫 프레임에 상판 밑으로 빠지지 않는다. */
function park(x, y, z) { tankRoot.position.set(x, y, z); tankRoot.userData.surfY = y; }
/** 네 대를 상판 위나 밑의 자리에 세운다. */
function put(units, spots) { units.forEach((unit, i) => { unit.root.position.set(...spots[i]); unit.ford.phase = 0; unit.thinkAt = 0; }); }
const told = units => units.map(u => [u.way, ...['x', 'y', 'z'].map(k => u.root.position[k].toFixed())].join(' ')).join(' / ');
/** 우리 전차와 같은 층에서 둘레에 모였는지. */
const gathered = units => units.filter(u => gapOf(u) < 40 && Math.abs(u.root.position.y - tankRoot.position.y) < 2).length;
/** 우리 전차를 길 `path` 를 따라 한 대 속도로 몬다. */
function lead(path, speed = 7) {
  let i = 0;
  return () => {
    const p = tankRoot.position;
    while (i < path.length && Math.hypot(path[i][0] - p.x, path[i][1] - p.z) < .2) i++;
    if (i === path.length) return;
    const dx = path[i][0] - p.x, dz = path[i][1] - p.z, d = Math.hypot(dx, dz), go = Math.min(d, speed * dt);
    p.x += dx / d * go; p.z += dz / d * go; tankRoot.rotation.y = Math.atan2(dx, dz);
    if (field.tick % 30 === 0) field.refreshRoads(1); // 게임처럼 달리는 동안 지나온 길을 도로에 잇는다
  };
}
test('우리 전차가 고가 끝에서 아래 길로 떨어지면 네 대가 같은 자리로 내려온다', t => {
  const { escort, deploy } = battle(t), { units } = escort;
  late.enemyFireEnabled = false;
  for (let z = -100; z < 100; z += 20) deck(0, z, z + 20, 12);
  park(0, 12, 0);
  deploy();
  put(units, [[0, 12, -16], [0, 12, -28], [0, 12, -40], [0, 12, -52]]);
  run(60, lead([[0, 180]]));
  assert.ok(tankRoot.position.y < 1, '우리 전차가 내려감 ' + tankRoot.position.y);
  assert.equal(gathered(units), 4, told(units));
});
test('우리 전차가 3층으로 겹친 고가 밑에 있으면 위층에 남은 기체가 한 층씩 내려와 모인다', t => {
  const { escort, deploy } = battle(t), { units } = escort;
  late.enemyFireEnabled = false;
  for (let z = -120; z < 120; z += 20) { deck(0, z, z + 20, 8); deck(3, z, z + 20, 16); }
  deploy();
  put(units, [[3, 16, 6], [3, 16, -20], [0, 8, 24], [3, 16, 40]]);
  const floors = units.map(() => new Set());
  run(60, () => units.forEach((u, i) => { if (!u.fall) floors[i].add(Math.round(u.root.position.y / 8) * 8); }));
  assert.equal(gathered(units), 4, told(units));
  assert.ok(floors[0].has(16) && floors[0].has(0));
});
test('우리 전차가 비탈로 내려와 고가 밑으로 되돌아오면 위에 남은 기체가 찾아온다', t => {
  const { escort, deploy } = battle(t), { units } = escort;
  late.enemyFireEnabled = false;
  const rise = z => Math.max(0, Math.min(12, (200 - z) * .12));
  for (let z = -100; z < 200; z += 20) { const b = deck(0, z, z + 20, 12); b.topAt = (x, at) => rise(at); b.baseY = -1; b.h = 13; }
  park(0, 12, 0);
  deploy();
  const held = [[0, 12, -16], [0, 12, -28], [0, 12, -40], [0, 12, -52]];
  put(units, held);
  let away = false;
  run(130, (drive => () => {
    drive();
    if (tankRoot.position.x > 20) away = true;
    if (!away) put(units, held); // 우리 전차가 밑으로 돌아올 때까지 붙들어 둔다
  })(lead([[0, 205], [26, 205], [26, 0], [0, 0]])));
  assert.equal(gathered(units), 4, told(units));
});
test('우리 전차가 비탈을 타고 고가로 오르면 밑에 있던 기체가 밑에 서지 않고 비탈로 올라온다', t => {
  const { escort, deploy } = battle(t), { units } = escort;
  late.enemyFireEnabled = false;
  const rise = z => Math.max(0, Math.min(12, (z + 100) * .12));
  for (let z = -100; z < 200; z += 20) { const b = deck(0, z, z + 20, 12); b.topAt = (x, at) => rise(at); b.baseY = -1; b.h = 13; }
  tankRoot.position.set(0, 0, -110);
  deploy();
  let up = false;
  const held = [[2, 0, 60], [-2, 0, 74], [2, 0, 88], [-2, 0, 102]];
  put(units, held);
  run(110, (drive => () => {
    drive();
    if (tankRoot.position.z > 60) up = true;
    if (!up) put(units, held);
  })(lead([[0, 80]])));
  assert.equal(gathered(units), 4, told(units));
});

test('끊긴 고가에서 옮겨 온 기체는 1m 밑에 겹친 상판으로 가라앉지 않고 우리 전차가 선 상판에 선다', t => {
  const { escort, deploy } = battle(t);
  late.enemyFireEnabled = false;
  for (let z = -60; z < 400; z += 20) { deck(0, z, z + 20, 12); deck(0, z, z + 20, 13); }
  deck(-90, -10, 30, 12);
  park(0, 13, 0);
  deploy();
  const [unit] = escort.units;
  for (const each of escort.units) if (each !== unit) escort.struck(each, 'enemyShell'), each.root.position.set(0, 13, -20);
  put([unit], [[-90, 12, 10]]);
  const look = () => { const p = tankRoot.position; camera.position.set(p.x, 53, p.z - 50); camera.lookAt(p); camera.updateMatrixWorld(); camera.updateProjectionMatrix(); };
  let moved = false, least = Infinity;
  run(60, () => {
    if (tankRoot.position.z < 330) tankRoot.position.z += 9 * dt;
    look();
    if (Math.abs(unit.root.position.x) < 20) { moved = true; least = Math.min(least, unit.root.position.y); }
  });
  assert.ok(moved, told([unit]));
  assert.ok(least > 12.9, '옮긴 뒤 가장 낮은 높이 ' + least);
});
test('화면을 다시 열 때 서는 기체는 전에 밟던 상판의 높이를 잊는다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  const [unit] = escort.units;
  deck(unit.root.position.x, unit.root.position.z - 20, unit.root.position.z + 20, 12);
  unit.root.position.y = 12;
  run(.1);
  assert.equal(unit.deckY, 12);
  escort.clear();
  deploy();
  assert.ok(Number.isNaN(escort.units[0].deckY), String(escort.units[0].deckY));
});
test('2m 간격으로 겹친 고가의 위층에서도 한 층씩 내려와 모인다', t => {
  const { escort, deploy } = battle(t), { units } = escort;
  late.enemyFireEnabled = false;
  // 정릉천교(16.6m)와 그 위로 옆이 겹치는 내부순환로(17.9m)처럼 층이 가깝다.
  for (let z = -120; z < 120; z += 20) { deck(0, z, z + 20, 8); deck(6, z, z + 20, 10); }
  deploy();
  put(units, [[8, 10, 6], [8, 10, -20], [-4, 8, 24], [8, 10, 40]]);
  run(60);
  assert.equal(gathered(units), 4, told(units));
});
for (const seed of [7, 1, 5]) test('옆으로 겹친 고가가 비탈로 갈라져 오르면 네 대가 우리 전차를 따라 같은 고가로 오른다 (씨앗 ' + seed + ')', t => {
  const { escort, deploy } = battle(t, { seed }), { units } = escort;
  late.enemyFireEnabled = false;
  // 성수대교 북쪽의 언주로 고가처럼 옆 상판과 같은 높이에서 시작해 6% 로 오른다.
  const rise = z => 12 + Math.max(0, Math.min(10, z * .06));
  for (let z = -100; z < 400; z += 20) { deck(0, z, z + 20, 12); const b = deck(8, z, z + 20, 12); b.topAt = (x, at) => rise(at); b.baseY = 11; b.h = 13; }
  park(8, 12, -60);
  deploy();
  put(units, [[8, 12, -76], [-3, 12, -60], [-3, 12, -76], [-3, 12, -44]]);
  // 게임처럼 카메라가 우리 전차를 따라간다. 멀어진 채 화면 밖에 남은 기체는 지나온 길로 옮겨진다.
  const drive = lead([[8, 300]]), look = () => { const p = tankRoot.position; camera.position.set(p.x, p.y + 40, p.z - 50); camera.lookAt(p); camera.updateMatrixWorld(); camera.updateProjectionMatrix(); };
  run(130, () => { drive(); look(); });
  assert.ok(tankRoot.position.y > 21, '우리 전차가 오름 ' + tankRoot.position.y);
  assert.equal(gathered(units), 4, told(units));
});

test('주포는 직격 48, 스플래시 32, 건물 78이고 78m/s로 난다', t => {
  const { escort, deploy } = battle(t);
  assert.deepEqual([cannon.damage, cannon.splash, cannon.buildingDamage, cannon.speed], [48, 32, 78, 78]);
  deploy();
  const [unit] = escort.units;
  for (const each of escort.units) { disarm(each); pinned(each); }
  const target = enemy('heavy', 0, 60), beside = enemy('heavy', 7, 60), wall = building(-60, 40, 12, 12, 20);
  late.enemyFireEnabled = false;
  for (const e of [target, beside]) e.hp = e.maxHp = 1000;
  const fire = (x, z, toX, toZ) => {
    const pos = new T.Vector3(x, 1.8, z), vel = new T.Vector3(toX - x, 0, toZ - z).normalize().multiplyScalar(cannon.speed);
    game.spawnProjectile({ pos, vel, kind: 'main', owner: unit, grav: 0 });
  };
  fire(0, 40, 0, 60);
  assert.ok(Math.abs(projectiles.at(-1).vel.length() - 78) < 1e-9);
  run(1);
  assert.equal(1000 - target.hp, 48);
  assert.equal(1000 - beside.hp, 32);
  const hp = wall.hp;
  fire(-60, 10, -60, 40);
  run(1);
  assert.equal(hp - wall.hp, 78);
  // 우리 전차의 주포는 그대로다.
  target.hp = 1000;
  game.spawnProjectile({ pos: new T.Vector3(0, 1.8, 40), vel: new T.Vector3(0, 0, 78), kind: 'main', grav: 0 });
  run(1);
  assert.equal(1000 - target.hp, 95);
});

test('주포는 실제로 겨눠 맞히고 지상군만 고른다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  late.enemyFireEnabled = false;
  const heli = enemy('air', 10, 50, { y: 25 }), jet = enemy('jet');
  heli.hp = heli.maxHp = 1e9; if (jet) jet.hp = jet.maxHp = 1e9;
  run(4, () => { for (const u of escort.units) assert.equal(u.guns[0].target, null, '공중만 있으면 기다린다'); });
  assert.equal(shots.filter(s => s.kind === 'main').length, 0);
  const tank = enemy('heavy', 0, 75);
  tank.hp = tank.maxHp = 1e6;
  let when = [];
  run(8, () => {
    for (const u of escort.units) assert.ok(!u.guns[0].target || u.guns[0].target.kind !== 'air');
    while (when.length < shots.filter(s => s.kind === 'main').length) when.push(field.clock);
  });
  const fired = shots.filter(s => s.kind === 'main').length, hits = field.stats.hits.main ?? {};
  assert.ok(fired >= 12, '발사 ' + fired);
  // 아직 날아가는 포탄은 빗나간 것이 아니다. 떨어진 포탄은 모두 맞는다.
  const flying = projectiles.filter(p => p.kind === 'main').length;
  assert.equal(hits['적'] ?? 0, fired - flying, JSON.stringify(hits));
  const own = shots.filter(s => s.kind === 'main' && s.owner === escort.units[0]).length;
  assert.ok(own <= Math.ceil(8 / cannon.reload), '한 포의 연사 ' + own);
  assert.equal(field.filmed, 0, '건카메라는 우리 전차의 포만 비춘다');
});

// 유탄은 초속 34m 라 초속 72m 로 지나가는 전투기는 따라잡지 못한다. 공중은 헬기로 본다.
for (const [i, weapon] of seats.entries()) for (const kind of ['heavy', 'air', ...weapon === 'agl' ? [] : ['jet']]) test(`부포 ${weapon} 은 ${kind} 을 맞힌다`, t => {
  const { escort, deploy } = battle(t);
  deploy();
  late.enemyFireEnabled = false;
  const unit = escort.units[i];
  for (const each of escort.units) { pinned(each); if (each !== unit) disarm(each); }
  alone(field, i);
  // 부포만 쏘게 다른 두 포는 쉬게 한다.
  unit.guns[0].cd = unit.guns[2].cd = Infinity;
  unit.root.position.set(0, 0, -17);
  const target = kind === 'jet' ? enemy('jet') : enemy(kind, 6, 34, { y: kind === 'air' ? 24 : 0 });
  target.hp = target.maxHp = 1e6;
  run(kind === 'jet' ? 30 : 8);
  assert.ok(shots.some(s => s.owner === unit), '쏘지 않음');
  assert.ok(target.hp < 1e6, `${shots.length}발 가운데 맞은 것 없음`);
});

test('12.7mm 기관총도 지상과 공중을 모두 맞힌다', t => {
  for (const kind of ['light', 'air', 'jet']) {
    const { escort, deploy } = battle(t);
    deploy();
    late.enemyFireEnabled = false;
    const [unit] = escort.units;
    for (const each of escort.units) { pinned(each); if (each !== unit) disarm(each); }
    alone(field, 0);
    unit.guns[0].cd = unit.guns[1].cd = Infinity;
    const target = kind === 'jet' ? enemy('jet') : enemy(kind, 6, 34, { y: kind === 'air' ? 24 : 0 });
    target.hp = target.maxHp = 1e6;
    run(kind === 'jet' ? 30 : 8);
    assert.ok(target.hp < 1e6, kind);
  }
});

test('한 대의 세 포가 서로 다른 적을 동시에 쏜다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  late.enemyFireEnabled = false;
  const unit = escort.units[3];
  for (const each of escort.units) { pinned(each); if (each !== unit) disarm(each); }
  alone(field, 3);
  for (const [kind, x, z, y] of [['heavy', 0, 60], ['light', 45, 25], ['air', -45, 25, 24]]) { const e = enemy(kind, x, z, { y }); e.hp = e.maxHp = 1e6; }
  run(4);
  assert.equal(new Set(unit.guns.map(gun => gun.target)).size, 3);
  assert.ok(unit.guns.every(gun => gun.target));
  assert.equal(unit.guns[0].target.kind, 'heavy');
  shots.length = 0;
  run(2);
  assert.ok(shots.some(s => s.kind === 'main') && shots.filter(s => s.kind === 'tracer').length > 8);
  assert.ok(enemies.every(e => e.hp < 1e6), enemies.map(e => e.hp).join());
});

test('표적 찾기는 한 대에 0.5초 한 번이고 네 대가 다른 장에 나눠 한다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  enemy('heavy', 0, 70).hp = 1e9;
  run(1);
  const picks = escort.units.map(() => []);
  let was = escort.units.map(u => u.pickAt);
  run(5, () => escort.units.forEach((u, i) => { if (u.pickAt !== was[i]) { picks[i].push(field.tick); was[i] = u.pickAt; } }));
  for (const ticks of picks) for (let i = 1; i < ticks.length; i++) assert.ok(ticks[i] - ticks[i - 1] >= 30);
  assert.equal(new Set(picks.flat()).size, picks.flat().length);
});

for (const kind of ['heavy', 'light', 'air']) test(`${kind} 은 가까운 호위전차를 고르고 겨누고 맞혀 부순다`, t => {
  const { escort, deploy } = battle(t);
  deploy();
  const [unit] = escort.units;
  for (const each of escort.units) { pinned(each); disarm(each); }
  alone(field, 0);
  unit.root.position.set(0, 0, -60);
  const e = enemy(kind, 22, -88, { y: kind === 'air' ? 17 : 0 });
  e.hp = e.maxHp = 1e9;
  run(12);
  assert.equal(e.foe, unit);
  if (e.turretGrp) {
    const want = Math.atan2(-22, 28), yaw = new T.Euler().setFromQuaternion(e.turretGrp.getWorldQuaternion(new T.Quaternion()), 'YXZ').y;
    assert.ok(Math.abs(Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw))) < .1, '포탑 ' + yaw);
  }
  assert.ok(unit.hp < 1740, '남은 체력 ' + unit.hp);
  assert.ok(field.stats.escort.aimed > 0);
  assert.deepEqual(field.hurtTank, [], '우리 전차의 피격 기록은 나지 않는다');
  assert.deepEqual([late.camShake < 1e-3 || kind === 'air', late.hullRock], [true, 0], '우리 전차는 흔들리지 않는다');
  unit.hp = 58;
  run(60, () => unit.live);
  assert.equal(unit.state, 'wreck');
  assert.equal(e.foe, undefined, '부서진 표적은 바로 놓는다');
  assert.ok(game.crushedWrecks.some(w => w.root === unit.root), '차체가 잔해로 남는다');
  assert.equal(unit.shape.soot, 1);
  assert.ok(unit.guns.every(gun => !gun.target), '잡고 있던 표적도 놓는다');
  run(2);
  assert.notEqual(e.foe, unit);
  assert.ok(unit.turretGrp.getWorldPosition(new T.Vector3()).distanceTo(unit.root.position) > 2, '포탑이 날아간다');
  enemies.splice(0).forEach(each => each.root.removeFromParent());
  deploy();
  assert.deepEqual([unit.live, unit.shape.soot, unit.turretGrp.position.toArray(), unit.turretGrp.visible], [true, 0, [0, 1.78, .22], true], '다시 부르면 온전한 모습이다');
  assert.ok(!game.crushedWrecks.some(w => w.root === unit.root));
});

test('적 전차의 실제 포탄 30발이 호위전차를 부순다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  const [unit] = escort.units;
  for (const each of escort.units) { pinned(each); disarm(each); }
  alone(field, 0);
  let landed = 0;
  while (unit.live) {
    const q = unit.root.position;
    game.spawnProjectile({ pos: new T.Vector3(q.x, 1.7, q.z - 20), vel: new T.Vector3(0, 0, 76), kind: 'enemyShell', fromEnemy: true, grav: 0 });
    landed++;
    run(.4);
    assert.ok(landed <= 30, unit.hp);
  }
  assert.equal(landed, 30);
});

test('전투기는 가까운 호위전차에 폭탄을 떨어뜨리고, 폭탄과 추락한 잔해가 피해를 준다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  const [unit] = escort.units;
  for (const each of escort.units) { pinned(each); disarm(each); }
  const jet = enemy('jet');
  jet.hp = jet.maxHp = 1e9;
  // 들어올 길을 정할 때 전투기에 가까운 차가 호위전차가 되게 멀리 둔다.
  unit.root.position.set(0, 0, 120); jet.root.position.set(0, 90, 300);
  jet.jetPhase = 'cooldown'; jet.jetTimer = 0;
  alone(field, 0);
  run(12, () => unit.hp === 1740);
  assert.equal(jet.foe, unit);
  assert.ok(field.stats.escort.bombs > 0);
  assert.ok(unit.hp < 1740, '남은 체력 ' + unit.hp);
  assert.equal(jet.prey, undefined, '반전한 전투기로 세지 않는다');
  const before = unit.hp, q = unit.root.position;
  escort.crashed(q);
  assert.equal(before - unit.hp, 85);
  escort.crashed({ x: q.x + 9, y: 0, z: q.z });
  assert.equal(before - unit.hp, 85, '8.5m 밖은 다치지 않는다');
  escort.bombed({ x: q.x + 8, y: 0, z: q.z });
  assert.equal(before - unit.hp, 85 + 42.5);
});

test('다른 층에서 터진 폭탄은 호위전차를 다치게 하지 않는다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  const [unit] = escort.units;
  for (const each of escort.units) { pinned(each); disarm(each); each.root.position.set(300 + each.index * 30, 0, 300); }
  unit.root.position.set(0, 8, 0);
  const before = unit.hp;
  escort.bombed({ x: 8, y: 0, z: 0 }, () => Infinity);
  assert.equal(unit.hp, before, '상판 위의 기체');
  escort.bombed({ x: 8, y: 8, z: 0 }, (y, flat) => flat);
  assert.equal(before - unit.hp, 42.5);
});

test('첫 전투기는 아직 뜨기 전에도 들어올 자리에서 가까운 호위전차를 노린다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  const [unit, other] = escort.units;
  for (const each of escort.units) { pinned(each); each.root.position.set(300 + each.index * 12, 0, 300); }
  // 각도 0 이면 우리 전차의 z+155m, 각도 π 면 z-155m 에서 들어온다. 자리는 게임의 포트가 squad.target 에 넘긴다.
  const sortie = angle => planFighterJetSortie({ angle, outside: () => true });
  unit.root.position.set(0, 0, 80);
  assert.equal(sortie(0).foe, unit);
  unit.root.position.set(0, 0, -80);
  assert.equal(sortie(0).foe, undefined, '우리 전차가 가깝다');
  // 들어오는 자리가 다르면 첫 표적도 갈린다.
  unit.root.position.set(0, 0, 80); other.root.position.set(0, 0, -80);
  assert.equal(sortie(0).foe, unit);
  assert.equal(sortie(Math.PI).foe, other);
});

test('떨어진 헬기의 잔해가 밑에 있던 호위전차를 때린다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  const [unit] = escort.units;
  for (const each of escort.units) { pinned(each); disarm(each); }
  alone(field, 0);
  late.enemyFireEnabled = false;
  const heli = enemy('air', unit.root.position.x, unit.root.position.z - 14, { y: 20 }); // 앞으로 14m 흘러 떨어진다
  game.damageEnemy(heli, 1e9, heli.root.position);
  run(6);
  assert.ok(unit.hp < 1740);
});

test('가까운 쪽을 노리고, 비슷한 거리에서는 표적을 오가지 않는다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  const [unit] = escort.units;
  const e = enemy('heavy', 0, 80);
  for (const each of escort.units) { pinned(each); each.root.position.set(300 + each.index * 12, 0, 300); }
  e.foeAt = undefined;
  const pick = () => { e.foe = escort.target('heavy', e.country, e); return e.foe; };
  assert.equal(pick(), undefined, '우리 전차가 가까우면 우리 전차다');
  unit.root.position.set(0, 0, 10); assert.equal((e.foeAt = 1, pick()), undefined, '조금 가까운 것으로는 바꾸지 않는다');
  unit.root.position.set(0, 0, 30); assert.equal(pick(), unit);
  tankRoot.position.set(0, 0, 35); assert.equal(pick(), unit);
  tankRoot.position.set(0, 0, 60); assert.equal(pick(), undefined);
});

test('처음 고를 때와 노리던 차가 부서진 직후에는 0.8배를 따지지 않고 가까운 쪽을 노린다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  const [unit, other] = escort.units;
  for (const each of escort.units) { pinned(each); each.root.position.set(300 + each.index * 12, 0, 300); }
  unit.root.position.set(0, 0, 10);
  const e = enemy('heavy', 0, 80);
  e.foe = e.foeAt = undefined;
  assert.ok(foeOf(e) === unit, '우리 전차 80m, 호위전차 70m');
  // 노리던 차가 부서지면 남은 차 가운데 가까운 쪽이다.
  other.root.position.set(0, 0, 12);
  unit.live = false;
  assert.ok(foeOf(e) === other);
  unit.live = true;
  // 한 번 고른 뒤에는 0.8배 안에 들 때만 바꾼다.
  e.foe = undefined; field.clock = e.foeAt;
  assert.ok(foeOf(e) === undefined);
});

test('호위전차의 부포 소리는 그 포구에서 나고, 우리 부포의 소리에는 자리가 없다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  const names = ['playAGLShot', 'playHmgShot', 'playCramFire', 'playKashtanFire', 'playMissileLaunch'], heard = {};
  for (const name of names) audio[name] = at => { heard[name] = at && { ...at }; };
  t.after(() => { for (const name of names) delete audio[name]; });
  const aim = new T.Vector3(0, 2, 60);
  for (const unit of escort.units) {
    field.shooter = unit;
    try { game.fireSingleSecondary(unit.slot, aim, true); } finally { field.shooter = undefined; }
    const name = { agl: 'playAGLShot', hmg: 'playHmgShot', cram: 'playCramFire', kashtan: 'playKashtanFire' }[unit.slot.userData.id], p = unit.root.position;
    assert.ok(Math.hypot(heard[name].x - p.x, heard[name].z - p.z) < 5, name);
    if (name === 'playKashtanFire') assert.ok(Math.hypot(heard.playMissileLaunch.x - p.x, heard.playMissileLaunch.z - p.z) < 5);
  }
  for (const mod of game.weaponModules) if (seats.includes(mod.userData.id)) game.fireSingleSecondary(mod, aim, true);
  for (const name of names) assert.equal(heard[name], undefined, name);
});

test('건물에 가린 호위전차에는 쏘지 않고, 보이면 멈춰 쏜다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  const [unit] = escort.units;
  for (const each of escort.units) { pinned(each); disarm(each); each.root.position.set(300 + each.index * 12, 0, 300); }
  tankRoot.position.set(0, 0, -200);
  unit.root.position.set(0, 0, 0);
  const e = enemy('heavy', 0, 40, { still: false }), wall = building(0, 20, 30, 8, 20);
  e.speed = 1e-3;
  run(8);
  assert.equal(e.foe, unit);
  assert.equal(shots.filter(s => s.enemy).length, 0);
  assert.equal(unit.hp, 1740);
  wall.state = 'ruined'; unplace(wall); e.speed = 2;
  const { x, z } = e.root.position;
  run(8);
  assert.ok(Math.hypot(e.root.position.x - x, e.root.position.z - z) < 1.5, '멈춰 쏜다');
  assert.ok(unit.hp < 1740);
});

test('반전한 전투기와 호위전차는 서로 고르지 않는다', t => {
  const { escort, deploy, rules } = battle(t);
  const ground = enemy('heavy', 0, 60);
  ground.hp = ground.maxHp = 1e9;
  ground.mainFireCd = ground.mgBurstCd = Infinity;
  field.spoofing = () => true;
  rules.unshift(kind => kind === 'jet' ? ground : undefined); // battle/iff-spoof.js 의 규칙과 같은 자리
  deploy();
  const jet = enemy('jet');
  jet.hp = jet.maxHp = 1e9;
  run(14, () => { for (const u of escort.units) for (const gun of u.guns) assert.notEqual(gun.target, jet); });
  assert.equal(jet.prey, ground);
  assert.equal(jet.foe, undefined);
  assert.equal(jet.hp, 1e9);
  assert.ok(escort.units.every(u => u.hp > 1700), '반전한 폭탄은 호위전차를 다치게 하지 않는다');
});

test('우리 편의 탄과 폭발은 호위전차와 우리 전차를 다치게 하지 않는다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  const [a, b] = escort.units;
  for (const each of escort.units) { pinned(each); disarm(each); }
  a.root.position.set(0, 0, -30); b.root.position.set(0, 0, -50);
  for (const kind of ['main', 'tracer', 'grenade', 'missile', 'podMissile']) for (const owner of [a, undefined])
    game.spawnProjectile({ pos: new T.Vector3(0, 1.7, -20), vel: new T.Vector3(0, 0, -60), kind, owner });
  run(3);
  assert.ok(escort.units.every(u => u.hp === 1740));
  assert.deepEqual(field.hurtTank, []);
});

/** 우리 전차가 곧은 길을 달린다. */
const drive = speed => () => { tankRoot.position.z += speed * dt; };
test('멀어지면 우리 전차 최고 속도의 1.5배로 쫓아와 편대로 돌아온다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  run(1);
  const top = steeringPolicy.maxFwd;
  run(8, drive(top));
  const near = u => Math.hypot(u.root.position.x - tankRoot.position.x, u.root.position.z - tankRoot.position.z);
  assert.ok(escort.units.every(u => near(u) < 60), '달리는 동안 ' + escort.units.map(near));
  run(12, drive(top));
  assert.ok(escort.units.every(u => near(u) < 27), '계속 달리면 편대로 붙는다 ' + escort.units.map(near));
  // 폭발에 밀리듯 한 번에 90m 떨어진다.
  tankRoot.position.z += 90;
  let fastest = 0;
  run(12, () => { for (const u of escort.units) fastest = Math.max(fastest, u.speed); });
  assert.ok(Math.abs(fastest - top * 1.5) < .01, '추격 최고 속도 ' + fastest);
  assert.ok(escort.units.every(u => near(u) < 26), escort.units.map(near).join());
  for (const u of escort.units) for (const o of escort.units) if (o !== u) assert.ok(u.root.position.distanceTo(o.root.position) > 6);
});

test('교전 중에는 저마다 다른 속도로 퍼졌다 모이고, 그동안에도 뒤쪽 적까지 쏜다', t => {
  const { escort, deploy } = battle(t);
  late.enemyFireEnabled = false;
  deploy();
  const foes = [[0, 70], [60, -40], [-50, -60]].map(([x, z]) => { const e = enemy('heavy', x, z); e.hp = e.maxHp = 1e9; return [e, x, z]; });
  const { units } = escort, spans = units.map(() => [Infinity, 0]), sums = [0, 0, 0, 0];
  let step = 0, apart = 0, rear = 0;
  run(40, () => {
    tankRoot.position.z += 7 * dt;
    for (const [e, x, z] of foes) e.root.position.set(x, 0, tankRoot.position.z + z);
    if (++step < 240) return;
    units.forEach((u, i) => {
      const away = Math.hypot(u.root.position.x - tankRoot.position.x, u.root.position.z - tankRoot.position.z);
      spans[i][0] = Math.min(spans[i][0], away); spans[i][1] = Math.max(spans[i][1], away);
      sums[i] += u.speed;
    });
    apart = Math.max(apart, Math.max(...units.map(u => u.speed)) - Math.min(...units.map(u => u.speed)));
  });
  for (const { owner } of shots) if (owner?.escort && owner.guns[0].target?.root.position.z < owner.root.position.z) rear++;
  assert.ok(spans.every(([near, far]) => near < 19 && far > 20 && far < 36), JSON.stringify(spans));
  assert.ok(apart > 2, '속도 차이 ' + apart);
  assert.ok(sums.every(sum => sum / (step - 239) > 5.5), '우리 전차를 놓침 ' + sums);
  assert.ok(shots.filter(s => s.kind === 'main' && s.owner?.escort).length > 120 && rear > 0);
});

test('달리는 동안 뒤쪽에 자리가 잡혀도 제자리에서 돌거나 멈춰 서지 않는다', t => {
  const lost = [];
  // 고치기 전에 한 바퀴 넘게 맴돌던 판들이다.
  for (const start of [8, 13, 16, 28, 45, 46, 48, 74]) {
    const { escort, deploy } = battle(t, { seed: start * 7919 });
    late.enemyFireEnabled = false;
    deploy();
    const foes = [[0, 70], [60, -40], [-50, -60]].map(([x, z]) => { const e = enemy('heavy', x, z); e.hp = e.maxHp = 1e9; return [e, x, z]; });
    const { units } = escort, turned = units.map(() => 0);
    let step = 0, far = 0, spun = 0, forced = 0;
    run(40, () => {
      tankRoot.position.z += 7 * dt;
      for (const [e, x, z] of foes) e.root.position.set(x, 0, tankRoot.position.z + z);
      if (++step < 240) return;
      units.forEach((u, i) => {
        turned[i] += u.swung; spun = Math.max(spun, Math.abs(turned[i]));
        far = Math.max(far, Math.hypot(u.root.position.x - tankRoot.position.x, u.root.position.z - tankRoot.position.z));
        if (u.way === 'force') forced++;
      });
    });
    if (far > 36 || spun > Math.PI * 1.5 || forced) lost.push(`${start}: ${far.toFixed(1)}m, ${spun.toFixed(1)}rad, 막힘 ${forced}`);
  }
  assert.deepEqual(lost, []);
});

test('막혀서 곧장 갈 때도 떠나간 자리가 아니라 지금의 우리 전차를 따라간다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  const [unit] = escort.units;
  run(4, () => { tankRoot.position.z += 7 * dt; });
  unit.forceUntil = field.clock + 6; unit.thinkAt = 0;
  let far = 0;
  run(6, () => { tankRoot.position.z += 7 * dt; far = Math.max(far, Math.hypot(unit.root.position.x - tankRoot.position.x, unit.root.position.z - tankRoot.position.z)); });
  assert.ok(far < 30, `${far.toFixed(1)}m 뒤처짐`);
});

test('길을 막은 건물은 밀어 무너뜨리고 지나간다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  const [unit] = escort.units;
  for (const each of escort.units) { disarm(each); if (each !== unit) { pinned(each); each.root.position.set(300 + each.index * 12, 0, 300); } }
  const small = building(0, 60, 10, 10, 6), big = building(0, 90, 24, 14, 12);
  unit.root.position.set(0, 0, 30); unit.root.rotation.y = 0;
  tankRoot.position.set(0, 0, 160);
  unit.forceUntil = Infinity; unit.thinkAt = 0;
  let pushed = 0;
  run(40, () => { pushed = Math.max(pushed, big.pushed); return unit.root.position.z < 110; });
  assert.ok(field.collapsed.includes(small) && field.collapsed.includes(big), `z ${unit.root.position.z}`);
  assert.ok(pushed > .5, '큰 건물은 버티는 시간이 닳는다');
});

test('적 군용 차량은 밀어내기만 하고 다치게 하지 않는다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  const [unit] = escort.units;
  for (const each of escort.units) { disarm(each); if (each !== unit) { pinned(each); each.root.position.set(300 + each.index * 12, 0, 300); } }
  late.enemyFireEnabled = false;
  const heavy = enemy('heavy', 0, 50), light = enemy('light', .5, 65), hp = [heavy.hp, light.hp];
  unit.root.position.set(0, 0, 38); unit.root.rotation.y = 0;
  tankRoot.position.set(0, 0, 120);
  unit.forceUntil = Infinity; unit.thinkAt = 0;
  run(8);
  assert.ok(unit.root.position.z > 70);
  assert.deepEqual([heavy.hp, light.hp, heavy.alive, light.alive], [...hp, true, true]);
  assert.ok(Math.hypot(heavy.root.position.x, heavy.root.position.z - 50) > 1);
  for (const e of [heavy, light]) assert.ok(e.root.position.distanceTo(unit.root.position) >= 6.3);
});

test('전투 중에는 저장소에 쓰지 않는다', t => {
  const { deploy } = battle(t);
  deploy();
  enemy('heavy', 0, 70); enemy('light', 60, 0); enemy('air', -50, 20, { y: 20 });
  run(20);
  assert.equal(field.writes, 0);
  assert.ok(field.stats.kills.heavy + field.stats.kills.light + field.stats.kills.air > 0);
});

test('화면을 복구하면 살아 있던 기체가 남은 체력 그대로 우리 전차 둘레의 길에 서서 싸운다', t => {
  const { escort, deploy } = battle(t);
  deploy();
  for (let n = 0; n < 10; n++) escort.struck(escort.units[0], 'enemyShell');
  while (escort.units[2].live) escort.struck(escort.units[2], 'enemyShell');
  const saved = JSON.parse(JSON.stringify(escort.checkpoint()));
  assert.deepEqual(saved, [1160, 1740, 0, 1740]);
  escort.clear();
  assert.deepEqual(escort.checkpoint(), [0, 0, 0, 0]);
  tankRoot.position.set(4, 0, 60);
  // 길을 받기 전에는 서지 않지만 적은 자리에는 남는다.
  const { roadsReady } = field;
  field.roadsReady = () => false;
  escort.restore(saved);
  run(1);
  assert.deepEqual(escort.units.map(u => u.live), [false, false, false, false]);
  assert.deepEqual(escort.checkpoint(), saved);
  field.roadsReady = roadsReady;
  let stood;
  run(1, () => { stood = escort.units.filter(u => u.live).map(u => u.root.position.clone()); return !stood.length; });
  assert.deepEqual(escort.units.map(u => [u.live, u.hp]), [[true, 1160], [true, 1740], [false, 0], [true, 1740]]);
  for (const [i, at] of stood.entries()) {
    const away = Math.hypot(at.x - 4, at.z - 60);
    assert.ok(away >= 11 && away <= 45, String(away));
    assert.ok(Math.min(Math.abs(at.x), Math.abs(at.z)) < 1, '도로 위');
    for (const other of stood.slice(i + 1)) assert.ok(at.distanceTo(other) > 8);
  }
  assert.equal(field.stats.escort.sent, 4, '새로 부른 것으로 세지 않는다');
  const foe = enemy('heavy', 4, 130);
  foe.hp = foe.maxHp = 1e9;
  run(8);
  for (const i of [0, 1, 3]) assert.ok(shots.some(s => s.owner === escort.units[i]), String(i));
});

test('내려오던 기체는 다 찬 체력으로 적고, 복구를 기다리는 동안 다시 부르면 채우고 모자란 수만 내려보낸다', t => {
  const { escort, drops } = battle(t, { drop: false });
  escort.deployEscort();
  assert.deepEqual(escort.checkpoint(), [1740, 1740, 1740, 1740]);
  escort.clear();
  for (const wrong of [undefined, null, 7, {}, ['x', -3, NaN, null]]) { escort.restore(wrong); assert.deepEqual(escort.checkpoint(), [0, 0, 0, 0]); }
  escort.restore([500, 9999, 0]);
  assert.deepEqual(escort.checkpoint(), [500, 1740, 0, 0]);
  assert.equal(escort.deployEscort(), true);
  assert.deepEqual(drops.at(-1), [2, 3]);
  assert.deepEqual(escort.checkpoint(), [1740, 1740, 1740, 1740]);
  escort.clear();
  assert.deepEqual(escort.checkpoint(), [0, 0, 0, 0]);
});

test('둘레에 도로가 없으면 우리 전차 둘레의 빈 땅에 선다', t => {
  const { escort } = battle(t);
  tankRoot.position.set(150, 0, 150);
  escort.restore([1740, 0, 0, 300]);
  let stood;
  run(1, () => { stood = escort.units.filter(u => u.live); return !stood.length; });
  assert.equal(stood.length, 2);
  for (const { root } of stood) assert.ok(Math.abs(Math.hypot(root.position.x - 150, root.position.z - 150) - 16) < 1);
});

// 정본: [웨이브](../../design/BATTLE-CANON.md#웨이브). 동시 주공격 수는 쏘는 적의 수만 정한다.
for (const kind of ['heavy', 'light', 'air']) test(`쏠 차례가 아닌 ${kind} 도 우리 전차를 겨누고, 차례가 와야 쏜다`, t => {
  battle(t);
  const e = enemy(kind, 30, 40, { y: kind === 'air' ? 17 : 0 }), { attacking } = field;
  let turn = false;
  field.attacking = () => turn;
  t.after(() => { field.attacking = attacking; });
  e.hp = e.maxHp = 1e9;
  e.root.rotation.y = Math.atan2(-30, -40) + .8;
  run(8);
  const gun = kind === 'air' ? e.chinGunGrp : e.turretGrp;
  const yaw = new T.Euler().setFromQuaternion(gun.getWorldQuaternion(new T.Quaternion()), 'YXZ').y, off = Math.atan2(-30, -40) - yaw;
  assert.ok(Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < .15, `우리 전차에서 ${off.toFixed(2)}rad 벗어나 있다`);
  assert.equal(field.hurtTank.length + shots.filter(s => s.enemy).length, 0, '차례가 아니면 쏘지 않는다');
  turn = true;
  run(12);
  assert.ok(shots.some(s => s.enemy), '차례가 오면 쏜다');
});

// 정본: [웨이브](../../design/BATTLE-CANON.md#웨이브). 한강 다리 위에서도 적이 나온다.
test('다리 위의 등장 자리는 게임이 세운 상판의 높이와 맞아 버려지지 않는다', t => {
  battle(t);
  const deck = { ring: [[-90, 94], [90, 94], [90, 106], [-90, 106], [-90, 94]], deckY: 14, widthM: 12, holes: [] }, nodes = [[-90, 100], [90, 100], [0, 60], [0, 140]], links = [0, 1, 180, 2, 3, 80];
  const span = span => Object.assign(span, { isDeck: true, deckY: deck.deckY, depth: 1, baseY: deck.deckY - 1 });
  span(building(0, 100, 180, 12, 1));
  const above = new Float64Array(2).fill(NaN);
  // 물은 상판 밑의 가운데만 흐른다. 상판 밑을 지나는 길의 자리는 땅이다.
  linksUnder(nodes, links, [deck], (x, z) => Math.abs(x) > 20 && Math.abs(x) < 80, above);
  const { spots } = roadSpawns(nodes, links, above), heights = [], ground = [];
  for (let s = 0; s < spots.length; s += 5) if (Number.isNaN(spots[s + 2])) ground.push(spots[s]); else heights.push(roadDeck(field, spots[s], spots[s + 1], spots[s + 2]));
  assert.ok(heights.length > 10 && heights.every(y => y === 14), heights.join());
  assert.ok(ground.length > 4, '다리 밑의 길은 땅에 남는다');
});
