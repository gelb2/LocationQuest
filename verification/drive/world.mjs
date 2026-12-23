// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
// 서울 지도 자료 위에서 전차를 node 로 몬다. 땅·다리·기둥·길 안내·자동 조종·궤도 조향·건물과 물의 충돌은 게임 코드를 그대로 쓴다.
// 화면·소리·메쉬 절단만 격리한다. 적과 잔해는 두지 않는다.
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { gunzipSync } from 'node:zlib';

const root = new URL('../../', import.meta.url);
const url = source => 'data:text/javascript,' + encodeURIComponent(source);
const three = import.meta.resolve('three');
const stubs = {
  audio: url('export const audio = { playBuildingCollapse() {}, playBuildingChip() {} };'),
  field: url('export const field = {};'),
  late: url('export const late = { camShake: 0, gradedSteer: true, steeringPolicy: { vL: 0, vR: 0, pitchVel: 0, rollVel: 0 } };'),
  tank: url('export const tankRoot = { position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }, rotation: { y: 0 }, userData: {} };'),
  buildings: url('export const rubbleMat = {}; export function collapseBuilding(b) { b.state = "collapsing"; globalThis.fallen?.(b); } export function spawnBuildingDebris() {} export function spawnFloorDust() {}'),
  enemies: url('export const crushedWrecks = [], enemies = [];'),
  session: url('export const roadSession = () => ({ request: q => Promise.resolve(globalThis.answer(q)), dongs() {}, picture() {}, close() {} });'),
  three: url(`export * from ${JSON.stringify(three)};`),
  strips: url('const pose = () => ({ position: { set() {} }, quaternion: { setFromAxisAngle() {} } }); export const wireStrips = () => ({ take: half => half.grp = pose(), halve(b) { b.halves = [1, -1].map(inner => ({ center: [b.x, b.z], ring: b.ring, holes: [], box: b.box, inner, half: b.w / 2, grp: pose() })); }, rest() {}, discard() {}, counts() {} });'),
  cut: url('export const bindPiece = () => {}, clipEach = () => {}, eachPiece = () => {}, soup = () => {}, cutCollector = () => ({ children: [] });'),
  work: url('export const battleWork = () => ({ mark: () => 0, rewind() {} });'),
  bridges: url('export function assembleBridges() {}'),
  paint: url('export function assembleRoadPaint() {}'),
};
const swaps = [
  ['/audio/index.js', 'audio'], ['/field/hook.js', 'field'], ['/late.js', 'late'], ['/tank/hull.js', 'tank'], ['/world/buildings.js', 'buildings'], ['/enemies/assets.js', 'enemies'],
  ['/road-session.js', 'session'], ['/compat/three.js', 'three'], ['/strips.js', 'strips'], ['/cut.js', 'cut'], ['/work.js', 'work'], ['/world-real/bridges.js', 'bridges'], ['/world-real/roads.js', 'paint'],
];
const hook = registerHooks({
  resolve(id, context, next) {
    const from = context.parentURL ?? '';
    if (from.includes('/src/battle/') || from.includes('/game-mode/src/tank/')) for (const [end, name] of swaps) if (('/' + id).endsWith(end)) return { shortCircuit: true, url: stubs[name] };
    return next(id, context);
  },
});
const at = path => import(new URL(path, root).href);
const { wireGround, place, unplace } = await at('game-map/src/battle/ground.js');
const { wireCrumble } = await at('game-map/src/battle/crumble.js');
const { wireDecks } = await at('game-map/src/battle/decks.js');
const { wireNavigation } = await at('game-map/src/battle/navigation.js');
const { navigationPilot } = await at('game-map/src/battle/navigation-pilot.js');
const { steeringPolicy } = await at('game-mode/src/tank/steering.js');
hook.deregister();
const { overRoad } = await at('game-map/src/battle/over-road.js');
const { mayFord, fordSpeed } = await at('game-map/src/battle/ford.js');
const { sceneOf, index } = await at('game-map/tools/battle-starts.mjs');
const { tileFrame, epsg5186 } = await at('game-map/src/mapped/tile-index.js');
const { boxOf } = await at('game-map/src/mapped/area-index.js');
const { tileGrounds } = await at('game-map/src/world-real/tile-grounds.js');
const { withTunnels } = await at('game-map/src/mapped/tunnel-mouths.js');
const { hanWaterY } = await at('game-map/src/mapped/water-level.js');
const { roadIsFootpath } = await at('game-map/src/mapped/road-roles.js');
const { withBridges } = await at('game-map/src/mapped/bridge-grade.js');
const { withViaducts } = await at('game-map/src/mapped/viaducts.js');
const { lanePavingOf, withLanePaving } = await at('game-map/src/mapped/lane-paving.js');
const { withRoadPaving } = await at('game-map/src/mapped/road-paving.js');
const { supportSteps } = await at('game-map/src/world-real/bridge-supports.js');
const { viaductSteps } = await at('game-map/src/world-real/viaducts.js');
const { ownership } = await at('game-map/src/world-real/geometry.js');
const { drain } = await at('game-map/src/world-real/steps.js');
const { decodeRoads } = await at('game-map/src/battle/navigation-data.js');
const G = await at('game-map/src/battle/navigation-graph.js');
const { sampleLeg } = await at('game-map/src/battle/bridge-route.js');
const { Group, MeshBasicMaterial, Vector3 } = await import(three);
const { field } = await import(stubs.field), { tankRoot } = await import(stubs.tank), { late } = await import(stubs.late);
const { collapseBuilding } = await import(stubs.buildings);

const json = path => JSON.parse(readFileSync(new URL(path, root)));
const bridges = json('game-map/src/world-real/bridges.json'), paving = json('game-map/src/world-real/tunnel-paving.json'), tunnels = json('game-map/src/world-real/tunnel-records.json'), roadPaving = json('game-map/src/world-real/road-paving.json');
export const places = json('game-map/src/battle/argos-places.json'), longOrder = json('game-map/src/battle/argos-long.json');
export const frame = { ...tileFrame(index, 'jung') };
frame.size = index.grid.size;
const region = 'jung', [east0, north0] = index.regions[region];
export const grid = [index.grid.west - east0, north0 - index.grid.north];
const roads = decodeRoads(gunzipSync(readFileSync(new URL('game-map/public/cities/seoul/navigation/roads.bin.gz', root))));
export const net = G.cityGraph(roads);
export const toScene = ([x, z]) => [x + grid[0], z + grid[1]];
export const placeAt = Object.fromEntries(places.map(p => { const [x, y] = epsg5186(p.coords.lng, p.coords.lat); return [p.id, [x - roads.grid[0], roads.grid[1] - y, p.tier === 'CORE' ? 0 : p.radiusM]]; }));

/** 길 안내가 내는 길. 화면 좌표, 32m 간격. */
export function routes(order, bans, breaks) {
  const from = G.roadOrigin(net, placeAt[order[0]].slice(0, 2)), { paths } = G.routeLegs(net, from, order.slice(1).map(id => placeAt[id]), bans, breaks);
  return paths.map((path, i) => ({ from: order[i], to: order[i + 1], points: sampleLeg((i ? [paths[i - 1].at(-1), ...path] : [from, ...path]).map(toScene)) }));
}
export const plans = () => {
  const e = 'euljiro_3ga', h = 'hongdae_daeheung', s = 'sillim_dong';
  return { '짧은 길': [e, h, s], '중간 길': [e, 'sinchon_yonsei_univ', h, 'han_river_park', s], '긴 길': longOrder, '신림동 복귀': [s, e] };
};

// ── 전투의 땅 ──
const material = new MeshBasicMaterial(), mats = { bridge: material, deck: material, laneWhite: material, laneYellow: material, darkMetal: material };
Object.assign(field, { clock: 1, tick: 0, tiles: new Map(), shade() {}, puff() {}, grain() {}, crack() {}, onCollapse() {}, closeRoads() {}, clearStreet() {}, beforeDamage() {}, part() {}, setLean() {}, note() {}, stats: { tankStuck: 0 }, shore: -99, reached: () => undefined });
wireGround({ frame, ground: () => 0 });
wireCrumble();
wireDecks(null, { mats });

// 게임 파일에 적힌 함수는 그대로 꺼내 쓴다. 화면 모듈을 함께 읽지 않는다.
// ruins.js 의 건물 기록 가운데 충돌이 읽는 값.
const ruinsBox = new Function('boxOf', readFileSync(new URL('game-map/src/battle/ruins.js', root), 'utf8').match(/function turnedBox[\s\S]*?\n}\n/)[0] + 'return turnedBox;')(boxOf);
const scenes = new Map(), fallen = new Set();
function sceneFor(id) {
  let made = scenes.get(id);
  if (made) { scenes.delete(id); scenes.set(id, made); return made; }
  const data = sceneOf(id);
  // tile-world.js 가 땅을 읽기 전에 거치는 보정을 같은 순서로 한다.
  const file = new URL(`game-map/src/world-real/viaducts/${id}.json`, root);
  if (existsSync(file)) withViaducts(data, json(`game-map/src/world-real/viaducts/${id}.json`));
  data.tunnels = true;
  withTunnels(data, paving[id], tunnels[id]);
  withLanePaving(data, lanePavingOf(id));
  withBridges(data, bridges[id] ?? {});
  withRoadPaving(data, roadPaving[id]);
  const unbuilt = new Set(overRoad(data));
  data.structures.buildings = data.structures.buildings.filter(item => !unbuilt.has(item.id));
  const { terrainAt, roadAt } = tileGrounds(data), groups = [];
  if (data.mobility.bridges.length || data.viaducts?.strips?.length || data.viaducts?.piers?.length) {
    ownership.on = true;
    const supports = new Group(), viaducts = new Group();
    drain(supportSteps(supports, data, terrainAt, [...data.mobility.bikePaths, ...data.mobility.roads.filter(roadIsFootpath)], mats));
    drain(viaductSteps(viaducts, data, terrainAt, mats));
    ownership.on = false;
    groups.push(supports, viaducts);
  }
  made = { data, roadAt, groups };
  scenes.set(id, made);
  if (scenes.size > 160) scenes.delete(scenes.keys().next().value);
  return made;
}
function open(id) {
  const { data, roadAt, groups } = sceneFor(id), offset = frame.middle(id), [ox, oz] = offset;
  const tile = { id, offset, data, group: new Group(), state: 'built', roadAt, water: x => hanWaterY(frame.easting(ox + x)), buildingAt: true };
  field.tiles.set(id, tile);
  tile.houses = data.structures.buildings.map(item => {
    const move = ring => ring.map(([x, z]) => [x + ox, z + oz]), ring = move(item.ring), h = item.heightM;
    const b = { name: item.name ?? item.id, id: item.id, key: id + '|' + item.id, item, tile, ring, holes: item.holes.map(move), box: boxOf({ ring }), ...ruinsBox(ring), baseY: item.baseY, h,
      isTall: h > 16, state: fallen.has(id + '|' + item.id) ? 'collapsing' : 'intact', pushed: 0, shake: 0, hitCooldown: 0 };
    place(b);
    return b;
  });
  field.openDecks(tile);
  for (const group of groups) field.joinDecks(tile, group);
}
function close(id) {
  const tile = field.tiles.get(id);
  for (const b of tile.houses) unplace(b);
  field.closeDecks(tile);
  field.tiles.delete(id);
}
// 한강 다리의 상판은 한 조각에 적혀 1km 넘게 뻗는다.
const reach = 1100;
/** 전차 둘레의 조각만 세운다. */
export function around(x, z) {
  const wanted = new Set(frame.around(x, z, reach).map(tile => tile.id));
  for (const id of field.tiles.keys()) if (!wanted.has(id)) close(id);
  for (const id of wanted) if (!field.tiles.has(id)) open(id);
}
export function reset() {
  for (const id of [...field.tiles.keys()]) close(id);
  fallen.clear();
  field.restoreDecks();
}
globalThis.fallen = b => fallen.add(b.key);

// ── 전차 한 걸음: frame.js 의 차례 ──
const travel = new Vector3(), contact = new Vector3();
const THREE = await import(three);
const resolve = new Function('refBuildings', 'field', 'buildingsNear', 'tankRoot', 'THREE', 'travel', 'contact', 'late', 'collapseBuilding', 'damageBuilding',
  readFileSync(new URL('game-mode/src/world/buildings.js', root), 'utf8').match(/export function resolveTankBuildingCollisions[\s\S]*?\n}\n/)[0].replace('export ', '') + 'return resolveTankBuildingCollisions;')(
  { visible: true }, field, (x, z, reach) => field.near(x, z, reach), tankRoot, THREE, travel, contact, late, collapseBuilding, () => {});
const fieldSource = readFileSync(new URL('game-map/src/battle/field.js', root), 'utf8');
const feet = new Function('return ' + fieldSource.match(/const feet = (\[.*\]);/)[1])();
const before = { x: 0, y: 0, z: 0, copy(p) { this.x = p.x; this.y = p.y; this.z = p.z; } };
const { fordBlend, fordDepth, fordDepthAt, fordPhase, fordSupport, trackSeats } = await at('game-map/src/battle/ford.js');
const { supportedHeight } = await at('game-map/src/battle/bridge-route.js');
field.supportedHeight = supportedHeight;
const water = new Function('field', 'tankRoot', 'feet', 'mayFord', 'before', 'fordBlend', 'fordDepth', 'fordDepthAt', 'fordPhase', 'fordSupport', 'trackSeats', `let wetAhead = 0, floor = 0;
  const ford = field.ford = { surface: 0, phase: 0, wet: false };
  ${fieldSource.match(/field\.fordHeight = \(land, dt\) => {[\s\S]*?\n  };\n/)[0]}
  ${fieldSource.match(/const bank = [\s\S]*?field\.fordSupport = [\s\S]*?\n  };\n/)[0]}
  ${fieldSource.match(/field\.tankFalls = [\s\S]*?\n  };\n/)[0].replace('late.camShake', '0, field.camShake').replace('late.steeringPolicy.pitchVel', 'field.pitch')}
  ${fieldSource.match(/const waterAt = [\s\S]*?\n  };\n/)[0]}
  ${fieldSource.match(/function waterUnder[\s\S]*?\n  }\n/)[0]}
  ${fieldSource.match(/field\.limitTank = policy => {[\s\S]*?\n  };\n/)[0]}
  return { wet: () => wetAhead || ford.phase > 0, under: waterUnder, clear: () => { wetAhead = 0; ford.phase = 0; ford.wet = false; } };`)(field, tankRoot, feet, mayFord, before, fordBlend, fordDepth, fordDepthAt, fordPhase, fordSupport, trackSeats);
field.onFall = () => {};
const frameSource = readFileSync(new URL('game-mode/src/frame.js', root), 'utf8');
// frame.js 의 네 접점 높이 계산. 전차가 다리를 밟는 높이가 게임과 같다.
const ground = new Function('field', 'tankRoot', 'sampleSurfaceHeight', 'dt', frameSource.slice(frameSource.indexOf('const sinH = Math.sin(tankRoot.rotation.y)'), frameSource.indexOf('// Subtle grade resistance on steep uphill')));
field.clearRun = () => 24;
export const under = water.under;

export function put([x, z], yaw) {
  around(x, z);
  tankRoot.position.set(x, field.height(x, z), z);
  Object.assign(tankRoot.userData, { surfY: tankRoot.position.y, surfPitch: 0, surfRoll: 0, fall: 0 });
  tankRoot.rotation.y = yaw;
  before.copy(tankRoot.position);
  water.clear();
  field.shore = -99;
  steeringPolicy.reset();
}
export const dt = 1 / 60;
/** 손(`hand`)이 있으면 직접 몰고, 없으면 `pilot` 이 낸 조향으로 간다. */
export function step({ throttle, steer }) {
  field.tick++;
  const tank = tankRoot.position, drive = steeringPolicy.update(throttle * (water.wet() ? fordSpeed : 1), steer, dt);
  tankRoot.rotation.y += drive.yawRate * dt;
  const sinY = Math.sin(tankRoot.rotation.y), cosY = Math.cos(tankRoot.rotation.y);
  tank.x += sinY * drive.linearVel * dt; tank.z += cosY * drive.linearVel * dt;
  field.limitTank(steeringPolicy);
  field.ramPiers(dt, sinY, cosY, drive, 6.2);
  resolve(dt, sinY, cosY, drive);
  ground(field, tankRoot, (x, z, y) => field.height(x, z, y), dt);
  field.updateDecks(dt);
  field.clock += dt;
}

// ── 길 안내와 자동 조종 ──
let breaks = [], asked = [];
globalThis.answer = ({ from, stops, bans, breaks: cutRings }) => { breaks = cutRings; asked.push({ from, breaks: cutRings.length }); return { paths: G.routeLegs(net, from, stops, bans, cutRings).paths }; };
wireNavigation({ index, region, base: '', city: { id: 'seoul' } });
export const navigation = field.navigation;

/** 자동 주행으로 `points` 를 따라간다. 도착하거나 `limit` 초가 지날 때까지 매 걸음을 `watch` 에 건넨다. */
export async function follow(points, watch, limit) {
  const start = points[0], next = points.find(p => Math.hypot(p[0] - start[0], p[1] - start[1]) > 2) ?? points.at(-1);
  reset();
  field.driven = () => false;
  put(start, Math.atan2(next[0] - start[0], next[1] - start[1]));
  navigation.restore();
  navigation.set([{ id: 'end', name: 'end', at: points.at(-1) }], false);
  await null; await null; await null;
  const pilot = navigationPilot(), end = field.clock + limit, still = { throttle: 0, steer: 0 };
  while (field.clock < end) {
    const p = tankRoot.position;
    around(p.x, p.z);
    navigation.step(true, false, false);
    if (!navigation.stops.length) return true;
    if (navigation.planning) await null;
    step(pilot.drive() ?? still);
    if (watch(p) === false) return false;
  }
  return false;
}
export { field, tankRoot, late, steeringPolicy, G, grid as roadGrid };
