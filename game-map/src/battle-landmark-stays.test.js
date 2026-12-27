// 정본: [파괴](../../game-mode/README.md#파괴)
// 지도가 건물 벽 대신 모형을 세운 자리가 맞을 때를 본다. 인스턴스로 선 명소 건물은 자기 삼각형으로 무너지고,
// 동상 아래의 지하 전시관 '세종이야기'와 부품이 없는 자리에는 보통 건물이 나타나지 않는다.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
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
  './scene.js': 'export const camera = {}, batches = { rubblePool: () => ({ put() {}, erase() {}, clear() {}, spare: () => 19200, dispose() {} }), reserve() {}, preparePages() {} };',
  './cut.js': none(['bindPiece', 'cutCounts', 'cutEvictions', 'giveBack', 'mountPieces', 'releaseCuts', 'roomFor', 'watchCuts', 'eachPiece', 'eachReady'])
    + 'export const clip = () => ({}), soup = () => ({}), cutSource = () => ({}), cutCollector = () => ({ children: [] });'
    + 'export const clipEach = from => { globalThis.cut.add(from.count); };',
  './torn.js': none(['brokenFloor', 'tornEdge', 'underside']),
  './work.js': 'export const battleWork = () => globalThis.work;',
  // 보통 건물을 새로 짓는 자리. 지은 건물의 번호를 남긴다.
  '../world-real/buildings.js': 'export function assembleBuildings(group, list) { for (const item of list) globalThis.walls.push(item.id); } export function assembleFoundations() {}',
  '../world-real/building-details.js': 'export function assembleBuildingDetails() {} export const rooftopLists = () => null; export function veilSkyline() {}',
  '../world-real/factory/pilotis.js': 'export const pilotisItems = list => list, isPilotis = () => false; export function* pilotisSteps() {}',
};
const fixture = registerHooks({
  resolve(id, context, next) {
    const parent = context.parentURL ?? '';
    const cuts = /\/src\/battle\/(ruins?|crumble)[\w-]*\.js$/.test(parent);
    if (parent.includes('/src/battle/')) for (const [end, source] of Object.entries(stubs))
      if (end.startsWith('.') ? cuts && id === end : id.endsWith(end)) return { shortCircuit: true, url: url(source) };
    return next(id, context);
  },
});
const { battleWork } = await import('./battle/work.js');
globalThis.work = battleWork();
const { wireRuins } = await import('./battle/ruins.js');
const { wireGround } = await import('./battle/ground.js');
const { hooks } = await import('./battle/hooks.js');
const { raise } = await import('./battle/ruin-landmarks.js');
fixture.deregister();
const { field } = await import(url(stubs['field/hook.js']));
const { tankRoot } = await import(url(stubs['tank/hull.js']));
const { clearModel, landmarkRoom, modelParts, restoreModel } = await import('./battle/models.js');
const { gpuArrays } = await import('./gpu-arrays.js');
const { packSteps } = await import('./world-real/part-spans.js');
const { drain } = await import('./world-real/steps.js');
const { strictGpu } = await import('../../verification/gpu-arrays/small-gpu.mjs');
const { makeDetailRange } = await import('./world-real/detail-range.js');
const { recordSteps } = await import('./world-real/street-records.js');
const { hanokPlans, hanokPrints, assembleHanok, drawVillage, villagePlan } = await import('./world-real/hanok.js');
const { tileLayers, tileScene } = await import('./mapped/load-tiles.js');
const { groundSampler } = await import('./mapped/spatial.js');
const { checkIndex } = await import('./mapped/tile-index.js');
const { assembleSeoul, assembleSeoulBuildings, civicLandmarks, seoulPlans, standsIn } = await import('./world-real/seoul-landmarks.js');

const root = new URL('../public/cities/seoul/tiles/', import.meta.url);
const index = checkIndex(JSON.parse(readFileSync(new URL('index.json', root))));
const readTile = id => tileScene(index, id, Object.fromEntries(tileLayers.map(name => {
  const [hash] = index.tiles[id].layers[name], stem = new URL(`${id}/${name}-${hash.slice(0, 12)}.json`, root), packed = new URL(stem.href + '.gz');
  return [name, JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(stem))];
})));
const data = readTile('-13_-2');
const ground = groundSampler(data.elevation);
const statues = seoulPlans(data, ground).filter(({ kind }) => kind === '동상');
const hall = data.structures.buildings.find(({ name }) => name === '세종이야기');
const plain = data.structures.buildings.find(({ id, ring, heightM }) => id !== hall.id && ring.length === 5 && heightM <= 8);

/** 지도가 `tile.records`에 적어 두는 거리 기록의 셈. */
const tally = drain(recordSteps(new THREE.Group(), { street: { records: [] } }, {}));
/** 지도(world-real)가 조각에 적는 이름. 전투가 같은 이름에 적으면 지도의 값이 바뀐다. */
const mapNames = new Set(readdirSync(new URL('./world-real/', import.meta.url)).filter(name => name.endsWith('.js'))
  .flatMap(name => [...readFileSync(new URL('./world-real/' + name, import.meta.url), 'utf8').matchAll(/\btile\.(\w+) *(?:\?\?|\|\|)?=(?![=>])/g)].map(([, key]) => key)));
/** 지도에서 전투로 넘어온 조각처럼 지도가 적은 값을 모두 채우고, 전투가 그 이름에 적으면 멈춘다. */
function laid(tile) {
  const own = new Set(Object.keys(tile));
  for (const name of mapNames) if (!own.has(name)) Object.defineProperty(tile, name, { enumerable: true, get: () => name === 'records' ? tally : undefined, set() { throw new Error(`전투가 지도의 tile.${name}에 적는다`); } });
  return tile;
}

/** 전투 하나: 건물 기록을 연 조각과 실제 잔해·밀기 코드. */
function battle({ items, replaced, group = new THREE.Group(), state = 'built', falls = false }) {
  for (const key of Object.keys(field)) delete field[key];
  globalThis.walls = [];
  globalThis.cut = new Set();
  Object.assign(field, { clock: 1, tick: 1, tiles: new Map(), shade() {}, puff() {}, grain() {}, crack() {}, onCollapse() {}, layer() {}, closeRoads() {} });
  const mats = { facades: Array.from({ length: 12 }, () => new THREE.MeshStandardMaterial()), roofTile: {}, bridge: new THREE.MeshStandardMaterial() };
  wireGround({ frame: { size: 512, half: 256, at: () => '' }, ground: () => 0 });
  field.land = () => 0;
  wireRuins(null, { mats, props: { drop() {} }, inDrawReach: () => true, again() {} });
  const crashed = [], { crash } = field;
  Object.assign(field, { crash: (b, hit) => { crashed.push(b); if (falls) crash(b, hit); }, wallCracks: { mount() {}, open() {}, watch() {}, leave() {}, forget() {}, clear() {}, nextVisible: () => undefined } });
  field.reservePieces({}, { defer() {} });
  // game-mode 의 collapseBuilding 과 같은 순서다.
  globalThis.collapse = (b, dir, at) => { if (b && b.state === 'intact') field.beforeCollapse(b, dir, at); };
  const tile = laid({ id: '-13_-2', offset: [0, 0], data: { structures: { buildings: items } }, replaced: new Set(replaced), state, group, terrainAt: ground, owned: new Map() });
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

/** 건물마다 주인이 적힌 묶음으로 선 모형 두 채. `gpu` 를 주면 배열을 그 GPU에만 둔다. */
function pair(gpu) {
  const item = (id, x) => ({ id, ring: [[x - 4, -4], [x + 4, -4], [x + 4, 4], [x - 4, 4], [x - 4, -4]], holes: [], heightM: 6, baseY: 0 }), group = new THREE.Group(), material = new THREE.MeshStandardMaterial();
  const parts = ['a', 'b'].map((id, i) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(6, 5, 6, 3, 3, 3).translate(i * 20, 3, 0), material); mesh.geometry.userData.whole = true; mesh.userData.house = id; mesh.name = 'Parts model ' + id; return mesh; });
  const packed = drain(packSteps(parts));
  packed.geometry.userData.whole = true;
  group.add(packed);
  const made = battle({ items: [item('a', 0), item('b', 20)], replaced: ['a', 'b'], group });
  field.joinRuins(made.tile, group);
  if (gpu) { const arrays = gpuArrays(gpu.gl); for (const each of [...Object.values(packed.geometry.attributes), packed.geometry.index]) { arrays.keep(packed.geometry, each); gpu.draw(each, each === packed.geometry.index ? gpu.gl.ELEMENT_ARRAY_BUFFER : undefined); } }
  return made;
}

test('45m 안에 든 묶음 모형은 GPU를 기다리지 않고 읽고, 읽은 부품은 페이지에서 읽은 것과 같다', () => {
  const plain = pair(), wanted = ['a', 'b'].map(id => modelParts(plain.of(id), field.gap));
  field.closeBuildings(plain.tile);
  const gpu = strictGpu(), { tile, of } = pair(gpu);
  Object.assign(tankRoot.position, { x: 10, z: 20 });
  const step = () => { field.tick++; field.clock++; field.updateRuins(1 / 60); };
  field.tick = 11;
  step(); step(); step();
  assert.deepEqual([of('a').model, of('b').model, gpu.stalls.length], [undefined, undefined, 0]);
  gpu.finish(); step();
  assert.equal(['a', 'b'].filter(id => of(id).model).length, 1);
  for (let i = 0; i < 30; i++) { step(); gpu.finish(); }
  assert.equal(gpu.stalls.length, 0);
  assert.ok(wanted[0][0].from.position.length > 100);
  for (const [i, id] of ['a', 'b'].entries()) assert.deepEqual(of(id).model.map(({ from }) => from), wanted[i].map(({ from }) => from));
  field.closeBuildings(tile);
});

test('멀리서 맞은 묶음 모형도 GPU를 기다리지 않고 읽은 뒤 떼어 내고, 바로 무너지면 그 자리에서 읽는다', () => {
  const gpu = strictGpu(), { tile, of, crashed } = pair(gpu), [a, b] = [of('a'), of('b')];
  Object.assign(tankRoot.position, { x: 900, z: 900 });
  damage(a, a.maxHp * .5);
  field.tick = 1; field.updateRuins(1 / 60); field.updateRuins(1 / 60);
  assert.ok(!a.model && !a.group);
  for (let i = 0; i < 6; i++) { gpu.finish(); field.tick++; field.clock++; field.updateRuins(1 / 60); }
  assert.ok(a.model && a.group);
  assert.equal(gpu.stalls.length, 0);
  wreck(b); run();
  assert.ok(crashed.includes(b) && b.model && gpu.stalls.length > 0);
  field.closeBuildings(tile);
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

/** 서울 조각의 명소를 지도와 같은 순서로 세우고 거리 단계가 도형을 만들게 한다. */
function landmarks(id, names) {
  const tileData = readTile(id), floor = groundSampler(tileData.elevation), plans = seoulPlans(tileData, floor).filter(plan => names.includes(plan.name));
  const replaced = standsIn(plans, tileData.structures.buildings), group = new THREE.Group();
  assembleSeoulBuildings(group, civicLandmarks(plans), tileData.manifest, floor, new THREE.MeshStandardMaterial({ name: 'Seoul civic buildings' }));
  assembleSeoul(group, plans, floor, { solid: new THREE.MeshStandardMaterial({ name: 'Bus stops' }), sheet: { quads: () => new THREE.PlaneGeometry() }, unlit: new THREE.MeshBasicMaterial() });
  hooks.landmark(group);
  const items = [...tileData.structures.buildings.filter(item => replaced.includes(item.id)), plain];
  const made = battle({ items, replaced, group });
  made.details = makeDetailRange(group, { kept() {} });
  return { ...made, items, plans, meshes: group.children.filter(mesh => mesh.userData.stands) };
}
const stand = made => { for (const mesh of made.meshes) { mesh.geometry = mesh.userData.make(); mesh.userData.make = undefined; } };
const buildings = [['-12_-1', '명동대성당'], ['-14_0', '문화역서울284'], ['-12_0', '남산팔각정'], ['-12_0', '남산 봉수대'], ['-12_0', '남산 케이블카']];
const shown = mesh => mesh.layers.mask !== 0;
const live = ({ geometry: { index } }) => { let n = 0; for (let i = 0; i < index.count; i += 3) if (index.array[i] !== index.array[i + 1]) n++; return n; };

for (const [id, name] of buildings) test(`${name}: 맞으면 자기 모형의 삼각형으로 무너지고 도시 복구가 되돌린다`, () => {
  const made = landmarks(id, [name]), { of, crashed, items, meshes, tile } = made;
  stand(made);
  assert.ok(meshes.length === 1 && items.length > 1);
  const [mesh] = meshes, whole = live(mesh);
  for (const item of items.slice(0, -1)) {
    const b = of(item.id), parts = modelParts(b, field.gap);
    assert.ok(parts.length === 1 && parts[0].ids.length <= landmarkRoom, `${name} ${parts[0]?.ids.length}`);
    globalThis.cut.clear();
    wreck(b);
    run();
    assert.ok(crashed.includes(b) && !b.lasting, name);
    assert.ok(globalThis.cut.has(parts[0].ids.length), '모형의 삼각형을 자르지 않았다');
    assert.ok(!globalThis.walls.includes(item.id), '보통 건물을 대신 세웠다');
  }
  // 마당이 함께 있는 모형은 건물 윤곽 안의 것이 작은 장식까지 남김없이 지워진다.
  if (mesh.userData.outline) {
    assert.ok(shown(mesh) && live(mesh) < whole);
    for (const item of items.slice(0, -1)) assert.equal(modelParts(of(item.id), field.gap).length, 0, '지우지 않은 삼각형이 남았다');
  } else assert.ok(!shown(mesh));
  field.restoreBuildings();
  assert.ok(shown(mesh) && live(mesh) === whole, '복구 뒤에 모형이 돌아오지 않았다');
  assert.ok(tile.houses.every(b => b.state === 'intact' && b.hp === b.maxHp));
});

test('성당은 전용 모형이 이어지면 그것만 서고, 이어지지 않았거나 못 받았으면 옛 모형이 선다', () => {
  const tileData = readTile('-12_-1'), { buildings } = tileData.structures, own = buildings.find(item => item.sourceId === 'gis_buildings/11140000094060'), without = { ...own.settings, model: undefined };
  const stood = () => {
    const plans = seoulPlans(tileData, groundSampler(tileData.elevation)).filter(plan => plan.name === '명동대성당'), group = new THREE.Group();
    assert.equal(plans.length, 1, '촬영 지점의 자리는 남는다');
    assembleSeoul(group, plans, () => 0, { solid: new THREE.MeshStandardMaterial(), sheet: { quads: () => new THREE.PlaneGeometry() }, unlit: new THREE.MeshBasicMaterial() });
    return [group.children.length, standsIn(plans, buildings).includes(own.id)];
  };
  own.settings = without;
  assert.deepEqual(stood(), [1, true]);
  own.settings = { ...without, model: { id: 'parts:0123456789ab' } };
  assert.deepEqual(stood(), [0, false]);
  own.modelMissing = true;
  assert.deepEqual(stood(), [1, true]);
});

test('명소 모형의 도형이 아직 서지 않았으면 기다리고, 세운 뒤에 무너진다', () => {
  const made = landmarks('-12_-1', ['명동대성당']), { of, crashed, items, meshes } = made, b = of(items[0].id);
  damage(b, 320);
  run();
  assert.ok(b.state === 'intact' && !b.group && !b.lasting && meshes[0].userData.make && !globalThis.walls.length);
  stand(made);
  damage(b, 320);
  run();
  assert.ok(crashed.includes(b) && !globalThis.walls.length);
});

test('휴대폰이 배열을 놓은 명소 모형도 되읽어 무너진다', () => {
  const made = landmarks('-12_-1', ['명동대성당']), { of, crashed, items, meshes } = made;
  stand(made);
  let bound;
  const gl = { ARRAY_BUFFER_BINDING: 1, ELEMENT_ARRAY_BUFFER_BINDING: 2, COPY_READ_BUFFER: 3, getParameter: () => bound, bindBuffer(_, buffer) { if (buffer) bound = buffer; }, getBufferSubData(_, __, into) { into.set(bound); } };
  const arrays = gpuArrays(gl), { geometry } = meshes[0];
  for (const attribute of [...Object.values(geometry.attributes), geometry.index]) {
    arrays.keep(geometry, attribute);
    bound = attribute.array.slice();
    attribute.onUploadCallback();
    assert.ok(attribute.resting);
  }
  const b = of(items[0].id);
  wreck(b);
  run();
  assert.ok(crashed.includes(b) && !globalThis.walls.length && !shown(meshes[0]));
});

for (const [id, name] of [['-6_5', '봉은사 대웅전'], ['-4_4', '올림픽 주경기장']]) test(`${name}: 거리 단계 모형도 자기 삼각형으로 무너지고 두 벌이 함께 지워진다`, () => {
  const made = landmarks(id, [name]), { of, crashed, items, meshes } = made, b = of(items[0].id);
  stand(made);
  assert.ok(meshes.length >= 1 && items.length > 1);
  wreck(b);
  run();
  assert.ok(crashed.includes(b) && !globalThis.walls.length, name);
  assert.ok(meshes.every(mesh => !shown(mesh)));
  field.restoreBuildings();
  assert.ok(meshes.every(shown));
});

/** 성문·누각을 지도처럼 세운다. 글자판 종이는 그리지 않는다. */
function gates(id, name) {
  const tileData = readTile(id), floor = groundSampler(tileData.elevation), plans = hanokPlans(tileData, floor).filter(plan => plan.name.startsWith(name));
  const sheet = { add: () => [0, 0, 1, 1], quads: () => new THREE.PlaneGeometry() }, group = new THREE.Group();
  assembleHanok(group, plans, floor, { sheet, prints: new THREE.MeshBasicMaterial({ name: 'Print' }), solid: new THREE.MeshStandardMaterial({ name: 'Bus stops' }), boards: hanokPrints(sheet, plans) });
  hooks.landmark(group);
  const items = [...tileData.structures.buildings.filter(item => plans.some(plan => plan.id === item.id)), plain];
  const made = battle({ items, replaced: plans.map(plan => plan.id), group });
  made.details = makeDetailRange(group, { kept() {} });
  return { ...made, items, meshes: group.children.filter(mesh => mesh.userData.stands) };
}

for (const [id, name] of [['-13_-2', '광화문'], ['-13_-1', '숭례문'], ['-10_-2', '흥인지문']]) for (const far of [false, true]) test(`${name}: ${far ? '멀리서 맞으면 먼 모형으로' : '가까운 모형으로'} 무너지고 도시 복구가 되돌린다`, () => {
  const { of, crashed, items, meshes } = gates(id, name), b = of(items[0].id);
  assert.ok(meshes.length === 3 && items.length === 2);
  for (const mesh of meshes) if (!far || mesh.userData.range[0] > 0) { mesh.geometry = mesh.userData.make(); mesh.userData.make = undefined; }
  const [part] = modelParts(b, field.gap);
  assert.ok(part.ids.length > 1000 && part.ids.length <= landmarkRoom);
  globalThis.cut.clear();
  wreck(b);
  run();
  assert.ok(crashed.includes(b) && !b.lasting && !globalThis.walls.includes(items[0].id), name);
  assert.ok(globalThis.cut.has(part.ids.length));
  assert.ok(meshes.every(mesh => !shown(mesh)));
  field.restoreBuildings();
  assert.ok(meshes.every(shown));
});

test('조각을 다시 지어 팔각정 모형이 늦게 서도 무너진 건물은 빠진 채로 선다', () => {
  const { of, items, meshes } = landmarks('-12_0', ['남산팔각정']), b = of(items[0].id), [mesh] = meshes;
  const whole = () => { const geometry = mesh.geometry; let n = 0; for (let i = 0; i < geometry.index.count; i += 3) if (geometry.index.array[i] !== geometry.index.array[i + 1]) n++; return n; };
  const fresh = mesh.userData.make().index, before = fresh.count / 3 - Array.from({ length: fresh.count / 3 }, (_, i) => fresh.array[i * 3] === fresh.array[i * 3 + 1]).filter(Boolean).length;
  clearModel(b, field.gap);
  clearModel(b, field.gap);
  mesh.geometry = mesh.userData.make();
  mesh.userData.make = undefined;
  assert.ok(whole() < before);
  restoreModel(b);
  assert.ok(whole() === before);
});

test('남산골 관훈동 민씨 가옥은 마을 모형의 삼각형으로 무너진다', () => {
  const tileData = readTile('-12_-1'), village = villagePlan(tileData), group = new THREE.Group();
  drawVillage(group, village, null);
  hooks.landmark(group);
  const { of, crashed } = battle({ items: [tileData.structures.buildings.find(item => item.id === village.id), plain], replaced: [village.id], group }), b = of(village.id);
  wreck(b);
  run();
  assert.ok(crashed.includes(b) && !b.lasting && !globalThis.walls.includes(village.id));
});

test('무너지는 도중에 닫힌 조각은 기록이 붙들지 않고, 다시 열면 무너진 채로 선다', () => {
  for (const wait of [0, 1, 4]) {
    const { tile, of } = battle({ items: [plain], replaced: [], falls: true }), house = of(plain.id);
    wreck(house);
    for (let i = 0; i < wait; i++) { field.clock++; field.tick++; field.updateRuins(1 / 60); }
    assert.equal(house.state, 'collapsing');
    field.closeBuildings(tile);
    tile.state = 'gone';
    assert.notEqual(house.tile, tile, `${wait}걸음 뒤 닫은 조각을 붙들고 있다`);
    assert.equal(house.state, 'ruined');
    assert.equal(field.fallCounts().active, 0, '닫힌 조각에서 계속 무너진다');
    const again = { ...tile, state: 'built', owned: new Map(), houses: undefined };
    field.tiles.set(tile.id, again);
    field.openBuildings(again);
    field.layRuins(0, 0);
    assert.equal(again.houses[0], house);
    assert.ok(house.tile === again && house.state === 'ruined' && house.rubbleMesh);
  }
});

test('전투를 다시 만들어도 잔해의 색은 처음 만든 때와 같다', async () => {
  const { rubbleMat, exposedCoreMat, bldDmgMat } = await import(url(stubs['world/buildings.js']));
  const colors = () => [rubbleMat, exposedCoreMat, bldDmgMat].map(({ color }) => color.getHex());
  battle({ items: [plain], replaced: [] });
  const first = colors();
  assert.ok(first.every(color => color > 0 && color < 0xffffff));
  battle({ items: [plain], replaced: [] });
  assert.deepEqual(colors(), first);
});

test('건물 기록은 128채마다 쉬며 미리 만들고, 여는 순간에는 만든 것을 그대로 쓴다', () => {
  const items = data.structures.buildings, { tile } = battle({ items, replaced: [] });
  const names = tile.houses.map(({ key, hp, x, z, yaw, box, collapseMode }) => [key, hp, x, z, yaw, box, collapseMode]);
  assert.ok(items.length > 256);
  let most = 0, seen = 0;
  for (const _ of field.buildingSteps(tile)) { most = Math.max(most, tile.readyHouses.size - seen); seen = tile.readyHouses.size; }
  assert.ok(most <= 128, `${most}채를 한 걸음에 만들었다`);
  assert.equal(seen, items.length);
  const { readyHouses } = tile;
  field.openBuildings(tile);
  assert.ok(tile.houses.every(b => readyHouses.get(b.item) === b));
  assert.equal(tile.readyHouses, undefined);
  assert.equal(tile.records, tally, '거리 기록은 건드리지 않는다');
  assert.deepEqual(tile.houses.map(({ key, hp, x, z, yaw, box, collapseMode }) => [key, hp, x, z, yaw, box, collapseMode]), names);
});

test('명소 모형의 높이는 6m 안에서 가장 가까운 건물에 맞추고, 상자가 먼 건물은 윤곽까지 재지 않는다', () => {
  let seed = 11; const roll = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const { tile } = battle({ items: [], replaced: [] }), { gap } = field;
  let asked = 0, plainly = 0;
  for (let round = 0; round < 60; round++) {
    const rows = Array.from({ length: 40 }, (_, i) => {
      const x = roll() * 160, z = roll() * 160, w = 4 + roll() * 20, d = 4 + roll() * 20, turn = roll() * 3, cos = Math.cos(turn), sin = Math.sin(turn);
      const ring = [[0, 0], [w, 0], [w, d], [0, d], [0, 0]].map(([u, v]) => [x + u * cos - v * sin, z + u * sin + v * cos]), xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
      return { id: i, ring, holes: [], box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], baseY: 0, h: 5, state: 'intact' };
    });
    const spots = Array.from({ length: 30 }, () => [roll() * 170, roll() * 170, 6 + roll() * 60]), wanted = rows.map(() => 5);
    for (const [x, z, top] of spots) {
      const [near] = rows.filter(b => gap(b, x, z) < 6).sort((p, q) => gap(p, x, z) - gap(q, x, z));
      plainly += rows.length;
      if (near && top > wanted[near.id]) wanted[near.id] = top;
    }
    const group = new THREE.Group();
    for (const [x, z, top] of spots) { const mesh = new THREE.Mesh(new THREE.BufferGeometry()); mesh.geometry.boundingBox = new THREE.Box3(new THREE.Vector3(x - 1, 0, z - 1), new THREE.Vector3(x + 1, top, z + 1)); mesh.geometry.userData.whole = true; group.add(mesh); }
    tile.houses = rows; tile.special = { houses: rows, count: rows.length, size: tile.replaced.size, list: rows };
    field.gap = (...given) => { asked++; return gap(...given); };
    raise(tile, group);
    field.gap = gap;
    assert.deepEqual(rows.map(b => b.h), wanted);
  }
  assert.ok(asked < plainly / 8, `${asked}번 쟀다`);
});
