// 정본: [무장고](../../design/BATTLE-CANON.md#무장고)
// 6연장 로켓: 부포 가운데 가장 먼 사거리, 여섯 발과 다음 여섯 발 사이의 0.25초, 날아가던 탄이 사라지지 않는 자리 수. 겨눔·발사·비행은 게임의 실제 함수를 부른다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { loadGame } from './battle-game.fixture.mjs';

const { game, mode, done } = await loadGame('?battle&seed=7&debug');
const parts = Object.assign({}, ...await Promise.all(['weapons/guns.js', 'weapons/added-shots.js', 'weapons/added.js', 'weapons/catalog.js', 'weapons/side-guns.js', 'tank/modules.js', 'effects/spawn.js', 'effects/shot-flight.js', 'audio/index.js', 'input/pointer.js'].map(mode)));
done();
const { field, late, tankRoot, updateVFX } = game;
const { applyLoadout, effectPoolCounts, LOB, lobSeconds, OWN_LIMIT, prepareBattleEffects, prepareProjectiles, projectiles, SECONDARY_IDS, SLOT_IDS, stepSideGuns, turretModes, WEAPON_CATALOG, weaponModules } = parts;
prepareBattleEffects();
const shots = prepareProjectiles(), rocket = WEAPON_CATALOG.mlrs, lob = LOB.mlrs;

const only = slot => Object.fromEntries(SLOT_IDS.map(id => [id, id === slot ? 'mlrs' : null]));
function range(t, loadout, { velocity = [0, 0, 0], kind = 'heavy' } = {}) {
  const kept = { ...field }, before = { ...turretModes }, fired = [];
  Object.assign(field, { ready: true, clock: 10, tick: 1, sees: () => true, driven: () => true, travelYaw: () => 0, navigation: { stops: [], paths: [] }, ford: { wet: false, phase: 0 }, separate: [], near: () => [], height: () => -1, land: () => -1, blame: undefined,
    gunShot() {}, spit() {}, onHit() {}, velocity: (e, out) => out.fromArray(velocity), onShot: shot => { if (shot === 'mlrs') fired.push(field.clock); } });
  const empty = () => { field.queue.clear(); late.enemies.length = 0; while (projectiles.length) { const shot = projectiles.pop(); shot.pool.release(shot); } };
  t.after(() => { empty(); Object.assign(field, kept, { ready: false }); Object.assign(turretModes, before); });
  empty();
  tankRoot.position.set(0, 0, 0);
  applyLoadout(loadout);
  for (const id of SLOT_IDS) turretModes[id] = 'both';
  tankRoot.updateMatrixWorld(true);
  for (const { userData } of weaponModules) Object.assign(userData, { fireCd: 0, overdueS: 0, target: null });
  const enemy = (x, z) => { const root = new T.Object3D(); root.position.set(x, 0, z); const e = { id: late.enemies.length + 1, kind, radius: 2.4, alive: true, aimY: 1.75, root, hp: 1e9, maxHp: 1e9, barW: 1, fill: new T.Object3D(), fillMat: { color: new T.Color() }, isJet: kind === 'air', jetVel: new T.Vector3(...velocity) }; late.enemies.push(e); return e; };
  const step = dt => { field.tick++; field.clock += dt; field.queue.drain(field.clock); stepSideGuns(dt, new Map()); updateVFX(dt); };
  /** `ready` 가 참이 될 때까지 돌린다. 20초 안에 되지 않으면 실패다. */
  const until = ready => { for (let i = 0; !ready(); i++) { assert.ok(i < 1200, '20초 동안 쏘지 않는다'); step(1 / 60); } };
  return { enemy, fired, step, until, run: (seconds, dt) => { for (let left = seconds; left > 1e-9; left -= dt) step(dt); } };
}

test('첫 꼬리의 불꽃과 연기는 주포탑 미사일과 같은 그림과 농도로 시작한다', t => {
  const { vfxParticles, flyShot, releaseSpriteAt, softTex, cloudTex } = parts;
  const mark = vfxParticles.length;
  const clear = () => { while (vfxParticles.length > mark) releaseSpriteAt(vfxParticles.length - 1); };
  t.after(clear);
  const picture = kind => {
    const dt = 1 / 60;
    const shot = { kind, age: dt, grp: new T.Group(), vel: new T.Vector3(1, 1, 1), grav: 0 };
    flyShot(shot, dt);
    const trail = vfxParticles.slice(mark);
    assert.equal(trail.length, 2);
    assert.equal(trail[0].sp.material.map, softTex);
    assert.equal(trail[1].sp.material.map, cloudTex);
    const images = trail.map(({ sp, size0, size1, opacity, life, drag }) => {
      assert.ok(sp.visible && sp.position.equals(shot.grp.position));
      return [sp.material.color.getHex(), sp.material.blending, size0, size1, opacity, life, drag];
    });
    clear();
    return images;
  };
  assert.deepEqual(picture('mlrs'), picture('podMissile'));
});

test('한 초에 남는 꼬리 그림 수는 화면 주기에 따라 늘지 않고 정지 중에는 찍지 않는다', t => {
  const { vfxParticles, flyShot, releaseSpriteAt, softTex, cloudTex } = parts;
  const mark = vfxParticles.length, previous = field.seeded;
  t.after(() => {
    field.seeded = previous;
    while (vfxParticles.length > mark) releaseSpriteAt(vfxParticles.length - 1);
  });
  field.seeded = true;
  const shot = { kind: 'mlrs', age: 0, grp: new T.Group(), vel: new T.Vector3(1, 1, 1), grav: 0 };
  const random = Math.random;
  flyShot(shot, 0);
  assert.equal(vfxParticles.length, mark);
  for (const rate of [30, 40, 60, 120]) {
    let flames = 0, smoke = 0, draws = 0;
    try {
      Math.random = () => { draws++; return .5; };
      shot.age = 0;
      for (let i = 0; i < rate; i++) {
        shot.age += 1 / rate;
        flyShot(shot, 1 / rate);
        while (vfxParticles.length > mark) {
          const map = vfxParticles.at(-1).sp.material.map;
          if (map === softTex) flames++;
          if (map === cloudTex) smoke++;
          releaseSpriteAt(vfxParticles.length - 1);
        }
      }
    } finally { Math.random = random; }
    assert.deepEqual([flames, smoke, draws], [26, 12, 0], String(rate));
  }
});

test('6연장 로켓은 한 발마다 주포탑 미사일 소리만 한 번 낸다', t => {
  const { audio } = parts;
  const original = audio._file, calls = [];
  t.after(() => { audio._file = original; });
  audio._file = (name, options) => {
    if (name === 'MissileLaunch' || name === 'MlrsShot') calls.push({ time: field.clock, name, options });
    return true;
  };
  audio.playMissileLaunch();
  const main = calls.shift();
  assert.equal(main.name, 'MissileLaunch');
  assert.equal(main.options.as, undefined);
  const { enemy, fired, until } = range(t, only('turret_front'));
  enemy(0, 120);
  until(() => fired.length >= 6);
  assert.deepEqual(calls.map(call => call.time), fired);
  for (const { name, options } of calls) {
    assert.equal(name, main.name);
    assert.equal(options.as, 'MlrsShot');
    assert.equal(options.voices, 6);
    assert.equal(options.bus, audio.mainGun);
    assert.equal(options.gain, .285);
  }
});

test('부포 가운데 사거리가 가장 길고, 두 번째로 긴 부포의 1.1배인 260m다', () => {
  const reach = SECONDARY_IDS.filter(id => id !== 'mlrs').map(id => WEAPON_CATALOG[id].maxRangeM);
  assert.ok(reach.every(metres => rocket.maxRangeM > metres), `로켓 ${rocket.maxRangeM}m, 다른 부포 ${reach}`);
  assert.equal(rocket.maxRangeM, 260);
  assert.equal(rocket.maxRangeM, Math.round(Math.max(...reach) * 1.1));
  assert.equal(rocket.minRangeM, 25);
});

test('되풀이 시간과 연사력은 살보 값에서 나오고 발당 피해와 살상반경은 그대로다', () => {
  assert.deepEqual([lob.shots, lob.rippleS, lob.restS], [6, .12, .25]);
  assert.ok(Math.abs(rocket.fireIntervalS - ((lob.shots - 1) * lob.rippleS + lob.restS)) < 1e-9);
  assert.deepEqual([rocket.fireIntervalS, rocket.rpm, rocket.damage, rocket.blastRadiusM], [.85, 424, 14, 11]);
});

for (const [name, frame] of [['초당 60장', () => 1 / 60], ['초당 30장', () => 1 / 30], ['들쭉날쭉한 화면', i => [.0167, .031, .0205, .0333, .0167][i % 5]]])
  test(name + ': 여섯째 발에서 0.25초 뒤에 다음 여섯 발을 쏘고 60초 동안 밀려 쌓이지 않는다', t => {
    const { enemy, fired, step } = range(t, only('turret_front'));
    enemy(0, 120);
    let slowest = 0;
    for (let i = 0; field.clock < 70; i++) { const dt = frame(i); slowest = Math.max(slowest, dt); step(dt); }
    const salvos = [];
    for (let i = 0; i + lob.shots <= fired.length; i += lob.shots) salvos.push(fired.slice(i, i + lob.shots));
    assert.ok(salvos.length >= 69, String(salvos.length));
    salvos.forEach((six, i) => {
      for (let k = 1; k < 6; k++) assert.ok(Math.abs(six[k] - six[k - 1] - lob.rippleS) <= slowest + 1e-6, `${i}번째 묶음 ${k}: ${six[k] - six[k - 1]}`);
      if (i) assert.ok(Math.abs(six[0] - salvos[i - 1][5] - lob.restS) <= slowest + 1e-6, `${i}번째 묶음: ${six[0] - salvos[i - 1][5]}`);
      // 처음 쏜 때부터 센 시각이 한 프레임 넘게 어긋나지 않는다.
      assert.ok(Math.abs(six[0] - salvos[0][0] - i * rocket.fireIntervalS) <= slowest + 1e-6, `${i}번째 묶음은 ${(six[0] - salvos[0][0]).toFixed(3)}초에 나간다`);
    });
  });

test('쉬다가 새 표적을 만나면 재장전이 끝난 때를 앞당겨 세지 않는다', t => {
  const { enemy, fired, run } = range(t, only('turret_front'));
  const first = enemy(0, 120);
  run(1, 1 / 30);
  first.alive = false;
  run(3, 1 / 30);
  const before = fired.length;
  enemy(0, 100);
  run(2.6, 1 / 30);
  const next = fired.slice(before);
  assert.ok(next.length >= 12);
  assert.ok(next[6] - next[5] >= lob.restS - 1 / 30 - 1e-6, String(next[6] - next[5]));
});

test('다섯 문이 60초를 쉬지 않고 쏴도 날아가던 탄과 다른 무기의 연기가 사라지지 않는다', t => {
  for (const [name, velocity, kind] of [['멀어지는 지상 적', [0, 0, 9], 'heavy'], ['멀어지는 전투기', [0, 0, 72], 'air']]) {
    const before = shots.inventory().mlrs.overflow, { enemy, fired, run } = range(t, Object.fromEntries(SLOT_IDS.map(id => [id, 'mlrs'])), { velocity, kind });
    // 다섯 문의 총구 높이에서 재어 사거리 안에 드는 가장 먼 자리.
    enemy(0, rocket.maxRangeM - 4);
    run(60, 1 / 60);
    const { mlrs } = shots.inventory(), { rocketSprites, sprites } = effectPoolCounts();
    assert.ok(fired.length >= OWN_LIMIT * lob.shots * 68, `${name} ${fired.length}발`);
    assert.equal(mlrs.overflow, before, `${name}: 날아가던 탄 ${mlrs.overflow - before}발이 사라진다. 함께 난 탄 ${mlrs.peak}/${mlrs.size}`);
    assert.deepEqual([rocketSprites.overflow, sprites.overflow], [0, 0], `${name}: 함께 보인 연기 ${rocketSprites.peak}/${rocketSprites.size}`);
    t.diagnostic(`${name}: 탄 ${mlrs.peak}/${mlrs.size}, 연기와 불꽃 ${rocketSprites.peak}/${rocketSprites.size}`);
  }
});

test('사거리 끝의 적 둘레 7m 안에서 터진다', t => {
  const { enemy, until } = range(t, only('turret_front')), at = enemy(0, 256).root.position, spots = [];
  field.onHit = shot => { if (shot.kind === 'mlrs') spots.push(Math.hypot(shot.grp.position.x - at.x, shot.grp.position.z - at.z)); };
  until(() => spots.length >= 24);
  assert.ok(spots.every(metres => metres < lob.spreadM + 1.5), spots.map(metres => metres.toFixed(1)).join(' '));
  assert.ok(lobSeconds(lob, rocket.maxRangeM) < 4);
});

test('살보 도중에 부포를 빼거나 다른 자리로 옮기면 남은 발을 쏘지 않고, 멈춘 동안에는 예약이 기다린다', t => {
  const { enemy, fired, until, run } = range(t, only('turret_front'));
  enemy(0, 120);
  until(() => fired.length >= 2);
  const kept = field.queue.length;
  assert.equal(kept, 4);
  field.queue.drain(field.clock); // 멈춤 화면: 전투 시계가 서면 예약이 나가지 않는다
  assert.equal(fired.length, 2);
  applyLoadout(only('hull_left'));
  for (const { userData } of weaponModules) userData.target = null;
  late.enemies.length = 0;
  run(1, 1 / 60);
  assert.equal(fired.length, 2);
  applyLoadout(only('turret_front'));
  enemy(0, 120);
  until(() => fired.length >= 4);
  applyLoadout(only(null));
  run(1, 1 / 60);
  assert.equal(fired.length, 4);
});

test('표적이 죽으면 다음 묶음은 남은 적을 새로 겨눈다', t => {
  const { enemy, fired, until } = range(t, only('turret_front'));
  const near = enemy(0, 90);
  enemy(12, 180);
  until(() => fired.length >= 6);
  near.alive = false;
  until(() => fired.length >= 12);
  const { userData } = weaponModules.find(mod => mod.userData.slot);
  assert.equal(userData.target.id, 2);
  const newest = projectiles.at(-1), left = newest.maxLife;
  assert.ok(Math.hypot(newest.vel.x, newest.vel.z) * left > 165, '새 표적의 거리까지 난다');
});

test('발사와 폭발이 먼저 자리를 쓰고 꼬리 연기, 불꽃 순으로 양보한다', t => {
  const { vfxParticles, spawnSprite, releaseSpriteAt, flyShot, softTex } = parts;
  const mark = vfxParticles.length;
  t.after(() => { while (vfxParticles.length > mark) releaseSpriteAt(vfxParticles.length - 1); });
  const pos = new T.Vector3(), vel = new T.Vector3();
  const first = { kind: 'mlrs', age: .016, grp: new T.Group(), vel, grav: 0 };
  const shot = { pos, vel, color: 0xffffff, size0: 1, size1: .5, life: .1, rocket: true };
  const free = () => effectPoolCounts().rocketSprites.free;
  const overflow = effectPoolCounts().rocketSprites.overflow;
  assert.ok(free() > 185);
  for (let n = free() - 185; n > 0; n--) spawnSprite(shot);
  flyShot(first, .016);
  assert.equal(free(), 184);
  assert.equal(vfxParticles.at(-1).sp.material.map, softTex);
  for (let n = free() - 112; n > 0; n--) spawnSprite(shot);
  flyShot(first, .016);
  assert.equal(free(), 112);
  spawnSprite(shot);
  assert.equal(free(), 111);
  assert.equal(effectPoolCounts().rocketSprites.overflow, overflow);
});
