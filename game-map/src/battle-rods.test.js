// 정본: [신의 지팡이](../../design/BATTLE-CANON.md#신의-지팡이)
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { argos as ko } from './shared/copy/ko.js';
import { argos as en } from './shared/copy/en.js';
import { argos as ja } from './shared/copy/ja.js';
import { argos as de } from './shared/copy/de.js';

// 타격이 부르는 피해·폭발 함수만 기록하는 대역으로 바꾼다. 셈과 차례는 실제 모듈이다.
after(() => { made?.dispose(); delete globalThis.rodHits; });

let m, field, made, hits;
const step = 1 / 60;
const run = seconds => { for (let i = Math.round(seconds / step); i > 0; i--) made.step(step); };
const enemy = (x, z, more) => ({ alive: true, hp: 180, maxHp: 180, kind: 'heavy', root: { position: new Vector3(x, 0, z), visible: true }, ...more });
const house = (x, z, w = 8, more) => ({ x, z, w, d: w, h: 9, baseY: 0, hp: 148, maxHp: 148, state: 'intact', tiers: [], shake: 0, damageStage: 0, ring: [], ...more });

before(async () => {
  globalThis.location = { search: '?battle&seed=17' };
  m = { ...await import('./battle/rods.js'), heard: [], calls: [], enemies: [], crushedWrecks: [], concreteDebris: [], fracturedChunks: [] };
  ({ field } = await import('../../game-mode/src/field/hook.js'));
  field.ready = true;
  field.shake = 0;
  field.land = () => 0;
  field.gap = (b, x, z) => Math.max(0, Math.hypot(x - b.x, z - b.z) - b.w / 2);
  field.puff = field.flame = field.grain = () => {};
});
function open(houses = []) {
  hits = globalThis.rodHits = { field, enemies: [], buildings: [] };
  m.calls.length = m.heard.length = 0;
  made?.dispose();
  m.enemies.length = m.concreteDebris.length = m.fracturedChunks.length = m.crushedWrecks.length = 0;
  field.near = (x, z, reach) => houses.filter(b => field.gap(b, x, z) <= reach);
  const value = v => ({ value: v });
  made = m.makeRods({ shared: { sun: value(new Vector3(0, 1, 0)), day: value(1), cloud: value(null) }, noise: null }, {
    ready: () => field.ready, land: field.land, gap: field.gap, near: field.near,
    flame: field.flame, grain: field.grain, puff: field.puff, quake: () => field.quake?.(),
    getBlame: () => field.blame, setBlame: value => { field.blame = value; },
    getShake: () => field.shake, setShake: value => { field.shake = value; },
    installRods: instance => { field.rods = instance; },
    clearRods: instance => { if (field.rods === instance) field.rods = undefined; },
    enemies: m.enemies, crushedWrecks: m.crushedWrecks,
    concreteDebris: m.concreteDebris, fracturedChunks: m.fracturedChunks,
    playRodDescent: () => m.heard.push(['낙하', hits.clock]),
    playRodImpact: () => m.heard.push(['착탄', hits.clock]),
    spawnImpactExplosion(at, scale, silent) {
      m.calls.push(scale);
      if (!silent) throw Error('폭발음이 두 번 난다');
    },
    damageEnemy: (enemy, dmg, from) => hits.enemies.push([enemy, dmg, from.toArray(), field.blame]),
    damageBuilding: (b, dmg, at, way) => hits.buildings.push([b, dmg, at.toArray(), way.toArray(), field.blame]),
  });
  return made;
}

test('기둥, 화구, 섬광, 버섯구름의 차례와 시간을 지킨다', () => {
  open();
  assert.ok(made.meshes.every(mesh => !mesh.visible));
  assert.equal(m.rodStrike(field, 10, 5), true);
  const [each] = made.live, { rods } = m;
  let landed, first, peak = 0, dark, rises = 0, was = 0, gone;
  for (let i = 1; i < 60 * 13; i++) {
    made.step(step);
    const t = i * step - rods.fall;
    if (each.struck && landed === undefined) landed = i * step;
    if (!each.struck) assert.ok(each.beam.visible && !each.mass.visible && !made.veil);
    if (made.veil > 0 && first === undefined) { first = t; assert.ok(each.mass.visible, '화구가 먼저 부푼다'); }
    if (made.veil > 0 && !was) rises++;
    if (first !== undefined && !made.veil && dark === undefined) { dark = t; assert.ok(each.mass.visible, '시야가 돌아올 때 구름이 서 있다'); }
    was = made.veil; peak = Math.max(peak, was);
    if (gone === undefined && !each.mass.visible && t > .1) gone = t;
  }
  assert.ok(Math.abs(landed - rods.fall) <= step * 1.01);
  assert.ok(Math.abs(first - rods.flash.from) < .03);
  assert.ok(Math.abs(dark - (rods.flash.from + rods.flash.rise + rods.flash.hold + rods.flash.fall)) < .05);
  assert.equal(rises, 1, '섬광은 한 번');
  assert.equal(peak, rods.flash.peak);
  assert.ok(Math.abs(gone - rods.cloud.life) < .05);
  assert.deepEqual(m.calls, [1.42]);
  assert.ok(made.meshes.every(mesh => !mesh.visible));
  assert.equal(made.counts().active, 0);
});

test('동작 줄이기를 켠 기기는 섬광의 밝기 상한이 낮다', () => {
  for (let t = 0; t < 3; t += .01) assert.ok(m.flashAt(t, true) <= m.rods.flash.calm && m.flashAt(t, true) <= m.flashAt(t));
});

test('살상반경 안의 적은 모두 즉사하고 밖의 적은 피해가 없다', () => {
  open();
  const near = enemy(5, 0), edge = enemy(0, 81), jet = enemy(-12, 0, { kind: 'air', isJet: true }), far = enemy(83, 0), dead = enemy(1, 0, { alive: false });
  jet.root.position.y = 120;
  m.enemies.push(edge, far, dead, jet, near);
  made.strike(0, 0); run(2);
  assert.deepEqual(hits.enemies.map(([e, dmg]) => [e, dmg]), [[near, 9999], [edge, 9999]], '가까운 차례로 한 번씩');
  for (const [, , from, blame] of hits.enemies) assert.deepEqual([from, blame], [[0, 1, 0], 'rodsFromGod']);
  assert.deepEqual([m.rods.radius, m.enemyDamage(82), m.enemyDamage(82.1), m.buildingDamage(82), m.buildingDamage(0)], [82, 9999, 0, 0, 640]);
  assert.equal(field.blame, undefined, '타격의 이름을 되돌린다');
});

test('높이 뜬 공중 적과 화면에 없는 전투기는 맞지 않고 지상 적은 맞는다', () => {
  for (const ground of [0, 50]) {
    field.land = () => ground;
    try {
      open();
      const at = (x, y, more) => { const e = enemy(x, 0, more); e.root.position.y = ground + y; return e; };
      const air = { kind: 'air' }, jet = { kind: 'air', isJet: true };
      const low = at(1, 23.4, air), top = at(2, 26, air), above = at(3, 26.1, air), pass = at(4, 29, jet), high = at(5, 120, jet);
      const cooling = at(6, 10, jet), slope = at(7, 40);
      cooling.root.visible = false;
      m.enemies.push(low, top, above, pass, high, cooling, slope);
      made.strike(0, 0); run(2);
      assert.equal(hits.enemies.length, 3, `땅 높이 ${ground}m`);
      assert.deepEqual(new Set(hits.enemies.map(([e]) => e)), new Set([low, top, slope]), `땅 높이 ${ground}m`);
    } finally { field.land = () => 0; }
  }
});

test('충격파가 지나간 뒤에 내려온 공중 적은 맞지 않는다', () => {
  open();
  const heli = enemy(5, 0, { kind: 'air' });
  heli.root.position.y = 30;
  m.enemies.push(heli);
  made.strike(0, 0); run(1);
  heli.root.position.y = 20;
  run(1);
  assert.deepEqual(hits.enemies, []);
});

test('건물은 가까운 차례로 한 걸음에 한 채씩 한 번만 맞고 부술 수 없는 것은 그대로다', () => {
  const list = [house(20, 0), house(10, 0), house(-25, 0), house(90, 0), house(0, 8, 8, { lasting: true }), house(0, -8, 8, { isDeck: true }), house(0, -12, 8, { isDeck: true, lasting: true })];
  open(list);
  made.strike(0, 0);
  let before = 0;
  for (let i = 0; i < 120; i++) { made.step(step); assert.ok(hits.buildings.length - before <= 1); before = hits.buildings.length; }
  assert.deepEqual(hits.buildings.map(([b]) => list.indexOf(b)), [5, 1, 0, 2]);
  for (const [b, dmg, , way, blame] of hits.buildings) { assert.equal(dmg, m.buildingDamage(field.gap(b, 0, 0))); assert.ok(way[0] * b.x + way[2] * b.z > 0); assert.equal(blame, 'rodsFromGod'); }
});

test('육교 칸은 부서지는 피해를 받고 한강 다리 칸은 그대로다', async () => {
  const { isLasting } = await import('./battle/strip-shape.js');
  const span = (z, item) => house(0, z, 8, { isDeck: true, lasting: isLasting(item) });
  const han = span(10, { sourceId: '1029057349' }), foot = span(-20, { id: 'street_objects/footbridge/1' });
  assert.deepEqual([han.lasting, foot.lasting], [true, false]);
  open([han, foot]);
  made.strike(0, 0); run(2);
  const gap = field.gap(foot, 0, 0);
  assert.deepEqual(hits.buildings.map(([b, dmg]) => [b, dmg]), [[foot, m.buildingDamage(gap)]]);
  assert.ok(m.buildingDamage(gap) > 280 + 6 * 3.5, '6m 높이 육교 칸의 체력을 넘는다');
});

test('잔해와 파편은 착탄점에서 바깥으로 한 번 밀린다', () => {
  open([house(-14, 0, 4)]);
  const piece = (x, z) => ({ mesh: { position: new Vector3(x, 1, z) }, vel: new Vector3(), age: 0 });
  const near = piece(6, 8), far = piece(-20, 5), out = piece(90, 0), chunk = { ...piece(0, -9), settled: true };
  m.concreteDebris.push(near, far, out); m.fracturedChunks.push(chunk);
  const wreck = (x, z, air = false) => ({ root: { position: new Vector3(x, .5, z) }, vel: new Vector3(), radius: 3, baseY: .5, isFallingAir: air, crashed: !air });
  const hull = wreck(8, 0), stuck = wreck(-8, 0), falling = wreck(0, 12, true);
  m.crushedWrecks.push(hull, stuck, falling);
  made.strike(0, 0); run(3);
  for (const each of [near, far, chunk]) {
    const at = each.mesh.position;
    assert.ok(each.vel.x * at.x + each.vel.z * at.z > 0 && Math.abs(each.vel.x * at.z - each.vel.z * at.x) < 1e-9 && each.vel.y > 0);
  }
  assert.ok(near.vel.length() > far.vel.length());
  assert.equal(chunk.settled, false);
  assert.equal(out.vel.length(), 0);
  assert.ok(Math.abs(near.vel.length() - Math.hypot(m.rods.push.debris, m.rods.push.lift) * (1 - 10 / 82)) < 1e-6, '힘은 한 번');
  assert.ok(hull.root.position.x > 10 && hull.root.position.z === 0 && hull.root.position.y === .5);
  assert.ok(stuck.root.position.x < -8 && stuck.root.position.x > -11, '건물 앞에서 멈춘다');
  assert.ok(falling.vel.z > 0);
});

test('연달아 쏘면 준비한 네 벌이 함께 서고, 다섯째부터 돌려 쓰고 섬광은 되풀이하지 않는다', () => {
  open();
  const meshes = [...made.meshes];
  made.strike(0, 0);
  let rises = 0, was = 0;
  for (let i = 0; i < 60 * 14; i++) {
    if (i === 121) assert.equal(made.live.length, 4, '가득 찬 게이지로 쏜 네 발의 구름이 함께 서 있다');
    if (i === 60 || i === 90 || i === 120 || i === 150) assert.equal(made.strike(i, 0), true);
    made.step(step);
    if (made.veil > 0 && !was) rises++;
    was = made.veil;
    assert.ok(made.live.length <= 4);
  }
  assert.equal(rises, 1);
  assert.equal(m.calls.length, 5, '거둔 타격도 땅에 닿은 것으로 센다');
  assert.deepEqual(made.meshes, meshes);
  const counts = made.counts();
  assert.deepEqual([counts.size, counts.active, counts.overflow], [4, 0, 1]);
  made.strike(0, 0); run(1);
  assert.ok(made.veil > 0, '3초가 지나면 다시 켜진다');
});

test('전투가 끝나면 그림과 섬광과 시선을 모두 거둔다', () => {
  open();
  const camera = new PerspectiveCamera(44, 2, .5, 1000);
  camera.position.set(0, 12, 60); camera.lookAt(0, 3, 28); camera.updateMatrixWorld();
  const at = camera.position.clone(), facing = camera.quaternion.clone();
  made.strike(0, -30); run(.8);
  for (let i = 0; i < 30; i++) { camera.quaternion.copy(facing); made.aim(camera, step); }
  assert.ok(made.lean > 0 && made.lean <= m.rods.tilt.most);
  assert.deepEqual(camera.position, at, '카메라 자리는 그대로');
  made.clear();
  assert.deepEqual([made.live.length, made.veil, made.lean, made.counts().active], [0, 0, 0, 0]);
  assert.ok(made.meshes.every(mesh => !mesh.visible));
  field.ready = false;
  assert.equal(m.rodStrike(field, 0, 0), false);
  field.ready = true;
  field.shake = 0;
  made.dispose();
  assert.equal(m.rodStrike(field, 0, 0), false);
  made = undefined;
});

test('낙하음은 발동할 때, 착탄음은 땅에 닿을 때 한 번씩 낸다', () => {
  open();
  hits.clock = 0;
  m.rodStrike(field, 0, 0);
  for (let i = 1; i < 120; i++) { hits.clock = i * step; made.step(step); }
  assert.deepEqual(m.heard.map(([name]) => name), ['낙하', '착탄']);
  assert.equal(m.heard[0][1], 0);
  assert.ok(Math.abs(m.heard[1][1] - m.rods.fall) <= step + 1e-9);
});

test('말풍선과 무전이 네 언어에 있고 한국어는 원문 그대로다', () => {
  assert.equal(ko.breach.notes.rodsFromGod, 'Breach — 미 우주군 전략무기군 궤도투하 플랫폼 투하 시퀀스 승인');
  assert.deepEqual(ko.breach.radio.rodsFromGod, [
    ['우주작전사', '궤도 4번 플랫폼 투하 잠금 해제 감지. 대기권 재진입 항적 서울 도심 직하—요격 시간 없음.'],
    ['현장무전', '하늘에서 기둥이 떨어진다—차량 뒤집힌다! 충격파 온다, 전부 엎드려!'],
  ]);
  for (const { breach: { notes, radio } } of [en, ja, de]) { assert.ok(notes.rodsFromGod.startsWith('Breach — ')); assert.equal(radio.rodsFromGod.length, 2); for (const [name, text] of radio.rodsFromGod) assert.ok(name && text && !/[가-힣]/.test(name + text)); }
});

test('섬광 중에 멈추면 흰 막을 걷고, 이어지면 지난 시간에 맞춰 다시 셈한다', () => {
  open();
  m.rodStrike(field, 10, 5);
  while (made.veil < m.rods.flash.peak) made.step(step);
  made.pause();
  assert.equal(made.veil, 0);
  made.step(step);
  assert.ok(made.veil > 0);
});
