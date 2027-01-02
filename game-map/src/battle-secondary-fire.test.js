// 정본: [무장고](../../design/BATTLE-CANON.md#무장고)
// 부포 열세 가지가 자동·직접 조종과 도하 중에 모두 쏜다. 장착·표적 고르기·발사는 게임의 실제 함수를 부른다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { loadGame } from './battle-game.fixture.mjs';

const { game, mode, done, closeEnemySession } = await loadGame('?battle&seed=7&debug');
test.after(closeEnemySession);
const load = path => mode(path);
const parts = Object.assign({}, ...await Promise.all(['enemies/combat.js', 'field/secondary.js', 'enemies/assets.js', 'weapons/guns.js', 'weapons/added-shots.js', 'weapons/catalog.js', 'weapons/added.js', 'tank/modules.js', 'effects/spawn.js', 'input/pointer.js'].map(load)));
done();
const { field, late, tankRoot } = game, { applyLoadout, flameStreams, matchesTargetMode, OWN_LIMIT, prepareBattleEffects, prepareProjectiles, projectiles, releaseFlameAt, SECONDARY_IDS, projectileCapacity, SLOT_IDS, turretModes, WEAPON_CATALOG, weaponModules } = parts;
prepareBattleEffects();
prepareProjectiles();

const empty = () => { field.queue.clear(); late.enemies.length = projectiles.length = 0; while (flameStreams.length) releaseFlameAt(flameStreams.length - 1); };
const { stepSideGuns } = await load('weapons/side-guns.js');

for (const [name, driven, sunk] of [['자동 조종', false, 0], ['직접 조종', true, 0], ['도하 중', false, 3.5]]) test(name + '에서 부포 열세 가지가 모두 쏜다', t => {
  const kept = { ...field };
  Object.assign(field, { ready: true, clock: 10, tick: 1, sees: () => true, driven: () => driven, travelYaw: () => 0, navigation: { stops: driven ? [] : [{}], paths: [] }, ford: { wet: sunk > 0, phase: sunk ? 1 : 0 },
    gunShot() {}, onShot() {}, spit() {}, velocity: (e, out) => out.set(0, 0, 0), land: () => 0 });
  t.after(() => { Object.assign(field, kept, { ready: false }); empty(); tankRoot.position.y = 0; });
  tankRoot.position.set(0, -sunk, 0);
  const silent = [];
  for (const id of SECONDARY_IDS) {
    applyLoadout(Object.fromEntries(SLOT_IDS.map(slot => [slot, id])));
    tankRoot.updateMatrixWorld(true);
    empty();
    // 순항미사일은 최소 사거리가 30m 를 넘으므로 그 밖에 세운다.
    const away = Math.max(30, WEAPON_CATALOG[id].minRangeM + 8);
    SLOT_IDS.forEach((slot, i) => { const root = new T.Object3D(); root.position.set(away * Math.sin(i), 0, away * Math.cos(i)); late.enemies.push({ id: i + 1, kind: 'heavy', alive: true, aimY: 1.75, root }); });
    const worn = weaponModules.filter(mod => mod.userData.slot), shots = new Set();
    assert.equal(worn.length, SLOT_IDS.length, id);
    // 재장전이 8초를 넘는 부포가 앞 경우의 남은 시간을 이어받지 않게 한다.
    for (const mod of worn) mod.userData.fireCd = 0;
    for (let i = 0; i < 240; i++) {
      const cold = worn.map(mod => mod.userData.fireCd);
      field.queue.drain(field.clock += 1 / 30);
      stepSideGuns(1 / 30, new Map());
      worn.forEach((mod, k) => { if (mod.userData.fireCd > cold[k]) shots.add(mod.userData.slot.id); });
    }
    if (!projectiles.length && !flameStreams.length || shots.size < SLOT_IDS.length) silent.push(`${id}: ${[...shots]}`);
  }
  assert.deepEqual(silent, []);
});

test('같은 부포를 끼운 다섯 자리가 저마다의 교전 규칙으로 겨눈다', t => {
  const kept = { ...field }, before = { ...turretModes };
  Object.assign(field, { ready: true, clock: 10, tick: 1, sees: () => true, driven: () => true, travelYaw: () => 0, navigation: { stops: [], paths: [] }, ford: { wet: false, phase: 0 },
    gunShot() {}, onShot() {}, spit() {}, velocity: (e, out) => out.set(0, 0, 0), land: () => 0 });
  t.after(() => { Object.assign(field, kept, { ready: false }); Object.assign(turretModes, before); empty(); });
  tankRoot.position.set(0, 0, 0);
  const wanted = { turret_front: 'air', turret_left: 'ground', turret_rear: 'air', hull_left: 'ground', hull_right: 'air' };
  for (const id of ['hmg', 'cram', 'kashtan', 'losat']) {
    applyLoadout(Object.fromEntries(SLOT_IDS.map(slot => [slot, id])));
    Object.assign(turretModes, wanted);
    tankRoot.updateMatrixWorld(true);
    empty();
    for (let i = 0; i < 10; i++) { const root = new T.Object3D(); root.position.set(40 * Math.sin(i), i % 2 ? 9 : 0, 40 * Math.cos(i)); late.enemies.push({ id: i + 1, kind: i % 2 ? 'air' : 'heavy', alive: true, aimY: 1.75, root }); }
    const worn = weaponModules.filter(mod => mod.userData.slot);
    // 탄의 자리는 다시 쓰므로 유도탄은 쏠 때마다 센다. 발사대가 표적으로 돌아가는 데 2초 넘게 걸리는 자리가 있어 8초를 본다.
    const homing = new Set();
    for (let i = 0; i < 240; i++) {
      field.queue.drain(field.clock += 1 / 30);
      stepSideGuns(1 / 30, new Map());
      for (const shot of projectiles) if (['missile', 'losat'].includes(shot.kind)) homing.add(shot.targetMode);
    }
    for (const { userData } of worn) assert.ok(userData.target && matchesTargetMode(wanted[userData.slot.id], userData.target), `${id} ${userData.slot.id}`);
    if (['kashtan', 'losat'].includes(id)) assert.deepEqual([...homing].sort(), ['air', 'ground'], id);
  }
});

test('20mm 대공포는 카쉬탄이 닿지 않는 230m의 적을 겨누고, 탄이 그 거리까지 날아간다', t => {
  const kept = { ...field };
  Object.assign(field, { ready: true, clock: 10, tick: 1, sees: () => true, driven: () => true, travelYaw: () => 0, navigation: { stops: [], paths: [] }, ford: { wet: false, phase: 0 },
    gunShot() {}, onShot() {}, spit() {}, velocity: (e, out) => out.set(0, 0, 0), land: () => 0 });
  t.after(() => { Object.assign(field, kept, { ready: false }); empty(); });
  tankRoot.position.set(0, 0, 0);
  const reached = {};
  for (const id of ['kashtan', 'flak20']) {
    applyLoadout({ turret_front: id, turret_left: null, turret_rear: null, hull_left: null, hull_right: null });
    tankRoot.updateMatrixWorld(true);
    empty();
    const root = new T.Object3D(); root.position.set(0, 40, 226); late.enemies.push({ id: 1, kind: 'air', alive: true, aimY: 0, root });
    for (let i = 0; i < 90; i++) { field.queue.drain(field.clock += 1 / 30); stepSideGuns(1 / 30, new Map()); }
    reached[id] = Math.max(0, ...projectiles.filter(shot => shot.kind === id).map(shot => shot.maxLife * shot.vel.length()));
  }
  assert.equal(reached.kashtan, 0);
  assert.ok(reached.flak20 > 215 && reached.flak20 < 250, String(reached.flak20));
  // 다섯 문이 가장 먼 거리로 쉬지 않고 쏴도 날아가는 탄이 준비한 자리 안이다.
  const { maxRangeM, muzzleSpeed, fireIntervalS } = WEAPON_CATALOG.flak20;
  assert.ok(OWN_LIMIT * Math.ceil(maxRangeM / muzzleSpeed * 1.05 / fireIntervalS) <= projectileCapacity.flak20);
});


test('부포 열 가지의 다섯 문은 저마다의 문과 표적으로 발사를 알린다', t => {
  const kept = { ...field }, reports = [];
  Object.assign(field, { ready: true, clock: 10, tick: 1, gunShot: (gun, target) => reports.push([gun, target]), onShot() {}, spit() {}, velocity: (e, out) => out.set(0, 0, 0), land: () => 0 });
  t.after(() => { Object.assign(field, kept, { ready: false }); empty(); });
  tankRoot.position.set(0, 0, 0);
  for (const id of SECONDARY_IDS) {
    applyLoadout(Object.fromEntries(SLOT_IDS.map(slot => [slot, id])));
    tankRoot.updateMatrixWorld(true);
    empty();
    reports.length = 0;
    const worn = weaponModules.filter(mod => mod.userData.slot);
    const targets = worn.map((_, i) => { const root = new T.Object3D(); root.position.set(30 * Math.sin(i), 0, 30 * Math.cos(i)); const unit = { id: i + 1, kind: 'heavy', alive: true, aimY: 1.75, root }; late.enemies.push(unit); return unit; });
    worn.forEach((mod, i) => parts.fireSingleSecondary(mod, null, false, targets[i]));
    assert.equal(reports.length, SLOT_IDS.length, id);
    reports.forEach(([gun, target], i) => {
      assert.equal(gun, worn[i].userData, `${id} ${i}`);
      assert.equal(target, targets[i], `${id} ${i}`);
    });
    assert.equal(new Set(reports.map(([gun]) => gun.filmed)).size, SLOT_IDS.length, id);
  }
});
