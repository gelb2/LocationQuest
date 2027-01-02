// 정본: [순항미사일](../../design/BATTLE-CANON.md#순항미사일)
// 순항미사일 셋: 상승·순항·선회·급강하·분열, 재유도, HAROP 의 순차 사출과 위협 판정, 감쇠 피해, 풀. 겨눔·발사·비행은 게임의 실제 함수를 부른다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { loadGame } from './battle-game.fixture.mjs';

const { game, mode, done, closeEnemySession } = await loadGame('?battle&seed=7&debug');
test.after(closeEnemySession);
const parts = Object.assign({}, ...await Promise.all(['weapons/guns.js', 'weapons/added.js', 'weapons/catalog.js', 'weapons/side-guns.js', 'tank/modules.js', 'effects/spawn.js', 'effects/cruise-flight.js', 'effects/shot-hit.js', 'audio/index.js', 'input/pointer.js', 'world/terrain.js'].map(mode)));
done();
const { field, late, tankRoot, updateVFX } = game;
const { applyLoadout, audio, CRUISE, CRUISE_PHASE, effectPoolCounts, HITS, prepareBattleEffects, prepareProjectiles, projectiles, sampleTerrainHeight, shotEnds, SLOT_IDS, spawnProjectile, stepSideGuns, turretModes, weaponModules } = parts;
prepareBattleEffects();
const shots = prepareProjectiles();

const { climb: CLIMB, cruise: CRUISING, loiter: LOITER, dive: DIVE } = CRUISE_PHASE;

const only = (id, slot = 'turret_front') => Object.fromEntries(SLOT_IDS.map(each => [each, each === slot ? id : null]));
const all = id => Object.fromEntries(SLOT_IDS.map(each => [each, id]));
const cruising = () => projectiles.filter(shot => shot.family);
const height = shot => shot.grp.position.y - sampleTerrainHeight(shot.grp.position.x, shot.grp.position.z);

function range(t, loadout) {
  const kept = { ...field }, before = { ...turretModes }, sounds = [], hums = [], shooting = [];
  Object.assign(field, { ready: true, clock: 10, tick: 1, sees: () => true, driven: () => true, travelYaw: () => 0, navigation: { stops: [], paths: [] }, ford: { wet: false, phase: 0 }, separate: [], near: () => [], height: () => -1, land: () => -1, blame: undefined,
    targetLock: { suppressed: () => false }, gunShot() {}, spit() {}, onHit() {}, blast() {}, shock() {}, velocity: (e, out) => out.set(0, 0, 0), onShot: kind => shooting.push([kind, field.clock]) });
  globalThis.heard = name => sounds.push(name);
  audio.playNamed = name => sounds.push(name);
  audio.playCruiseHum = (hum, name) => hums.push(name);
  const empty = () => { field.queue.clear(); late.enemies.length = 0; while (projectiles.length) { const shot = projectiles.pop(); shot.pool.release(shot); } };
  t.after(() => { empty(); Object.assign(field, kept, { ready: false }); Object.assign(turretModes, before); delete globalThis.heard; });
  empty();
  tankRoot.position.set(0, 0, 0);
  applyLoadout(loadout);
  for (const id of SLOT_IDS) turretModes[id] = 'both';
  tankRoot.updateMatrixWorld(true);
  for (const { userData } of weaponModules) Object.assign(userData, { fireCd: 0, overdueS: 0, target: null });
  let serial = 0;
  const enemy = (x, z, kind = 'heavy') => { const root = new T.Object3D(); root.position.set(x, 0, z); const e = { id: ++serial, kind, radius: 2.4, alive: true, aimY: 1.75, root, hp: 1e9, maxHp: 1e9, barW: 1, fill: new T.Object3D(), fillMat: { color: new T.Color() }, isJet: false, jetVel: new T.Vector3() }; late.enemies.push(e); return e; };
  const step = (dt = 1 / 60) => { field.tick++; field.clock += dt; field.queue.drain(field.clock); stepSideGuns(dt, new Map()); updateVFX(dt); };
  const until = (ready, seconds = 30) => { for (let i = 0; !ready(); i++) { assert.ok(i < seconds * 60, `${seconds}초 안에 일어나지 않는다`); step(); } };
  /** 더 쏘지 않게 재장전을 미룬다. */
  const hold = () => { for (const { userData } of weaponModules) userData.fireCd = 1e9; };
  /** 첫 발사를 기다린 뒤 더 쏘지 않게 한다. */
  const fireOnce = () => { until(() => cruising().length); hold(); return cruising()[0]; };
  const run = seconds => { for (let i = 0; i < seconds * 60; i++) step(); };
  return { enemy, step, until, hold, fireOnce, run, sounds, hums, shooting };
}
const lost = enemy => 1e9 - enemy.hp;

test('토마호크는 정점까지 올라 순항한 뒤 수직에 가깝게 가속해 내리꽂고 직격 피해를 준다', t => {
  const { enemy, fireOnce, step, sounds, hums } = range(t, only('tomahawk'));
  const target = enemy(0, 160);
  const shot = fireOnce();
  const seen = [shot.phase];
  let peak = 0, fastest = 0, steepest = 1;
  for (let i = 0; i < 1200 && cruising().includes(shot); i++) {
    step();
    if (!cruising().includes(shot)) break;
    if (seen.at(-1) !== shot.phase) seen.push(shot.phase);
    peak = Math.max(peak, height(shot));
    if (shot.phase === DIVE) {
      fastest = Math.max(fastest, shot.vel.length());
      steepest = Math.min(steepest, shot.vel.y / shot.vel.length());
    }
  }
  assert.deepEqual(seen, [CLIMB, CRUISING, DIVE]);
  assert.ok(peak >= 135 && peak <= 170, `정점 ${peak.toFixed(1)}m`);
  assert.ok(fastest > 120 && fastest <= 130.001, `급강하 ${fastest.toFixed(1)}m/s`);
  assert.ok(steepest < -Math.cos(T.MathUtils.degToRad(12)), `급강하 각 ${steepest}`);
  assert.ok(lost(target) >= HITS.tomahawk.damage, `피해 ${lost(target)}`);
  for (const name of ['CruiseLaunch', 'EndcapDrop', 'CruiseDive', 'CruiseImpact']) assert.ok(sounds.includes(name), name);
  assert.ok(hums.includes('CruiseFly_loop'));
});

test('급강하 전에는 아무것에도 부딪히지 않고, 산 표적을 문 급강하는 건물을 지나며, 표적 없이 떨어지면 건물에 맞는다', t => {
  const { enemy } = range(t, only(null));
  const inTheWay = enemy(0, 40);
  const wall = { state: 'intact', x: 0, z: 40, w: 20, d: 20, h: 30, baseY: 0, shape: null };
  field.near = () => [wall];
  const shot = spawnProjectile({ pos: new T.Vector3(0, 1.75, 40), vel: new T.Vector3(0, 0, 60), kind: 'tomahawk' });
  for (const phase of [CLIMB, CRUISING, LOITER]) {
    shot.phase = phase;
    assert.equal(shotEnds(shot, 1 / 60), false, `단계 ${phase}`);
  }
  shot.phase = DIVE;
  shot.homingTarget = enemy(0, 300);
  inTheWay.alive = false;
  shot.grp.position.set(0, 10, 40);
  assert.equal(shotEnds(shot, 1 / 60), false);
  shot.homingTarget = null;
  assert.equal(shotEnds(shot, 1 / 60), true);
});

for (const [label, phase] of [['상승', CLIMB], ['순항', CRUISING], ['급강하', DIVE]]) {
  test(`${label} 중에 표적이 죽으면 살아 있는 다른 적을 맞힌다`, t => {
    const { enemy, fireOnce, until } = range(t, only('tomahawk'));
    const a = enemy(-30, 150), b = enemy(40, 170);
    const shot = fireOnce();
    until(() => shot.phase === phase);
    const dead = shot.homingTarget, alive = dead === a ? b : a;
    dead.alive = false;
    until(() => !cruising().includes(shot));
    assert.equal(lost(dead), 0);
    assert.ok(lost(alive) >= HITS.tomahawk.damage, `피해 ${lost(alive)}`);
  });
}

test('적이 없으면 상공을 돌다가 새 적이 나오면 내리꽂는다', t => {
  const { enemy, fireOnce, until, run } = range(t, only('tomahawk'));
  const first = enemy(0, 150);
  const shot = fireOnce();
  first.alive = false;
  until(() => shot.phase === LOITER);
  run(3);
  assert.equal(shot.phase, LOITER);
  assert.ok(height(shot) > 100, `선회 높이 ${height(shot)}`);
  const next = enemy(30, 130);
  until(() => !cruising().includes(shot));
  assert.ok(lost(next) >= HITS.tomahawk.damage);
});

test('체공 20초가 되면 마지막 좌표에 떨어져 사라진다', t => {
  const { enemy, fireOnce, until, sounds } = range(t, only('tomahawk'));
  const first = enemy(0, 150);
  const shot = fireOnce();
  first.alive = false;
  until(() => shot.phase === DIVE);
  assert.ok(shot.age >= CRUISE.maxAloftS, `${shot.age}초`);
  const goal = shot.goal.clone();
  let last = shot.grp.position.clone();
  until(() => (cruising().includes(shot) ? (last.copy(shot.grp.position), false) : true), 8);
  assert.ok(Math.hypot(last.x - goal.x, last.z - goal.z) < 12, `마지막 좌표에서 ${Math.hypot(last.x - goal.x, last.z - goal.z)}m`);
  assert.ok(sounds.includes('CruiseImpact'));
});

test('LOCAAS 는 상공에서 다섯으로 갈라져 서로 다른 적 다섯을 하나씩 맞힌다', t => {
  const { enemy, fireOnce, until, sounds } = range(t, only('locaas'));
  const foes = [[-60, 130], [-30, 150], [0, 140], [30, 160], [60, 135]].map(([x, z]) => enemy(x, z));
  const mother = fireOnce();
  until(() => cruising().some(shot => shot.kind === 'locaasDart'));
  assert.ok(!cruising().includes(mother), '모체는 폭발 없이 거둔다');
  const darts = cruising();
  assert.equal(darts.length, 5);
  assert.equal(new Set(darts.map(shot => shot.homingTarget)).size, 5);
  assert.ok(darts.every(shot => height(shot) > 100));
  until(() => !cruising().length);
  for (const foe of foes) assert.ok(lost(foe) >= HITS.locaasDart.damage, `적 ${foe.id} 피해 ${lost(foe)}`);
  assert.ok(sounds.includes('LocaasSplit'));
});

test('적이 다섯보다 적으면 중전차부터 겹쳐 맡는다', t => {
  const { enemy, fireOnce, until } = range(t, only('locaas'));
  const heavy = enemy(-40, 150), light = enemy(40, 150, 'light');
  fireOnce();
  until(() => cruising().some(shot => shot.kind === 'locaasDart'));
  const count = foe => cruising().filter(shot => shot.homingTarget === foe).length;
  assert.deepEqual([count(heavy), count(light)], [3, 2]);
});

test('HAROP 은 세 기가 0.45초 간격으로 나가 전차 상공을 돌고, 새로 나온 적에게만 내리꽂는다', t => {
  const { enemy, until, hold, run, shooting, hums, sounds } = range(t, only('harop'));
  const idle = enemy(0, 100);
  until(() => cruising().length);
  hold();
  run(1);
  const drones = cruising();
  assert.equal(drones.length, 3);
  const times = shooting.map(([, at]) => at);
  assert.ok(Math.abs(times[1] - times[0] - .45) < .03 && Math.abs(times[2] - times[1] - .45) < .03, `사출 ${times}`);
  run(6);
  for (const drone of drones) {
    assert.equal(drone.phase, LOITER);
    const from = Math.hypot(drone.grp.position.x, drone.grp.position.z);
    assert.ok(from < 40 && Math.abs(height(drone) - CRUISE.harop.apexM) < 15, `전차에서 ${from}m, 높이 ${height(drone)}`);
  }
  assert.equal(lost(idle), 0);
  assert.ok(hums.includes('HaropLoiter_loop'));
  assert.equal(sounds.filter(name => name === 'HaropLaunch').length, 3);
  const fresh = enemy(50, 80);
  until(() => !cruising().length);
  assert.ok(lost(fresh) >= HITS.harop.damage * 3, `피해 ${lost(fresh)}`);
});

test('HAROP 은 전차를 쏜 적을 바로 친다', t => {
  const { enemy, until, hold, run } = range(t, only('harop'));
  const shooter = enemy(0, 100);
  until(() => cruising().length);
  hold();
  run(5);
  assert.ok(cruising().every(shot => shot.phase === LOITER));
  spawnProjectile({ pos: new T.Vector3(0, 60, 100), vel: new T.Vector3(0, 40, 0), kind: 'enemyShell', fromEnemy: true, owner: shooter });
  run(.1);
  assert.ok(cruising().every(shot => shot.phase === DIVE));
  until(() => !cruising().length);
  assert.ok(lost(shooter) >= HITS.harop.damage);
});

test('HAROP 은 급강하 중에 표적을 잃으면 사거리 밖의 적을 치지 않고 다시 올라 돈다', t => {
  const { enemy, until, hold, run } = range(t, only('harop'));
  const idle = enemy(0, 100), far = enemy(-450, 0);
  until(() => cruising().length);
  hold();
  run(5);
  const drones = cruising();
  const fresh = enemy(50, 80);
  run(.3);
  assert.ok(drones.every(shot => shot.phase === DIVE && shot.homingTarget === fresh));
  fresh.alive = false;
  run(.1);
  assert.ok(drones.every(shot => shot.phase === LOITER && !shot.homingTarget));
  run(4);
  for (const drone of drones) {
    assert.equal(drone.phase, LOITER);
    assert.ok(Math.abs(height(drone) - CRUISE.harop.apexM) < 15, `높이 ${height(drone)}`);
  }
  // 체공 한도에 닿아도 위협이 아닌 적은 고르지 않는다.
  until(() => !cruising().length);
  assert.deepEqual([lost(idle), lost(far)], [0, 0]);
});

test('HAROP 은 급강하 중에 표적을 잃으면 사거리 안의 다른 위협을 친다', t => {
  const { enemy, until, hold, run } = range(t, only('harop'));
  enemy(0, 100);
  until(() => cruising().length);
  hold();
  run(5);
  const drones = cruising();
  const first = enemy(50, 80);
  run(.3);
  assert.ok(drones.every(shot => shot.phase === DIVE && shot.homingTarget === first));
  const second = enemy(-60, 90);
  first.alive = false;
  run(.1);
  assert.ok(drones.every(shot => shot.phase === DIVE && shot.homingTarget === second));
  until(() => !cruising().length);
  assert.ok(lost(second) >= HITS.harop.damage * 3, `피해 ${lost(second)}`);
});

test('HAROP 의 둘레 피해는 멀수록 준다', t => {
  range(t, only(null));
  const splashAt = metres => {
    const { enemy } = range(t, only(null));
    const direct = enemy(0, 100), beside = enemy(metres, 100);
    const shot = spawnProjectile({ pos: new T.Vector3(0, 1.75, 100), vel: new T.Vector3(0, -60, 0), kind: 'harop' });
    shot.phase = DIVE;
    shot.homingTarget = direct;
    updateVFX(1 / 600);
    assert.equal(lost(direct), HITS.harop.damage);
    return lost(beside);
  };
  const near = splashAt(3), farther = splashAt(7), { splash, falloffM } = HITS.harop;
  assert.ok(near > farther && farther > 0, `3m ${near}, 7m ${farther}`);
  assert.ok(Math.abs(near - splash * (1 - 3 / falloffM)) < 1 && Math.abs(farther - splash * (1 - 7 / falloffM)) < 1, `3m ${near}, 7m ${farther}`);
});

test('HAROP 발사대를 빼면 남은 기는 나가지 않는다', t => {
  const { enemy, until, run } = range(t, only('harop'));
  enemy(0, 100);
  until(() => cruising().length);
  applyLoadout(only(null));
  run(2);
  assert.equal(cruising().length, 1);
});

test('토마호크 한 발은 중전차를 부수고 둘레 피해는 거리에 따라 준다', t => {
  const { enemy, fireOnce, until } = range(t, only('tomahawk'));
  const a = enemy(0, 150), b = enemy(9, 150);
  const shot = fireOnce();
  const target = shot.homingTarget, beside = target === a ? b : a;
  until(() => !cruising().includes(shot));
  assert.ok(lost(target) >= 180, '중전차 체력 180');
  const { splash, falloffM } = HITS.tomahawk;
  assert.ok(lost(beside) > 0 && lost(beside) < splash * (1 - 5 / falloffM), `9m 옆 피해 ${lost(beside)}`);
});

test('쏜 관은 비고 재장전 마지막 3초에 탄이 밀려 나온다', t => {
  const { enemy, until, step } = range(t, only('tomahawk'));
  enemy(0, 150);
  until(() => cruising().length);
  const mod = weaponModules.find(each => each.userData.slot), [round] = mod.userData.barrelGrps;
  assert.equal(round.visible, false);
  mod.userData.fireCd = 3.5;
  step();
  assert.equal(round.visible, false);
  mod.userData.fireCd = 1.5;
  step();
  assert.equal(round.visible, true);
  assert.ok(round.position.z < -.2 && round.position.z > -.5, `${round.position.z}`);
  applyLoadout(only(null));
});

for (const id of ['tomahawk', 'locaas', 'harop']) {
  test(`${id} 다섯 문을 60초 쏘아도 날아가던 탄이 사라지지 않고, 다시 꺼낸 탄은 처음 상태다`, t => {
    const kinds = id === 'locaas' ? ['locaas', 'locaasDart'] : [id];
    const before = kinds.map(kind => shots.inventory()[kind].overflow);
    const { enemy, run, until, hold } = range(t, all(id));
    const foes = [enemy(0, 150), enemy(-60, 120), enemy(70, 110)];
    run(30);
    // 적이 모두 사라진 동안이 가장 오래 난다.
    for (const foe of foes) foe.alive = false;
    const back = enemy(10, 140);
    run(30);
    kinds.forEach((kind, i) => {
      const pool = shots.inventory()[kind];
      assert.equal(pool.overflow, before[i], `${kind}: 함께 난 탄 ${pool.peak}/${pool.size}`);
    });
    const { rocketSprites, sprites } = effectPoolCounts();
    assert.deepEqual([rocketSprites.overflow, sprites.overflow], [0, 0]);
    hold();
    back.alive = false;
    until(() => !cruising().length, 30);
    for (const kind of kinds) assert.equal(shots.inventory()[kind].active, 0, `${kind} 반납`);
    const shot = spawnProjectile({ pos: new T.Vector3(0, 5, 0), vel: new T.Vector3(0, 1, 0), kind: kinds.at(-1) });
    assert.deepEqual([shot.phase, shot.phaseS, shot.lane, shot.orbit, shot.homingTarget, shot.age, shot.goal.length()], [CLIMB, 0, 0, 0, null, 0, 0]);
    assert.equal(shot.wing.scale.x, .05);
  });
}

// 건카메라는 겨눈 적을 쫓는 탄도 그린다. 로딩 때 엮지 않은 탄은 전투 중 첫 발에서 셰이더를 만든다. 셰이더의 수는 진짜 three.js 가 센다.
test('부포의 탄이 건카메라에 잡혀도 새 셰이더를 엮지 않는다', async t => {
  const [{ warmGunCamera }, { gunSet }, { sightPool }, { makeGl }, { ADDED_SHAPES }] = await Promise.all([
    import('./battle/gun-camera/warm.js'), import('./battle/gun-camera/set.js'), import('./battle/sight-pool.js'),
    import('../../verification/three-frame-cost/blank-gl.mjs'), mode('weapons/added-shots.js')]);
  range(t, only('tomahawk'));
  const gl = Object.assign(makeGl(), { deleteFramebuffer() {}, deleteRenderbuffer() {} });
  const renderer = new T.WebGLRenderer({ canvas: gl.canvas, context: gl }), picture = new T.WebGLRenderTarget(8, 8);
  const set = gunSet(new T.PerspectiveCamera()), group = new T.Group(), pool = sightPool(group, set.ground);
  const select = object => { const meshes = []; object.traverse(mesh => { if (mesh.isMesh) meshes.push(pool.select(mesh)); }); return meshes; };
  const subjects = { group, hide: pool.hide, place: (object, hp, into) => { const meshes = select(object); if (into) for (const mesh of meshes) { mesh.visible = false; into.push(mesh); } } };
  t.after(() => { set.dispose(); picture.dispose(); renderer.dispose(); });
  const idle = () => new T.Mesh(new T.PlaneGeometry(), new T.MeshBasicMaterial());
  await warmGunCamera({ renderer, state: { save() {}, restore() {} }, set, subjects, picture, crt: { warm() {}, bake() {}, draw() {} }, flame: idle(), sprite: idle() }, async work => work());
  const warmed = renderer.info.programs.length;
  set.camera.position.set(0, 0, 20);
  for (const kind of Object.keys(ADDED_SHAPES)) {
    const shot = spawnProjectile({ pos: new T.Vector3(), vel: new T.Vector3(0, 0, 1), kind });
    pool.hide();
    shot.grp.updateMatrixWorld(true);
    for (const mesh of select(shot.grp)) mesh.frustumCulled = true;
    renderer.setRenderTarget(picture);
    renderer.render(set.scene, set.camera);
    assert.deepEqual(renderer.info.programs.slice(warmed).map(program => program.name || program.type), [], kind);
  }
});

test('주포가 놓은 적도 순항탄은 고른다', t => {
  const { enemy, fireOnce, step } = range(t, only('tomahawk'));
  field.targetLock = { suppressed: () => true };
  const first = enemy(0, 160), second = enemy(30, 170), shot = fireOnce();
  const lostOne = shot.homingTarget;
  lostOne.alive = false;
  step();
  assert.equal(shot.homingTarget, lostOne === first ? second : first);
});

test('아무것에도 닿지 않고 수명이 끝난 토마호크는 폭발 없이 사라진다', t => {
  const { step, sounds } = range(t, only(null));
  const shot = spawnProjectile({ pos: new T.Vector3(0, 150, 40), vel: new T.Vector3(0, 0, 60), kind: 'tomahawk' });
  shot.age = shot.maxLife;
  step();
  assert.equal(cruising().length, 0);
  assert.ok(!sounds.includes('CruiseImpact'));
});
