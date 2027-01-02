// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 잔해 자리 찾기, 가리개 고르기, 빈 기종의 묶음을 Node 한 프로세스에서 잰다. 공개 함수만 부르므로 같은 파일이 고치기 전 코드와 고친 코드에서 돈다.
// 난수는 고정 씨앗이고 횟수는 실행마다 같다. 시간은 5회의 중앙값을 적기만 한다. `--after` 를 주면 고친 코드의 횟수를 단언한다.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';

const after = process.argv.includes('--after');
const at = path => new URL('../../game-map/src/' + path, import.meta.url).href;
const stock = await import(at('battle-unit-stock.fixture.mjs'));

// 잔해 자리 고르기에는 전투의 시계와 전차의 자리만 있으면 된다.
const data = source => 'data:text/javascript,' + encodeURIComponent(source);
const hook = data('export const field = { clock: 100, tick: 1 };'), hull = data('export const tankRoot = { position: { x: 0, y: 0, z: 0 } };');
registerHooks({ resolve(id, context, next) {
  if ((context.parentURL ?? '').endsWith('/battle/ruin-lay.js')) {
    if (id.endsWith('/field/hook.js')) return { shortCircuit: true, url: hook };
    if (id.endsWith('/tank/hull.js')) return { shortCircuit: true, url: hull };
  }
  return next(id, context);
} });
const { field } = await import(hook);
const { ruinLayer, siteMost } = await import(at('battle/ruin-lay.js'));
const T = await import('three');

let seed;
const random = () => (seed = seed * 48271 % 2147483647) / 2147483647;
const median = values => values.toSorted((a, b) => a - b)[values.length >> 1];
/** `round()` 를 5회 돌려 한 번 부르는 데 걸린 시간(ms)의 중앙값. */
const clock = (round, calls) => median(Array.from({ length: 5 }, () => { const call = round(), began = performance.now(); for (let i = 0; i < calls; i++) call(i); return (performance.now() - began) / calls; }));
const report = [];
const print = (scene, ms, count) => report.push({ scene, 'us/call': Number((ms * 1000).toFixed(2)), count });

// --- 1, 2. 잔해 자리 ---
const houses = 26802, sites = 96;
let reads = 0;
/** 9조각에 나눈 건물 26,802채. `counted` 면 `state` 를 읽는 수를 센다(거둘 수 있는지 물은 건물의 수). */
function city(counted) {
  seed = 7;
  const tiles = new Map(), laid = { list: [], turn: 0 };
  let free = 0;
  const house = (tile, i, x, z) => {
    const b = { id: 'b' + i, x, z, w: 10, d: 10, baseY: 0, fellAt: -99, tile, rubbleMesh: null };
    if (!counted) b.state = 'ruined';
    else { let state = 'ruined'; Object.defineProperty(b, 'state', { get: () => (reads++, state), set: value => { state = value; } }); }
    return b;
  };
  for (let t = 0, i = 0; t < 9; t++) {
    const tile = { id: 't' + t, state: 'built', houses: [] };
    for (let k = 0; k < Math.ceil(houses / 9) && i < houses; k++, i++) tile.houses.push(house(tile, i, (random() - .5) * 1600, (random() - .5) * 1600));
    tiles.set(tile.id, tile);
  }
  const mesh = () => ({ userData: { scraps: Array(siteMost).fill(true), cuts: [{}, {}, {}, {}] } });
  const rubble = {
    laid, bank: { slotsFor: () => 4, spare: () => 0 }, wallSize: () => 240,
    build(b) { if (!laid.list.includes(b)) laid.list.push(b); laid.turn++; return mesh(); },
    clear(b) { const i = laid.list.indexOf(b); if (i >= 0) { laid.list[i] = laid.list.at(-1); laid.list.pop(); } laid.turn++; if (b.rubbleMesh) free += siteMost; },
  };
  field.tiles = tiles;
  field.groundParts = { spare: () => free };
  field.floorDust = () => {};
  const layer = ruinLayer(rubble, b => { b.rubbleMesh = rubble.build(b); free -= siteMost; }, () => false);
  const all = [...tiles.values()].flatMap(tile => tile.houses);
  const lay = (b, x, z) => { b.x = x; b.z = z; b.rubbleMesh = rubble.build(b); };
  return { layer, all, lay, rubble };
}
/** 잔해 96곳이 전차 둘레에 있고 500m 밖의 건물 한 채가 기다린다. 거둘 것이 없어 매번 거절된다. */
function waiting(counted) {
  const world = city(counted);
  for (let i = 0; i < sites; i++) world.lay(world.all[i * 250], Math.cos(i) * 20, Math.sin(i) * 20);
  const b = world.all[12345];
  b.x = 500; b.z = 0;
  world.layer.fell(b);
  assert.equal(world.layer.waiting(), 1);
  return world;
}
{
  const ms = clock(() => { const { layer } = waiting(false); return () => layer.tend(0, 0); }, 400);
  const { layer } = waiting(true);
  layer.tend(0, 0);
  reads = 0;
  for (let i = 0; i < 100; i++) layer.tend(0, 0);
  print('ruin: failed tend, 26,802 houses, 96 laid', ms, reads / 100 + ' houses asked per tend');
  // 기다리는 한 채의 상태는 목록을 추릴 때 두 번 읽는다. 그 밖의 건물은 묻지 않는다.
  if (after) assert.equal(reads, 200, 'a proven refusal asks no laid house');
}
/** 잔해 96곳이 멀리 있고 전차 곁의 100채가 잇달아 무너진다. */
function burst(counted) {
  const world = city(counted);
  for (let i = 0; i < sites; i++) world.lay(world.all[i * 250], 200 + i * 2, 0);
  const fallen = Array.from({ length: 100 }, (_, i) => { const b = world.all[i * 250 + 1]; b.x = 5 + i * .1; b.z = 0; return b; });
  return { ...world, fallen };
}
{
  const ms = clock(() => { const { layer, fallen } = burst(false); return i => { fallen[i].rubbleMesh = layer.fell(fallen[i]); }; }, 100);
  const { layer, fallen } = burst(true);
  reads = 0;
  for (const b of fallen) b.rubbleMesh = layer.fell(b);
  print('ruin: 100-house collapse burst', ms, Math.round(reads / 100) + ' houses asked per collapse');
  if (after) assert.ok(reads / 100 < 3 * 200, String(reads));
}

// --- 3. 가리개 ---
const { coverChooser, coverHouseSteps } = await import(at('world-real/occlusion-houses.js'));
const { coverRegion } = await import(at('world-real/cover-split.js'));
const tilesAt = new URL('../../game-map/public/tiles/', import.meta.url);
function buildingsOf(id) {
  const dir = new URL(id + '/', tilesAt), name = readdirSync(dir).find(file => /^structures-.*\.json$/.test(file));
  return JSON.parse(readFileSync(new URL(name, dir))).data.buildings.map(item => ({ ...item, baseY: 0 }));
}
for (const id of ['10_20', '12_16']) {
  const buildings = buildingsOf(id), steps = coverHouseSteps(buildings, new Set(), [0, 0]);
  let next = steps.next();
  while (!next.done) next = steps.next();
  const list = next.value, tile = { coverHouses: list, group: { visible: true }, housesGroup: { visible: true, parent: {} }, houses: buildings.map(item => ({ id: item.id, state: 'intact', hp: 1, maxHp: 1 })) };
  const tiles = new Set([tile]), region = coverRegion(), chooser = coverChooser();
  let x = 0, z = 0, asked = 0;
  for (let i = 0; i < list.n; i++) { x += list.place[i * 8] / list.n; z += list.place[i * 8 + 1] / list.n; }
  const camera = new T.PerspectiveCamera(44, 1440 / 663, .5, 3000), target = { x, y: 0, z: z - 60 }, edge = Float64Array.of(target.x, target.z, 900, 0, 0, 0);
  const drawn = () => (asked++, true);
  const look = yaw => { camera.position.set(x, 25, z + 40); camera.lookAt(x + Math.sin(yaw) * 100, 0, z + 40 - Math.cos(yaw) * 100); camera.updateMatrixWorld(); };
  for (const turning of [false, true]) {
    const frame = i => { look(turning ? i * .003 : 0); return chooser.choose(camera, tiles.values(), drawn, region, target, 2, 663, edge); };
    const ms = clock(() => { frame(0); return frame; }, 400);
    frame(0); asked = 0;
    for (let i = 1; i <= 100; i++) assert.ok(frame(i) > 0);
    print(`occlusion: tile ${id}, ${turning ? 'turning' : 'still'} camera`, ms, asked / 100 + ' houses scanned per frame');
    if (after) assert.equal(asked === 0, !turning, 'only a still camera reuses the choice');
  }
}

// --- 4. 빈 기종의 묶음 ---
const { unitDraw } = await import(at('battle/unit-draw.js'));
const made = await stock.stockAll(), { crowd } = made;
unitDraw.wrecks = unitDraw.enemies = true;
const camera = new T.PerspectiveCamera(44, 16 / 9, .5, 9500), shadows = { clear() {}, lay() {} };
camera.position.set(0, 420, .01); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
const specs = Object.entries(stock.fleet).flatMap(([kind, each]) => each.map(spec => ({ kind, spec })));
const meshes = crowd.kinds.flatMap(({ lists }) => lists.flatMap(({ meshes }) => meshes));
let writes = 0, taken = [];
for (const out of [0, 5, 32]) {
  while (taken.length < out) {
    const { kind, spec } = specs[taken.length], unit = stock.game.late.takeUnit(kind, spec), i = taken.length;
    unit.root.visible = true;
    unit.root.position.set(i % 8 * 24 - 84, 0, Math.floor(i / 8) * 26 - 40);
    unit.root.updateMatrixWorld(true);
    taken.push(unit);
  }
  const frame = () => crowd.arrange(camera, shadows);
  frame(); frame();
  const ms = clock(() => frame, 600);
  const own = meshes.map(mesh => { let visible = mesh.visible; Object.defineProperty(mesh, 'visible', { configurable: true, get: () => visible, set: value => { writes++; visible = value; } }); return () => Object.defineProperty(mesh, 'visible', { configurable: true, writable: true, value: visible }); });
  writes = 0;
  frame();
  print(`units: ${out} of 32 kinds out`, ms, writes + ` of ${meshes.length} grouped meshes written per frame`);
  if (after) assert.equal(writes === 0, out === 0, 'an empty kind writes no mesh');
  if (after && out < 32) assert.ok(writes < meshes.length);
  for (const undo of own) undo();
}

console.table(report);
made.dispose();
