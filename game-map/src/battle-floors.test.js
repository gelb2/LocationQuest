// 정본: [지도 전투](../../design/BATTLE-CANON.md#전투-효과음과-불길)
// 겹친 고가의 위아래를 가른다: 전차의 건물 들이받기, 적 밟기, 민간 차량, 화염방사기. 폭탄은 battle-swept-hit, 호위전차는 battle-escort 가 본다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from 'three';
import { underDeck } from './battle/deck-gap.js';
import { crushEnemy } from '../../game-mode/src/enemies/crush.js';
import { apartFloors, floorGap } from '../../game-mode/src/enemies/floors.js';
import { bindEnemyRules } from '../../game-mode/src/enemies/rule-ports.js';

const data = source => 'data:text/javascript,' + encodeURIComponent(source);
const shared = data(`export const field = { clock: 0, seed: 3 }; export const tankRoot = { position: { x: 0, y: 0, z: 0 }, rotation: { y: 0 } }; export const enemies = [];
  export const near = [], hits = [], flameStreams = [], groundFires = [], hurt = [], deck = { top: undefined };`);
const { field, tankRoot, enemies, near, hits, flameStreams, groundFires, hurt, deck } = await import(shared);
const pick = names => data(`export { ${names} } from '${shared}';`);
/** ground.js 의 deckAt 과 같이, 묻는 높이가 상판보다 `underDeck` 넘게 낮으면 땅이다. */
const terrain = data(`import { deck } from '${shared}'; export const sampleTerrainHeight = (x, z, y) => deck.top !== undefined && (y === undefined || y > deck.top - ${underDeck}) ? deck.top : 0;`);
const cars = new Map([
  ['enemies/assets.js', pick('enemies')], ['field/hook.js', pick('field')], ['tank/hull.js', pick('tankRoot')],
  ['/late.js', data('export const late = { steeringPolicy: { vL: 0, vR: 0 } }')],
  ['detail-range/crowds.js', data('export const pressed = {}')],
  ['shadow-patch.js', data('export const crownBox = () => 0, emptyBox = a => a')],
]);
const flames = new Map([
  ['../compat/three.js', import.meta.resolve('three')], ['../enemies/assets.js', pick('enemies')],
  ['../enemies/combat.js', data(`import { hurt } from '${shared}'; export const damageEnemy = e => hurt.push(e), getEnemyAimPos = (e, out) => out.copy(e.root.position);`)],
  ['../world/buildings.js', data(`import { near, hits } from '${shared}'; export const buildingsNear = () => near, damageBuilding = b => hits.push(b), overBuilding = () => true, refBuildings = { visible: true };`)],
  ['../world/terrain.js', terrain],
  ['./spawn.js', data(`import { flameStreams, groundFires } from '${shared}'; export { flameStreams, groundFires };
    export const igniteGround = (x, y, z, floor) => groundFires.push({ x, y, z, floor, life: 3, acc: 0, dmgAcc: 0, emitPos: { set() { return this; } }, emitVel: { set() {} } }),
      releaseFireAt = i => groundFires.splice(i, 1), releaseFlameAt = i => flameStreams.splice(i, 1), spawnSprite = () => {};`)],
]);
const alias = registerHooks({ resolve(id, context, next) {
  const from = context.parentURL ?? '';
  if (from.endsWith('/effects/flames.js') && flames.has(id)) return { shortCircuit: true, url: flames.get(id) };
  const key = from.includes('/src/battle/') && [...cars.keys()].find(end => id.endsWith(end));
  return key ? { shortCircuit: true, url: cars.get(key) } : next(id, context);
} });
const { hooks } = await import('./battle/hooks.js');
const { wireDrivers } = await import('./battle/drivers.js');
const { under } = await import('./battle/street-knock.js');
const { stepFlames, stepGroundFires } = await import('../../game-mode/src/effects/flames.js');
alias.deregister();

test('2.4m 넘게 다르면 다른 층이고, 높이를 모르면 같은 층이다', () => {
  assert.equal(apartFloors(0, floorGap), false);
  assert.equal(apartFloors(0, floorGap + .01), true);
  assert.equal(apartFloors(undefined, 8), false);
  assert.equal(apartFloors(0, 2.8, 14), false);
});

// ── 전차와 건물 ──
const late = { steeringPolicy: {}, camShake: 0 }, fallen = [];
const resolve = new Function('refBuildings', 'field', 'buildingsNear', 'tankRoot', 'THREE', 'travel', 'contact', 'late', 'collapseBuilding', 'damageBuilding',
  readFileSync(new URL('../../game-mode/src/world/buildings.js', import.meta.url), 'utf8').match(/export function resolveTankBuildingCollisions[\s\S]*?\n}\n/)[0].replace('export ', '') + 'return resolveTankBuildingCollisions;')(
  { visible: true }, {}, () => near, tankRoot, T, new T.Vector3(), new T.Vector3(), late, b => fallen.push(b), b => fallen.push(b));
function ramsAt(tankY, baseY, isTall) {
  near.length = fallen.length = 0;
  near.push({ state: 'intact', x: 0, z: 8, w: 8, d: 8, baseY, h: 5, isTall, hitCooldown: 0 });
  Object.assign(tankRoot.position, { x: 0, y: tankY, z: 0 });
  Object.assign(late.steeringPolicy, { vL: 5, vR: 5, pitchVel: 0, rollVel: 0 });
  resolve(1 / 60, 0, 1, { linearVel: 5 });
  return { hit: fallen.length > 0, z: tankRoot.position.z, speed: late.steeringPolicy.vL };
}

test('전차는 발밑과 머리 위의 건물을 들이받지 않고, 같은 높이의 건물은 전처럼 들이받는다', () => {
  for (const isTall of [false, true]) {
    for (const [tankY, baseY] of [[8, 0], [5, 0], [0, 12], [0, 8.9]]) assert.deepEqual(ramsAt(tankY, baseY, isTall), { hit: false, z: 0, speed: 5 }, `${tankY} ${baseY}`);
    for (const [tankY, baseY] of [[0, 0], [4.9, 0], [0, 8.8], [0, -2]]) assert.equal(ramsAt(tankY, baseY, isTall).hit, true, `${tankY} ${baseY}`);
  }
  assert.ok(ramsAt(0, 0, true).z < 0, '높은 건물은 전차를 밀어낸다');
});

// ── 적 밟기 ──
test('궤도는 같은 층의 적만 밟는다', t => {
  let y = 0;
  t.after(bindEnemyRules({
    state: { crusherLevel: 1 }, random: () => 1,
    impact: { localPosition: (_, out) => Object.assign(out, { x: 0, y, z: 4 }), health() {}, compressed() {}, drag() {}, grind() {}, sparks() {} },
  }));
  for (const [at, crushed] of [[0, true], [1.5, true], [-1.5, true], [8, false], [-8, false]]) {
    y = at;
    const e = { crushLevel: 0, radius: 2, kind: 'light', hp: 100, maxHp: 100, crushSoundCd: 1 };
    crushEnemy(e, true, .1);
    assert.equal(e.hp < 100, crushed, `${at}`);
    assert.equal(Boolean(e.crushing), crushed, `${at}`);
  }
});

// ── 민간 차량 ──
/** (2, 0, 0) 에 선 차 한 대. */
function parkedCar(t) {
  const before = hooks.drive, log = { flattened: [], pressed: 0 };
  Object.assign(field, { under, squad: undefined, cellOf: () => [], land: () => 0, water: () => 0, gap: () => 9, ready2: () => true, height: () => 0, puff() {},
    flattenCar: (c, how) => { log.flattened.push(how); return {}; }, pressWreck: () => log.pressed++ });
  enemies.length = 0;
  Object.assign(tankRoot.position, { x: 100, y: 0, z: 100 });
  wireDrivers();
  field.startDrivers();
  const points = [{ x: 0, y: 0, z: 0 }, { x: 200, y: 0, z: 0 }], route = { points, marks: [0, 200], length: 200 };
  const tile = { id: 'a', offset: [0, 0], data: { street: { fences: [] } }, traffic: { routes: [route], cars: [{ route, start: 2, speed: 0, color: 0 }], kindOf: () => 'sedan' } };
  field.joinDrivers(tile);
  hooks.drive(tile);
  t.after(() => { field.restoreDrivers(); field.closeDrivers(tile); hooks.drive = before; });
  const [car] = field.drivers.all();
  return { car, log, step: () => field.updateDrivers(field.drivers.rules.step * 1.01) };
}

test('발밑 판정은 같은 층만 본다', () => {
  Object.assign(tankRoot.position, { x: 0, y: 8, z: 0 });
  assert.equal(under(0, 0, .3, 8), true);
  assert.equal(under(0, 0, .3, 0), false);
  assert.equal(under(0, 0, .3, 16), false);
  assert.equal(under(0, 0), true, '높이를 주지 않으면 전과 같다');
});

for (const [who, y, squashed] of [['전차', 0, true], ['전차', 8, false], ['전차', -8, false], ['적', 0, true], ['적', 8, false], ['호위전차', 0, true], ['호위전차', -8, false]]) {
  test(`${who}${who === '적' ? '이' : '가'} 높이 ${y}m 에서 겹치면 차는 ${squashed ? '눌린다' : '그대로다'}`, t => {
    const { car, log, step } = parkedCar(t);
    const position = { x: car.x, y, z: car.z };
    if (who === '전차') Object.assign(tankRoot.position, position);
    if (who === '적') enemies.push({ kind: 'light', alive: true, root: { parent: {}, visible: true, position } });
    if (who === '호위전차') field.squad = { units: [{ live: true, root: { position } }] };
    step();
    assert.equal(log.flattened.length, squashed ? 1 : 0);
  });
}

test('달려드는 차는 같은 층의 전차에만 부딪혀 터진다', t => {
  for (const [y, burst] of [[8, false], [-8, false], [0, true]]) {
    const { car, log, step } = parkedCar(t);
    Object.assign(car, { state: 'charge', timer: 5, think: 0 });
    Object.assign(tankRoot.position, { x: car.x, y, z: car.z });
    step();
    assert.equal(log.flattened.some(how => how.burnt), burst, `${y}`);
  }
});

test('불탄 차체는 같은 층의 전차가 밟아야 납작해진다', t => {
  const { car, log, step } = parkedCar(t);
  field.shock(car.x, car.z, 1);
  step();
  assert.equal(log.flattened.length, 1);
  Object.assign(tankRoot.position, { x: car.x, y: 8, z: car.z });
  step();
  assert.equal(log.pressed, 0);
  tankRoot.position.y = 0;
  step();
  assert.equal(log.pressed, 1);
});

// ── 화염방사기 ──
function burn(at, vel = [0, 0, 20]) {
  hits.length = flameStreams.length = groundFires.length = hurt.length = enemies.length = 0;
  const from = new T.Vector3(...at);
  flameStreams.push({ age: 0, life: 3, pos: from.clone(), from, vel: new T.Vector3(...vel), target: null, emitAcc: 0, emitPos: new T.Vector3(), emitVel: new T.Vector3(), offset: new T.Vector3() });
}
const flow = () => { while (flameStreams.length) stepFlames(1 / 60); };
/** z=0 에서 5m, z=30 에서 11m 로 오르는 두께 1m 의 상판. */
const ramp = { state: 'intact', isDeck: true, topAt: (x, z) => 5 + .2 * z, depth: 1, baseY: 4, h: 7 };

test('평평한 상판 밑의 불길은 막히지 않고 땅에 남는다', () => {
  deck.top = 8; near.length = 0;
  near.push({ state: 'intact', baseY: 7, h: 1 });
  burn([0, 3, 0]);
  flow();
  assert.deepEqual(hits, []);
  assert.equal(groundFires.length, 1);
  assert.ok(Math.abs(groundFires[0].y - .15) < 1e-9, `${groundFires[0].y}`);
  assert.ok(groundFires[0].z > 8, '첫 걸음에 꺼지지 않는다');
});

test('위에서 떨어진 불길은 상판에 남는다', () => {
  deck.top = 8; near.length = 0;
  burn([0, 11, 0]);
  flow();
  assert.ok(Math.abs(groundFires[0].y - 8.15) < 1e-9, `${groundFires[0].y}`);
});

test('상판 아랫면 가까이 쏜 불길은 상판 위에 불을 남기지 않는다', () => {
  deck.top = 8; near.length = 0;
  const slab = { state: 'intact', isDeck: true, topAt: () => 8, depth: .82, baseY: 7.18, h: .82 };
  near.push(slab);
  for (const y of [6.1, 6.5, 7]) {
    burn([0, y, 0], [0, 0, 5]);
    flow();
    assert.ok(groundFires.length === 1 && groundFires[0].y < 1, `${y}: ${groundFires[0]?.y}`);
  }
});

test('비탈진 상판 밑은 지나가고, 상판 높이로 쏘면 막힌다', () => {
  deck.top = undefined; near.length = 0;
  near.push(ramp);
  burn([0, 5, 20], [0, 0, 5]);
  stepFlames(1 / 60);
  assert.deepEqual(hits, [], '상판 아랫면 8m 에서 3m 아래다');
  burn([0, 8.8, 20], [0, 0, 5]);
  stepFlames(1 / 60);
  assert.deepEqual(hits, [ramp]);
});

test('바닥의 불은 같은 층끼리 합치고 같은 층의 적만 태운다', () => {
  near.length = 0;
  deck.top = 8;
  burn([0, 11, 0], [0, 0, 0]);
  flow();
  const upper = groundFires[0];
  flameStreams.push({ age: 0, life: 3, pos: new T.Vector3(0, 3, 0), from: new T.Vector3(0, 3, 0), vel: new T.Vector3(), target: null, emitAcc: 0, emitPos: new T.Vector3(), emitVel: new T.Vector3(), offset: new T.Vector3() });
  flow();
  assert.equal(groundFires.length, 2, '위아래의 불은 합치지 않는다');
  const foe = y => ({ alive: true, kind: 'light', radius: 2, root: { position: new T.Vector3(0, y, 0) } });
  const below = foe(0), above = foe(8);
  enemies.push(below, above);
  upper.dmgAcc = .25;
  groundFires.splice(0, groundFires.length, upper);
  stepGroundFires(.01);
  assert.deepEqual(hurt, [above]);
});

test('벽에 맞아 높이 남은 불도 바닥의 적을 태우고 같은 층의 불과 합친다', () => {
  deck.top = undefined; near.length = 0;
  near.push({ state: 'intact', baseY: 0, h: 30 });
  burn([0, 4.5, 0], [0, 0, 5]);
  flow();
  assert.ok(groundFires[0].y > 3, `${groundFires[0].y}`);
  assert.equal(groundFires[0].floor, 0);
  near.length = 0;
  flameStreams.push({ age: 0, life: 3, pos: new T.Vector3(0, .2, 0), from: new T.Vector3(0, .2, 0), vel: new T.Vector3(), target: null, emitAcc: 0, emitPos: new T.Vector3(), emitVel: new T.Vector3(), offset: new T.Vector3() });
  flow();
  assert.equal(groundFires.length, 1, '바닥이 같으면 합친다');
  const low = { alive: true, kind: 'light', radius: 2, root: { position: new T.Vector3(0, .9, 0) } };
  enemies.push(low);
  groundFires[0].dmgAcc = .25;
  stepGroundFires(.01);
  assert.deepEqual(hurt, [low]);
});
