// 정본: [다리 기둥 밀기](../../design/BATTLE-CANON.md#다리-기둥-밀기)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { Group, Matrix4, MeshBasicMaterial, Vector3 } from 'three';

// 화면·소리·메쉬 절단만 격리한다. 기둥 자리, 칸 나누기, 밀기, 버티는 시간, 낙하는 실제 코드다.
const url = source => 'data:text/javascript,' + encodeURIComponent(source);
const stubs = new Map(Object.entries({
  'audio/index.js': 'export const audio = { playBuildingCollapse() {}, playBuildingChip() {} };',
  'field/hook.js': 'export const field = {};',
  'src/late.js': 'export const late = { camShake: 0, steeringPolicy: { vL: 0, vR: 0, pitchVel: 0, rollVel: 0 } };',
  'tank/hull.js': 'export const tankRoot = { position: { x: 0, y: 0, z: 0 } };',
  'world/buildings.js': 'export const rubbleMat = {}; export function collapseBuilding() { throw Error("기둥은 건물 붕괴를 타지 않는다"); } export function spawnBuildingDebris() {} export function spawnFloorDust() {}',
  'enemies/assets.js': 'export const crushedWrecks = [];',
  './strips.js': 'const pose = () => ({ position: { set() {} }, quaternion: { setFromAxisAngle() {} } }); export const wireStrips = () => ({ take: half => half.grp = pose(), halve(b) { b.halves = [1, -1].map(inner => ({ center: [b.x, b.z], ring: b.ring, holes: [], box: b.box, inner, half: b.w / 2, grp: pose() })); }, rest() {}, discard() {}, counts() {} });',
  './cut.js': 'export const bindPiece = () => {}, clipEach = () => {}, eachPiece = () => {}, soup = () => {}, cutCollector = () => ({ children: [] });',
  './work.js': 'export const battleWork = () => ({ mark: () => 0, rewind() {} });',
  '../world-real/bridges.js': 'export function assembleBridges() {}',
  '../world-real/roads.js': 'export function assembleRoadPaint() {}',
}).map(([end, source]) => [end, url(source)]));
const fixture = registerHooks({
  resolve(id, context, next) {
    const battle = context.parentURL?.includes('/src/battle/');
    for (const [end, stub] of stubs) if (battle && (end.startsWith('.') ? id === end : ('/' + id).endsWith('/' + end) || end === 'src/late.js' && id.endsWith('/late.js'))) return { shortCircuit: true, url: stub };
    return next(id, context);
  },
});
const { wireDecks } = await import('./battle/decks.js');
const { wireCrumble } = await import('./battle/crumble.js');
const { wireGround } = await import('./battle/ground.js');
const { holdOf } = await import('./battle/hold.js');
fixture.deregister();
const { supportSteps } = await import('./world-real/bridge-supports.js');
const { viaductSteps } = await import('./world-real/viaducts.js');
const { ownership } = await import('./world-real/geometry.js');
const { drain } = await import('./world-real/steps.js');
const { field } = await import(stubs.get('field/hook.js'));
const { tankRoot } = await import(stubs.get('tank/hull.js'));
const han = (await import('./battle/han.json', { with: { type: 'json' } })).default;

const reach = 6.2, step = 1 / 60, drive = { linearVel: 1 };
const material = new MeshBasicMaterial(), mats = { bridge: material, deck: material, laneWhite: material, laneYellow: material, darkMetal: material };
const rectangle = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]];

const manifest = { bounds: [0, 0, 0, 0], originWgs84: [127, 37] };
function battle() {
  for (const key of Object.keys(field)) delete field[key];
  Object.assign(field, { clock: 1, tiles: new Map(), shade() {}, puff() {}, grain() {}, crack() {}, onCollapse() {}, closeRoads() {}, clearStreet() {}, beforeDamage() {}, part() { throw Error('기둥은 건물처럼 떼어 내지 않는다'); } });
  wireGround({ frame: { size: 512, half: 256 }, ground: () => 0 });
  field.land = () => 0;
  wireCrumble();
  wireDecks(null, { mats });
}
// 상판 칸의 격자(ground.js)는 시험끼리 함께 쓴다. 고가 시험은 1km 옆 조각에 세운다.
/** 100m × 12m 다리. 물 위의 교각 두 줄(30%, 70%)이 지도 함수로 선다. */
function bridge(sourceId) {
  const deck = { id: 'deck', sourceId, ring: rectangle(0, -6, 100, 6), holes: [], point: [50, 0], widthM: 12, deckY: 10, crossesWater: true, role: 'official_deck_outline' };
  const water = [{ ring: rectangle(10, -40, 90, 40), holes: [], role: 'surface' }];
  const data = { manifest, mobility: { bridges: [deck], roads: [], bikePaths: [] }, surface: { water }, street: { roadSurfaces: [] }, elevation: { waterY: 0 } };
  const group = new Group();
  ownership.on = true;
  drain(supportSteps(group, data, () => 0, [], mats));
  ownership.on = false;
  return stand(data, group);
}
function stand(data, group) {
  const tile = { id: '1_1', offset: [0, 0], data, group: new Group().add(group) };
  field.openDecks(tile);
  field.joinDecks(tile, group);
  return { tile, group, spans: tile.decks[0].spans, piers: tile.piers };
}
/** 전차를 기둥 서쪽에 대고 동쪽으로 `seconds` 초 민다. */
function push(column, seconds) {
  for (let i = 0; i < Math.round(seconds / step); i++) {
    Object.assign(tankRoot.position, { x: column.x - column.r - reach + .2, y: 0, z: column.z });
    field.ramPiers(step, 1, 0, drive, reach);
  }
}
const settle = () => { for (let i = 0; i < 600; i++) field.updateDecks(step); };
const states = spans => spans.map(b => b.state);
const standing = group => group.children.filter(mesh => mesh.userData.support).flatMap(mesh => Array.from({ length: mesh.count }, (_, i) => { const m = new Matrix4(); mesh.getMatrixAt(i, m); return m.determinant() !== 0; }));

test('부서지는 다리의 기둥을 밀면 버티는 시간이 닳는다', () => {
  battle();
  const { piers, spans } = bridge('1');
  assert.equal(piers.length, 2);
  const column = piers[0].columns[0];
  push(column, .5);
  assert.ok(Math.abs(column.pushed - .5) < .02, String(column.pushed));
  // 건물과 같은 식: 받치는 두 칸의 바닥 면적 × 상판 높이.
  assert.equal(column.hold, holdOf(spans.slice(0, 2).reduce((sum, b) => sum + b.w * b.d, 0), 10));
  assert.ok(column.pushed < column.hold);
  assert.ok(tankRoot.position.x <= column.x - column.r - reach + .21, '전차가 기둥 밖으로 밀려난다');
  assert.deepEqual(states(spans), ['intact', 'intact', 'intact']);
});

test('버틸 시간이 지나면 그 기둥이 받치던 칸만 내려앉고 기둥 그림이 사라진다', () => {
  battle();
  const { piers, spans, group, tile } = bridge('1');
  const column = piers[0].columns[0], drawn = standing(group).filter(Boolean).length;
  push(column, 9.1);
  settle();
  assert.deepEqual(states(spans), ['ruined', 'ruined', 'intact']);
  assert.ok(piers[0].columns.every(c => c.state === 'ruined'));
  assert.ok(piers[1].columns.every(c => c.state === 'intact'));
  assert.equal(standing(group).filter(Boolean).length, drawn - piers[0].columns.length - 1);
  // 조각을 다시 열어도 무너진 채다. 도시 복구는 그 조각을 다시 짓게 한다.
  field.closeDecks(tile);
  field.openDecks(tile);
  field.joinDecks(tile, group);
  assert.ok(tile.piers[0].columns.every(c => c.state === 'ruined'));
  assert.ok(field.restoreDecks().has('1_1'));
});

test('부술 수 없는 한강 다리의 기둥은 밀리지 않고 그대로다', () => {
  battle();
  const { piers, spans, group } = bridge(han[0]);
  const column = piers[0].columns[0], drawn = standing(group);
  push(column, 10);
  settle();
  assert.equal(column.pushed, 0);
  assert.equal(tankRoot.position.x, column.x - column.r - reach + .2);
  assert.deepEqual(states(spans), ['intact', 'intact', 'intact']);
  assert.deepEqual(standing(group), drawn);
});

test('기둥이 없는 자리와 다리 위는 전차를 막지 않는다', () => {
  battle();
  const { piers } = bridge('1');
  const column = piers[0].columns[0];
  for (const [x, y, z] of [[50, 0, 0], [column.x - column.r - reach - .1, 0, column.z], [column.x, 10, column.z]]) {
    Object.assign(tankRoot.position, { x, y, z });
    field.ramPiers(step, 1, 0, drive, reach);
    assert.deepEqual([tankRoot.position.x, tankRoot.position.z], [x, z]);
  }
  assert.ok(piers.every(pier => pier.columns.every(c => c.pushed === 0)));
});

test('고가의 교각은 그 교각이 선 칸만 내려앉히고 합친 메쉬에서 지워진다', () => {
  battle();
  const point = x => [x * 100, -400, x * 100, 400, 1000, 0];
  const viaducts = { strips: [{ id: 7, kind: 'viaduct', lanes: 2, oneway: 0, from: 0, p: [point(0), point(48), point(96)] }], piers: [[4800, 0, 820, 90, 800]] };
  const data = { manifest, mobility: { bridges: [] }, surface: { water: [] }, elevation: { waterY: 0 }, viaducts };
  const group = new Group();
  ownership.on = true;
  drain(viaductSteps(group, data, () => 0, mats));
  ownership.on = false;
  const tile = { id: '2_2', offset: [1000, 0], data, group: new Group().add(group), owned: new Map() };
  for (const mesh of group.children) for (const [id, start, count] of mesh.geometry.userData.owners ?? []) tile.owned.set(id, [...tile.owned.get(id) ?? [], { at: mesh.geometry.attributes.position, start, count }]);
  field.openDecks(tile);
  field.joinDecks(tile, group);
  const column = tile.piers[0].columns[0], [{ at, start, count }] = tile.owned.get('pier/0');
  push(column, 9.1);
  settle();
  assert.deepEqual(states(tile.decks[0].spans), ['intact', 'ruined', 'intact']);
  assert.ok(at.array.slice(start * 3, (start + count) * 3).every(v => v === 0));
});
