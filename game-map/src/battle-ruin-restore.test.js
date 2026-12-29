// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 전투가 부순 건물이 첫 화면으로 나갈 때 공용 지도에서 모두 거둬지는지 본다. 조각 잇기(field.js), 건물 기록, 잔해는 실제 코드다.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { build as buildModel } from './world-real/detail-range/models.js';
import { assembleJamsil } from './world-real/jamsil-landmarks.js';
import { instanceDither } from './world-real/lod.js';
import { cameraOcclusion } from './world-real/occlusion.js';
import { spanSender } from './world-real/part-spans.js';
import { partsMaterial } from './world-real/parts.js';
import { stagesOf } from './world-real/stage-paint.js';

// 화면·소리·적·길·다리·거리만 대신한다.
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
  './decks.js': 'import { field } from "field"; export const wireDecks = () => Object.assign(field, { openDecks() {}, joinDecks() {}, closeDecks() {}, restoreDecks: () => new Set() });',
  './streets.js': 'import { field } from "field"; export const wireStreets = () => Object.assign(field, { openStreets() {}, joinStreets() {}, closeStreets() {}, restoreStreets: () => new Set() });',
  './drivers.js': 'import { field } from "field"; export const wireDrivers = () => Object.assign(field, { joinDrivers() {}, closeDrivers() {}, restoreDrivers() {} });',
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

const id = '-13_-2', root = new URL(`../public/cities/seoul/tiles/${id}/`, import.meta.url);
const index = JSON.parse(readFileSync(new URL('../index.json', root)));
const stem = new URL(`structures-${index.tiles[id].layers.structures[0].slice(0, 12)}.json`, root), packed = new URL(stem.href + '.gz');
const { buildings } = JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(stem)).data;
const items = buildings.slice(0, 60).map(item => ({ ...item, baseY: 0, holes: item.holes ?? [] })), chosen = items.slice(0, 3).map(item => item.id);

/** 지도가 지은 조각. 짓는 순간에 무너져 있던 건물은 빼고 짓는다(world-real/tile-world.js prepare). */
const build = () => ({ id, offset: [0, 0], data: { structures: { buildings: items } }, replaced: new Set(hooks.fallen.get(id)), state: 'built', group: new THREE.Group(), terrainAt: () => 0, owned: new Map() });

/** 무너진 건물이 `saved` 인 전투. `again` 은 지도가 다시 지은 조각의 번호다. */
function battle(t, saved) {
  for (const key of Object.keys(field)) delete field[key];
  Object.assign(field, { clock: 0, tick: 0, grain() {}, puff() {}, wallCracks: wallCracks([new THREE.Object3D()], new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), 1)) });
  const closing = [], lifetime = { defer: act => closing.push(act) }, again = [], rebuildOptions = [], replans = [];
  t.after(() => { while (closing.length) closing.pop()(); });
  hooks.recall(saved);
  hooks.opened(build());
  const material = () => new THREE.MeshStandardMaterial(), mats = { facades: Array.from({ length: 16 }, material), roofTile: {}, bridge: material(), foundation: material() };
  const world = { mats, frame: { size: 512, half: 256, at: () => '' }, ground: () => 0, props: { drop() {} }, inDrawReach: () => true, shareTwin() {},
    again(which, options) {
      again.push(which);
      rebuildOptions.push(options);
      const old = field.tiles.get(which);
      if (!old) return;
      hooks.closed(old);
      old.state = 'gone';
      hooks.opened(build());
    } };
  batches.beginPreparation();
  wireField({}, world, { at: [0, 0], yaw: 0 }, undefined, lifetime);
  field.navigation = { restore: replan => replans.push(replan) };
  field.reservePieces({ scrap: new THREE.BoxGeometry(), [Symbol.iterator]: function* () {} }, lifetime);
  field.takeTiles();
  return { again, rebuildOptions, replans, tile: () => field.tiles.get(id), ruined: () => field.tiles.get(id).houses.filter(b => b.state === 'ruined').map(b => b.id) };
}
const left = () => [...hooks.fallen.values()].reduce((sum, ids) => sum + ids.size, 0) + hooks.carried.size;

test('전투를 끝내면 무너진 건물과 상한 건물이 모두 온전하고, 조각은 한 번만 다시 짓는다', t => {
  const { again, replans, tile, ruined } = battle(t, { tiles: { [id]: chosen }, models: [] }), before = tile();
  assert.deepEqual(ruined(), chosen);
  Object.assign(before.houses[10], { hp: 1, pushed: .5, targetLean: .1, damageStage: 2 });
  // 같은 조각의 다리도 끊겼다.
  field.restoreDecks = () => new Set([id]);
  assert.equal(field.restore(true), true);
  assert.deepEqual(again, [id]);
  assert.deepEqual(replans, [false], '끝낸 전투의 길을 다시 찾지 않는다');
  assert.notEqual(tile(), before);
  assert.equal(tile().replaced.size, 0, '다시 지은 조각은 빠뜨린 건물이 없다');
  assert.ok(tile().houses.every(b => b.state === 'intact' && b.hp === b.maxHp && !b.pushed && !b.targetLean && !b.rubbleMesh));
  assert.equal(left(), 0);
  assert.deepEqual(field.ruinsLeft().tiles, {});
});

test('상하기만 한 건물은 조각을 다시 짓지 않고 돌리고, 벽에 달린 것을 떼었으면 다시 짓는다', t => {
  const { again, tile } = battle(t), before = tile(), [b, bare] = before.houses;
  Object.assign(b, { hp: b.maxHp - 9, pushed: .4 });
  assert.equal(field.restore(true), false);
  assert.deepEqual([again, tile(), b.hp, b.pushed], [[], before, b.maxHp, 0]);
  Object.assign(bare, { hp: bare.maxHp - 9, bare: true });
  assert.equal(field.restore(true), true);
  assert.deepEqual(again, [id]);
});

test('부서진 채 떠난 조각을 짓는 중이어도 다시 짓게 하고, 돌아온 조각에 부서진 것이 없다', t => {
  const { again, tile, ruined } = battle(t, { tiles: { [id]: chosen }, models: [] }), first = tile();
  Object.assign(first.houses[10], { hp: 1, pushed: .5 });
  hooks.closed(first);
  first.state = 'gone';
  // 잔해를 뺀 채 짓기 시작했고 아직 전투에 열리지 않았다.
  assert.deepEqual([...build().replaced], chosen);
  assert.equal(field.restore(true), true);
  assert.ok(again.includes(id), '열린 조각만 보면 짓던 조각에 건물이 빠진 채 남는다');
  hooks.opened(build());
  assert.deepEqual(ruined(), []);
  assert.equal(tile().houses[10].hp, tile().houses[10].maxHp);
});

test('떼어 둔 목록으로 같은 건물이 다시 무너지고, 다시 거두면 온전하다', t => {
  const { again, rebuildOptions, ruined } = battle(t, { name: '첫', tiles: { [id]: chosen }, models: [] }), kept = field.ruinsLeft();
  field.restore(true);
  assert.deepEqual(ruined(), []);
  assert.notEqual(field.ruinsName(), '첫');
  field.recallBuildings(kept);
  assert.deepEqual(ruined(), chosen);
  assert.equal(field.ruinsName(), '첫');
  assert.deepEqual(field.ruinsLeft(), kept, '저장할 목록도 앞의 것과 같다');
  field.restore(true);
  assert.deepEqual([ruined(), left()], [[], 0]);
  assert.deepEqual(again, [id, id, id]);
  assert.deepEqual(rebuildOptions, [undefined, { keepInputs: true }, undefined]);
});

test('잠실의 자이로드롭은 전투 연결이 재질을 나눠도 원경 단계와 가림을 쓴다', t => {
  const { tile } = battle(t), group = new THREE.Group();
  const source = partsMaterial('Seoul civic buildings', undefined, [0, -1000, 0]);
  const building = new THREE.Mesh(new THREE.BoxGeometry(), source);
  group.add(building);
  assembleJamsil(group, { thing: '자이로드롭', point: [0, -1000], floor: 0 }, source);
  const distant = group.children.at(-1), drawn = [];
  const gl = { getExtension: () => null, drawElements() {}, drawArrays() {} };
  const renderer = { getContext: () => gl, info: { update() {} }, getRenderTarget: () => ({ height: 663 }),
    renderBufferDirect: (_, scene, geometry, material) => drawn.push(material) };
  const sender = spanSender(renderer), cover = cameraOcclusion(new THREE.MeshStandardMaterial());
  t.after(() => { sender.close(); cover.dispose(); });

  instanceDither(source);
  sender.attach(group);
  cover.prepare([source]);
  buildModel(distant);
  hooks.joined(tile(), group);

  assert.equal(building.material, source);
  assert.notEqual(distant.material, source);
  assert.equal(distant.material.userData.dusk, source.userData.dusk);
  const stages = stagesOf(distant.material);
  assert.equal(stages?.kind, 'landmark');
  assert.notEqual(stages, stagesOf(source));

  const camera = new THREE.PerspectiveCamera(44, 1, .5, 5000);
  camera.updateMatrixWorld(true);
  sender.stand(camera, { touch: true });
  distant.onBeforeRender(renderer, undefined, camera);
  renderer.renderBufferDirect(camera, undefined, distant.geometry, distant.material, distant);
  distant.onAfterRender();
  assert.deepEqual(drawn, [stages.pick(2, true)]);
});
