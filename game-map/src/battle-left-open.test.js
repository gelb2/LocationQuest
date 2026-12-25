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
function open(t, saved) {
  for (const key of Object.keys(field)) delete field[key];
  // 벽의 금은 이 구간 앞에서 먼지와 함께 만든다(battle/dust.js).
  Object.assign(field, { clock: 0, wallCracks: wallCracks([new THREE.Mesh()]) });
  const closing = [], lifetime = { defer: act => closing.push(act) };
  t.after(() => { while (closing.length) closing.pop()(); });
  hooks.recall(saved);
  const tile = { id: '-13_-2', offset: [0, 0], data: { structures: { buildings: items } }, replaced: new Set(hooks.fallen.get('-13_-2')), state: 'built', group: new THREE.Group(), terrainAt: () => 0, owned: new Map() };
  hooks.opened(tile);
  const material = () => new THREE.MeshStandardMaterial(), mats = { facades: Array.from({ length: 16 }, material), roofTile: {}, bridge: material() };
  const world = { mats, frame: { size: 512, half: 256, at: () => '' }, ground: () => 0, props: { drop() {} }, inDrawReach: () => true, again() {} };
  batches.beginPreparation();
  run({ Object, wireField, renderer: {}, world, start: { at: [0, 0], yaw: 0 }, prepared: undefined, lifetime, field, batches, charredMaterials: { scrap: new THREE.BoxGeometry(), [Symbol.iterator]: function* () {} } });
  return { tile, ruined: tile.houses.filter(b => b.state === 'ruined') };
}
const chosen = items.slice(0, 3).map(({ id }) => id);

for (const count of [0, 3, items.length]) test(`무너진 건물 ${count}채를 이어받아도 전투가 서고 잔해가 놓인다`, t => {
  const ids = items.slice(0, count).map(({ id }) => id);
  const { ruined } = open(t, { tiles: { '-13_-2': ids }, models: [] });
  assert.deepEqual(ruined.map(b => b.id), ids);
  // 뒤에 놓은 잔해가 앞의 자리를 이어 쓸 만큼 많아도 마지막 건물의 파편은 남는다.
  for (const b of ruined.slice(-3)) assert.ok(b.rubbleMesh.userData.scraps.some(Boolean), b.id);
  assert.deepEqual(Object.values(field.ruinsLeft().tiles).flat().sort(), [...ids].sort());
});

test('이번 지도에 없는 건물과 상한 값은 그것만 빼고 연다', t => {
  const { tile, ruined } = open(t, { tiles: { '-13_-2': [chosen[0], '없는 건물', 7, null], '99_99': ['다른 조각'], '-14_-2': 'x' }, models: ['없는 건물', 3, '-13_-2|' + chosen[1]] });
  assert.deepEqual(ruined.map(b => b.id), [chosen[0]]);
  assert.equal(tile.houses.length, items.length);
  assert.ok(ruined[0].rubbleMesh.userData.scraps.some(Boolean));
});
