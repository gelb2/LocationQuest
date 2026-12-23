// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 조각 하나를 조립했다가 버릴 때 페이지 스레드가 새로 잡는 바이트를 함수별로 적는다. 그래픽 장치는 쓰지 않는다.
// 실행: node verification/tile-alloc/measure.mjs [조각 번호 …]
// SRC=<다른 game-map/src 폴더> 로 고치기 전 코드를 잰다. HASH=1 이면 조립 결과의 해시를 적어 전후의 도형이 같은지 본다.
import inspector from 'node:inspector/promises';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

// 배열 버퍼는 힙 표본에 잡히지 않는다. 형 배열 생성자를 감싸 새로 잡는 곳을 따로 센다.
const outside = new Map();
let counting = false;
const owner = stack => (stack.match(/(?:game-map|game-mode)\/src\/[^:]+:\d+/) ?? ['(그 밖)'])[0];
for (const name of ['Float32Array', 'Float64Array', 'Int32Array', 'Uint32Array', 'Uint16Array', 'Int16Array', 'Uint8Array', 'Int8Array', 'Uint8ClampedArray']) {
  const Native = globalThis[name];
  globalThis[name] = class extends Native {
    constructor(...args) {
      super(...args);
      if (counting && !(args[0] instanceof ArrayBuffer)) {
        const key = owner(new Error().stack);
        outside.set(key, (outside.get(key) ?? 0) + this.byteLength);
      }
    }
  };
}
Error.stackTraceLimit = 24;

const root = process.env.SRC ? pathToFileURL(process.env.SRC + '/') : new URL('../../game-map/src/', import.meta.url);
const load = path => import(new URL(path, root));
const context = () => new Proxy({ canvas: null }, { get: (target, key) => key in target ? target[key]
  : key === 'measureText' ? text => ({ width: text.length * 12, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 3 })
    : key === 'getImageData' || key === 'createImageData' ? (x, y, w = x, h = y) => ({ width: w, height: h, data: new Uint8ClampedArray(4) })
      : /Gradient|Pattern/.test(key) ? () => ({ addColorStop() {} }) : () => {}, set: (target, key, value) => (target[key] = value, true) });
globalThis.document = { createElement: () => { const canvas = { width: 0, height: 0 }; canvas.getContext = () => Object.assign(context(), { canvas }); return canvas; } };
globalThis.location = new URL('http://127.0.0.1/');

const THREE = await load('../node_modules/three/build/three.module.js').catch(() => import('three'));
const { loadTile, loadTileIndex, tileScene } = await load('mapped/load-tiles.js');
const { readJson } = await load('mapped/load-scene.js');
const { tileGrounds } = await load('world-real/tile-grounds.js');

const base = new URL('../../game-map/public/cities/seoul/', import.meta.url).href;
const options = { fetcher: async url => new Response(await readFile(new URL(url))) };
const index = await loadTileIndex(base, options);

const modules = {};
for (const name of ['civic', 'crossings', 'grounds', 'pocket-parks', 'footbridges', 'street-fixtures', 'street-walls', 'street-rails', 'street-records', 'street-sites', 'road-text', 'traffic',
  'walkers', 'ground-cover', 'building-details', 'ground-floor', 'facade-props', 'street-objects', 'parked-cars', 'roads', 'bank-join', 'bridge-supports', 'bridges', 'water', 'vegetation',
  'stop-prints', 'print-sheet', 'object-reflections', 'letters', 'bus-stops', 'detail-range', 'parts', 'scenery', 'roof-props']) Object.assign(modules, await load(`world-real/${name}.js`));
Object.assign(modules, await load('mapped/stop-sites.js'), await load('mapped/area-index.js'), await load('mapped/shore-details.js'), await load('mapped/bridge-details.js'),
  await load('mapped/road-roles.js'), await load('webgl-resources.js'));
const m = modules;

const made = new Map();
const material = key => { let found = made.get(key); if (!found) made.set(key, found = Object.assign(new THREE.MeshStandardMaterial(), { name: String(key) })); return found; };
const several = key => Array.from({ length: 16 }, (_, i) => material(key + i));
const mats = new Proxy({}, { get: (_, key) => ['facades', 'roofs', 'roofTiles'].includes(key) ? several(key) : key === 'detail' ? { concrete: null } : material(key) });
const skipped = new Map();
const drain = steps => { if (typeof steps?.next !== 'function') return steps; let step; while (!(step = steps.next()).done); return step.value; };
let digest;
const bytesOf = array => digest.update(new Uint8Array(array.buffer, array.byteOffset, array.byteLength));
/** 도형의 값: 이름, 정점·색인·인스턴스 배열. */
function hashScene(root) {
  root.traverse(object => {
    digest.update(object.name);
    const { geometry, instanceMatrix, instanceColor } = object;
    for (const name of Object.keys(geometry?.attributes ?? {}).sort()) bytesOf(geometry.attributes[name].array);
    for (const attribute of [geometry?.index, instanceMatrix, instanceColor]) if (attribute) bytesOf(attribute.array);
  });
}
const hashLists = lists => { for (const kind in lists ?? {}) { digest.update(kind); bytesOf(new Float32Array(lists[kind])); } };
function run(name, work) {
  try { return drain(work()); } catch (error) { if (!skipped.has(name)) skipped.set(name, error.message); }
}

async function tile(id) {
  const { bytes } = await loadTile(base, index, id, options);
  const layers = Object.fromEntries(Object.entries(bytes).map(([key, value]) => [key, readJson(value)]));
  const data = tileScene(index, id, layers);
  const group = new THREE.Group(), half = 480;
  const { terrainAt, roadAt, uncut } = tileGrounds(data);
  const replaced = new Set(), travel = roadAt;
  const fronts = run('civic', () => m.civicPlanSteps(data, roadAt, true, [], [], undefined)) ?? [];
  const faced = m.facedBy(fronts);
  const stops = run('stopSites', () => m.stopSiteSteps(data, true)) ?? [];
  const grounds = run('groundsPlans', () => m.groundsPlans(data, terrainAt, true, fronts)) ?? [];
  const pockets = run('pocketPlans', () => m.pocketPlans(data)) ?? [];
  const taken = () => false;
  run('bridges', () => m.bridgeSteps(group, data.mobility.bridges, data.surface.water, mats, data.elevation.waterY, m.ownRail(data), m.drivingLines(data.mobility.roads)));
  run('supports', () => m.supportSteps(group, data, terrainAt, [...data.mobility.bikePaths, ...data.mobility.roads.filter(m.roadIsFootpath)], mats));
  run('water', () => m.mappedWaterSteps(data, { reflection: false, resolution: 640, bedColor: mats.riverbed, materialLayers: mats.detail, riverLevel: () => data.elevation.waterY }));
  run('bankJoin', () => m.bankJoinSteps(group, data, terrainAt, mats.wetBank, mats.gardenWall));
  run('shore', () => m.shoreDetails(data));
  run('trees', () => m.treeRows(data.vegetation.trees, [], terrainAt));
  run('stopsAndSigns', () => {
    const sheet = new m.PrintSheet(), shared = { tactile: m.tactilePrints(sheet), pictures: m.stopPrints(sheet, stops, m.bandOf), signs: m.civicPrints(sheet, fronts),
      grounds: m.groundsPrints(sheet, grounds), crossings: m.crossingPrints(sheet, data), pockets: m.pocketPrints(sheet, pockets) };
    const prints = drain(sheet.materialSteps());
    const near = { ...shared, sheet, prints, unlit: m.calm(prints.clone()), cut: m.calm(prints.clone()), clear: m.clearGlass(), solid: m.partsMaterial('Bus stops', mats.detail, [1.8, 2.44, -1.28]) };
    drain(m.busStopSteps(group, stops, roadAt, near));
    run('civicFronts', () => m.assembleCivicFronts(group, fronts, roadAt, { ...near, time: { value: 0 } }));
    run('grounds', () => m.assembleGrounds(group, grounds, terrainAt, near));
    run('pocketParks', () => m.assemblePocketParks(group, pockets, terrainAt, near));
    run('crossings', () => m.assembleCrossings(group, data, near));
  });
  run('footbridges', () => m.assembleFootbridges(group, data.street.footbridges, terrainAt, mats.detail));
  run('fixtures', () => m.fixtureSteps(group, data, roadAt, taken));
  run('walls', () => m.wallSteps(group, data.street.fences, roadAt, data.street.roadSurfaces, { garden: mats.gardenWall, concrete: mats.bridge, sloped: true }, taken));
  const rails = run('railBed', () => m.railBedSteps(group, data, { ground: terrainAt, detail: mats.detail, half }));
  run('rails', () => m.railSteps(group, rails));
  run('sites', () => m.siteSteps(group, data, { ground: terrainAt, land: material('earth'), detail: mats.detail }));
  run('records', () => m.recordSteps(group, data, { ground: terrainAt, bare: uncut, travel, taken, concrete: mats.bridge, land: material('earth'), detail: mats.detail }));
  run('traffic', () => m.trafficSteps(group, data, travel));
  run('reflections', () => m.makeObjectReflections(data, 2, replaced));
  run('walkers', () => m.makeWalkers(group, data, roadAt, undefined, terrainAt));
  run('groundCover', () => m.groundCoverSteps(data, terrainAt, []));
  const skyline = run('skyline', () => m.roofSkylineSteps(data.structures.buildings, replaced));
  if (digest && skyline) hashScene(skyline);
  const lists = m.roofLists();
  run('buildingDetails', () => m.buildingDetailSteps(group, data, replaced, faced, lists));
  run('groundFloors', () => m.groundFloorSteps(group, data, terrainAt, replaced, faced, m.signPool()));
  const props = run('facadeProps', () => m.facadePropSteps(data.structures.buildings, replaced, faced, { ground: terrainAt, built: m.areaIndex(data.structures.buildings), street: m.streetIndex(data) }));
  if (digest) { hashLists(props); hashLists(lists); }
  run('streetObjects', () => m.streetObjectSteps(group, data, roadAt, mats, stops, taken));
  run('parking', () => m.parkingSteps(group, data, terrainAt, mats.laneWhite, taken, data));
  run('kerbs', () => m.roadEdges(data, roadAt)(group, mats, [-Infinity, -Infinity, Infinity, Infinity]));
  const range = m.makeDetailRange(new THREE.Group());
  run('detailRange', () => range.addSteps(group));
  run('bounds', () => m.boundSteps(group));
  if (digest) hashScene(group);
  group.traverse(object => { object.geometry?.dispose(); });
}

const ids = process.argv.slice(2);
if (!ids.length) ids.push('-11_3', '-9_-8', '-19_5');
if (process.env.HASH) {
  for (const id of ids) {
    // 뽑는 순서가 같도록 난수를 조각마다 처음으로 돌린다.
    let seed = 1;
    Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    digest = createHash('sha256');
    await tile(id);
    console.log(id, digest.digest('hex').slice(0, 20));
  }
  process.exit();
}
// 첫 바퀴는 한 번만 빚는 모형과 그림, 코드 최적화를 채운다. 세지 않는다.
for (const id of ids) await tile(id);
const session = new inspector.Session();
session.connect();
await session.post('HeapProfiler.enable');
await session.post('HeapProfiler.startSampling', { samplingInterval: 8192, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
counting = true;
for (const id of ids) await tile(id);
counting = false;
const { profile } = await session.post('HeapProfiler.stopSampling');

const heap = new Map();
(function walk(node, above) {
  const { url, functionName, lineNumber } = node.callFrame;
  const mine = /\/(game-map|game-mode)\/src\//.exec(url);
  const here = mine ? `${url.slice(mine.index + 1)}:${functionName || '(익명)'}` : above;
  heap.set(here, (heap.get(here) ?? 0) + node.selfSize);
  for (const child of node.children) walk(child, here);
})(profile.head, '(그 밖)');

const MB = bytes => (bytes / ids.length / 1e6).toFixed(2);
const print = (title, map, count) => {
  const total = [...map.values()].reduce((a, b) => a + b, 0);
  console.log(`\n${title}: 조각당 ${MB(total)}MB`);
  for (const [key, bytes] of [...map].sort((a, b) => b[1] - a[1]).slice(0, count)) console.log(`${MB(bytes).padStart(8)}  ${key}`);
};
print('힙', heap, 40);
print('배열 버퍼', outside, 30);
for (const [name, message] of skipped) console.log('건너뜀', name, message);
