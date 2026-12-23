// 정본: [파괴](../../game-mode/README.md#파괴)
// 지도가 건물 벽 대신 모형을 세운 자리(세종대왕상 아래 지하 전시관 '세종이야기', 인스턴스로 선 명소)가 맞아도 보통 건물이 나타나지 않는지 본다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';

// 화면·소리·절단·장면만 격리한다. 떼어 내기, 모형 읽기, 무너뜨리기 판단, 전차 밀기는 실제 코드다.
const url = source => 'data:text/javascript,' + encodeURIComponent(source);
const none = names => names.map(name => `export function ${name}() {}`).join('');
const stubs = {
  'field/hook.js': 'export const field = {};',
  '/late.js': 'export const late = { camShake: 0, steeringPolicy: { vL: 0, vR: 0, pitchVel: 0, rollVel: 0, linearVel: 0 } };',
  'tank/hull.js': 'export const tankRoot = { position: { x: 0, y: 0, z: 0 }, rotation: { y: 0 } };',
  'audio/index.js': 'export const audio = { playBuildingCollapse() {}, playBuildingChip() {} };',
  'world/buildings.js': `import * as T from ${JSON.stringify(import.meta.resolve('three'))};
    const mat = () => new T.MeshStandardMaterial();
    export const rubbleMat = mat(), exposedCoreMat = mat(), bldDmgMat = mat(), rebarMat = mat(), winMat = mat();
    export const debrisGeo = new T.BoxGeometry(), rebarGeo = new T.BoxGeometry(), rubbleGroup = new T.Group();
    export const concreteDebris = [], fallingTiers = [], fracturedChunks = [], refBuildings = new T.Group(), debris = { prepare() {} };
    export const buildInternalCore = (w, h, d, core) => core ?? new T.Group();
    export function collapseBuilding(b, dir, at) { globalThis.collapse(b, dir, at); }`,
  './scene.js': 'export const camera = {}, batches = { rubblePool: () => ({ put() {}, erase() {}, clear() {}, dispose() {} }), reserve() {}, preparePages() {} };',
  './cut.js': none(['bindPiece', 'cutCounts', 'cutEvictions', 'giveBack', 'mountPieces', 'releaseCuts', 'watchCuts', 'eachPiece'])
    + 'export const clip = () => ({}), soup = () => ({}), cutSource = () => ({}), cutCollector = () => ({ children: [] });'
    + 'export const clipEach = from => { globalThis.cut.add(from.count); };',
  './torn.js': none(['brokenFloor', 'tornEdge', 'underside']),
  './work.js': 'export const battleWork = () => ({ mark: () => 0, rewind() {} });',
  // 보통 건물을 새로 짓는 자리. 지은 건물의 번호를 남긴다.
  '../world-real/buildings.js': 'export function assembleBuildings(group, list) { for (const item of list) globalThis.walls.push(item.id); } export function assembleFoundations() {}',
  '../world-real/building-details.js': 'export function assembleBuildingDetails() {} export const rooftopLists = () => null; export function veilSkyline() {}',
  '../world-real/factory/pilotis.js': 'export const pilotisItems = list => list; export function* pilotisSteps() {}',
};
const fixture = registerHooks({
  resolve(id, context, next) {
    const parent = context.parentURL ?? '';
    const cuts = /\/src\/battle\/(ruins|crumble)\.js$/.test(parent);
    if (parent.includes('/src/battle/')) for (const [end, source] of Object.entries(stubs))
      if (end.startsWith('.') ? cuts && id === end : id.endsWith(end)) return { shortCircuit: true, url: url(source) };
    return next(id, context);
  },
});
const { wireRuins } = await import('./battle/ruins.js');
const { wireGround } = await import('./battle/ground.js');
const { hooks } = await import('./battle/hooks.js');
fixture.deregister();
const { field } = await import(url(stubs['field/hook.js']));
const { tankRoot } = await import(url(stubs['tank/hull.js']));
const { modelParts } = await import('./battle/models.js');
const { gpuArrays } = await import('./gpu-arrays.js');
const { tileLayers, tileScene } = await import('./mapped/load-tiles.js');
const { groundSampler } = await import('./mapped/spatial.js');
const { checkIndex } = await import('./mapped/tile-index.js');
const { assembleSeoul, seoulPlans, standsIn } = await import('./world-real/seoul-landmarks.js');

const root = new URL('../public/cities/seoul/tiles/', import.meta.url);
const index = checkIndex(JSON.parse(readFileSync(new URL('index.json', root))));
const data = tileScene(index, '-13_-2', Object.fromEntries(tileLayers.map(name => {
  const [hash] = index.tiles['-13_-2'].layers[name];
  return [name, JSON.parse(gunzipSync(readFileSync(new URL(`-13_-2/${name}-${hash.slice(0, 12)}.json.gz`, root))))];
})));
const ground = groundSampler(data.elevation);
const statues = seoulPlans(data, ground).filter(({ kind }) => kind === '동상');
const hall = data.structures.buildings.find(({ name }) => name === '세종이야기');
const plain = data.structures.buildings.find(({ id, ring, heightM }) => id !== hall.id && ring.length === 5 && heightM <= 8);

/** 전투 하나: 건물 기록을 연 조각과 실제 잔해·밀기 코드. */
function battle({ items, replaced, group = new THREE.Group(), state = 'built' }) {
  for (const key of Object.keys(field)) delete field[key];
  globalThis.walls = [];
  globalThis.cut = new Set();
  Object.assign(field, { clock: 1, tick: 1, tiles: new Map(), shade() {}, puff() {}, grain() {}, crack() {}, onCollapse() {}, layer() {}, closeRoads() {} });
  const mats = { facades: Array.from({ length: 12 }, () => new THREE.MeshStandardMaterial()), roofTile: {}, bridge: new THREE.MeshStandardMaterial() };
  wireGround({ frame: { size: 512, half: 256, at: () => '' }, ground: () => 0 });
  field.land = () => 0;
  wireRuins(null, { mats, props: { drop() {} }, inDrawReach: () => true });
  const crashed = [];
  Object.assign(field, { crash: b => crashed.push(b), wallCracks: { mount() {}, open() {}, watch() {}, leave() {}, forget() {}, clear() {}, nextVisible: () => undefined } });
  field.reservePieces({}, { defer() {} });
  // game-mode 의 collapseBuilding 과 같은 순서다.
  globalThis.collapse = (b, dir, at) => { if (b && b.state === 'intact') field.beforeCollapse(b, dir, at); };
  const tile = { id: '-13_-2', offset: [0, 0], data: { structures: { buildings: items } }, replaced: new Set(replaced), state, group, terrainAt: ground, owned: new Map() };
  field.tiles.set(tile.id, tile);
  field.openBuildings(tile);
  const of = id => tile.houses.find(b => b.id === id);
  return { tile, crashed, of };
}
/** game-mode 의 damageBuilding 이 건물에 하는 일. 포탄·폭탄·미사일이 모두 여기로 온다. */
function damage(b, amount) {
  field.beforeDamage(b, amount);
  b.hp = Math.max(0, b.hp - amount);
  if (b.hp <= 0) globalThis.collapse(b, new THREE.Vector3(1, 0, 0), new THREE.Vector3(b.x, b.baseY + 2, b.z));
}
const run = () => { for (let i = 0; i < 40; i++) { field.clock++; field.tick++; field.updateRuins(1 / 60); } };
/** 지도가 세운 그대로의 동상: 인스턴스 모형이라 건물 쪽에서 읽을 삼각형이 없다. */
function plaza() {
  const group = new THREE.Group();
  assembleSeoul(group, statues, ground, { solid: new THREE.MeshStandardMaterial(), sheet: undefined, unlit: undefined });
  hooks.landmark(group);
  return battle({ items: [hall, plain], replaced: standsIn(statues, data.structures.buildings), group });
}
const wreck = b => globalThis.collapse(b, new THREE.Vector3(1, 0, 0), new THREE.Vector3(b.x, b.baseY + 3, b.z));
const ram = b => {
  const [cx, cz] = [b.box[2], (b.box[1] + b.box[3]) / 2];
  Object.assign(tankRoot.position, { x: cx + 5, z: cz });
  for (let i = 0; i < 1200 && b.state === 'intact'; i++) {
    field.tick++; field.clock += 1 / 60;
    field.ram(b, 1 / 60, 5, 0, 5, 6.2, { linearVel: 3 }, new THREE.Vector3(-1, 0, 0), new THREE.Vector3(cx, b.baseY + 3, cz));
  }
};

test("세종대왕상 자리의 건물 기록은 지하 전시관이고 지도는 그 벽을 짓지 않는다", () => {
  assert.equal(hall.sourceId, 'osm/way/380883714');
  assert.ok(standsIn(statues, data.structures.buildings).includes(hall.id));
});

for (const [way, hit] of [
  ['포탄', b => { damage(b, 155); damage(b, 155); }],
  ['미사일', b => { for (let i = 0; i < 12; i++) damage(b, 20); }],
  ['전투기 폭탄', b => damage(b, 320)],
  ['전차 들이받기', ram],
  ['헬기·전투기 잔해', wreck],
]) test(`${way}: 동상 자리에는 보통 건물이 서지 않고 옆 보통 건물은 무너진다`, () => {
  const { of, crashed } = plaza(), statue = of(hall.id), house = of(plain.id);
  hit(statue);
  run();
  assert.ok(!globalThis.walls.includes(hall.id), '지하 전시관 윤곽으로 벽을 새로 지었다');
  assert.ok(statue.state === 'intact' && !statue.group && !crashed.includes(statue));
  hit(house);
  run();
  assert.ok(globalThis.walls.includes(plain.id));
  assert.ok(crashed.includes(house));
});

test('전차는 동상을 뚫고 지나가지 않는다', () => {
  const { of } = plaza(), statue = of(hall.id);
  ram(statue);
  assert.ok(tankRoot.position.x > statue.box[2] + 6, `${tankRoot.position.x} ${statue.box[2]}`);
});

test('다가가며 미리 읽은 동상 자리는 떼어 내지 않는다', () => {
  const { of } = plaza(), statue = of(hall.id);
  Object.assign(tankRoot.position, { x: statue.x, z: statue.z + 20 });
  field.tick = 0;
  for (let i = 0; i < 48; i++) { field.tick++; field.clock++; field.updateRuins(1 / 60); }
  assert.ok(statue.lasting && !statue.group);
  field.part(statue);
  assert.ok(!statue.group && !globalThis.walls.includes(hall.id));
});

test('조각을 닫았다 다시 열고 재투입해도 동상 자리는 그대로다', () => {
  const { tile, of } = plaza();
  damage(of(hall.id), 2);
  field.restoreBuildings();
  assert.ok(tile.replaced.has(hall.id));
  wreck(of(hall.id));
  field.closeBuildings(tile);
  field.openBuildings(tile);
  wreck(of(hall.id));
  run();
  assert.ok(!globalThis.walls.includes(hall.id));
});

/** 조각에 주인 없이 선 모형 하나(성문·명소). 휴대폰은 배열을 GPU에 올린 뒤 놓는다. */
function model(drop) {
  const item = { id: 'gate', ring: [[-4, -4], [4, -4], [4, 4], [-4, 4], [-4, -4]], holes: [], heightM: 6, baseY: 0 };
  const geometry = new THREE.BoxGeometry(6, 5, 6).translate(0, 3, 0), group = new THREE.Group();
  geometry.computeBoundingBox();
  group.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial()));
  hooks.landmark(group);
  drop(geometry);
  return battle({ items: [item], replaced: [item.id], group });
}

test('휴대폰이 배열을 놓은 모형은 되읽어 자기 조각으로 무너진다', () => {
  let stored = [], bound;
  const gl = { ARRAY_BUFFER_BINDING: 1, ELEMENT_ARRAY_BUFFER_BINDING: 2, COPY_READ_BUFFER: 3, getParameter: () => bound, bindBuffer(_, buffer) { if (buffer) bound = buffer; }, getBufferSubData(_, __, into) { into.set(bound); } };
  const { of, crashed } = model(geometry => {
    const arrays = gpuArrays(gl);
    for (const attribute of [...Object.values(geometry.attributes), geometry.index]) {
      arrays.keep(geometry, attribute);
      bound = attribute.array.slice(); stored.push(bound);
      attribute.onUploadCallback();
      assert.ok(attribute.resting);
    }
  });
  const gate = of('gate');
  wreck(gate);
  run();
  assert.ok(crashed.includes(gate));
  assert.ok(globalThis.cut.has(36), '모형의 삼각형을 자르지 않았다');
  assert.ok(!globalThis.walls.includes('gate'));
});

test('배열을 되읽을 수 없는 모형은 서 있고 보통 건물이 서지 않는다', () => {
  const { of, crashed } = model(geometry => { for (const attribute of Object.values(geometry.attributes)) attribute.array = null; });
  const gate = of('gate');
  assert.equal(modelParts(gate, field.gap).length, 0);
  damage(gate, 320);
  wreck(gate);
  run();
  assert.ok(gate.state === 'intact' && !crashed.length && !globalThis.walls.length);
});

test('모형이 아직 서지 않은 조각에서는 기다렸다가, 들어온 뒤에는 그 모형으로 무너진다', () => {
  const item = { id: 'gate', ring: [[-4, -4], [4, -4], [4, 4], [-4, 4], [-4, -4]], holes: [], heightM: 6, baseY: 0 };
  for (const state of ['building', 'built']) {
    const { tile, of, crashed } = battle({ items: [item], replaced: [item.id], state });
    const gate = of('gate'), full = gate.maxHp;
    wreck(gate);
    run();
    assert.ok(gate.state === 'intact' && !globalThis.walls.length);
    const geometry = new THREE.BoxGeometry(6, 5, 6).translate(0, 3, 0), group = new THREE.Group();
    geometry.computeBoundingBox();
    group.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial()));
    hooks.landmark(group);
    tile.group.add(group);
    tile.state = 'built';
    field.joinRuins(tile, group);
    assert.ok(gate.hp <= full && gate.maxHp === full);
    wreck(gate);
    run();
    assert.ok(crashed.includes(gate) && !globalThis.walls.length, state);
  }
});
