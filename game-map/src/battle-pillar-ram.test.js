// 정본: [다리 기둥 밀기](../../design/BATTLE-CANON.md#다리-기둥-밀기)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  'enemies/assets.js': 'export const crushedWrecks = [], enemies = [];',
  './road-session.js': 'export const roadSession = () => ({ request: q => Promise.resolve({ paths: [globalThis.route] }), dongs() {}, picture() {}, close() {} });',
  'compat/three.js': 'export * from ' + JSON.stringify(import.meta.resolve('three')) + ';',
  './strips.js': 'const pose = () => ({ position: { set() {} }, quaternion: { setFromAxisAngle() {} } }); export const wireStrips = () => ({ take: half => half.grp = pose(), halve(b) { b.halves = [1, -1].map(inner => ({ center: [b.x, b.z], ring: b.ring, holes: [], box: b.box, inner, half: b.w / 2, grp: pose() })); }, rest() {}, discard() {}, counts() {} });',
  './cut.js': 'export const bindPiece = () => {}, clipEach = () => {}, eachPiece = () => {}, soup = () => {}, cutCollector = () => ({ children: [] });',
  './work.js': 'export const battleWork = () => ({ mark: () => 0, rewind() {} });',
  '../world-real/bridges.js': 'export function assembleBridges() {}',
  '../world-real/roads.js': 'export function assembleRoadPaint() {}',
}).map(([end, source]) => [end, url(source)]));
const fixture = registerHooks({
  resolve(id, context, next) {
    const battle = context.parentURL?.includes('/src/battle/') || context.parentURL?.includes('/game-mode/src/tank/') || context.parentURL?.includes('/game-mode/src/field/player-state.js');
    for (const [end, stub] of stubs) if (battle && (end.startsWith('.') ? id === end : ('/' + id).endsWith('/' + end) || end === 'src/late.js' && id.endsWith('/late.js'))) return { shortCircuit: true, url: stub };
    return next(id, context);
  },
});
const { deckPicture } = await import('./battle/deck-picture.js');
const { wireDecks } = await import('./battle/decks.js');
const { makeLampGlow } = await import('./world-real/lamp-glow.js');
const { wireCrumble } = await import('./battle/crumble.js');
const { wireGround } = await import('./battle/ground.js');
const { holdOf } = await import('./battle/hold.js');
const { wireNavigation } = await import('./battle/navigation.js');
const { navigationPilot } = await import('./battle/navigation-pilot.js');
await import('../../game-mode/src/field/player-state.js');
const { steeringPolicy } = await import('../../game-mode/src/tank/steering.js');
fixture.deregister();
const { recoveryStart } = await import('./battle/recovery-start.js');
const { tankSpot } = await import('./battle/tank-spot.js');
const { supportSteps } = await import('./world-real/bridge-supports.js');
const { viaductSteps } = await import('./world-real/viaducts.js');
const { ownership } = await import('./world-real/geometry.js');
const { drain } = await import('./world-real/steps.js');
const { field } = await import(stubs.get('field/hook.js'));
const { tankRoot } = await import(stubs.get('tank/hull.js'));
const { late } = await import(stubs.get('src/late.js'));
const han = (await import('./battle/han.json', { with: { type: 'json' } })).default;

const reach = 6.2, step = 1 / 60, drive = { linearVel: 1 };
const material = new MeshBasicMaterial(), mats = new Proxy({}, { get: () => material });
const rectangle = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]];

const manifest = { bounds: [0, 0, 0, 0], originWgs84: [127, 37] };
function battle() {
  for (const key of Object.keys(field)) delete field[key];
  Object.assign(field, { clock: 1, tiles: new Map(), shade() {}, puff() {}, grain() {}, crack() {}, onCollapse() {}, closeRoads() {}, clearStreet() {}, beforeDamage() {}, part() { throw Error('기둥은 건물처럼 떼어 내지 않는다'); } });
  wireGround({ frame: { size: 512, half: 256, at: () => '' }, ground: () => 0 });
  field.land = () => 0;
  wireCrumble();
  wireDecks(null, { mats });
  field.driven = () => true;
}
// 상판 칸의 격자(ground.js)는 시험끼리 함께 쓴다. 고가 시험은 1km 옆 조각에 세운다.
/** 100m × 12m 다리. 물 위의 교각 두 줄(30%, 70%)이 지도 함수로 선다. */
function bridge(sourceId, { offset, roads = [] } = {}) {
  const deck = { id: 'deck', sourceId, ring: rectangle(0, -6, 100, 6), holes: [], point: [50, 0], widthM: 12, deckY: 10, crossesWater: true, role: 'official_deck_outline' };
  const water = [{ ring: rectangle(10, -40, 90, 40), holes: [], role: 'surface' }];
  const data = { manifest, mobility: { bridges: [deck], roads, bikePaths: [] }, surface: { water }, street: { roadSurfaces: [] }, elevation: { waterY: 0 } };
  const group = new Group();
  ownership.on = true;
  drain(supportSteps(group, data, () => 0, [], mats));
  ownership.on = false;
  return stand(data, group, offset);
}
/** 합친 메쉬마다 적힌 주인의 구간(battle/ruin-merged.js 의 `enroll` 과 같다). */
function ownedBy(group) {
  const owned = new Map();
  for (const mesh of group.children) for (const [id, start, count] of mesh.geometry.userData.owners ?? []) owned.set(id, [...owned.get(id) ?? [], { mesh, at: mesh.geometry.attributes.position, start, count }]);
  return owned;
}
function stand(data, group, offset = [0, 0]) {
  const tile = { id: '1_1', offset, data, group: new Group().add(group), owned: ownedBy(group) };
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
/** 교각마다 그림이 남아 있는지. */
const standing = group => { const { attributes: { position }, userData: { owners } } = group.getObjectByName('Bridge columns').geometry; return owners.map(([, start, count]) => position.array.subarray(start * 3, (start + count) * 3).some(value => value !== 0)); };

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
  assert.equal(standing(group).filter(Boolean).length, drawn - 1);
  // 조각을 다시 열어도 무너진 채다. 도시 복구는 그 조각을 다시 짓게 한다.
  field.closeDecks(tile);
  field.openDecks(tile);
  field.joinDecks(tile, group);
  assert.ok(tile.piers[0].columns.every(c => c.state === 'ruined'));
  assert.ok(field.restoreDecks().has('1_1'));
});

test('맞기만 한 다리 칸과 밀다 만 기둥은 조각을 닫았다 열어도 그대로 약하고, 새 작전에서는 처음 값이 된다', () => {
  for (const make of [() => { battle(); return bridge('1'); }, () => { battle(); const tile = viaduct([2000, 0]); return { tile, group: tile.group.children[0] }; }]) {
    const { tile, group } = make(), again = () => { field.closeDecks(tile); field.openDecks(tile); field.joinDecks(tile, group); return [tile.decks[0].spans[0], tile.piers[0].columns[0]]; };
    const first = tile.decks[0].spans[0], column = tile.piers[0].columns[0];
    field.beforeDamage(first, 100);
    first.hp -= 100;
    first.damageStage = 1;
    push(column, .5);
    const { hp, maxHp } = first, { pushed } = column;
    assert.ok(maxHp > 280 && hp === maxHp - 100 && pushed > .4);
    // 두 번 다녀와도 남고, 다시 맞을 때 최대 체력을 두 번 더하지 않는다.
    for (let trip = 0; trip < 2; trip++) {
      const [b, c] = again();
      assert.notEqual(b, first);
      field.beforeDamage(b, 1);
      assert.deepEqual([b.hp, b.maxHp, b.damageStage, b.state, c.pushed, c.state], [hp, maxHp, 1, 'intact', pushed, 'intact']);
      assert.ok(tile.decks[0].spans.slice(1).every(other => other.hp === other.maxHp));
    }
    field.closeDecks(tile);
    field.restoreDecks();
    field.openDecks(tile);
    field.joinDecks(tile, group);
    assert.ok(tile.decks[0].spans.every(b => b.hp === b.maxHp && !b.damageStage) && tile.piers.every(pier => pier.columns.every(c => !c.pushed)));
    field.closeDecks(tile);
  }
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

/** x 0~96m 고가 하나와 x=48 의 교각 하나. */
function viaduct(offset, roads = []) {
  const point = x => [x * 100, -400, x * 100, 400, 1000, 0];
  const viaducts = { strips: [{ id: 7, kind: 'viaduct', lanes: 2, oneway: 0, from: 0, p: [point(0), point(48), point(96)] }], piers: [[4800, 0, 820, 90, 800]] };
  const data = { manifest, mobility: { bridges: [], roads }, surface: { water: [] }, elevation: { waterY: 0 }, viaducts };
  const group = new Group();
  ownership.on = true;
  drain(viaductSteps(group, data, () => 0, mats));
  ownership.on = false;
  const tile = { id: '2_2', offset, data, group: new Group().add(group), owned: ownedBy(group) };
  field.openDecks(tile);
  field.joinDecks(tile, group);
  return tile;
}

test('고가의 교각은 그 교각이 선 칸만 내려앉히고 합친 메쉬에서 지워진다', () => {
  battle();
  const tile = viaduct([1000, 0]);
  const column = tile.piers[0].columns[0], [{ at, start, count }] = tile.owned.get('pier/0');
  push(column, 9.1);
  settle();
  assert.deepEqual(states(tile.decks[0].spans), ['intact', 'ruined', 'intact']);
  assert.ok(at.array.slice(start * 3, (start + count) * 3).every(v => v === 0));
});

/** 차도 면과 가운데 선. */
const road = (x0, z0, x1, z1, line) => ({ ring: rectangle(x0, z0, x1, z1), holes: [], role: 'service', widthM: Math.min(x1 - x0, z1 - z0), centerlines: [line] });
/** 게임의 길 안내·자동 조종·궤도 조향으로 `path` 를 끝까지 따라간다. */
async function follow(path, piers) {
  const columns = piers.flatMap(pier => pier.columns), goal = path.at(-1), p = tankRoot.position;
  Object.assign(field, { driven: () => false, ready2: () => true, water: () => 0, hanAt: () => false, shore: -99, clearRun: () => 24, note() {}, reached: () => undefined, stats: { tankStuck: 0 } });
  Object.assign(p, { x: path[0][0], y: 0, z: path[0][1] });
  tankRoot.rotation = { y: Math.atan2(path[1][0] - path[0][0], path[1][1] - path[0][1]) };
  late.gradedSteer = true;   // 게임의 자동 조종(tally.js)
  steeringPolicy.reset();
  globalThis.route = path;
  wireNavigation({ index: { regions: { r: [0, 0] }, grid: { west: 0, north: 0 } }, region: 'r', base: '' });
  field.navigation.set([{ id: 'goal', at: goal }], false);
  await null; await null;
  const pilot = navigationPilot();
  let nearest = Infinity, time = 0;
  for (; time < 60 && Math.hypot(p.x - goal[0], p.z - goal[1]) > 12; time += step) {
    field.navigation.step(true, false, false);
    const { throttle, steer } = pilot.drive() ?? { throttle: 0, steer: 0 }, drive = steeringPolicy.update(throttle, steer, step);
    tankRoot.rotation.y += drive.yawRate * step;
    const sin = Math.sin(tankRoot.rotation.y), cos = Math.cos(tankRoot.rotation.y);
    p.x += sin * drive.linearVel * step; p.z += cos * drive.linearVel * step;
    const x = p.x, z = p.z;
    field.ramPiers(step, sin, cos, drive, reach);
    assert.deepEqual([p.x, p.z], [x, z], '자동 주행은 기둥에 밀리지 않는다');
    for (const c of columns) nearest = Math.min(nearest, Math.hypot(c.x - p.x, c.z - p.z) - c.r);
    field.clock += step;
  }
  assert.ok(time < 60, '목적지에 닿는다');
  assert.ok(columns.every(c => c.pushed === 0 && c.state === 'intact'), '자동 주행은 기둥을 무너뜨리지 않는다');
  return { nearest, time };
}
// 기둥은 다리 상판 아래 x=30, 70 에 선다. 다리를 따라 난 길이 기둥 한 줄의 남쪽을 지난다.
const along = offset => ({ offset, roads: [road(-80, -30, 180, 2, [[-80, -5], [180, -5]])] });
const line = (offset, z) => Array.from({ length: 27 }, (_, i) => [offset[0] - 60 + i * 8, offset[1] + z]);

test('자동 주행은 차도 안에서 비켜 갈 수 있는 기둥을 비켜 간다', async () => {
  battle();
  const offset = [0, 2000], { piers } = bridge('1', along(offset));
  const column = piers[0].columns[0];
  assert.ok(column.z - offset[1] < 0);
  const { nearest } = await follow(line(offset, column.z - offset[1] - 5), piers);
  assert.ok(nearest > reach - .5, '충돌 반지름 밖으로 지난다: ' + nearest);
});

test('비켜 갈 차도가 없으면 기둥이 자동 주행 길을 막지 않는다', async () => {
  battle();
  const offset = [0, 4000], { piers, spans } = bridge('1', { offset });
  const column = piers[0].columns[0];
  const { nearest } = await follow(line(offset, column.z - offset[1]), piers);
  assert.ok(nearest < reach, '기둥 자리를 지나간다');
  assert.deepEqual(states(spans), ['intact', 'intact', 'intact']);
});

test('차도 한가운데 그려진 기둥은 직접 몰아도 전차를 막지 않는다', () => {
  battle();
  // 고가 밑을 가로지르는 차도가 교각 자리를 덮는다.
  const tile = viaduct([1000, 2000], [road(40, -30, 56, 30, [[48, -30], [48, 30]])]), column = tile.piers[0].columns[0];
  assert.equal(column.inRoad, true);
  push(column, 9.1);
  assert.equal(tankRoot.position.x, column.x - column.r - reach + .2);
  assert.equal(column.pushed, 0);
  assert.deepEqual(states(tile.decks[0].spans), ['intact', 'intact', 'intact']);
});

test('적 차량이 보는 자리에는 기둥이 없다', () => {
  battle();
  const offset = [0, 6000], { piers } = bridge('1', { offset });
  // 적의 길·사격·시야는 상판 칸 격자(ground.js)를 묻는다. 기둥은 거기에 없다.
  for (const c of piers.flatMap(pier => pier.columns)) {
    assert.ok(field.cellOf(c.x, c.z).every(b => !b.isPier));
    assert.equal(field.solid(c.x, 1, c.z), false);
  }
});

// 정본: [뒤로 내렸다 돌아올 때](../../design/BATTLE-CANON.md#뒤로-내렸다-돌아올-때)
/** 새로 연 페이지에서 적은 자리에 전차를 놓는다. 놓는 줄은 field.js 의 실제 코드다. */
function comeBack(start) {
  Object.assign(tankRoot.position, { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } });
  const placed = readFileSync(new URL('./battle/field.js', import.meta.url), 'utf8').match(/tankRoot\.position\.set\(spot\.at\[0\].*\);/)[0];
  new Function('tankRoot', 'field', 'spot', placed)(tankRoot, field, JSON.parse(JSON.stringify(start)));
  return tankRoot.position.y;
}
const leave = (x, y, z) => recoveryStart({ field: { waves: {} }, tank: { position: { x, y, z }, rotation: { y: 0 } }, argos: { checkpoint() {} }, navigation: {}, debrief: { checkpoint() {} } });

test('고가 위에서 내렸다 돌아오면 고가 위에, 고가 밑에서 내렸으면 밑에 놓인다', () => {
  battle();
  viaduct([1000, 0]);
  const x = 1048, z = 0, top = field.deckAt(x, z, 1e5).topAt(x, z);
  assert.ok(top > 5, String(top));
  assert.equal(comeBack(leave(x, top, z)), top);
  assert.equal(comeBack(leave(x, 0, z)), 0);
});

test('다리 밑에서 내렸다 돌아오면 다리 위로 올라가지 않는다', () => {
  battle();
  bridge('1', { offset: [3000, 0] });
  assert.equal(comeBack(leave(3050, 10, 0)), 10);
  assert.equal(comeBack(leave(3050, 0, 0)), 0);
});

test('높이를 적지 않은 옛 자리도 전투를 잇는다', () => {
  battle();
  bridge('1', { offset: [3000, 0] });
  const { y, ...old } = leave(3050, 10, 0);
  assert.equal(comeBack(old), 10);
});

test('고가 밑의 길에서 투입하면 앞 회차에 높은 곳에 있었어도 고가 밑에 놓이고, 강 위에서는 다리 위에 놓인다', () => {
  battle();
  viaduct([1000, 0]);
  const x = 1048, z = 0, top = field.deckAt(x, z, 1e5).topAt(x, z);
  const here = Object.assign(Object.create(field), { placeTank(spot) { tankRoot.position.y = field.height(...spot.at, spot.y); }, redeployRoads() {}, navigation: { replan() {} } });
  const view = { steeringPolicy: { reset() {} }, tgtLook: new Vector3(), camTarget: new Vector3() };
  const place = tankSpot({ field: here, late: view, tank: tankRoot, aim() {} });
  const deploy = (height, wet) => {
    tankRoot.position.y = height;
    field.water = () => wet;
    place({ at: [x, z], yaw: 0 });
    return tankRoot.position.y;
  };
  for (const height of [0, top, 60]) {
    assert.equal(deploy(height, 0), 0, `앞 회차 높이 ${height}m`);
    assert.equal(deploy(height, 1), top, `앞 회차 높이 ${height}m, 강 위`);
  }
});

test('도시 복구는 맞거나 밀렸지만 끊기지 않은 다리도 처음 체력으로 되돌린다', () => {
  battle();
  const { spans, tile, piers } = bridge('1'), before = spans.map(b => b.maxHp), column = piers[0].columns[0];
  field.tiles.set(tile.id, tile);
  push(column, .5);
  spans.forEach(b => Object.assign(b, { hp: b.maxHp * .2, damageStage: 2 }));
  field.restoreDecks();
  assert.deepEqual(spans.map(b => b.hp), before);
  assert.deepEqual(spans.map(b => b.damageStage), [0, 0, 0]);
  assert.equal(column.pushed, 0);
  assert.deepEqual(states(spans), ['intact', 'intact', 'intact']);
});

/** 남북으로 놓인 40m 승강장. `deck` 이 있으면 그 높이의 고가 선로 위에 선다. */
async function station(deck) {
  const { withRailDecks, withViaducts } = await import('./mapped/viaducts.js'), { railPlan, railBedSteps } = await import('./world-real/street-rails.js');
  const rails = [-4.2, -2.7].map(x => ({ id: 'r' + x, role: 'rail_line', attrs: { DIVI: 'RRD004' }, path: [[x, -60], [x, 60]] })), platform = { id: 'A0191221-1', role: 'station_area', ring: rectangle(-1, -20, 5, 20), holes: [], point: [2, 0] };
  const data = { manifest, mobility: { bridges: [], roads: [], bikePaths: [] }, surface: { water: [] }, street: { records: [...rails, platform], roadSurfaces: [], lamps: [], signals: [] }, vegetation: { trees: [] }, structures: { buildings: [] }, elevation: { waterY: 0 } };
  const row = z => [-800, z, 600, z, deck * 100, 0];
  if (deck) withViaducts(data, withRailDecks(undefined, { tile: '1_1', drop: [], tracks: [], piers: [], strips: [{ id: 'rail/1/0', name: null, kind: 'viaduct', rail: 1, lanes: 0, oneway: 1, from: 0, ends: [0, 0], p: [row(-6000), row(6000)] }] }));
  const group = new Group(), tile = { id: '1_1', offset: [0, 0], data, group: new Group().add(group), railPlan: railPlan(data, () => 0), owned: new Map() };
  ownership.on = true;
  tile.rails = drain(railBedSteps(group, data, { ground: () => 0, detail: null, plan: tile.railPlan }));
  ownership.on = false;
  for (const mesh of group.children) for (const [id, start, count] of mesh.geometry.userData.owners ?? []) tile.owned.set(id, [...tile.owned.get(id) ?? [], { mesh, at: mesh.geometry.attributes.position, start, count }]);
  field.openDecks(tile);
  field.joinDecks(tile, group);
  field.tiles.set(tile.id, tile);
  return { tile, group, halts: tile.halts };
}
/** 메쉬에 남은 세모 가운데 z 가 low..high 인 것의 수. */
const left = (mesh, low, high) => { const { position } = mesh.geometry.attributes, index = mesh.geometry.index; let n = 0; for (let i = 0; i < index.count; i += 3) { const [a, b, c] = [0, 1, 2].map(k => new Vector3().fromBufferAttribute(position, index.getX(i + k))), z = (a.z + b.z + c.z) / 3; if (z > low && z < high && b.sub(a).cross(c.sub(a)).length() > 1e-6) n++; } return n; };

test('땅에 선 승강장은 전차를 막고, 맞은 토막만 무너진다', async () => {
  battle();
  const { halts, group } = await station(), works = group.children.find(mesh => mesh.name === 'Rail works');
  assert.equal(halts.length, 5);
  assert.ok(halts.every(b => !b.over && b.baseY <= 0 && b.h > 1));
  assert.ok(field.solid(2, 1, 0) && field.cellOf(2, 0).some(b => b.isHalt && field.gap(b, 2, 0) === 0));
  const before = left(works, 4.1, 11.9), beside = left(works, -3.9, 3.9), hit = halts.find(b => field.gap(b, 2, 8) === 0);
  assert.ok(before > 0);
  hit.fall();
  assert.equal(left(works, 4.1, 11.9), 0, '무너진 토막의 그림이 사라진다');
  assert.equal(left(works, -3.9, 3.9), beside);
  assert.deepEqual(halts.filter(b => b.state !== 'intact'), [hit]);
  assert.ok(field.restoreDecks().has('1_1') && halts.every(b => b.state === 'intact'));
});

test('맞거나 밀린 승강장은 조각을 닫았다 열어도 그 체력으로 돌아오고, 새 작전에서는 처음 값이 된다', async () => {
  battle();
  const { tile, halts } = await station(), at = b => field.gap(b, 2, 8) === 0, away = () => { field.closeDecks(tile); assert.equal(tile.halts, undefined); field.openDecks(tile); return tile.halts; };
  const hit = halts.find(at), leftHp = hit.maxHp - 40;
  Object.assign(hit, { hp: leftHp, pushed: .4, damageStage: 1 });
  // 두 번 다녀와도 남는다.
  for (let trip = 0; trip < 2; trip++) {
    const back = away(), same = back.find(at);
    assert.notEqual(same, hit);
    assert.deepEqual([same.hp, same.pushed, same.damageStage, same.state], [leftHp, .4, 1, 'intact']);
    assert.ok(back.filter(b => b !== same).every(b => b.hp === b.maxHp && !b.pushed));
  }
  field.closeDecks(tile);
  field.restoreDecks();
  field.openDecks(tile);
  assert.ok(tile.halts.every(b => b.hp === b.maxHp && !b.pushed && !b.damageStage));
});

test('고가 위 승강장은 밑으로 지나가고, 받치던 칸이 끊기면 선로와 함께 떨어진다', async () => {
  battle();
  const { tile, halts, group } = await station(12), [bed, works] = ['Rail bed', 'Rail works'].map(name => group.children.find(mesh => mesh.name === name));
  assert.equal(halts.length, 5);
  assert.ok(halts.every(b => b.over && b.baseY > 11.9 && b.baseY < 12.1));
  assert.ok(!field.solid(2, 2, 0) && field.solid(2, 12.8, 0));
  const { spans } = tile.decks[0], cut = spans.find(b => field.gap(b, 0, 14) === 0), [, north, , south] = cut.box;
  assert.ok(left(bed, north + 3, south - 3) > 0);
  cut.state = 'collapsing';
  cut.fall();
  settle();
  assert.equal(left(bed, north + 3, south - 3), 0);
  assert.equal(left(works, north + 5, south - 5), 0);
  for (const b of halts) assert.equal(b.state === 'intact', b.z < north || b.z > south, String(b.z));
});

test('상판에 선 등의 빛은 상판에 놓이고, 칸이 끊기면 그 칸의 빛만 없어진다', t => {
  const before = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };
  t.after(() => { globalThis.document = before; });
  const group = new Group(), lamp = (x, y) => ({ point: [x, 9], toRoad: [0, -1], heightM: 9, y, across: 20 });
  // 끊기는 칸(x -20~20) 위, 옆 칸 위, 끊기는 칸 밑의 땅.
  makeLampGlow(group, [lamp(0, 12), lamp(60, 12), lamp(0)], () => 0);
  const [pools, halos] = ['Lamp pools', 'Lamp halos'].map(name => group.getObjectByName(name)), matrix = new Matrix4(), flat = values => values.map(value => Math.round(value * 100) / 100);
  const pool = i => { pools.getMatrixAt(i, matrix); return [matrix.elements[13], matrix.elements[0]]; }, halo = i => halos.geometry.attributes.position.getY(i);
  assert.deepEqual([0, 1, 2].map(i => flat(pool(i))), [[12.12, 20], [12.12, 20], [.12, 22.5]]);
  assert.ok(halo(0) > 20 && halo(2) < 9);
  const ring = [[-20, -10], [20, -10], [20, 10], [-20, 10], [-20, -10]];
  deckPicture({}, {}).clearOver({ ring, box: [-20, -10, 20, 10], baseY: 11.18, h: .82, bridge: { tile: { offset: [0, 0], group } } });
  assert.deepEqual([0, 1, 2].map(i => flat(pool(i))), [[0, 0], [12.12, 20], [.12, 22.5]]);
  assert.ok(halo(0) < -1000 && halo(1) > 20 && halo(2) > 8);
});

// 같은 조각을 다시 열 때마다 실제 거리 메쉬를 다시 묶는다. 원점과 다른 곳에서 조각 좌표도 확인한다.
const { assembleFootbridges } = await import('./world-real/footbridges.js');
const { keepOnGpuOnly } = await import('./webgl-resources.js');
const { packGroupSteps } = await import('./world-real/part-spans.js');
const footOffset = [9000, -8000], [east, south] = footOffset;
function walkway({ deckY = 5.5, wideM = 3, path = [[0, 0], [96, 0]], roads = [], rows = [{ id: 'walk', path, deckY, wideM }], bridges = [], strips = [] } = {}) {
  const group = new Group(), terrainAt = () => 0;
  const data = { manifest, mobility: { bridges, roads, bikePaths: [] }, surface: { water: [] }, street: { footbridges: rows, roadSurfaces: [] }, elevation: { waterY: 0 }, viaducts: { strips } };
  assembleFootbridges(group, rows, terrainAt, undefined, true);
  drain(packGroupSteps(group));
  keepOnGpuOnly(group);
  const tile = { id: 'foot', data, offset: footOffset, group: new Group().add(group), terrainAt, roadAt: terrainAt };
  field.tiles.set(tile.id, tile);
  field.openDecks(tile);
  field.joinDecks(tile, group);
  for (const child of group.children) {
    const { geometry } = child;
    for (const a of [...Object.values(geometry.attributes), geometry.index]) a.onUploadCallback();
  }
  return { tile, spans: tile.decks[0]?.spans ?? [], mesh: group.children[0], group };
}

function press(x, z, y = 0, sin = 0, cos = 1) {
  Object.assign(tankRoot.position, { x: east + x, y, z: south + z });
  field.tick++;
  field.ramPiers(step, sin, cos, drive, reach);
  return tankRoot.position;
}

test('낮은 육교는 닿은 칸만 바로 끊긴다. 상판은 밑길의 바닥이 아니다', () => {
  battle();
  const { tile, spans } = walkway();
  try {
    assert.equal(field.deckAt(east + 48, south), undefined);
    assert.ok(field.near(east + 48, south, 2).some(b => b.isDeck), '피격을 검사하는 칸이 없다');
    press(48, -7.5);
    assert.deepEqual(states(spans), ['intact', 'collapsing', 'intact']);
    settle();
    assert.deepEqual(states(spans), ['intact', 'ruined', 'intact']);
    assert.equal(field.slabs.length, 2);
  } finally { field.closeDecks(tile); }
});

test('높은 육교의 밑면, 기둥, 계단과 차체의 높이를 따로 본다', () => {
  battle();
  for (const [x, z, y, falls] of [[48, -7.5, 0, false], [48, -7.5, .1, true], [43, -6.4, 0, true], [-18, -7, 0, true], [43, -6.4, 9.7, false]]) {
    const { tile, spans } = walkway({ deckY: 9.7 });
    try {
      press(x, z, y);
      assert.equal(spans.length, 3);
      if (falls) for (let i = 0; i < 65; i++) press(x, z, y);
      assert.equal(spans.some(b => b.state !== 'intact'), falls, [x, z, y].join());
    } finally { field.closeDecks(tile); field.restoreDecks(); }
  }
});

test('큰 육교는 차체를 밀어내고 버틴 시간과 피격 체력을 조각을 다시 열어도 기억한다', () => {
  battle();
  const open = () => walkway({ wideM: 6 });
  let { tile, spans } = open();
  try {
    assert.equal(spans.length, 3);
    const seconds = holdOf(32 * 6, 5.5);
    assert.ok(seconds > 1);
    for (let i = 0; i < 30; i++) assert.ok(press(48, -9).z <= south - 3 - reach + 1e-6);
    field.beforeDamage(spans[0], 50);
    spans[0].hp -= 50;
    const full = 280 + 5.5 * 3.5;
    assert.equal(spans[0].hp, full - 50);
    field.closeDecks(tile);
    ({ tile, spans } = open());
    assert.equal(spans[0].hp, full - 50);
    for (let i = 30; i < Math.ceil(seconds / step) - 1; i++) press(48, -9);
    assert.deepEqual(states(spans), ['intact', 'intact', 'intact']);
    press(48, -9);
    assert.deepEqual(states(spans), ['intact', 'collapsing', 'intact']);
    assert.ok(field.restoreDecks().has(tile.id));
    field.closeDecks(tile);
    ({ tile, spans } = open());
    assert.deepEqual(states(spans), ['intact', 'intact', 'intact']);
    field.beforeDamage(spans[0], 1);
    assert.equal(spans[0].hp, full);
  } finally { field.closeDecks(tile); }
});

test('보행교와 보행용 고가도 밑을 직접 몰아 닿으면 무너진다. 다리 위와 자동 주행은 그대로 간다', () => {
  battle();
  const point = x => [x * 100, -150, x * 100, 150, 550, 0];
  const bridge = { id: 'walkway', role: 'footway', widthM: 3, ring: rectangle(0, -1.5, 32, 1.5), holes: [], point: [16, 0], deckY: 5.5 };
  for (const opts of [{ bridges: [bridge] }, { bridges: [{ ...bridge, role: 'official_deck_outline', name: '보행자교' }] }, { strips: [{ id: 'elevated', p: [point(0), point(32)], kind: 'bridge', foot: 1 }] }]) {
    const { tile, spans } = walkway({ rows: [], ...opts });
    try {
      field.driven = () => false;
      press(16, -7.5);
      field.driven = () => true;
      press(16, -7.5, 5.5);
      assert.equal(spans[0].state, 'intact');
      press(16, -7.5);
      assert.equal(spans[0].state, 'collapsing');
    } finally { field.closeDecks(tile); field.restoreDecks(); }
  }
});

test('8.9m가 비어 있으면 차체가 밀리지 않는다. 한 칸의 양쪽 기둥도 한 걸음만 센다', () => {
  battle();
  const { tile, spans } = walkway({ deckY: 9.7 });
  try {
    assert.equal(press(48, -7.5).z, south - 7.5);
    assert.ok(spans[1], '가운데 칸에 전차와 닿을 면이 있어야 한다');
    assert.equal(spans[1].pushed, 0);
    assert.ok(press(48, -7.5, .01).z < south - 7.5);
    assert.equal(spans[1].pushed, step);
    press(48, -3, .01);
    assert.equal(spans[1].pushed, step * 2);
  } finally { field.closeDecks(tile); }
});

test('한 메쉬에서 끊어진 칸의 난간과 상판만 내려앉는다. 떠났다가 열면 같은 칸만 끊어져 있다', () => {
  battle();
  const one = walkway();
  const vertices = o => o.mesh.geometry.attributes.position.array;
  assert.ok(vertices(one), '처음 그린 뒤에도 끊어질 칸의 버텍스를 고칠 수 있다');
  const before = vertices(one).slice(), count = one.mesh.geometry.index.count, [row] = one.group.userData.footbridges;
  const verify = o => {
    const after = vertices(o);
    assert.equal(o.group.children.length, 1);
    assert.equal(o.mesh.geometry.index.count, count);
    for (const [i, { move, remove, cuts }] of row.halves.entries()) {
      if (i < 2 || i >= 4) {
        for (const { start, end } of [...move, ...remove]) assert.deepEqual(after.slice(start * 3, end * 3), before.slice(start * 3, end * 3));
        continue;
      }
      for (const { start, end } of [...remove, ...cuts.flatMap(cut => cut.replace)]) assert.ok(after.slice(start * 3, end * 3).every(v => !v));
      for (const { begin, end } of cuts) {
        assert.ok(end > begin);
        assert.ok(o.mesh.geometry.userData.spans.asleep.slice(begin, end).every(v => !v));
      }
      for (const { start, end } of move) for (let j = start; j < end; j++) assert.ok(after[j * 3 + 1] < 5.5, '난간이나 상판이 공중에 남았다');
    }
  };
  try {
    const target = one.spans[1];
    target.state = 'collapsing';
    target.fall();
    field.updateDecks(.1);
    assert.ok(field.near(east + 48, south, 2).every(b => b !== target), '밑길을 막지 않는다');
    settle();
    verify(one);
  } finally { field.closeDecks(one.tile); }
  assert.equal(field.slabs.length, 0);
  const two = walkway();
  try {
    assert.deepEqual(states(two.spans), ['intact', 'ruined', 'intact']);
    assert.equal(field.slabs.length, 2);
    verify(two);
  } finally { field.closeDecks(two.tile); }
});

test('높은 육교의 차도 안 기둥은 밑길을 막지 않는다. 차도 밖의 경계 기둥은 두 칸을 함께 받친다', () => {
  battle();
  const path = [[0, 0], [64, 0]], deckY = 9.8;
  const roads = [road(30, -20, 34, 20, [[32, -20], [32, 20]])];
  const inLane = walkway({ path, deckY, roads });
  try {
    assert.equal(press(32, -6.4).z, south - 6.4);
    assert.deepEqual(states(inLane.spans), ['intact', 'intact']);
  } finally { field.closeDecks(inLane.tile); }
  const { tile, spans } = walkway({ path, deckY });
  try {
    const n = Math.ceil(holdOf(64 * 3, deckY) / step);
    for (let i = 1; i < n; i++) press(32, -6.4);
    assert.deepEqual(states(spans), ['intact', 'intact']);
    press(32, -6.4);
    assert.deepEqual(states(spans), ['collapsing', 'collapsing']);
  } finally { field.closeDecks(tile); }
});

test('차체가 높은 계단의 아랫단에만 닿아도 밀린다. 상판 높이에서만 시야를 막는다', () => {
  battle();
  const { tile } = walkway({ deckY: 12 });
  try {
    assert.equal(field.solid(east + 48, 11.5, south), true);
    assert.equal(field.solid(east + 48, 1, south), false);
    assert.equal(press(-2, -6.9).z, south - 6.9);
    assert.ok(press(-4.8, -6.9).z < south - 6.9);
  } finally { field.closeDecks(tile); }
});

test('교각 기록이 없는 긴 보행교도 맞은 칸만 내려앉는다', () => {
  battle();
  const deck = { id: 'long', role: 'footway', deckY: 6, widthM: 3, ring: rectangle(0, -1.5, 96, 1.5), holes: [], point: [48, 0] };
  const { tile, spans } = walkway({ rows: [], bridges: [deck] });
  try {
    assert.equal(spans.length, 3);
    press(48, -7.5);
    assert.deepEqual(states(spans), ['intact', 'collapsing', 'intact']);
  } finally { field.closeDecks(tile); }
});

test('원본 번호가 같은 보행 고가가 한 조각을 여러 번 지나도 맞은 구간만 기억한다', () => {
  battle();
  const line = (from, z) => ({ id: 1422982342, from, kind: 'bridge', foot: 1,
    p: [0, 3200].map(x => [x, z - 150, x, z + 150, 550, 0]) });
  const open = () => walkway({ rows: [], strips: [line(0, 0), line(1049.3, 3200), line(1226.9, 6400)] }).tile;
  let tile = open();
  try {
    const [a, b, c] = tile.decks.map(o => o.spans[0]);
    field.beforeDamage(a, 35);
    a.hp -= 35;
    field.beforeDamage(c, 50);
    c.hp -= 50;
    press(16, 32 - 7.5);
    assert.deepEqual(states([a, b, c]), ['intact', 'collapsing', 'intact']);
    settle();
    field.closeDecks(tile);
    tile = open();
    const spans = tile.decks.map(o => o.spans[0]);
    assert.deepEqual(states(spans), ['intact', 'ruined', 'intact']);
    assert.equal(spans[0].hp, a.hp);
    assert.equal(spans[2].hp, c.hp);
    assert.equal(field.slabs.length, 2);
  } finally { field.closeDecks(tile); }
});

test('그림을 생략한 자동 주행에서도 높은 육교 기둥을 찾고, 직접 몰면 그 자리에서 밀린다', () => {
  battle();
  const terrainAt = () => 0, footbridges = [{ id: 'pier', path: [[0, 0], [96, 0]], wideM: 3, deckY: 12 }];
  const data = { manifest, mobility: { bridges: [], roads: [], bikePaths: [] }, surface: { water: [] }, street: { footbridges }, elevation: { waterY: 0 } };
  const tile = { id: 'vertical', data, offset: footOffset, group: new Group(), roadAt: terrainAt };
  field.tiles.set(tile.id, tile);
  field.openDecks(tile);
  try {
    assert.equal(tile.piers?.length, 10);
    field.driven = () => false;
    assert.equal(press(43, -6.4).z, south - 6.4);
    assert.ok(tile.piers.every(p => p.columns[0].pushed === 0));
    field.driven = () => true;
    assert.ok(press(43, -6.4).z < south - 6.4);
  } finally { field.closeDecks(tile); }
});

test('육교가 받치는 부피가 900㎥이면 1초를 버티고 그보다 작으면 바로 꺾인다', () => {
  battle();
  for (const deckY of [4.99, 5]) {
    const { tile, spans } = walkway({ path: [[0, 0], [30, 0]], wideM: 6, deckY });
    try {
      const [b] = spans;
      assert.ok(b);
      for (let i = 1; i < (deckY < 5 ? 1 : 60); i++) {
        press(15, -9);
        assert.equal(b.state, 'intact');
      }
      press(15, -9);
      assert.equal(b.hold, deckY < 5 ? 0 : 1);
      assert.equal(b.state, 'collapsing');
    } finally { field.closeDecks(tile); field.restoreDecks(); }
  }
});

test('가운데가 뚫린 보행교는 빈 곳에 맞거나 걸리지 않는다. 안쪽 난간을 밀면 막힌다', () => {
  battle();
  const deck = { id: 'loop', role: 'footway', deckY: 6, widthM: 4, ring: rectangle(0, -12, 28, 12), holes: [rectangle(4, -8, 24, 8)], point: [14, -10] };
  const { tile, spans } = walkway({ rows: [], bridges: [deck] });
  try {
    assert.equal(field.solid(east + 14, 5.8, south - 10), true);
    assert.equal(field.solid(east + 14, 5.8, south), false);
    assert.equal(field.deckAt(east + 14, south, 6), undefined);
    assert.equal(press(14, 0).z, south);
    assert.equal(spans[0].state, 'intact');
    press(14, 2);
    assert.equal(spans[0].state, 'collapsing');
  } finally { field.closeDecks(tile); }
});

test('육교 밑의 땅이 30cm 높아도 8.9m가 남으면 그대로 지나고, 1cm 더 높으면 걸린다', () => {
  battle();
  const { tile, spans } = walkway({ deckY: 10 });
  try {
    assert.equal(press(48, -7.5, .3).z, south - 7.5);
    assert.ok(spans[1], '가운데 칸에 전차와 닿을 면이 있어야 한다');
    assert.equal(spans[1].pushed, 0);
    assert.ok(press(48, -7.5, .31).z < south - 7.5);
    assert.equal(spans[1].pushed, step);
  } finally { field.closeDecks(tile); }
});
