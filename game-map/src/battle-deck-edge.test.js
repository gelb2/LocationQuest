// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { Group, MeshBasicMaterial } from 'three';
import { supportedHeight } from './battle/bridge-route.js';

// 소리, 이펙트, 차체 그림만 격리한다. 상판, 밟는 면, 우리 전차와 적·호위전차가 앉는 식은 실제 코드다.
const url = source => 'data:text/javascript,' + encodeURIComponent(source);
const stubs = new Map(Object.entries({
  'audio/index.js': 'export const audio = { playBuildingCollapse() {} };',
  'field/hook.js': 'export const field = {};',
  'src/late.js': 'export const late = { camShake: 0, steeringPolicy: { pitchVel: 0 } };',
  'tank/hull.js': 'const v = () => ({ x: 0, y: 0, z: 0 }); export const tankRoot = { position: v(), rotation: v(), userData: {} }, chassisPivot = { position: v(), rotation: v() }, turretYaw = { position: v(), rotation: v() };',
  'tank/rock.js': 'export const rockPitch = () => 0, rockRoll = rockPitch; export function settleRock() {}',
  'tank/steering.js': 'export const steeringPolicy = { vL: 0, vR: 0, pitchVel: 0 };',
  'effects/spawn.js': 'export function spawnSprite() {}',
  'world/buildings.js': 'export const rubbleMat = {}; export function spawnBuildingDebris() {} export function spawnFloorDust() {}',
  'enemies/assets.js': 'export const crushedWrecks = [], enemies = [];',
}).map(([end, source]) => [end, url(source)]));
stubs.set('enemies/combat.js', url(`import { field } from '${stubs.get('field/hook.js')}'; export const sampleSurfaceHeight = (x, z, y) => field.height(x, z, y);`));
const fixture = registerHooks({
  resolve(id, context, next) {
    if (/\/src\/(battle|tank)\//.test(context.parentURL)) for (const [end, stub] of stubs) if (new URL(id, 'file:' + new URL(context.parentURL).pathname).pathname.endsWith('/' + end)) return { shortCircuit: true, url: stub };
    return next(id, context);
  },
});
const { wireDecks } = await import('./battle/decks.js');
const { wireGround } = await import('./battle/ground.js');
const { seat } = await import('./battle/roads/seat.js');
const { seatTank } = await import('../../game-mode/src/tank/stance.js');
fixture.deregister();
const { mountPieces, stockPieces } = await import('./battle/cut.js');
const { field } = await import(stubs.get('field/hook.js'));
const { late } = await import(stubs.get('src/late.js'));
const { tankRoot } = await import(stubs.get('tank/hull.js'));

const material = new MeshBasicMaterial(), mats = new Proxy({}, { get: () => material }), step = 1 / 60;
stockPieces();
mountPieces(new Group(), { defer() {} }, material);
// 떨어지기는 battle/field.js 의 식을 그대로 쓴다.
const source = readFileSync(new URL('./battle/field.js', import.meta.url), 'utf8'), from = source.indexOf('  field.tankFalls = ');
const wireFalls = new Function('field', 'tankRoot', 'late', source.slice(from, source.indexOf('\n  };', from) + 5));

/** 길이 160m, 폭 10m 고가. 단면은 16m마다다. */
const viaduct = (id, y) => ({ id, name: '시험고가', kind: 'viaduct', lanes: 2, oneway: 0, from: 0, ends: [1, 1], p: Array.from({ length: 11 }, (_, i) => [i * 1600, -500, i * 1600, 500, y * 100, 0]) });
let last;
function battle(...strips) {
  if (last) field.closeDecks(last); // 앞 시험의 상판이 격자에 남지 않게 한다
  for (const key of Object.keys(field)) delete field[key];
  Object.assign(field, { clock: 1, ready: true, ford: { phase: 0, wet: false }, fordHeight: land => land, tankSpeed: () => 1, supportedHeight, onFall() {}, tiles: new Map(), shade() {}, puff() {}, grain() {}, crack() {}, onCollapse() {}, closeRoads() {}, clearStreet() {}, beforeDamage() {} });
  wireGround({ frame: { size: 512, half: 256, at: () => '' }, ground: () => 0 });
  wireDecks(null, { mats });
  wireFalls(field, tankRoot, late);
  const data = { manifest: { bounds: [0, 0, 0, 0], originWgs84: [127, 37] }, mobility: { bridges: [], roads: [], bikePaths: [] }, surface: { water: [] }, street: { roadSurfaces: [] }, elevation: { waterY: 0 }, viaducts: { strips, piers: [] } };
  const tile = { id: '1_1', offset: [0, 0], data, group: new Group(), owned: new Map() };
  field.openDecks(tile);
  return last = tile;
}
/** 고가를 따라 보는 전차를 세우고 `seconds` 동안 앉힌다. */
function stand(x, y, z, seconds = 1) {
  Object.assign(tankRoot.position, { x, y, z });
  tankRoot.rotation.y = Math.PI / 2;
  tankRoot.userData = { surfY: y, surfPitch: 0, surfRoll: 0, fall: 0 };
  for (let i = 0; i < seconds / step; i++) { field.clock += step; seatTank(step); }
  return tankRoot.position.y;
}
const near = (a, b) => assert.ok(Math.abs(a - b) < .05, `${a} ≠ ${b}`);

test('가운데가 상판 위면 바퀴 자리가 상판 밖으로 나가도 떨어지거나 기울지 않는다', () => {
  battle(viaduct(7, 12));
  assert.equal(field.deckAt(80, 2, 12).lasting, false);
  assert.ok(!field.deckAt(80, 7.05, 12));
  near(stand(80, 12, 2, 3), 12);
  near(tankRoot.userData.surfRoll, 0);
});

test('가운데가 상판 밖으로 나가면 떨어진다', () => {
  battle(viaduct(7, 12));
  near(stand(80, 12, 5.5, 3), 0);
});

test('선 상판이 무너지면 바로 떨어진다', () => {
  const { spans } = battle(viaduct(7, 12)).decks[0], b = spans[2], x = (b.box[0] + b.box[2]) / 2;
  near(stand(x, 12, 2), 12);
  assert.ok(field.deckAt(x, 2, 12) === b);
  b.state = 'collapsing';
  field.clock += step;
  seatTank(step);
  assert.ok(tankRoot.userData.fall > 0);
  assert.ok(tankRoot.position.y < 12);
});

test('겹친 상판 밑을 지나는 전차는 위 상판으로 끌려 올라가지 않는다', () => {
  battle(viaduct(7, 12), viaduct(8, 20));
  near(stand(80, 0, 2), 0);
  near(stand(80, 12, 2), 12);
  near(stand(80, 20, 2), 20);
});

test('적과 호위전차는 가운데가 상판 위면 떨어지지 않고 밖으로 나가면 떨어진다', () => {
  for (const kind of ['heavy', 'light']) for (const escort of [true, false]) {
    battle(viaduct(7, 12));
    const unit = z => ({ kind, escort, hullRock: 0, root: { position: { x: 80, y: 12, z }, rotation: { x: 0, y: Math.PI / 2, z: 0 } } });
    const run = e => { for (let i = 0; i < 180; i++) { field.clock += step; seat(e, step); } return e.root.position.y; };
    near(run(unit(4.5)), 12);
    near(run(unit(5.5)), 0);
  }
});
