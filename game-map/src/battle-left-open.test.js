// 정본: [뒤로 내렸다 돌아올 때](../../design/BATTLE-CANON.md#뒤로-내렸다-돌아올-때)
// 앞 화면에서 무너진 건물이 있는 채로 전투를 여는 순서를 그대로 밟는다. 조각이 먼저 서고, 그 뒤에 전투(battle/index.js)가 이어받는다.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';

// 화면·소리·적·길·다리·거리만 대신한다. 조각 잇기(field.js), 건물 기록, 잔해, 파편의 자리(batch.js)는 실제 코드다.
const url = source => 'data:text/javascript,' + encodeURIComponent(source), three = JSON.stringify(import.meta.resolve('three'));
const stubs = {
  'field/hook.js': 'export const field = {};',
  '/late.js': 'export const late = { camShake: 0, steeringPolicy: { linearVel: 0 } };',
  'tank/hull.js': `import * as T from ${three}; export const tankRoot = new T.Group();`,
  'audio/index.js': 'export const audio = {};',
  'enemies/combat.js': 'export function getEnemyAimPos() {}',
  'world/buildings.js': `import * as T from ${three};
    const mat = () => new T.MeshStandardMaterial();
    export const rubbleMat = mat(), exposedCoreMat = mat(), bldDmgMat = mat(), rebarMat = mat(), winMat = mat();
    export const debrisGeo = new T.BoxGeometry(), rebarGeo = new T.BoxGeometry(), rubbleGroup = new T.Group();
    export const concreteDebris = [], fallingTiers = [], fracturedChunks = [], refBuildings = new T.Group(), debris = { prepare() {} };
    export const buildInternalCore = (w, h, d, core) => core ?? new T.Group();
    export function collapseBuilding() {}`,
  './scene.js': `import * as T from ${three}; import { makeBatches } from ${JSON.stringify(import.meta.resolve('./battle/batch.js'))};
    export const camera = new T.PerspectiveCamera(), layer = () => {}, batches = makeBatches(Object.assign(new T.Group(), { draw(mesh) { this.add(mesh); }, erase(mesh) { this.remove(mesh); } }));`,
  './decks.js': 'import { field } from "field"; export const wireDecks = () => Object.assign(field, { openDecks() {}, joinDecks() {}, closeDecks() {} });',
  './streets.js': 'import { field } from "field"; export const wireStreets = () => Object.assign(field, { openStreets() {}, joinStreets() {}, closeStreets() {} });',
  './drivers.js': 'import { field } from "field"; export const wireDrivers = () => Object.assign(field, { joinDrivers() {}, closeDrivers() {} });',
  './roads.js': 'import { field } from "field"; export const wireRoads = () => { field.closeRoads = () => {}; };',
  './recoil.js': 'export const wireRecoil = () => {};',
  './tally.js': 'export const wireTally = () => {};',
};
const hook = url(stubs['field/hook.js']);
registerHooks({ resolve(id, context, next) {
  if (id === 'field') return { shortCircuit: true, url: hook };
  if (/\/src\/battle\//.test(context.parentURL ?? '')) for (const [end, source] of Object.entries(stubs))
    if (end.startsWith('./') ? id === end : id.endsWith(end)) return { shortCircuit: true, url: url(source) };
  return next(id, context);
} });
globalThis.Worker = class { terminate() {} };
const { wireField } = await import('./battle/field.js');
const { hooks } = await import('./battle/hooks.js');
const { stockPieces } = await import('./battle/cut.js');
const { wallCracks } = await import('./battle/wall-damage.js');
const { field } = await import(hook);
const { tankRoot } = await import(url(stubs['tank/hull.js']));
const { batches } = await import(url(stubs['./scene.js']));
stockPieces();

const root = new URL('../public/cities/seoul/tiles/-13_-2/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('../index.json', root)));
const stem = new URL(`structures-${index.tiles['-13_-2'].layers.structures[0].slice(0, 12)}.json`, root), packed = new URL(stem.href + '.gz');
const { buildings } = JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(stem)).data;
const items = buildings.map(item => ({ ...item, baseY: 0, holes: item.holes ?? [] }));

// 전투를 여는 코드에서 지도를 잇는 줄부터 준비를 마치는 줄까지. 이름을 모르는 것은 아무 일도 하지 않는다.
const source = readFileSync(new URL('./battle/index.js', import.meta.url), 'utf8').match(/\n {2}const \{ tracks \} = wireField\([^]*?\n {2}field\.ready = true;/)[0];
const quiet = new Proxy(function () {}, { get: (own, key) => key === Symbol.iterator ? function* () {} : key === Symbol.toPrimitive ? () => 0 : quiet, apply: () => quiet, set: () => true });
const run = given => new Function('scope', `with (scope) {${source}}`)(new Proxy(given, { has: () => true, get: (own, key) => key === Symbol.unscopables ? undefined : key in own ? own[key] : quiet, set: () => true }));

/** 화면을 다시 연다: 저장을 받고, 지도가 조각을 세우고, 전투가 이어받는다. */
function open(t, saved, at = [0, 0]) {
  for (const key of Object.keys(field)) delete field[key];
  // 벽의 금은 이 구간 앞에서 먼지와 함께 만든다(battle/dust.js).
  Object.assign(field, { clock: 0, tick: 0, grain() {}, puff() {}, wallCracks: wallCracks([new THREE.Object3D()], new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), 1)) });
  const closing = [], lifetime = { defer: act => closing.push(act) };
  const close = () => { while (closing.length) closing.pop()(); };
  t.after(close);
  hooks.recall(saved);
  const tile = { id: '-13_-2', offset: [0, 0], data: { structures: { buildings: items } }, replaced: new Set(hooks.fallen.get('-13_-2')), state: 'built', group: new THREE.Group(), terrainAt: () => 0, owned: new Map() };
  hooks.opened(tile);
  const material = () => new THREE.MeshStandardMaterial(), mats = { facades: Array.from({ length: 16 }, material), roofTile: {}, bridge: material(), foundation: material() };
  const world = { mats, frame: { size: 512, half: 256, at: () => '' }, ground: () => 0, props: { drop() {} }, inDrawReach: () => true, again() {} };
  batches.beginPreparation();
  run({ Object, wireField, renderer: {}, world, start: { at, yaw: 0 }, prepared: undefined, lifetime, field, batches, charredMaterials: { scrap: new THREE.BoxGeometry(), [Symbol.iterator]: function* () {} } });
  return { tile, close, ruined: tile.houses.filter(b => b.state === 'ruined') };
}
const chosen = items.slice(0, 3).map(({ id }) => id);

for (const count of [0, 3, items.length]) test(`무너진 건물 ${count}채를 이어받아도 전투가 서고 잔해가 놓인다`, t => {
  const ids = items.slice(0, count).map(({ id }) => id);
  const { ruined } = open(t, { tiles: { '-13_-2': ids }, models: [] });
  assert.deepEqual(ruined.map(b => b.id), ids);
  assert.deepEqual(Object.values(field.ruinsLeft().tiles).flat().sort(), [...ids].sort());
});

const whole = b => { const scraps = b.rubbleMesh?.userData.scraps ?? []; return scraps.length > 0 && !scraps.includes(null); }; // `false` 는 궤도로 밀어낸 조각이다
// 조각의 가운데와 네 귀퉁이. 건물이 적힌 차례와 상관없이 가까운 것이 남아야 한다.
for (const at of [[0, 0], [-200, -200], [200, 200], [-200, 200], [200, -200]]) test(`잔해 자리가 모자라면 먼 잔해부터 거둔다. (${at})에 선 전차 둘레 150m의 잔해는 조각 하나도 빠지지 않는다`, t => {
  const { ruined } = open(t, { tiles: { '-13_-2': items.map(({ id }) => id) }, models: [] }, at);
  const near = ruined.filter(b => Math.hypot(b.x - at[0], b.z - at[1]) < 150);
  assert.ok(near.length > 30, '가까운 건물 ' + near.length);
  assert.ok(ruined.some(b => !whole(b)), '자리가 모자란 판이어야 한다');
  assert.deepEqual(near.filter(b => !whole(b)).map(b => b.id), [], '둘레 ' + near.length + '채');
});

// 전차가 선 조각이 먼저 서고 이웃 조각은 전투가 선 뒤에 열린다. 이웃의 먼 잔해가 앞서 놓은 가까운 잔해를 밀어내면 안 된다.
test('늦게 열린 먼 조각의 잔해는 가까운 잔해를 거두지 않고, 달리는 동안 둘레가 채워진다', t => {
  const ids = items.map(({ id }) => id), { ruined, tile } = open(t, { tiles: { '-13_-2': ids, '-12_-2': ids }, models: [] });
  const near = ruined.filter(b => Math.hypot(b.x, b.z) < 150);
  hooks.opened({ ...tile, id: '-12_-2', offset: [512, 0], replaced: new Set(ids), group: new THREE.Group(), owned: new Map(), houses: undefined });
  const late = field.tiles.get('-12_-2').houses;
  assert.equal(late.length, items.length);
  assert.deepEqual(near.filter(b => !whole(b)).map(b => b.id), [], '둘레 ' + near.length + '채');
  if (!field.ruinsWaiting) return;
  assert.ok(field.ruinsWaiting() > 100, '자리를 못 받은 건물 ' + field.ruinsWaiting());
  // 이웃 조각의 한가운데까지 초속 15m로 달리는 동안, 1초마다 둘레 100m를 본다.
  const all = [...ruined, ...late.filter(b => b.state === 'ruined')], bare = [];
  field.clock = 60;
  for (let i = 0; i / 4 < 512; i++) {
    field.tick = i;
    tankRoot.position.x = i / 4;
    field.updateRuins(1 / 60);
    if (i % 60 === 59) bare.push(...all.filter(b => Math.hypot(b.x - i / 4, b.z) < 100 && !whole(b)).map(b => Math.round(i / 4) + 'm ' + b.id));
  }
  tankRoot.position.set(0, 0, 0);
  assert.deepEqual(bare, []);
});

test('목록이 옛것이라 건물이 다시 서도, 전차가 선 자리에서 무너진 건물은 잔해로 남아 전차가 끼지 않는다', t => {
  const { ruined, close } = open(t, { name: '첫', tiles: { '-13_-2': items.map(({ id }) => id) }, models: [] });
  // 큰 건물 한가운데에 선 전차. 그 건물이 서 있으면 궤도가 벽 안에 놓인다.
  const under = ruined.filter(b => field.gap(b, b.x, b.z) === 0).sort((a, b) => b.w * b.d - a.w * a.d)[0], at = [under.x, under.z];
  const place = JSON.parse(JSON.stringify({ ruinsName: field.ruinsName(), ruinsNear: field.ruinsNear(...at) }));
  assert.equal(place.ruinsName, '첫');
  assert.ok(place.ruinsNear.tiles['-13_-2'].includes(under.id));
  assert.ok(JSON.stringify(place).length < 3000, JSON.stringify(place).length + '자');
  const later = { name: place.ruinsName, ...place.ruinsNear };
  close();
  const { tile, ruined: again } = open(t, later, at), standing = tile.houses.filter(b => b.state === 'intact' && !b.over);
  assert.ok(standing.length > 1000, '나머지는 다시 선다');
  assert.ok(again.some(b => b.id === under.id));
  // 전차의 몸(반지름 6.2m)에 닿는 건물이 없다.
  assert.deepEqual(standing.filter(b => field.gap(b, ...at) < 6.2).map(b => b.id), []);
});

test('이번 지도에 없는 건물과 상한 값은 그것만 빼고 연다', t => {
  const { tile, ruined } = open(t, { tiles: { '-13_-2': [chosen[0], '없는 건물', 7, null], '99_99': ['다른 조각'], '-14_-2': 'x' }, models: ['없는 건물', 3, '-13_-2|' + chosen[1]] });
  assert.deepEqual(ruined.map(b => b.id), [chosen[0]]);
  assert.equal(tile.houses.length, items.length);
  assert.ok(ruined[0].rubbleMesh.userData.scraps.some(Boolean));
});
